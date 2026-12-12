"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, Copy, LocateFixed, MapPin, MessageSquare, Navigation, Share2, Users } from "lucide-react";
import { CaseChatSheet } from "@/components/chat/CaseChat";
import { HazardTag, UrgencyBadge } from "@/components/Badges";
import { isTaken, jobLabel, type Dispatch } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { fmtTime, navUrl } from "@/lib/geo";
import type { GpsStatus } from "@/lib/gps-sender";
import type { HazardType } from "@/lib/types";
import { CompleteSheet } from "./CompleteSheet";
import { JobMap } from "./JobMap";
import { ProblemSheet } from "./ProblemSheet";
import { StatusButtons } from "./StatusButtons";
import { useAction } from "./useAction";
import { useBeep } from "./useBeep";
import { ActionError } from "./parts";

const STEPS: { key: keyof Dispatch; th: string }[] = [
  { key: "accepted_at", th: "รับงาน" },
  { key: "en_route_at", th: "ออกเดินทาง" },
  { key: "on_scene_at", th: "ถึงแล้ว" },
  { key: "transporting_at", th: "นำส่ง" },
];

/** A job the unit is working on: what went, the steps with times, the map, GPS, the mission link, the big buttons. */
export function JobCard({
  d,
  leader,
  gpsHere,
  gps,
  onGpsHere,
  mission,
  onMission,
  onChanged,
  onDeparted,
  onEnded,
  showMap = true,
  onCrew,
}: {
  d: Dispatch;
  leader: boolean;
  /** this phone shares its location for this job */
  gpsHere: boolean;
  gps: GpsStatus;
  onGpsHere: () => void;
  /** the mission link from accept (only returned once) */
  mission: string | null;
  onMission: (url: string | null) => void;
  onChanged: () => void;
  onDeparted: () => void;
  onEnded: (closed: boolean) => void;
  /** the small map; off on /unit where the big map beside the panel already shows the case and the road */
  showMap?: boolean;
  /** open "คนและอุปกรณ์ที่ไป" (accepted jobs, before leaving) */
  onCrew?: () => void;
}) {
  const [sheet, setSheet] = useState<"problem" | "complete" | "chat" | null>(null);
  const [copied, setCopied] = useState(false);
  const renew = useAction(onChanged);
  // the centre moved this job to another unit after our problem: alarm until we finish it
  const taken = isTaken(d);
  const takenBy = d.replaced_by?.trim() || null;
  const beep = useBeep();
  useEffect(() => {
    if (taken) beep();
  }, [taken, beep]);
  const c = d.case;
  const target = c?.lat != null && c?.lng != null ? { lat: c.lat, lng: c.lng } : null;
  const me = d.last_lat != null && d.last_lng != null ? { lat: d.last_lat, lng: d.last_lng } : null;
  const vehicle = d.equipment.some((e) => e.item === "boat") ? "boat" : "car";

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("คัดลอกลิงก์นี้", url);
    }
  }

  async function newLink() {
    if (!window.confirm("ทำลิงก์ภารกิจใหม่? ลิงก์เดิมที่ส่งเข้ากลุ่มไปแล้วจะใช้ไม่ได้")) return;
    const r = await renew.run(() => unitApi.missionLink(d.id));
    if (r) onMission(r.mission_url ?? null);
  }

  return (
    <section className={"dp-card"} aria-label={`งาน ${c?.code ?? ""}`}>
      {taken && (
        <div className="dp-taken-bar" role="alert">
          <AlertTriangle size={28} aria-hidden />
          <div>
            <b>{takenBy ? `กอ.ปภ. ย้ายให้ ${takenBy} ทำแทนแล้ว` : "กอ.ปภ. ย้ายให้หน่วยอื่นทำแทนแล้ว"}</b>
            <span>กด “จบงาน” (มีเครื่องหมาย !) เพื่อยกเลิกงานนี้ แล้วกลับไปรอรับเคสใหม่</span>
          </div>
        </div>
      )}
      {c && (
        <>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <UrgencyBadge urgency={c.urgency} inline />
            <HazardTag hazard={c.hazard_type as HazardType} size={15} />
            {d.self_pick && <span className="tag">หน่วยรับเอง</span>}
            {c.code && <span className="muted">{c.code}</span>}
          </div>
          <div className="dp-title">{c.summary ?? "ไม่มีรายละเอียด"}</div>
          {c.raw_message && c.raw_message.trim() !== (c.summary ?? "").trim() && (
            <div className="dp-raw">
              <small>ข้อความจากผู้แจ้ง</small>
              &ldquo;{c.raw_message}&rdquo;
            </div>
          )}
          {c.address && (
            <div className="row muted" style={{ fontSize: 16 }}>
              <MapPin size={18} aria-hidden />
              {c.address}
            </div>
          )}
        </>
      )}
      <div className={`dp-sent${d.people == null ? " missing" : ""}`}>{jobLabel(d.people, d.equipment) || "ยังไม่ได้ระบุคน/อุปกรณ์"}</div>
      {leader && onCrew && d.status === "accepted" && (
        <button className={`btn big ${d.people == null ? "pri" : "sec"}`} onClick={onCrew}>
          <Users size={22} aria-hidden />
          {d.people == null ? "ระบุคน รถ เรือ ที่ไป" : "แก้คนและอุปกรณ์ที่ไป"}
        </button>
      )}
      <ol className="dp-steps" aria-label="ขั้นตอน">
        {STEPS.map((s) => {
          const at = d[s.key] as string | null;
          return (
            <li key={s.key} className={at ? "done" : ""}>
              {s.th}
              <time>{at ? fmtTime(at) : "–"}</time>
            </li>
          );
        })}
      </ol>
      {showMap && (target || me) && <JobMap target={target} me={me} vehicle={vehicle} />}
      {target && (
        <a className="btn sec" href={navUrl(target.lat, target.lng)} target="_blank" rel="noreferrer">
          <Navigation size={20} aria-hidden />
          นำทางไปจุดเกิดเหตุ
        </a>
      )}
      <div className={`dp-gps${gps.kind === "error" ? " err" : ""}`} role="status">
        <LocateFixed size={18} aria-hidden />
        {!gpsHere
          ? "เครื่องนี้ไม่ได้ส่งตำแหน่งสำหรับงานนี้"
          : gps.kind === "sending"
            ? `ส่งตำแหน่งแล้ว ${fmtTime(new Date(gps.lastSentAt))}${gps.accuracy != null ? ` · ±${gps.accuracy} ม.` : ""} · เปิดหน้านี้ไว้ระหว่างทำงาน`
            : gps.kind === "waiting"
              ? "กำลังหาตำแหน่ง… เปิดหน้านี้ไว้ระหว่างทำงาน (ปิดจอแล้วจะหยุดส่ง)"
              : gps.kind === "error"
                ? gps.text
                : gps.kind === "closed"
                  ? "งานนี้ปิดแล้ว หยุดส่งตำแหน่ง"
                  : "ยังไม่ส่งตำแหน่ง"}
        {!gpsHere && (
          <button className="btn sec" onClick={onGpsHere}>
            ส่งตำแหน่งจากเครื่องนี้
          </button>
        )}
      </div>
      <div className="dp-mission">
        <div className="sh">ลิงก์ภารกิจ (ส่งเข้ากลุ่ม LINE ของหน่วย)</div>
        {mission ? (
          <>
            <div className="dp-link">{mission}</div>
            <div className="dp-two">
              <button className="btn sec" onClick={() => void copy(mission)}>
                <Copy size={18} aria-hidden />
                {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
              </button>
              <a className="btn sec" href={`https://line.me/R/share?text=${encodeURIComponent(`ลิงก์ภารกิจ ${c?.code ?? ""}\n${mission}`)}`} target="_blank" rel="noreferrer">
                <Share2 size={18} aria-hidden />
                แชร์ใน LINE
              </a>
            </div>
          </>
        ) : (
          <div className="muted">ลิงก์แสดงครั้งเดียวตอนรับงาน ถ้าไม่ได้เก็บไว้ ทำลิงก์ใหม่ได้ (ลิงก์เดิมจะใช้ไม่ได้)</div>
        )}
        {leader && (
          <button className="btn sec" disabled={renew.busy} onClick={() => void newLink()}>
            {renew.busy ? "กำลังทำลิงก์…" : "ทำลิงก์ภารกิจใหม่"}
          </button>
        )}
        <ActionError error={renew.error} canRetry={renew.canRetry} onRetry={() => void renew.retry()} busy={renew.busy} />
      </div>
      <button className="btn sec big" onClick={() => setSheet("chat")}>
        <MessageSquare size={22} aria-hidden />
        แชทเคส · ส่งรูป วิดีโอ รายงาน
      </button>
      <StatusButtons taken={taken} d={d} leader={leader} onChanged={onChanged} onDeparted={onDeparted} onProblem={() => setSheet("problem")} onComplete={() => setSheet("complete")} />
      {sheet === "problem" && (
        <ProblemSheet
          d={d}
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet(null);
            onChanged();
          }}
        />
      )}
      {sheet === "chat" && <CaseChatSheet caseId={d.case_id} title={c?.code ?? c?.summary ?? "เคส"} onClose={() => setSheet(null)} />}
      {sheet === "complete" && (
        <CompleteSheet
          d={d}
          handedTo={taken ? takenBy ?? "หน่วยที่ กอ.ปภ. ส่งไปทำแทน" : undefined}
          onClose={() => setSheet(null)}
          onDone={(closed) => {
            setSheet(null);
            onEnded(closed);
          }}
        />
      )}
    </section>
  );
}
