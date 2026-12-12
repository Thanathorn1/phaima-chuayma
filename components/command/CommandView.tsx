"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRightLeft, ChevronDown, ChevronLeft, Clock, FileBarChart, Images, MessageSquare, Plus, RefreshCw, Send, UserRound, Users, X } from "lucide-react";
import { CaseChatSheet } from "@/components/chat/CaseChat";
import { beep, unlockSound, vibrate } from "@/lib/alerts";
import { HAZARD_LABEL, urgencyInfo, VULNERABLE_LABEL } from "@/lib/labels";
import type { HazardType } from "@/lib/types";
import {
  CASE_STATUS_TH,
  caseTitle,
  CommandError,
  countdownText,
  equipTh,
  etaText,
  isStale,
  JOB_STATUS_TH,
  secondsLeft,
  sortQueue,
  troubleJobs,
  movedTo,
  OUT_OF_AREA_TH,
  UNIT_STATUS_TH,
  type CaseStatus,
  type CommandCase,
  type MergeSuggestionRow,
  type CommandSource,
  type Overview,
  type TeamEta,
  type Unit,
} from "@/lib/command";
import type { MeLoader, MeSaver } from "@/lib/me";
import type { UnitHistoryLoader } from "@/lib/unit-history";
import { CaseInfo, type ChatLoader } from "./CaseInfo";
import { ConfirmDialog } from "./ConfirmDialog";
import { LogoutButton } from "./LogoutButton";
import { ProfilePanel } from "./ProfilePanel";
import { RegisterUnit } from "./RegisterUnit";
import { UnitDetail } from "./UnitDetail";
import "./command.css";
import "./panels.css";

import { centerHome } from "@/lib/center-home";
import type { MapFocus } from "./CommandMap";
import { CommandSearch, type SearchPick } from "./CommandSearch";
const CommandMap = dynamic(() => import("./CommandMap"), { ssr: false, loading: () => <div className="cc-map cc-map-loading">กำลังโหลดแผนที่…</div> });

