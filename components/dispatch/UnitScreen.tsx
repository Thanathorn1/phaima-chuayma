"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronLeft, Clock3, RefreshCw, X, XCircle } from "lucide-react";
import { CaseInfo } from "@/components/command/CaseInfo";
import { LogoutButton } from "@/components/command/LogoutButton";
import { chatApi } from "@/lib/case-chat";
import type { ChatItem } from "@/lib/chat-core";
import type { CommandCase } from "@/lib/command";
import { HAZARD_LABEL, urgencyInfo } from "@/lib/labels";
import { useLogout } from "@/lib/logout";
import { fmtCountdown, isOpenJob, isTaken, isWaiting, itemTh, jobLabel, msLeft, peopleLeft, STATUS_TH, type Dispatch } from "@/lib/dispatch";
import { setUnitMock, unitApi, type AcceptResult } from "@/lib/dispatch-api";
import { fmtKm, haversineKm } from "@/lib/geo";
import { useGpsSender } from "@/lib/gps-sender";
import type { HazardType, Member } from "@/lib/types";
import { useNow } from "@/lib/use-dashboard";
import { useUnitJobs } from "@/lib/use-unit-jobs";
import { AcceptSheet } from "./AcceptSheet";
import { BaseCard } from "./BaseCard";
import { CrewSheet } from "./CrewSheet";
import { DeclineSheet } from "./DeclineSheet";
import { JobCard } from "./JobCard";
import { OfferCard } from "./OfferCard";
import "@/components/command/command.css";
import "./dispatch.css";
import { useBeep } from "./useBeep";
import type { UnitMapOthers } from "./UnitMap";
import { createClient } from "@/utils/supabase/client";

const UnitMap = dynamic(() => import("./UnitMap"), { ssr: false, loading: () => <div className="cc-map cc-map-loading">กำลังโหลดแผนที่…</div> });

/**
 * /unit — the unit leader's screen, laid out like the กอ.ปภ. screen but for our unit only (Film 21 Nov):
 * map left (our base, the cases the centre gave us, the road from base to case), panel right (jobs; open one to accept
 * with people + equipment, decline, status, chat, mission link). What we send is taken off what the centre sees as left.
 * Stacked on a phone. Data: Aum's API only (backend/FRONTEND_GUIDE.md 8c).
 */
export interface UnitPreview {
  me: Member;
  loadChat: (caseId: string) => Promise<ChatItem[]>;
  onLogout: () => void;
  backHref: string;
}

