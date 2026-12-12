"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ClipboardCheck, Clock, Handshake, GitMerge, List, LogOut, Map as MapIcon, MapPin, Maximize2, Minimize2, Radio, Truck, User, Users, WifiOff, X } from "lucide-react";
import { NewCaseBanner, type NewCaseAlert } from "@/components/NewCaseBanner";
import { askNotifyPermission, beep, canNotify, loadSeen, saveSeen, systemNotify, unlockSound, vibrate } from "@/lib/alerts";
import { TeamPanel } from "@/components/TeamPanel";
import { checkCapability, missingText } from "@/lib/capability";
import { CaseCard, caseTitle } from "@/components/CaseCard";
import { CaseDetail } from "@/components/CaseDetail";
import { HazardTag, UrgencyBadge, VulnerableTags } from "@/components/Badges";
import { DuplicateReview } from "@/components/DuplicateReview";
import { MyTasks } from "@/components/MyTasks";
import { TeamsOverview } from "@/components/TeamsOverview";
import { useMergeSuggestions, type MergeSuggestionRow } from "@/lib/duplicates";
import { useLiveShare } from "@/lib/live-share";
import { ApiError, api } from "@/lib/api";
import { fmtKm, fmtTime, haversineKm, waitMinutes } from "@/lib/geo";
import { WAIT_TARGET_MIN, capLabel } from "@/lib/labels";
import { byUrgencyThenAge, useDashboardData, useIsWide, useNow, useOnline, type CaseFull } from "@/lib/use-dashboard";
import { createClient } from "@/utils/supabase/client";

const CaseMap = dynamic(() => import("@/components/CaseMap"), {
  ssr: false,
  loading: () => <div className="empty">กำลังโหลดแผนที่…</div>,
});

export type Tab = "queue" | "backup" | "ours" | "tasks" | "all" | "map" | "teams" | "dupes";

const TAB_TITLE: Record<Tab, string> = {
  queue: "คิวรอรับ",
  backup: "ขอกำลังเสริม",
  ours: "เคสทีมเรา",
  tasks: "งานของฉัน",
  all: "เคสทั้งหมด",
  map: "แผนที่",
  teams: "ทีมทั้งหมด",
  dupes: "ตรวจเคสซ้ำ",
};
const BACK_LABEL: Record<Tab, string> = {
  queue: "กลับไปคิว",
  backup: "ขอกำลังเสริม",
  ours: "เคสทีมเรา",
  tasks: "งานของฉัน",
  all: "เคสทั้งหมด",
  map: "แผนที่",
  teams: "ทีมทั้งหมด",
  dupes: "ตรวจเคสซ้ำ",
};

export type DashboardData = Omit<ReturnType<typeof useDashboardData>, "refresh"> & { refresh: () => void | Promise<void> };