const POLL_MS = 15_000;
const POLL_HIDDEN_MS = 30_000;
type Tab = "queue" | "units" | "dups";
/** The summary pills on top are filters: tap one to list only those cases (or the ready units), tap again to show all. */
type Filter = "waiting" | "dispatched" | "helping" | "problem" | "ready";
const HELPING: CaseStatus[] = ["accepted", "on_scene", "transporting", "in_progress"];
const CASE_FILTER: Record<Exclude<Filter, "ready">, { th: string; match: (c: CommandCase) => boolean }> = {
  waiting: { th: "รอหน่วย", match: (c) => c.status === "pending" },
  dispatched: { th: "รอยืนยัน", match: (c) => c.status === "dispatched" },
  helping: { th: "กำลังช่วย", match: (c) => HELPING.includes(c.status) },
  problem: { th: "ขัดข้อง", match: (c) => c.status === "problem" },
};

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} นาทีที่แล้ว` : `${Math.floor(m / 60)} ชม. ${m % 60} นาทีที่แล้ว`;
};

/** กอ.ปภ. screen: map of every case and unit (R1), pick a case → nearest units → dispatch (R1.3–R1.4, R3.1), register a unit (R2). */
export function CommandView({
  source,
  onLogout,
  reportsHref,
  loadMe,
  saveMe,
  loadUnitHistory,
  loadChat,
}: {
  source: CommandSource;
  /** signs out (the profile panel asks first); the button is left out on the dev preview, which has no session */
  onLogout?: () => void | Promise<void>;
  /** link to the "รายงาน" page (summary + photos / videos from units) */
  reportsHref?: string;
  /** who is signed in, for the profile panel */
  loadMe?: MeLoader;
  /** saves the own photo / name / phone (profile panel); without it the panel is read-only */
  saveMe?: MeSaver;
  /** every case a unit has worked on, for the unit detail panel */
  loadUnitHistory?: UnitHistoryLoader;
  /** photos / videos / notes of a case, for "ดูรูปและข้อมูลเคส" (read-only) */
  loadChat?: ChatLoader;
}) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [cases, setCases] = useState<CommandCase[]>([]);
  const [dups, setDups] = useState<MergeSuggestionRow[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [err, setErr] = useState<string>("");
  const [fatal, setFatal] = useState<string>("");
  const [loadedAt, setLoadedAt] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());
  const [tab, setTab] = useState<Tab>("queue");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [jobChat, setJobChat] = useState<{ caseId: string; title: string } | null>(null);
  const [eta, setEta] = useState<{ caseId: string; teams: TeamEta[]; needs: string[] } | null>(null);
  const [etaErr, setEtaErr] = useState("");
  const [etaLoading, setEtaLoading] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState("");
  const [registering, setRegistering] = useState(false);
  const [placing, setPlacing] = useState(false);
  // a question before an action that changes a case (cancel a job, merge): our own dialog, not window.confirm
  const [ask, setAsk] = useState<{ title: string; body: string; confirmLabel: string; danger?: boolean; run: () => Promise<void> } | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  // profile panel: next tap on the map sets where the centre is
  const [placingCenter, setPlacingCenter] = useState(false);
  // the map opens on this centre's own province, whatever browser or place the กอ. signs in from
  const home = useMemo(() => centerHome(ov?.center), [ov?.center]);
  const [placed, setPlaced] = useState<{ lat: number; lng: number } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unitId, setUnitId] = useState<string | null>(null);
  /** a unit with a problem whose job the centre is about to give to another unit */
  const [reassign, setReassign] = useState<{ caseId: string; dispatchId: string; unitName: string } | null>(null);
  // "ส่งหน่วยเสริม": the case already has a unit; pick one more from the nearest list (that case's id)
  const [backupFor, setBackupFor] = useState<string | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const troubleSeen = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const etaReq = useRef(0);
  const showToast = useCallback((t: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }, []);

  const load = useCallback(async () => {
    try {
      const [role, o, c] = await Promise.all([source.myRole(), source.overview(), source.cases()]);
      // block only a known other role; if the row cannot be read (RLS), let the API decide on dispatch
      if (role && role !== "dispatcher") {
        setFatal("บัญชีนี้ไม่ใช่เจ้าหน้าที่ กอ.ปภ. หน้านี้ใช้ได้เฉพาะบัญชี dispatcher (หัวหน้าหน่วยใช้หน้า /unit)");
        return;
      }
      setOv(o);
      setCases(c);
      // duplicates are extra: if that call fails the rest of the screen still works
      source.duplicates().then(setDups, () => setDups([]));
      setErr("");
      setFatal("");
      setLoadedAt(Date.now());
    } catch (e) {
      const ce = e instanceof CommandError ? e : null;
      if (ce && (ce.code === "NOT_DISPATCHER" || ce.status === 403)) setFatal(ce.thai);
      else setErr(ce ? ce.thai : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, [source]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    // also while the tab is in the background (slower), so a new case still rings and shows a notification
    let last = 0;
    const t = setInterval(() => {
      const gap = document.hidden ? POLL_HIDDEN_MS : POLL_MS;
      if (Date.now() - last >= gap - 500) {
        last = Date.now();
        load();
      }
    }, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      clearInterval(tick);
    };
  }, [load]);

  const queue = useMemo(() => sortQueue(cases), [cases]);
  const sel = cases.find((c) => c.id === selId) ?? null;
  const units = useMemo(() => ov?.teams ?? [], [ov]);
  const unitSel = unitId ? units.find((u) => u.id === unitId) ?? null : null;
  const openCaseIds = useMemo(() => new Set(cases.map((c) => c.id)), [cases]);
  const waiting = queue.filter((c) => c.status === "pending").length;
  const sent = sel ? units.flatMap((u) => u.jobs.filter((j) => j.case_id === sel.id).map((j) => ({ u, j }))) : [];
  const re = reassign && sel && reassign.caseId === sel.id ? reassign : null;
  const bk = !re && sel && backupFor === sel.id;
  // units already on this case are not offered again as backup
  const sentTeamIds = new Set(sent.map(({ u }) => u.id));
  const troubles = useMemo(() => troubleJobs(units), [units]);
  const caseFilter = filter && filter !== "ready" ? CASE_FILTER[filter] : null;
  const shownCases = caseFilter ? queue.filter(caseFilter.match) : queue;
  const shownUnits = filter === "ready" ? units.filter((u) => u.status === "available") : units;

  const loadEta = useCallback(async (caseId: string) => {
    const my = ++etaReq.current; // a slower answer for a case picked earlier must not overwrite this one
    setEta(null);
    setEtaLoading(true);
    setEtaErr("");
    try {
      const r = await source.teamsEta(caseId);
      if (my === etaReq.current) setEta({ caseId, teams: r.teams ?? [], needs: r.needs ?? [] });
    } catch (e) {
      if (my === etaReq.current) setEtaErr(e instanceof CommandError ? e.thai : "หาหน่วยใกล้สุดไม่สำเร็จ");
    } finally {
      if (my === etaReq.current) setEtaLoading(false);
    }
  }, [source]);

  // sound needs a tap first on iPad / Safari: unlock on the first tap or key press.
  // The same tap asks once for system notifications (shown only while this tab is in the background).
  useEffect(() => {
    const unlock = () => {
      if (!audio.current) audio.current = unlockSound();
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
      } catch {
        /* old browser: sound + popup only */
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  // a new case for this centre: sound, vibration, a popup that stays until closed, the tab title, and a system
  // notification when the tab is in the background. The first load only remembers what is already there.
  const seenCases = useRef<Set<string> | null>(null);
  const [newCases, setNewCases] = useState<CommandCase[]>([]);
  useEffect(() => {
    if (!loadedAt) return;
    if (!seenCases.current) {
      seenCases.current = new Set(cases.map((c) => c.id));
      return;
    }
    const fresh = cases.filter((c) => !seenCases.current!.has(c.id) && c.status === "pending");
    for (const c of cases) seenCases.current.add(c.id);
    if (!fresh.length) return;
    const top = Math.max(...fresh.map((c) => c.urgency ?? 3));
    if (audio.current) beep(audio.current, top);
    vibrate(top);
    setNewCases((prev) => [...fresh, ...prev].slice(0, 5));
    try {
      if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
        const c = fresh[0];
        new Notification(fresh.length > 1 ? `เคสใหม่ ${fresh.length} เคส` : "เคสใหม่เข้ามา", {
          body: [c.summary, c.code].filter(Boolean).join(" · "),
          tag: "phaima-new-case",
        });
      }
    } catch {
      /* notifications blocked: the popup and sound are enough */
    }
  }, [cases, loadedAt]);
  useEffect(() => {
    const base = "ภัยมา-ช่วยมา · Dashboard";
    document.title = newCases.length ? `(${newCases.length}) เคสใหม่ · ${base}` : base;
  }, [newCases.length]);

  // a new problem: sound + vibration once (the red frame and the banner stay until the centre moves the job)
  const troubleCount = troubles.length;
  useEffect(() => {
    if (!ov) return;
    if (troubleCount > troubleSeen.current) {
      if (audio.current) beep(audio.current, 5);
      vibrate(5);
    }
    troubleSeen.current = troubleCount;
  }, [ov, troubleCount]);

  const selectCase = useCallback((id: string) => {
    // the join code is shown only once: never throw the registration panel away by a stray tap on the map
    if (registering) {
      showToast("ปิดหน้าลงทะเบียนหน่วยก่อน แล้วค่อยเลือกเคส");
      return;
    }
    setSelId(id);
    setPick(null);
    setChatOpen(false);
    setTab("queue");
    setRegistering(false);
    setProfileOpen(false);
    setUnitId(null);
    setPlacing(false);
    loadEta(id);
  }, [loadEta, registering, showToast]);

  // same rule as selectCase: the registration panel (it shows the join code once) is never replaced by a stray tap
  const openProfile = () => {
    if (registering) {
      showToast("ปิดหน้าลงทะเบียนหน่วยก่อน แล้วค่อยเปิดโปรไฟล์");
      return;
    }
    setSelId(null);
    setPick(null);
    setEta(null);
    setChatOpen(false);
    setUnitId(null);
    setProfileOpen(true);
  };

  const startReassign = (u: Unit, j: { dispatch_id: string; case_id: string }) => {
    if (registering) {
      showToast("ปิดหน้าลงทะเบียนหน่วยก่อน แล้วค่อยย้ายหน่วย");
      return;
    }
    selectCase(j.case_id);
    setReassign({ caseId: j.case_id, dispatchId: j.dispatch_id, unitName: u.name });
  };
  const focusOn = (points: [number, number][]) => {
    if (points.length) setFocus((p) => ({ seq: (p?.seq ?? 0) + 1, points }));
  };
  const casePts = (list: CommandCase[]) => list.filter((c) => c.lat !== null && c.lng !== null).map((c) => [c.lat!, c.lng!] as [number, number]);
  /** a unit's base, and where it is now when it is out on a job */
  const unitPts = (list: Unit[]) =>
    list.flatMap((u) => [
      ...(u.lat !== null && u.lng !== null ? [[u.lat, u.lng] as [number, number]] : []),
      ...u.jobs.filter((j) => j.position).map((j) => [j.position!.lat, j.position!.lng] as [number, number]),
    ]);
  const applyFilter = (f: Filter) => {
    if (registering) {
      showToast("ปิดหน้าลงทะเบียนหน่วยก่อน แล้วค่อยดูรายการ");
      return;
    }
    const next = filter === f ? null : f;
    setFilter(next);
    // show the list itself: close any open case / unit / profile
    setSelId(null);
    setPick(null);
    setEta(null);
    setChatOpen(false);
    setProfileOpen(false);
    setUnitId(null);
    if (next) setTab(next === "ready" ? "units" : "queue");
    // move the map to those pins (all open cases again when the filter is cleared)
    if (next === "ready") focusOn(unitPts(units.filter((u) => u.status === "available")));
    else focusOn(casePts(next ? queue.filter(CASE_FILTER[next].match) : queue));
  };
  const openUnit = (id: string) => {
    if (registering) {
      showToast("ปิดหน้าลงทะเบียนหน่วยก่อน แล้วค่อยดูหน่วย");
      return;
    }
    setSelId(null);
    setPick(null);
    setEta(null);
    setChatOpen(false);
    setProfileOpen(false);
    setUnitId(id);
    const u = units.find((x) => x.id === id);
    if (u) focusOn(unitPts([u]));
  };
  // search bar: open the case / unit like a tap in the list, then move the map there and open its card on the map
  const onSearchPick = (p: SearchPick) => {
    if (p.kind === "case") selectCase(p.id);
    if (p.kind === "unit") openUnit(p.id);
    if (p.points.length) setFocus((f) => ({ seq: (f?.seq ?? 0) + 1, points: p.points, open: p.open }));
  };

  async function send(teamId: string) {
    if (!sel) return;
    setSending(true);
    try {
      const name = eta?.teams.find((t) => t.team.id === teamId)?.team.name ?? "หน่วย";
      if (re) {
        await source.reassign(re.dispatchId, sel.id, teamId);
        showToast(`ย้ายงานให้ ${name} แล้ว · แจ้ง ${re.unitName} ให้กดจบงานแล้ว`);
        setReassign(null);
      } else if (bk) {
        const already = [...new Set(sent.map(({ u }) => u.name))].join(", ");
        await source.dispatch(sel.id, teamId, `ขอกำลังเสริม${already ? ` · ${already} อยู่ในเคสแล้ว` : ""}`);
        showToast(`ขอกำลังเสริมจาก ${name} แล้ว หน่วยมีเวลายืนยัน 3 นาที`);
        setBackupFor(null);
      } else {
        await source.dispatch(sel.id, teamId);
        showToast(`มอบงานให้ ${name} แล้ว หน่วยมีเวลายืนยัน 3 นาที`);
      }
      setPick(null);
      setSelId(null);
      setEta(null);
      await load();
      // the first reload can still return the old counts (seen on production); read again shortly after
      setTimeout(load, 2000);
    } catch (e) {
      showToast(e instanceof CommandError ? e.thai : "มอบงานไม่สำเร็จ");
      if (e instanceof CommandError && e.code === "ALREADY_DISPATCHED") await load();
    } finally {
      setSending(false);
    }
  }

  // asks in our own dialog: window.confirm is silently answered "no" in some in-app browsers (LINE, embedded views)
  function cancel(dispatchId: string, unitName: string) {
    setAsk({
      title: `ยกเลิกงานของ ${unitName}?`,
      body: "เคสจะกลับไปรอหน่วย แล้วเลือกหน่วยอื่นส่งไปได้ทันที หน่วยนี้จะได้รับแจ้งว่ายกเลิกแล้ว",
      confirmLabel: "ยกเลิกงาน",
      danger: true,
      run: () => doCancel(dispatchId, unitName),
    });
  }
  async function doCancel(dispatchId: string, unitName: string) {
    try {
      await source.cancel(dispatchId, "ศูนย์ยกเลิก");
      showToast(`ยกเลิกงานของ ${unitName} แล้ว เลือกหน่วยอื่นส่งไปได้เลย`);
      await load();
      if (selId) loadEta(selId); // the case is waiting again: show the nearest units to send instead
    } catch (e) {
      showToast(e instanceof CommandError ? e.thai : "ยกเลิกไม่สำเร็จ");
    }
  }

  // spec: the system suggests, a person decides. A wrong merge hides a real victim, so merging asks again first.
  async function decide(d: MergeSuggestionRow, merge: boolean) {
    const a = d.case_a?.summary ?? "เคสเดิม";
    const b = d.case_b?.summary ?? "เคสใหม่";
    if (merge) {
      setAsk({
        title: `รวม "${b}" เข้ากับ "${a}"?`,
        body: "เคสใหม่จะหายจากคิว (ยกเลิกการรวมได้ภายหลัง) ตรวจให้แน่ใจว่าเป็นคนกลุ่มเดียวกัน",
        confirmLabel: "รวมเป็นเคสเดียว",
        danger: true,
        run: () => doDecide(d, true),
      });
      return;
    }
    await doDecide(d, false);
  }
  async function doDecide(d: MergeSuggestionRow, merge: boolean) {
    setDeciding(d.id);
    try {
      await (merge ? source.confirmMerge(d.id) : source.rejectMerge(d.id));
      showToast(merge ? "รวมเป็นเคสเดียวแล้ว" : "บันทึกแล้วว่าไม่ใช่เคสเดียวกัน");
      setDups((x) => x.filter((r) => r.id !== d.id));
      await load();
    } catch (e) {
      showToast(e instanceof CommandError ? e.thai : "บันทึกไม่สำเร็จ");
      await load();
    } finally {
      setDeciding(null);
    }
  }

  if (fatal) {
    return (
      <main className="cc cc-fatal">
        <h1>ศูนย์สั่งการ กอ.ปภ.</h1>
        <p className="cc-err" role="alert">{fatal}</p>
        <p>บัญชี dispatcher สร้างโดยอั้ม (<code>npm run make-dispatcher</code> ใน backend)</p>
        {onLogout && <div className="cc-top-actions"><LogoutButton onLogout={onLogout} /></div>}
      </main>
    );
  }

  const overdue = ov?.overdue_offers ?? [];
  const problems = ov?.problems ?? 0;

  return (
    <main className="cc">
      <header className="cc-top">
        <div>
          <h1>ศูนย์สั่งการ กอ.ปภ.</h1>
          <p className="cc-sub">{ov?.center ? [ov.center.name, ov.center.area_name ? `พื้นที่ ${ov.center.area_name}` : null].filter(Boolean).join(" · ") : "กำลังโหลด…"}</p>
        </div>
        <ul className="cc-stats" aria-label="สรุปเคส แตะเพื่อดูรายการ">
          {([
            ["waiting", waiting, "รอหน่วย", waiting > 0],
            ["dispatched", ov?.cases.dispatched ?? 0, "รอยืนยัน", false],
            ["helping", (ov?.cases.accepted ?? 0) + (ov?.cases.on_scene ?? 0) + (ov?.cases.transporting ?? 0) + (ov?.cases.in_progress ?? 0), "กำลังช่วย", false],
            ["problem", problems, "ขัดข้อง", problems > 0],
            ["ready", `${units.filter((u) => u.status === "available").length}/${units.length}`, "หน่วยพร้อม", false],
          ] as const).map(([key, n, th, hot]) => (
            <li key={key}>
              <button type="button" className={`cc-stat${hot ? " hot" : ""}${filter === key ? " on" : ""}${key === "problem" && troubles.length > 0 ? " alarm" : ""}`} aria-pressed={filter === key} onClick={() => applyFilter(key)}>
                <b>{n}</b> {th}
                {key === "problem" && troubles.length > 0 && (
                  <span className="cc-badge" role="img" aria-label={`${troubles.length} งานรอย้ายหน่วย`}>!</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="cc-top-actions">
          {reportsHref && (
            <Link href={reportsHref} className="cc-btn" aria-label="รายงาน"><FileBarChart size={18} aria-hidden /><span className="cc-hide-sm">รายงาน</span></Link>
          )}
          <button type="button" className="cc-btn" onClick={load} aria-label="รีเฟรช"><RefreshCw size={18} /><span className="cc-hide-sm">รีเฟรช</span></button>
          <button type="button" className="cc-btn primary" onClick={() => { setRegistering(true); setSelId(null); setPick(null); setProfileOpen(false); setUnitId(null); }}><Plus size={18} /> ลงทะเบียนหน่วย</button>
          <button type="button" className={`cc-btn${profileOpen ? " on" : ""}`} onClick={openProfile} aria-label="โปรไฟล์" aria-pressed={profileOpen}><UserRound size={18} aria-hidden /><span className="cc-hide-sm">โปรไฟล์</span></button>
        </div>
      </header>

      {err && <p className="cc-err cc-banner" role="alert">{err} · ข้อมูลล่าสุด {loadedAt ? new Date(loadedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) : "-"}</p>}
      {troubles.length > 0 && (
        <div className="cc-alarm-bar cc-banner" role="alert">
          <AlertTriangle size={24} aria-hidden />
          <ul>
            {troubles.map(({ u, j }) => (
              <li key={j.dispatch_id}>
                <span><b>{u.name} ขัดข้อง</b>{j.status_note ? `: ${j.status_note}` : ""} · {j.case_code ?? "เคส"}</span>
                <button type="button" className="cc-btn primary" onClick={() => startReassign(u, j)}><ArrowRightLeft size={18} aria-hidden /> ย้ายหน่วยอื่นมาทำแทน</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {overdue.length > 0 && (
        <div className="cc-warn cc-banner" role="alert">
          <AlertTriangle size={18} />
          <span>หน่วยยังไม่ตอบเกิน 3 นาที: {overdue.map((o) => o.team).join(", ")} · โทรตามหรือยกเลิกแล้วมอบหน่วยอื่น</span>
          <span className="cc-banner-acts">
            {overdue.map((o) => (
              <span key={o.dispatch_id}>
                <button type="button" className="cc-link" onClick={() => selectCase(o.case_id)}>ดูเคส</button>
                <button type="button" className="cc-btn danger" onClick={() => cancel(o.dispatch_id, o.team)}>ยกเลิก {o.team}</button>
              </span>
            ))}
          </span>
        </div>
      )}

      <div className="cc-body has-search">
        <CommandSearch cases={cases} units={units} onPick={onSearchPick} />
        <CommandMap
          home={home}
          cases={cases}
          units={units}
          selectedCaseId={selId}
          pickedUnitId={pick}
          onSelectCase={selectCase}
          placing={placing || placingCenter}
          placingHint={placingCenter ? "แตะแผนที่ตรงที่ตั้งศูนย์ กอ.ปภ." : undefined}
          onPlace={(lat, lng) => {
            if (placingCenter) {
              setPlacingCenter(false);
              source.setCenterLocation?.(lat, lng).then(
                () => { showToast("บันทึกที่ตั้งศูนย์แล้ว"); load(); },
                () => showToast("บันทึกที่ตั้งศูนย์ไม่สำเร็จ ลองอีกครั้ง"),
              );
              return;
            }
            setPlaced({ lat, lng });
            setPlacing(false);
          }}
          placed={registering ? placed : null}
          centerPlace={ov?.center?.lat != null && ov?.center?.lng != null ? { lat: ov.center.lat, lng: ov.center.lng, name: ov.center.name } : null}
          now={Math.floor(now / 30_000) * 30_000}
          focus={focus}
          onSelectUnit={openUnit}
          selectedUnitId={unitId}
        />

        <aside className="cc-side">
          {registering ? (
            <RegisterUnit
              source={source}
              placed={placed}
              placing={placing}
              onPlaceToggle={() => setPlacing((p) => !p)}
              onPlaceSet={(lat, lng) => { setPlaced({ lat, lng }); setPlacing(false); }}
              onDone={() => { setPlaced(null); load(); }}
              onClose={() => { setRegistering(false); setPlacing(false); setPlaced(null); }}
            />
          ) : profileOpen ? (
            <ProfilePanel
              loadMe={loadMe}
              saveMe={saveMe}
              centerName={ov?.center?.name ?? null}
              centerPlace={ov?.center?.lat != null && ov?.center?.lng != null ? { lat: ov.center.lat, lng: ov.center.lng } : null}
              placingCenter={placingCenter}
              onPinCenter={source.setCenterLocation ? () => setPlacingCenter((p) => !p) : undefined}
              onLogout={onLogout}
              onClose={() => { setProfileOpen(false); setPlacingCenter(false); }}
            />
          ) : unitSel ? (
            <UnitDetail
              unit={unitSel}
              loadHistory={loadUnitHistory}
              openCaseIds={openCaseIds}
              cases={cases}
              onOpenCase={selectCase}
              onBack={() => setUnitId(null)}
            />
          ) : sel ? (
            <section className="cc-panel" aria-labelledby="case-h">
              <header className="cc-panel-h">
                <button type="button" className="cc-icon" onClick={() => { setSelId(null); setPick(null); setEta(null); setChatOpen(false); setReassign(null); setBackupFor(null); }} aria-label="กลับไปรายการเคส"><ChevronLeft size={20} /></button>
                <h2 id="case-h">{sel.code ?? "เคส"}</h2>
              </header>
              <div className="cc-case">
                <p className="cc-tags">
                  <span className={`cc-tag ${urgencyInfo(sel.urgency).cls}`}>{urgencyInfo(sel.urgency).word}</span>
                  <span className="cc-tag">{HAZARD_LABEL[sel.hazard_type as HazardType] ?? sel.hazard_type}</span>
                  <span className="cc-tag">{CASE_STATUS_TH[sel.status] ?? sel.status}</span>
                  {(sel.vulnerable ?? []).map((v) => <span key={v} className="cc-tag hot">{VULNERABLE_LABEL[v] ?? v}</span>)}
                  {sel.out_of_area && <span className="cc-tag oa">{OUT_OF_AREA_TH}</span>}
                </p>
                <p className="cc-sum">{caseTitle(sel, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v)}</p>
                <p className="cc-meta">
                  {sel.people_count ? `${sel.people_count} คน · ` : ""}{sel.address ?? "ไม่มีที่อยู่"} · แจ้ง {ago(sel.created_at, now)}
                </p>
                {sel.declined_at && sel.status === "pending" && <p className="cc-err">ถูกปฏิเสธ{sel.declined_reason ? `: ${sel.declined_reason}` : ""} · มอบหน่วยอื่น</p>}
              </div>

              {loadChat && (
                <button type="button" className={`cc-btn big ci-toggle${chatOpen ? " on" : ""}`} aria-expanded={chatOpen} aria-controls={`ci-${sel.id}`} onClick={() => setChatOpen((o) => !o)}>
                  <Images size={18} aria-hidden /> {chatOpen ? "ซ่อนรูปและข้อมูลเคส" : "ดูรูปและข้อมูลเคส"}
                  <ChevronDown size={18} aria-hidden className="ci-chev" />
                </button>
              )}
              {chatOpen && loadChat && <CaseInfo key={sel.id} c={sel} loadChat={loadChat} />}

              {sent.length > 0 && (
                <>
                  <h3 className="cc-h3">หน่วยที่ส่งไป</h3>
                  <ul className="cc-sent" aria-label="หน่วยที่ส่งไปเคสนี้">
                    {sent.map(({ u, j }) => {
                      const moved = movedTo(units, j);
                      const left = j.status === "offered" ? secondsLeft(j.respond_by, now) : null;
                      const bad = j.status === "problem" || (left !== null && left < 0);
                      const info = [j.label, left !== null ? countdownText(left) : null, j.position ? `GPS ${isStale(j.position, now) ? "ค้าง" : "สด"}` : null, j.status === "problem" ? j.status_note : null].filter(Boolean).join(" · ");
                      return (
                        <li key={j.dispatch_id}>
                          <button type="button" className={`cc-sent-row${bad ? " bad" : ""}`} onClick={() => openUnit(u.id)} aria-label={`ดูหน่วย ${u.name}`}>
                            <span className="cc-sent-h">
                              <b>{u.name}</b>
                              <span className={`cc-job-st s-${j.status}`}>{JOB_STATUS_TH[j.status] ?? j.status}</span>
                            </span>
                            <small>{info || "ยังไม่ระบุคน/อุปกรณ์ที่ส่ง"}</small>
                          </button>
                          {(j.status === "offered" || j.status === "accepted" || j.status === "en_route") && (
                            <button
                              type="button"
                              className={`cc-btn big cc-move${bad ? " danger" : ""}`}
                              onClick={() => cancel(j.dispatch_id, u.name)}
                            >
                              <X size={18} aria-hidden /> {j.status === "offered" ? "ยกเลิก แล้วส่งหน่วยอื่น" : "ยกเลิกงานของหน่วยนี้"}
                            </button>
                          )}
                          {j.status === "problem" && (
                            moved ? (
                              <p className="cc-note cc-moved"><ArrowRightLeft size={16} aria-hidden /> ย้ายให้ {moved.name ?? "หน่วยอื่น"} แล้ว · รอ {u.name} กดจบงาน</p>
                            ) : re?.dispatchId === j.dispatch_id ? (
                              <p className="cc-note cc-moved">เลือกหน่วยที่จะมาทำแทนจากรายการด้านล่าง</p>
                            ) : (
                              <button type="button" className="cc-btn primary big cc-move" onClick={() => setReassign({ caseId: sel.id, dispatchId: j.dispatch_id, unitName: u.name })}>
                                <ArrowRightLeft size={18} aria-hidden /> ย้ายหน่วยอื่นมาทำแทน
                              </button>
                            )
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {sel.status !== "pending" && !re && !bk ? (
                <>
                  {sent.length === 0 && <p className="cc-note">เคสนี้ส่งหน่วยไปแล้ว แต่ยังไม่พบในรายชื่อหน่วย กดรีเฟรช</p>}
                  {sent.length > 0 && (
                    <button type="button" className="cc-btn big cc-move" onClick={() => { setBackupFor(sel.id); setPick(null); loadEta(sel.id); }}>
                      <Users size={18} aria-hidden /> ส่งหน่วยเสริม (ขอกำลังเสริม)
                    </button>
                  )}
                </>
              ) : (
                <>
                  {bk && (
                    <button type="button" className="cc-link" onClick={() => { setBackupFor(null); setPick(null); }}>ยกเลิก ไม่ส่งหน่วยเสริม</button>
                  )}
                  <h3 className="cc-h3">{re ? `เลือกหน่วยมาทำแทน ${re.unitName}` : bk ? "เลือกหน่วยกำลังเสริม" : "หน่วยใกล้สุด"} {eta?.caseId === sel.id && eta.needs.length ? <small>ภัยนี้ต้องใช้: {eta.needs.map(equipTh).join(", ")}</small> : null}</h3>
                  {etaLoading && <p className="cc-note">กำลังคำนวณระยะทางตามถนน…</p>}
                  {etaErr && <p className="cc-err">{etaErr}</p>}
                  {eta?.caseId === sel.id && !etaLoading && eta.teams.length === 0 && <p className="cc-note">ไม่มีหน่วยที่มีพิกัดฐาน ลงทะเบียนหน่วยและปักหมุดฐานก่อน</p>}
                  <ol className="cc-eta">
                    {eta?.caseId === sel.id && eta.teams.filter((t) => !bk || !sentTeamIds.has(t.team.id)).map((t) => {
                      const off = t.team.status === "offline";
                      const grey = off || t.no_people_left;
                      const picked = pick === t.team.id;
                      return (
                        <li key={t.team.id} className={`${grey ? "grey" : ""}${picked ? " picked" : ""}`}>
                          <button type="button" className="cc-eta-row" onClick={() => setPick(picked ? null : t.team.id)} aria-expanded={picked}>
                            <span className="cc-eta-name">{t.team.name}</span>
                            <span className="cc-eta-km">{etaText(t)}</span>
                            <span className="cc-eta-cap">{UNIT_STATUS_TH[t.team.status] ?? ""}{t.capacity?.label ? ` · ${t.capacity.label}` : ""}</span>
                            {t.missing.length > 0 && <span className="cc-eta-miss"><AlertTriangle size={14} /> ไม่มี{t.missing.map(equipTh).join(", ")}</span>}
                          </button>
                          {picked && (
                            <div className="cc-confirm">
                              {off ? (
                                <p className="cc-err">หน่วยออฟไลน์ มอบงานไม่ได้</p>
                              ) : (
                                <button type="button" className="cc-btn primary big" disabled={sending} onClick={() => send(t.team.id)}>
                                  <Send size={18} /> {sending ? "กำลังมอบ…" : re ? `ให้ ${t.team.name} ทำแทน` : bk ? `ขอกำลังเสริมจาก ${t.team.name}` : `มอบงานให้ ${t.team.name}`}
                                </button>
                              )}
                              {t.no_people_left && !off && <p className="cc-note">หน่วยนี้คนออกงานหมดแล้ว มอบได้แต่หน่วยอาจปฏิเสธ</p>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  <p className="cc-note small">ระยะทางตามถนนไม่รู้ว่าถนนเส้นไหนน้ำท่วม ถามหน่วยก่อนถ้าไม่แน่ใจ</p>
                </>
              )}
            </section>
          ) : (
            <section className="cc-panel">
              <div className="cc-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "queue"} onClick={() => { setTab("queue"); if (filter === "ready") setFilter(null); }}>เคส <b>{queue.length}</b></button>
                <button type="button" role="tab" aria-selected={tab === "units"} onClick={() => { setTab("units"); if (caseFilter) setFilter(null); }}>หน่วย <b>{units.length}</b></button>
                <button type="button" role="tab" aria-selected={tab === "dups"} onClick={() => { setTab("dups"); setFilter(null); }}>อาจซ้ำ <b>{dups.length}</b></button>
              </div>

              {tab === "dups" ? (
                <ul className="cc-list" aria-label="เคสที่ระบบคิดว่าอาจเป็นเหตุเดียวกัน">
                  {dups.length === 0 && <li className="cc-note">ไม่มีเคสที่อาจซ้ำ</li>}
                  {dups.map((d) => (
                    <li key={d.id} className="cc-dup">
                      <p className="cc-meta">
                        ห่างกัน {d.distance_m !== null ? (d.distance_m < 1000 ? `${Math.round(d.distance_m)} ม.` : `${(d.distance_m / 1000).toFixed(1)} กม.`) : "-"} · แจ้งห่างกัน {Math.round(d.time_diff_min)} นาที
                      </p>
                      {([["เคสเดิม", d.case_a, d.case_a_id], ["เคสใหม่", d.case_b, d.case_b_id]] as const).map(([label, c, id]) => {
                        const inQueue = cases.some((x) => x.id === id);
                        return (
                          <button key={id} type="button" className="cc-item" disabled={!inQueue} onClick={() => selectCase(id)}>
                            <span className="cc-tag">{label}</span>
                            <span className="cc-item-main">
                              <b>{c?.summary ?? "ไม่มีสรุป"}</b>
                              <small>{c?.people_count ? `${c.people_count} คน · ` : ""}{c?.address ?? (c?.lat != null ? `${c.lat.toFixed(4)}, ${c.lng?.toFixed(4)}` : "")}{c?.created_at ? ` · ${ago(c.created_at, now)}` : ""}{inQueue ? " · แตะเพื่อดู/มอบหน่วย" : " · ปิดหรือรวมไปแล้ว"}</small>
                            </span>
                          </button>
                        );
                      })}
                      <div className="cc-dup-act">
                        <button type="button" className="cc-btn" disabled={deciding === d.id} onClick={() => decide(d, false)}>ไม่ใช่เคสเดียวกัน</button>
                        <button type="button" className="cc-btn primary" disabled={deciding === d.id} onClick={() => decide(d, true)}>
                          {deciding === d.id ? "กำลังบันทึก…" : "รวมเป็นเคสเดียว"}
                        </button>
                      </div>
                    </li>
                  ))}
                  {dups.length > 0 && <li className="cc-note small">ระบบเสนอเท่านั้น คนเป็นคนตัดสิน · รวมผิดอันตรายกว่าไม่รวม ถ้าไม่แน่ใจให้แตะเปิดดูทั้งสองเคสก่อน · เคสใหม่ที่มีหน่วยรับแล้วรวมไม่ได้</li>}
                </ul>
              ) : tab === "queue" ? (
                <>
                {caseFilter && (
                  <div className="cc-filter" role="status">
                    <span>แสดงเฉพาะ <b>{caseFilter.th}</b> · {shownCases.length} เคส</span>
                    <button type="button" className="cc-btn" onClick={() => { setFilter(null); focusOn(filter === "ready" ? unitPts(units) : casePts(queue)); }}><X size={16} aria-hidden /> ดูทั้งหมด</button>
                  </div>
                )}
                <ul className="cc-list" aria-label={caseFilter ? `เคสที่${caseFilter.th}` : "คิวเคส เรียงตามรอหน่วยก่อน แล้วความด่วน"}>
                  {shownCases.length === 0 && <li className="cc-note">{caseFilter ? `ไม่มีเคสที่${caseFilter.th}` : "ยังไม่มีเคสที่เปิดอยู่"}</li>}
                  {shownCases.map((c) => {
                    const u = urgencyInfo(c.urgency);
                    return (
                      <li key={c.id}>
                        <button type="button" className={`cc-item${c.status === "pending" ? " wait" : ""}`} onClick={() => selectCase(c.id)}>
                          <span className={`cc-tag ${u.cls}`}>{u.word}</span>
                          <span className="cc-item-main">
                            <b>{caseTitle(c, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v)}</b>
                            <small>{c.code ? `${c.code} · ` : ""}{CASE_STATUS_TH[c.status] ?? c.status} · {ago(c.created_at, now)}</small>
                          </span>
                          {c.declined_at && c.status === "pending" && <span className="cc-tag hot">ถูกปฏิเสธ</span>}
                          {c.out_of_area && <span className="cc-tag oa" title={OUT_OF_AREA_TH}>นอกพื้นที่</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                </>
              ) : (
                <>
                {filter === "ready" && (
                  <div className="cc-filter" role="status">
                    <span>แสดงเฉพาะ <b>หน่วยพร้อม</b> · {shownUnits.length} หน่วย</span>
                    <button type="button" className="cc-btn" onClick={() => { setFilter(null); focusOn(filter === "ready" ? unitPts(units) : casePts(queue)); }}><X size={16} aria-hidden /> ดูทั้งหมด</button>
                  </div>
                )}
                <ul className="cc-list" aria-label={filter === "ready" ? "หน่วยที่พร้อม" : "หน่วยทั้งหมด"}>
                  {units.length === 0 && <li className="cc-note">ยังไม่มีหน่วย กด “ลงทะเบียนหน่วย”</li>}
                  {units.length > 0 && shownUnits.length === 0 && <li className="cc-note">ไม่มีหน่วยที่พร้อมตอนนี้</li>}
                  {shownUnits.map((u) => (
                    <li key={u.id} className="cc-unit">
                      <button type="button" className="cc-unit-open" onClick={() => openUnit(u.id)} aria-label={`ดูรายละเอียด ${u.name}`}>
                        <span className="cc-unit-h">
                          <b>{u.name}</b>
                          <span className={`cc-st s-${u.status}`}>{UNIT_STATUS_TH[u.status] ?? u.status}</span>
                        </span>
                        <small>
                          {u.org_name ? `${u.org_name} · ` : ""}
                          <Users size={13} aria-hidden /> {u.capacity?.label ?? "ยังไม่ระบุคน/อุปกรณ์"}
                          {u.lat === null ? " · ยังไม่ปักฐาน" : ""}
                        </small>
                      </button>
                      {u.jobs.map((j) => {
                        const moved = movedTo(units, j);
                        const left = j.status === "offered" ? secondsLeft(j.respond_by, now) : null;
                        return (
                          <div key={j.dispatch_id} className={`cc-job${j.status === "problem" || (left !== null && left < 0) ? " bad" : ""}`}>
                            <span>{j.case_code ?? "เคส"} · {JOB_STATUS_TH[j.status] ?? j.status}{j.label ? ` · ${j.label}` : ""}</span>
                            {left !== null && <span className="cc-count"><Clock size={13} aria-hidden /> {countdownText(left)}</span>}
                            {j.status === "problem" && j.status_note && <span>{j.status_note}</span>}
                            {moved && <span>ย้ายให้ {moved.name ?? "หน่วยอื่น"} แล้ว</span>}
                            <button type="button" className="cc-link" onClick={() => setJobChat({ caseId: j.case_id, title: `${j.case_code ?? "เคส"} · ${u.name}` })}>
                              <MessageSquare size={13} aria-hidden /> แชท
                            </button>
                            {(j.status === "offered" || j.status === "requested") && (
                              <button type="button" className="cc-link" onClick={() => cancel(j.dispatch_id, u.name)}>ยกเลิก</button>
                            )}
                          </div>
                        );
                      })}
                    </li>
                  ))}
                </ul>
                </>
              )}
            </section>
          )}
        </aside>
      </div>

      {jobChat && <CaseChatSheet caseId={jobChat.caseId} title={jobChat.title} onClose={() => setJobChat(null)} />}

      {newCases.length > 0 && (
        <div className="cc-newcase" role="alert">
          <div className="cc-newcase-head">
            <strong>{newCases.length > 1 ? `เคสใหม่ ${newCases.length} เคส` : "เคสใหม่เข้ามา"}</strong>
            <button type="button" className="cc-icon" onClick={() => setNewCases([])} aria-label="ปิดการแจ้งเตือนเคสใหม่"><X size={20} /></button>
          </div>
          <ul>
            {newCases.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setNewCases((l) => l.filter((x) => x.id !== c.id));
                    selectCase(c.id);
                  }}
                >
                  <span className={`cc-newcase-u u${Math.min(5, Math.max(1, c.urgency ?? 3))}`}>{urgencyInfo(c.urgency ?? 3).word}</span>
                  <span className="cc-newcase-t">{c.summary ?? "เคสใหม่"}</span>
                  <span className="cc-newcase-c">{c.code ?? ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {ask && (
        <ConfirmDialog
          title={ask.title}
          body={ask.body}
          confirmLabel={ask.confirmLabel}
          cancelLabel="ไม่ใช่"
          danger={ask.danger}
          busy={askBusy}
          onCancel={() => setAsk(null)}
          onConfirm={() => {
            setAskBusy(true);
            void ask.run().finally(() => {
              setAskBusy(false);
              setAsk(null);
            });
          }}
        />
      )}
      {toast && <div className="cc-toast" role="status">{toast}</div>}
    </main>
  );
}