export function UnitScreen({ preview }: { preview?: UnitPreview } = {}) {
  // the real /unit after a visit to /preview/unit in the same tab: drop the mock before the first load
  useState(() => {
    if (!preview) setUnitMock(null);
    return 0;
  });
  const data = useUnitJobs(preview?.me);
  const { me, team, jobs, clock, refresh } = data;
  const leader = me?.role === "leader";
  const offers = jobs.filter((j) => isWaiting(j.status));
  const active = jobs.filter((j) => isOpenJob(j.status));
  const left = peopleLeft(team?.people_total, jobs);
  const realLogout = useLogout();
  const logout = preview ? async () => preview.onLogout() : realLogout;

  const [selId, setSelId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ kind: "accept" | "decline"; id: string } | null>(null);
  const [crewFor, setCrewFor] = useState<string | null>(null);
  const [missions, setMissions] = useState<Record<string, string | null>>({});
  const [ended, setEnded] = useState<{ code: string; closed: boolean } | null>(null);
  const [gpsChoice, setGpsChoice] = useState<string | null>(null);
  const [kick, setKick] = useState(0);
  const [placing, setPlacing] = useState(false);
  // the centre and the other units of our centre for the map (bases only); refreshed every minute, not on the preview
  const [others, setOthers] = useState<UnitMapOthers | null>(null);
  useEffect(() => {
    if (preview) return;
    let alive = true;
    const get = () =>
      createClient()
        .rpc("my_unit_map")
        .then(({ data, error }) => {
          if (alive && !error && data) setOthers(data as UnitMapOthers);
        });
    void get();
    const t = setInterval(() => void get(), 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [preview]);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((t: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }, []);

  // the job this phone shares its location for: the one picked, else the most recently changed open job
  const gpsJob = active.find((j) => j.id === gpsChoice) ?? active[0] ?? null;
  // the preview never asks for the visitor's location
  const gps = useGpsSender(gpsJob?.id ?? null, !!gpsJob && !preview, kick, refresh);

  // a job that left our list (ended, cancelled by the centre) closes its panel; a stale selId never blocks auto-open
  const sel = jobs.find((j) => j.id === selId) ?? null;
  function selectJob(id: string | null) {
    setSelId(id);
    setPlacing(false); // "tap the map to set the base" ends when a job opens (its cancel button is no longer on screen)
  }

  // a new job from the centre: beep once per new offer, and open it unless the leader already has a job open.
  // Only newOfferAt triggers this; the newest offer and the open job are read through a ref, so accepting or
  // declining (which changes the top offer) never beeps again.
  const beep = useBeep();
  const latest = useRef({ newest: null as string | null, open: false });
  useEffect(() => {
    latest.current = { newest: offers[0]?.id ?? null, open: !!sel };
  });
  useEffect(() => {
    if (!data.newOfferAt) return;
    beep();
    const { newest, open } = latest.current;
    if (newest && !open) {
      setSelId(newest);
      setPlacing(false);
    }
  }, [data.newOfferAt, beep]);

  // the centre cancelled one of our jobs: ring once and keep a banner until the leader closes it
  // (an open job panel closes by itself: the job is no longer in the list)
  const cancelledCount = data.cancelled.length;
  const seenCancel = useRef(0);
  useEffect(() => {
    if (cancelledCount > seenCancel.current) beep();
    seenCancel.current = cancelledCount;
  }, [cancelledCount, beep]);

  // on a phone the panel is under the map: bring an opened job (list tap, new offer) into view. Not for a pin tap on
  // the map: that opens the pin's detail card right there, and scrolling away would hide it.
  const asideRef = useRef<HTMLElement>(null);
  const fromMap = useRef(false);
  useEffect(() => {
    const pin = fromMap.current;
    fromMap.current = false;
    if (pin) return;
    if (sel && window.matchMedia("(max-width: 899px)").matches) asideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    // only when another job opens, not on every refresh of the same one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id]);
  // a sheet for a job that is no longer waiting (accepted elsewhere, cancelled by the centre) closes itself
  const sheetJob = sheet ? jobs.find((j) => j.id === sheet.id) : undefined;
  const openSheet = sheet && sheetJob && isWaiting(sheetJob.status) ? sheet.kind : null;

  // same object until the base moves, so the map does not rebuild on every GPS send or poll
  const baseLat = team?.lat ?? null;
  const baseLng = team?.lng ?? null;
  const base = useMemo(() => (baseLat != null && baseLng != null ? { lat: baseLat, lng: baseLng } : null), [baseLat, baseLng]);
  // offers first (useUnitJobs sorts them to the top), then the jobs we are on; same array until the data changes
  const mapJobs = useMemo(() => jobs.filter((j) => isWaiting(j.status) || isOpenJob(j.status)), [jobs]);
  // the card on our base pin: the same "what is left" as the header
  const unitInfo = {
    peopleTotal: team?.people_total ?? null,
    capacity:
      [
        team?.people_total != null && left != null ? `เหลือ ${left}/${team.people_total} คน` : "",
        ...(team?.equipment ?? []).filter((e) => e.total > 0).map((e) => `${itemTh(e.item)} ${Math.max(0, e.left)}/${e.total}`),
      ]
        .filter(Boolean)
        .join(" · ") || null,
  };

  async function onPlace(lat: number, lng: number) {
    setPlacing(false);
    try {
      await unitApi.setBase(lat, lng);
      showToast(`ตั้งฐานแล้ว ${lat.toFixed(5)}, ${lng.toFixed(5)} · กอ.ปภ. เห็นหน่วยนี้ในรายชื่อใกล้สุดแล้ว`);
      void refresh();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      showToast(code === "NOT_LEADER" ? "เฉพาะหัวหน้าหน่วยตั้งฐานได้" : "บันทึกฐานไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  if (data.loading) return <main className="cc cc-fatal"><p className="cc-note">กำลังโหลดงาน…</p></main>;
  if (data.noMember)
    return (
      <main className="cc cc-fatal">
        <h1>งานของหน่วย</h1>
        <p className="cc-err" role="alert">บัญชีนี้ยังไม่ได้ผูกกับหน่วยกู้ภัย ติดต่อ กอ.ปภ หรือหัวหน้าหน่วย</p>
        <div className="cc-top-actions"><LogoutButton onLogout={logout} body="ต้องเข้าสู่ระบบใหม่ด้วยเบอร์โทรถึงจะรับงานต่อได้" /></div>
      </main>
    );

  const equipLeft = (team?.equipment ?? []).filter((e) => e.total > 0);
  // what the reporter sent (address, photos, videos, notes): the same block the กอ.ปภ. sees (Noon's CaseInfo)
  const caseInfo = sel?.case ? (
    <details className="ci-wrap" open>
      <summary>ข้อมูลเคส · รูปจากผู้แจ้ง</summary>
      <CaseInfo
        key={sel.id}
        c={{ id: sel.case.id, address: sel.case.address, lat: sel.case.lat, lng: sel.case.lng, vulnerable: [] } as unknown as CommandCase}
        loadChat={preview?.loadChat ?? chatApi.list}
      />
    </details>
  ) : null;

  return (
    <main className="cc">
      <header className="cc-top">
        {/* "/" sends a leader straight back here, so only others get the back arrow */}
        {!leader && (
          <Link className="cc-icon" href={preview?.backHref ?? "/"} aria-label="กลับหน้าหลัก">
            <ArrowLeft size={20} aria-hidden />
          </Link>
        )}
        <div>
          <h1>งานของหน่วย</h1>
          <p className="cc-sub">{team?.name ?? "กำลังโหลด…"}</p>
        </div>
        <ul className="cc-stats" aria-label="สรุปงานและของที่เหลือ">
          <li className={offers.length ? "hot" : ""}><b>{offers.length}</b> รอตอบ</li>
          <li><b>{active.length}</b> กำลังทำ</li>
          {team?.people_total != null && left != null && (
            <li className={left === 0 ? "hot" : ""}>เหลือ <b>{left}/{team.people_total}</b> คน</li>
          )}
          {equipLeft.map((e) => (
            <li key={e.item} className={e.left <= 0 ? "hot" : ""}>
              {itemTh(e.item)} <b>{Math.max(0, e.left)}/{e.total}</b>
            </li>
          ))}
        </ul>
        <div className="cc-top-actions">
          <button type="button" className="cc-btn" onClick={() => void refresh()} aria-label="รีเฟรช">
            <RefreshCw size={18} aria-hidden />
            <span className="cc-hide-sm">รีเฟรช</span>
          </button>
          {leader && <LogoutButton onLogout={logout} body="ต้องเข้าสู่ระบบใหม่ด้วยเบอร์โทรถึงจะรับงานต่อได้" />}
        </div>
      </header>

      {data.error && (
        <p className="cc-err cc-banner" role="alert">
          {data.error}{" "}
          <button type="button" className="cc-link" onClick={() => void refresh()}>ลองใหม่</button>
        </p>
      )}
      {preview && (
        <p className="cc-note cc-banner" role="note">
          หน้าตัวอย่าง · ข้อมูลจำลอง ไม่ต้องเข้าสู่ระบบ ไม่มีอะไรส่งออกจากเครื่อง ·{" "}
          {leader ? <Link href="/preview/unit/member">ดูหน้าลูกทีม</Link> : <Link href="/preview/unit">ดูหน้าหัวหน้าหน่วย</Link>}
        </p>
      )}
      {!leader && me && <p className="cc-warn cc-banner">บัญชีนี้ไม่ใช่หัวหน้าหน่วย: กดรับ ปฏิเสธ และจบงานไม่ได้ (เปลี่ยนสถานะได้)</p>}
      {data.cancelled.length > 0 && (
        <div className="cc-banner dp-cancelled" role="alert">
          <XCircle size={22} aria-hidden />
          <div className="dp-cancelled-txt">
            <b>ศูนย์ยกเลิกงานแล้ว</b>
            {data.cancelled.map((c) => (
              <span key={c.id}>
                {c.code ?? c.summary ?? "งาน"}{c.reason ? ` · เหตุผล: ${c.reason}` : ""} · ไม่ต้องไปต่อ กลับฐานหรือรองานใหม่
              </span>
            ))}
          </div>
          <button type="button" className="cc-icon" onClick={data.dismissCancelled} aria-label="รับทราบ ปิดแจ้งเตือนยกเลิกงาน"><X size={20} /></button>
        </div>
      )}
      {ended && (
        <p className="cc-banner dp-ended" role="status">
          <CheckCircle2 size={20} aria-hidden /> จบงาน {ended.code} แล้ว · คนและอุปกรณ์กลับมาว่างที่ฐาน{ended.closed ? " · ปิดเคสแล้ว" : " · ยังมีหน่วยอื่นอยู่ในเคส"}
        </p>
      )}

      <div className="cc-body">
        <UnitMap
          base={base}
          teamName={team?.name ?? ""}
          jobs={mapJobs}
          selectedId={sel?.id ?? null}
          onSelect={(id) => {
            // only when this opens another job (the scroll effect runs on a change of job)
            if (id !== sel?.id) fromMap.current = true;
            selectJob(id);
          }}
          placing={placing}
          onPlace={(lat, lng) => void onPlace(lat, lng)}
          info={unitInfo}
          others={others}
        />

        <aside className="cc-side" ref={asideRef}>
          {sel ? (
            <section className="cc-panel" aria-labelledby="job-h">
              <header className="cc-panel-h">
                <button type="button" className="cc-icon" onClick={() => setSelId(null)} aria-label="กลับไปรายการงาน">
                  <ChevronLeft size={20} />
                </button>
                <h2 id="job-h">{sel.case?.code ?? "งาน"}</h2>
                <span className="cc-meta">{base && sel.case ? `ห่างฐาน ~${fmtKm(haversineKm(base, sel.case))}` : ""}</span>
              </header>
              {/* key: each job gets fresh card state (pending retry, busy buttons, expiry reload), as in the old list */}
              <div className="dp-in-panel" key={sel.id}>
                {isWaiting(sel.status) ? (
                  <>
                  <OfferCard
                    d={sel}
                    clock={clock}
                    leader={leader}
                    onRefresh={() => void refresh()}
                    onAccept={() => setSheet({ kind: "accept", id: sel.id })}
                    onDecline={() => setSheet({ kind: "decline", id: sel.id })}
                  />
                  {caseInfo}
                  </>
                ) : (
                  <>
                  {caseInfo}
                  <JobCard
                    d={sel}
                    leader={leader}
                    showMap={false}
                    onCrew={() => setCrewFor(sel.id)}
                    gpsHere={gpsJob?.id === sel.id}
                    gps={gpsJob?.id === sel.id ? gps : { kind: "off" }}
                    onGpsHere={() => setGpsChoice(sel.id)}
                    mission={missions[sel.id] ?? null}
                    onMission={(url) => setMissions((m) => ({ ...m, [sel.id]: url }))}
                    onChanged={() => void refresh()}
                    onDeparted={() => {
                      setGpsChoice(sel.id);
                      setKick((k) => k + 1);
                    }}
                    onEnded={(closed) => {
                      setEnded({ code: sel.case?.code ?? "", closed });
                      setTimeout(() => setEnded(null), 15000);
                      setSelId(null);
                      void refresh();
                    }}
                  />
                  </>
                )}
              </div>
            </section>
          ) : (
            <>
              {leader && team && (
                <div className="dp-in-panel">
                  <BaseCard team={team} onSaved={() => void refresh()} onPickOnMap={() => setPlacing((p) => !p)} picking={placing} />
                </div>
              )}
              <section className="cc-panel">
                <h2 className="cc-h3">งานใหม่จากศูนย์ <small>{offers.length ? "แตะเพื่อดูเส้นทาง แล้วยืนยันรับพร้อมจำนวนคนและอุปกรณ์" : "ยังไม่มี"}</small></h2>
                <ul className="cc-list" aria-label="งานที่ศูนย์มอบ รอหน่วยตอบ">
                  {offers.map((d) => (
                    <JobRow key={d.id} d={d} base={base} clock={clock} onOpen={() => selectJob(d.id)} />
                  ))}
                </ul>
                <h2 className="cc-h3">กำลังทำ <small>{active.length ? "คนและอุปกรณ์ที่ส่งไปถูกหักจากที่เหลือ กอ.ปภ. เห็นตัวเลขเดียวกัน" : "ยังไม่มี"}</small></h2>
                <ul className="cc-list" aria-label="งานที่หน่วยกำลังทำ">
                  {active.map((d) => (
                    <JobRow key={d.id} d={d} base={base} clock={clock} onOpen={() => selectJob(d.id)} />
                  ))}
                </ul>
                {!offers.length && !active.length && !data.error && (
                  <p className="cc-note">หน้านี้จะเด้งพร้อมเสียงเมื่อ กอ.ปภ. มอบงาน (แตะหน้าจอสักครั้งเพื่อเปิดเสียง)</p>
                )}
              </section>
            </>
          )}
        </aside>
      </div>

      {openSheet === "accept" && sheetJob && (
        <AcceptSheet
          d={sheetJob}
          peopleLeft={left}
          equipment={team?.equipment ?? []}
          onClose={() => setSheet(null)}
          onStale={() => void refresh()}
          onDone={(r: AcceptResult) => {
            setMissions((m) => ({ ...m, [r.dispatch.id]: r.mission_url }));
            setGpsChoice(r.dispatch.id);
            setSheet(null);
            showToast(`รับงานแล้ว · ${jobLabel(r.dispatch.people, r.dispatch.equipment) || "ส่งคนและอุปกรณ์แล้ว"} · กอ.ปภ. เห็นแล้ว`);
            void refresh();
          }}
        />
      )}
      {(() => {
        // only while the job is still accepted (before leaving); closes itself if it moved on
        const cj = crewFor ? jobs.find((j) => j.id === crewFor && j.status === "accepted") : undefined;
        return cj ? (
          <CrewSheet
            d={cj}
            peopleLeft={left}
            equipment={team?.equipment ?? []}
            onClose={() => setCrewFor(null)}
            onStale={() => void refresh()}
            onDone={(label) => {
              setCrewFor(null);
              showToast(`ส่งแล้ว · ${label ?? "คนและอุปกรณ์"} · กอ.ปภ. เห็นแล้ว`);
              void refresh();
            }}
          />
        ) : null;
      })()}
      {openSheet === "decline" && sheetJob && (
        <DeclineSheet
          d={sheetJob}
          onClose={() => setSheet(null)}
          onStale={() => void refresh()}
          onDone={() => {
            setSheet(null);
            setSelId(null);
            void refresh();
          }}
        />
      )}

      {toast && <div className="cc-toast" role="status">{toast}</div>}
    </main>
  );
}

/** One job in the list: urgency, what happened, status (+ countdown for an offer), how far from our base, what we sent. */
function JobRow({ d, base, clock, onOpen }: { d: Dispatch; base: { lat: number; lng: number } | null; clock: Parameters<typeof msLeft>[1]; onOpen: () => void }) {
  const now = useNow(1000);
  const c = d.case;
  const u = urgencyInfo(c?.urgency ?? 3);
  const waiting = isWaiting(d.status);
  const ms = d.status === "offered" ? msLeft(d.respond_by, clock, now) : null;
  const km = base && c ? haversineKm(base, c) : null;
  const hazard = c ? HAZARD_LABEL[c.hazard_type as HazardType] ?? c.hazard_type : "";
  return (
    <li>
      <button
        type="button"
        className={`cc-item${waiting ? " wait" : " mine"}${isTaken(d) ? " dp-row-taken" : ""}`}
        onClick={onOpen}
        aria-label={isTaken(d) ? `${c?.code ?? "งาน"}: กอ.ปภ. ย้ายให้หน่วยอื่นแล้ว ต้องกดจบงาน` : undefined}
      >
        <span className={`cc-tag ${u.cls}`}>{u.word}</span>
        <span className="cc-item-main">
          <b>{c?.summary ?? hazard ?? "เคส"}</b>
          {c?.raw_message && c.raw_message.trim() !== (c.summary ?? "").trim() && (
            <small className="dp-raw-line">ผู้แจ้ง: &ldquo;{c.raw_message}&rdquo;</small>
          )}
          <small>
            {c?.code ? `${c.code} · ` : ""}
            {STATUS_TH[d.status] ?? d.status}
            {km != null ? ` · ห่างฐาน ~${fmtKm(km)}` : ""}
          </small>
          {!waiting && <small>{jobLabel(d.people, d.equipment) || "ยังไม่ได้ระบุคน/อุปกรณ์"}</small>}
          {/* in the list too, so the leader does not have to open the job to find out */}
          {isTaken(d) && <small className="dp-taken-why">กอ.ปภ. ย้ายให้หน่วยอื่นทำแทนแล้ว · แตะแล้วกด “จบงาน”</small>}
        </span>
        {isTaken(d) && <span className="dp-row-bang" aria-hidden>!</span>}
        {ms != null && (
          <span className={`cc-count${ms <= 0 ? " over" : ""}`} role="timer" aria-live="off">
            <Clock3 size={14} aria-hidden /> {ms <= 0 ? "เลยเวลา" : fmtCountdown(ms)}
          </span>
        )}
      </button>
    </li>
  );
}