export function DashboardView({
  data,
  forceOffline = false,
  initialTab,
  initialSelected = null,
  initialTeamOpen = false,
  previewSuggestions,
}: {
  data: DashboardData;
  forceOffline?: boolean;
  initialTab?: Tab;
  initialSelected?: string | null;
  /** dev preview only */
  initialTeamOpen?: boolean;
  /** dev preview only: duplicate suggestions without calling the API */
  previewSuggestions?: MergeSuggestionRow[];
}) {
  const router = useRouter();
  const { me, cases, teams, members, loading, error, lastSync, noMember, refresh } = data;
  const realOnline = useOnline();
  const online = realOnline && !forceOffline;
  const wide = useIsWide();
  const now = useNow();
  const [tab, setTab] = useState<Tab | null>(initialTab ?? null);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected);
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [teamOpen, setTeamOpen] = useState(initialTeamOpen);
  const [mapFull, setMapFull] = useState(false);
  // Queue order. Default is urgency first (Film, 19 Nov: a critical case must never sit under a newer minor one).
  // "เวลารอ" lists the least waiting first and the longest waiting last, for people who want to see arrival order.
  const [queueOrder, setQueueOrder] = useState<"urgency" | "wait">("urgency");
  // Cases that arrived recently and nobody has opened yet. They sit on top of the queue.
  // Ids opened on this device are kept in localStorage so the "ใหม่" mark stays gone after a reload.
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const [seenLoaded, setSeenLoaded] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeen(loadSeen());
    setSeenLoaded(true);
  }, []);
  const knownIds = useRef<Set<string> | null>(null);
  const [alerts, setAlerts] = useState<NewCaseAlert[]>([]);
  const audio = useRef<AudioContext | null>(null);
  // Browsers only allow sound and the notification prompt after a user gesture. Arm both on the first tap or key
  // press anywhere in the app, so the user never has to find a button.
  useEffect(() => {
    const events = ["pointerdown", "keydown", "touchend"] as const;
    const arm = () => {
      for (const ev of events) window.removeEventListener(ev, arm);
      audio.current ??= unlockSound();
      if (canNotify() && Notification.permission === "default") void askNotifyPermission();
    };
    for (const ev of events) window.addEventListener(ev, arm, { passive: true });
    return () => {
      for (const ev of events) window.removeEventListener(ev, arm);
    };
  }, []);
  const openCase = useCallback((id: string) => {
    setSelectedId(id);
    setAlerts((a) => a.filter((x) => x.id !== id));
    setSeen((s) => {
      if (s.has(id)) return s;
      const next = new Set(s).add(id);
      saveSeen(next);
      return next;
    });
  }, []);

  const notify = useCallback((msg: string, err = false) => setToast({ msg, err }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!mapFull) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMapFull(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapFull]);

  // Tell the user when a new case arrives (not on the first load, and not for cases already there).
  useEffect(() => {
    if (loading) return;
    const ids = new Set(cases.map((c) => c.id));
    const known = knownIds.current;
    knownIds.current = ids;
    if (!known) return;
    const added = cases.filter((c) => !known.has(c.id) && c.status === "pending");
    if (!added.length) return;
    const top = Math.max(...added.map((c) => c.urgency));
    setAlerts((a) => [...added.map((c) => ({ id: c.id, title: caseTitle(c), urgency: c.urgency })), ...a].slice(0, 3));
    if (audio.current) beep(audio.current, top);
    vibrate(top);
    systemNotify(top, added.length);
  }, [cases, loading]);

  const live = useLiveShare(online, notify);
  const dupes = useMergeSuggestions(Boolean(me), previewSuggestions);
  // Stop sharing when the case is gone (closed) so the phone does not keep sending for a finished job.
  useEffect(() => {
    if (!loading && live.caseId && !cases.some((c) => c.id === live.caseId)) live.stop();
  }, [loading, cases, live]);

  const isLeader = me?.role === "leader";
  const activeTab: Tab = tab ?? (isLeader ? "queue" : "tasks");

  const lists = useMemo(() => {
    const myTeam = me?.team_id;
    const inCase = (c: CaseFull) => c.case_units.some((u) => u.team_id === myTeam);
    // "wait" order: fewest minutes waiting on top, longest waiting at the bottom.
    const newestFirst = (a: CaseFull, b: CaseFull) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    return {
      unseen: cases.filter((c) => c.status === "pending" && seenLoaded && !seen.has(c.id)).length,
      queue: cases.filter((c) => c.status === "pending").sort(queueOrder === "wait" ? newestFirst : byUrgencyThenAge),
      backup: cases.filter((c) => c.needs_backup && c.status !== "pending" && !inCase(c)).sort(byUrgencyThenAge),
      ours: cases.filter(inCase).sort(byUrgencyThenAge),
      all: [...cases].sort(byUrgencyThenAge),
    };
  }, [cases, me?.team_id, seen, seenLoaded, queueOrder]);

  const tabs = useMemo(
    () =>
      isLeader
        ? ([
            { id: "queue", label: "คิวรอรับ", Icon: List, count: lists.queue.length, hot: true },
            { id: "backup", label: "ขอกำลังเสริม", short: "กำลังเสริม", Icon: Handshake, count: lists.backup.length, hot: true },
            { id: "ours", label: "เคสทีมเรา", short: "ทีมเรา", Icon: User, count: lists.ours.length, hot: false },
            { id: "teams", label: "ทีมทั้งหมด", short: "ทุกทีม", Icon: Truck },
            ...(dupes.available ? [{ id: "dupes", label: "ตรวจเคสซ้ำ", short: "เคสซ้ำ", Icon: GitMerge, count: dupes.rows.length, hot: true } as const] : []),
            { id: "map", label: "แผนที่", Icon: MapIcon },
          ] as const)
        : // Team request (17 Nov): members see the same lists as the leader (read-only for accept/join),
          // plus their own tasks. RLS already lets every staff member read all cases.
          ([
            { id: "tasks", label: "งานของฉัน", short: "งานฉัน", Icon: ClipboardCheck },
            { id: "queue", label: "คิวรอรับ", Icon: List, count: lists.queue.length, hot: true },
            { id: "backup", label: "ขอกำลังเสริม", short: "กำลังเสริม", Icon: Handshake, count: lists.backup.length, hot: true },
            { id: "ours", label: "เคสทีมเรา", short: "ทีมเรา", Icon: User, count: lists.ours.length, hot: false },
            { id: "teams", label: "ทีมทั้งหมด", short: "ทุกทีม", Icon: Truck },
            ...(dupes.available ? [{ id: "dupes", label: "ตรวจเคสซ้ำ", short: "เคสซ้ำ", Icon: GitMerge, count: dupes.rows.length, hot: true } as const] : []),
            { id: "map", label: "แผนที่", Icon: MapIcon },
          ] as const),
    [isLeader, lists, dupes.available, dupes.rows.length],
  );

  function goHome() {
    setTab(null); // null = the first tab for this role
    setSelectedId(null);
    setMapFull(false);
    setTeamOpen(false);
  }

  const hasList = activeTab !== "tasks" && activeTab !== "map" && activeTab !== "teams" && activeTab !== "dupes";
  const listForTab: CaseFull[] = activeTab === "queue" ? lists.queue : activeTab === "backup" ? lists.backup : activeTab === "ours" ? lists.ours : lists.all;

  // On a wide screen the first case opens by default. Pin it, so a new case arriving on top of the queue does not
  // replace the one the user is reading.
  const hasSelected = selectedId != null && listForTab.some((c) => c.id === selectedId);
  const defaultId = hasList && wide && !hasSelected ? (listForTab[0]?.id ?? null) : null;
  useEffect(() => {
    // Ask the browser directly: the first render still uses the server value for "wide", which is wrong on a phone.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (defaultId && window.matchMedia("(min-width: 1024px)").matches) setSelectedId(defaultId);
  }, [defaultId]);

  async function logout() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (noMember) {
    return (
      <div className="empty" style={{ maxWidth: 520, margin: "20vh auto" }}>
        บัญชีนี้ยังไม่ได้ผูกกับสมาชิกทีม (ไม่มีแถวใน <code>members</code> ที่ตรงกับ auth user)
        <br />
        ให้อั้มเพิ่มให้ แล้วลองเข้าสู่ระบบใหม่
        <div style={{ marginTop: 16 }}>
          <button className="btn sec" onClick={logout} style={{ margin: "0 auto" }}>
            <LogOut size={18} aria-hidden />
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  const selected = cases.find((c) => c.id === selectedId) ?? null;
  // Figma 03: on iPad, "เคสทีมเรา" with a single case is shown full width without the list.
  const oursSolo = wide && activeTab === "ours" && lists.ours.length <= 1;
  // On iPad, open the first (most urgent) case instead of an empty right pane (Film screenshot, 17 Nov).
  const shown: CaseFull | null =
    hasList && selected && listForTab.some((c) => c.id === selected.id)
      ? selected
      : hasList && (wide || oursSolo)
        ? (listForTab[0] ?? null)
        : null;
  const detailOpen = Boolean(shown);

  const tabForCase = (c: CaseFull): Tab => {
    if (!isLeader) return "all";
    if (c.case_units.some((u) => u.team_id === me?.team_id)) return "ours";
    if (c.status === "pending") return "queue";
    return "backup";
  };

  async function acceptFromMap(c: CaseFull) {
    setMapBusy(true);
    try {
      await api.accept(c.id);
      notify("รับเคสแล้ว · ระบบแจ้งผู้แจ้งทาง LINE");
      void refresh();
    } catch (e) {
      notify(e instanceof ApiError ? e.thai : "เกิดข้อผิดพลาด", true);
      if (e instanceof ApiError && e.status === 409) void refresh();
    } finally {
      setMapBusy(false);
    }
  }

  const emptyText =
    activeTab === "queue" ? "ไม่มีเคสรอรับ" : activeTab === "backup" ? "ไม่มีเคสที่ขอกำลังเสริม" : activeTab === "ours" ? "ทีมคุณยังไม่มีเคส" : "ไม่มีเคส";
  const roleText = me ? (me.role === "leader" ? "หัวหน้าทีม" : "ลูกทีม") : "";
  const phoneWho = me ? (me.role === "leader" ? `${me.team.name} · ${roleText}` : `${me.name} · ${roleText}`) : "";

  return (
    <div className="shell" data-detail={String(detailOpen)}>
      {/* iPad top bar (Figma 01-03) */}
      <header className="topbar">
        {/* Logo: goes back to the first feature tab with nothing selected */}
        <button type="button" className="brand" onClick={goHome} aria-label="ภัยมา-ช่วยมา กลับหน้าแรก">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={40} height={40} />
          <span>
            <b>ภัยมา-ช่วยมา</b>
            <small>RescueLink</small>
          </span>
        </button>
        <div className="who">
          <b>{me?.team.name ?? "…"}</b>
          <span>{me ? `${roleText}${me.team.capabilities.length ? ` · ${me.team.capabilities.map(capLabel).join(", ")}` : ""}` : ""}</span>
        </div>
        <nav className="seg" role="tablist" aria-label="เมนูหลัก">
          {tabs.map((t) => (
            <button key={t.id} data-tab={t.id} role="tab" aria-selected={activeTab === t.id} onClick={() => setTab(t.id)}>
              <t.Icon size={20} aria-hidden />
              <span className="tl">{t.label}</span>
              <span className="ts">{"short" in t ? t.short : t.label}</span>
              {"count" in t && <span className={`cnt${t.hot && t.count > 0 ? "" : " n"}`}>{t.count}</span>}
              {t.id === "queue" && lists.unseen > 0 && <span className="cnt newc">ใหม่ {lists.unseen}</span>}
            </button>
          ))}
        </nav>
        {live.caseId && (
          <button type="button" className="livepill" onClick={live.stop} aria-label="หยุดแชร์ตำแหน่งสด">
            <Radio size={16} aria-hidden />
            แชร์ตำแหน่งสด · แตะเพื่อหยุด
          </button>
        )}
        <div className={`net${online ? "" : " off"}`}>
          <i />
          {online ? "ออนไลน์" : "ออฟไลน์"}
        </div>
        <button onClick={() => setTeamOpen(true)} className="btn sec" style={{ padding: "0 14px", fontSize: 16 }} disabled={!me}>
          <Users size={20} aria-hidden />
          ทีม
        </button>
        <button onClick={logout} aria-label="ออกจากระบบ" className="xbtn" style={{ marginLeft: 0 }}>
          <LogOut size={20} aria-hidden />
        </button>
      </header>

      {/* Phone page header (Figma 04, 06) */}
      <header className="phead">
        <div className="ptxt">
          <div className="who2">{phoneWho}</div>
          <h1>{TAB_TITLE[activeTab]}</h1>
        </div>
        {live.caseId && (
          <button type="button" className="livepill" onClick={live.stop} aria-label="หยุดแชร์ตำแหน่งสด">
            <Radio size={16} aria-hidden />
            แชร์ตำแหน่งสด · แตะเพื่อหยุด
          </button>
        )}
        {/* Film test #7: phone had no online indicator */}
        <div className={`net${online ? "" : " off"}`}>
          <i />
          {online ? "ออนไลน์" : "ออฟไลน์"}
        </div>
        <button onClick={() => setTeamOpen(true)} aria-label="ทีมของเรา" className="xbtn" disabled={!me}>
          <Users size={22} aria-hidden />
        </button>
        <button onClick={logout} aria-label="ออกจากระบบ" className="xbtn">
          <LogOut size={20} aria-hidden />
        </button>
      </header>

      {teamOpen && me && <TeamPanel me={me} members={members} cases={cases} onClose={() => setTeamOpen(false)} notify={notify} />}

      <NewCaseBanner
        alerts={alerts}
        onOpen={(id) => {
          setTab(isLeader ? "queue" : "all");
          openCase(id);
        }}
        onDismiss={(id) => setAlerts((a) => a.filter((x) => x.id !== id))}
      />

      {!online && (
        <div className="offbar" role="status">
          <WifiOff size={18} aria-hidden />
          ออฟไลน์ · ข้อมูลล่าสุด {fmtTime(lastSync)} · กดรับเคสไม่ได้
        </div>
      )}
      {online && error && (
        <div className="errbar" role="alert">
          โหลดข้อมูลไม่สำเร็จ: {error}
          <button className="tag" style={{ marginLeft: 12 }} onClick={() => void refresh()}>
            ลองใหม่
          </button>
        </div>
      )}

      <div className="main">
        {loading && (
          <div className="empty" style={{ width: "100%" }}>
            กำลังโหลด…
          </div>
        )}

        {!loading && me && hasList && (
          <>
            {!oursSolo && (
              <aside className="queue" aria-label="รายการเคส">
                <div className="qhead">
                  <b>
                    {activeTab === "queue" ? "รอรับ" : TAB_TITLE[activeTab]} {listForTab.length} เคส
                  </b>
                  <span>{activeTab === "queue" && queueOrder === "wait" ? "รอน้อยสุดอยู่บน · รอนานสุดอยู่ล่าง" : "ด่วนสุดก่อน · แล้วรอนานสุด"}</span>
                </div>
                {activeTab === "queue" && (
                  <div className="sortbar" role="group" aria-label="เรียงคิว">
                    <span className="sh">เรียงตาม</span>
                    <button className="chipf" aria-pressed={queueOrder === "urgency"} onClick={() => setQueueOrder("urgency")}>
                      ความด่วน
                    </button>
                    <button className="chipf" aria-pressed={queueOrder === "wait"} onClick={() => setQueueOrder("wait")}>
                      เวลารอ (รอน้อย → มาก)
                    </button>
                  </div>
                )}
                {listForTab.length === 0 && <div className="empty">{emptyText}</div>}
                {listForTab.map((c) => (
                  <CaseCard key={c.id} c={c} team={me.team} teams={teams} now={now} selected={c.id === shown?.id} isNew={seenLoaded && c.status === "pending" && !seen.has(c.id)} onSelect={() => openCase(c.id)} />
                ))}
              </aside>
            )}
            {shown ? (
              <CaseDetail
                key={shown.id}
                c={shown}
                me={me}
                members={members}
                teams={teams}
                now={now}
                online={online}
                backLabel={BACK_LABEL[activeTab]}
                onBack={() => setSelectedId(null)}
                onChanged={() => void refresh()}
                onJoinedOrAccepted={() => {
                  setSelectedId(shown.id);
                  setTab("ours");
                }}
                notify={notify}
                live={live}
              />
            ) : (
              <div className="detail has-list">
                <div className="empty" style={{ margin: "auto" }}>
                  {oursSolo ? emptyText : "เลือกเคสจากรายการด้านซ้ายเพื่อดูรายละเอียด"}
                </div>
              </div>
            )}
          </>
        )}

        {!loading && me && activeTab === "teams" && (
          <div className="detail">
            <TeamsOverview me={me} teams={teams} cases={cases} now={now} />
          </div>
        )}

        {!loading && me && activeTab === "dupes" && (
          <div className="detail">
            <DuplicateReview rows={dupes.rows} isLeader={isLeader} online={online} error={dupes.error} onChanged={() => void dupes.refresh()} notify={notify} />
          </div>
        )}

        {!loading && me && activeTab === "tasks" && (
          <div className="detail">
            <MyTasks cases={cases} me={me} online={online} onChanged={() => void refresh()} notify={notify} />
          </div>
        )}

        {!loading && me && activeTab === "map" && (
          <div className={`mapwrap${mapFull ? " fs" : ""}`}>
            <CaseMap cases={cases} teams={teams} myTeamId={me.team_id} selectedId={selectedId} onSelect={openCase} />
            <button type="button" className="mapfs-btn" onClick={() => setMapFull((v) => !v)} aria-pressed={mapFull}>
              {mapFull ? <Minimize2 size={20} aria-hidden /> : <Maximize2 size={20} aria-hidden />}
              {mapFull ? "ย่อแผนที่" : "เต็มจอ"}
            </button>
            <div className="legend" aria-label="สัญลักษณ์">
              <div className="sh">สัญลักษณ์</div>
              <div className="row">
                <span className="mp c" style={{ width: 26, height: 26, fontSize: 12, borderWidth: 2 }}>
                  5
                </span>
                วิกฤต · วงกลม
              </div>
              <div className="row">
                <span className="mp h" style={{ width: 24, height: 24, fontSize: 12, borderWidth: 2 }}>
                  4
                </span>
                ด่วน · สี่เหลี่ยม
              </div>
              <div className="row">
                <span className="mp m" style={{ width: 20, height: 20, borderWidth: 2, margin: "0 3px" }} />
                ปกติ · ข้าวหลามตัด
              </div>
            </div>
            {selected && (
              <div className="mapcard" role="dialog" aria-label={caseTitle(selected)}>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <UrgencyBadge urgency={selected.urgency} inline />
                  <HazardTag hazard={selected.hazard_type} size={15} />
                  <VulnerableTags items={selected.vulnerable} size={15} />
                  <button className="xbtn" aria-label="ปิด" onClick={() => setSelectedId(null)} style={{ margin: "-12px -12px -12px auto" }}>
                    <X size={22} aria-hidden />
                  </button>
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.4 }}>{caseTitle(selected)}</div>
                <div className="row" style={{ gap: 18, flexWrap: "wrap", fontSize: 16 }}>
                  <span className="row" style={{ color: waitMinutes(selected.created_at, now) >= WAIT_TARGET_MIN ? "var(--crit)" : undefined, fontWeight: 700 }}>
                    <Clock size={18} aria-hidden />
                    <span className="num">{waitMinutes(selected.created_at, now)}</span> นาที
                  </span>
                  <span className="row">
                    <MapPin size={18} aria-hidden />
                    <span className="num">{fmtKm(haversineKm(me.team, selected))}</span>
                  </span>
                  <span className="row">
                    <Users size={18} aria-hidden />
                    {selected.people_count ?? "–"} คน
                  </span>
                </div>
                <div className="row" style={{ gap: 10 }}>
                  <button className="btn sec" style={{ flex: 1 }} onClick={() => setTab(tabForCase(selected))}>
                    ดูรายละเอียด
                  </button>
                  {isLeader && selected.status === "pending" && (
                    <button className="btn pri" style={{ flex: 1.4 }} disabled={mapBusy || !online} onClick={() => acceptFromMap(selected)}>
                      <Check size={20} aria-hidden />
                      {mapBusy ? "กำลังรับเคส…" : "รับเคสนี้"}
                    </button>
                  )}
                </div>
                {(() => {
                  // Same warning as the detail view; it never blocks the button.
                  const cap = isLeader && selected.status === "pending" ? checkCapability(selected, me.team, teams) : null;
                  return (
                    cap && (
                      <div className="capbox" style={{ order: -1 }}>
                        <AlertTriangle size={20} aria-hidden />
                        <div>
                          <b>{missingText(cap)} · ทีมคุณไม่มี</b>
                          {cap.suggestion && (
                            <div>
                              {cap.suggestion.full ? "ทีมที่เหมาะ" : "ทีมที่ใกล้เคียงสุด"}: {cap.suggestion.team.name}
                              {cap.suggestion.km != null && ` · ${fmtKm(cap.suggestion.km)}`}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Phone bottom tab bar (Figma 04, 06) */}
      <nav className="tabbar" role="tablist" aria-label="เมนูหลัก">
        {tabs.map((t) => (
          <button key={t.id} data-tab={t.id} role="tab" aria-selected={activeTab === t.id} onClick={() => setTab(t.id)}>
            <t.Icon size={24} aria-hidden />
            {"short" in t ? t.short : t.label}
            {/* One badge only: the new-case count (amber) wins over the total (red) */}
            {t.id === "queue" && lists.unseen > 0 ? (
              <span className="cnt newc" aria-label={`ใหม่ ${lists.unseen}`}>
                {lists.unseen}
              </span>
            ) : (
              "count" in t && t.count > 0 && t.hot && <span className="cnt">{t.count}</span>
            )}
          </button>
        ))}
      </nav>

      {toast && (
        <div className={`toast${toast.err ? " err" : ""}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
}
