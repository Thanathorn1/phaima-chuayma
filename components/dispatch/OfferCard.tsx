"use client";
import { useEffect, useRef } from "react";
import { Check, Clock3, MapPin, X } from "lucide-react";
import { HazardTag, UrgencyBadge } from "@/components/Badges";
import { fmtCountdown, msLeft, STATUS_TH, type Clock, type Dispatch } from "@/lib/dispatch";
import type { HazardType } from "@/lib/types";
import { useNow } from "@/lib/use-dashboard";

/**
 * A job the centre gave us (R3.1): the case, and 3 minutes to answer, counted on the server clock.
 * When the time is up nothing changes by itself on the server (the centre is alerted, the job is not moved):
 * the card says so and reloads, then shows whatever status the API gives.
 */
export function OfferCard({
  d,
  clock,
  leader,
  onAccept,
  onDecline,
  onRefresh,
}: {
  d: Dispatch;
  clock: Clock;
  leader: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onRefresh: () => void;
}) {
  const now = useNow(1000);
  const left = msLeft(d.respond_by, clock, now);
  const over = left != null && left <= 0;
  const reloaded = useRef(false);
  useEffect(() => {
    if (over && !reloaded.current) {
      reloaded.current = true;
      onRefresh();
    }
  }, [over, onRefresh]);
  const c = d.case;

  return (
    <section className={`dp-card dp-offer${over ? " over" : ""}`} aria-label={`งานใหม่ ${c?.code ?? ""}`}>
      <div className="dp-offer-head">
        <span className="tag solid">{d.status === "requested" ? "ขอรับเคส" : "งานจากศูนย์"}</span>
        {d.status === "offered" && left != null && (
          <span className={`dp-count${over ? " over" : ""}`} role="timer" aria-live="off">
            <Clock3 size={20} aria-hidden />
            {over ? "เลยเวลาตอบแล้ว" : `ตอบภายใน ${fmtCountdown(left)}`}
          </span>
        )}
      </div>
      {d.status === "offered" && clock.source === "estimate" && <div className="dp-est">เวลาโดยประมาณ (ยังไม่ได้เวลาจากเซิร์ฟเวอร์)</div>}
      {over && <div className="dp-warn">เกิน 3 นาทีแล้ว ศูนย์ได้รับแจ้งเตือน · ยังกดรับได้ถ้าศูนย์ยังไม่ยกเลิก · สถานะล่าสุด: {STATUS_TH[d.status]}</div>}
      {d.status === "requested" && <div className="dp-warn">{STATUS_TH.requested}</div>}
      {c && (
        <>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <UrgencyBadge urgency={c.urgency} inline />
            <HazardTag hazard={c.hazard_type as HazardType} size={15} />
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
      {d.note?.startsWith("ขอกำลังเสริม") && <div className="dp-backup" role="note">ขอกำลังเสริม · ไปช่วยหน่วยที่อยู่ในเคสแล้ว</div>}
      {d.note && <div className="dp-note">ศูนย์: {d.note}</div>}
      {leader ? (
        <div className="dp-two">
          {d.status === "offered" && (
            <button className="btn pri big" onClick={onAccept}>
              <Check size={24} aria-hidden />
              ยืนยันรับเคส
            </button>
          )}
          <button className="btn sec big" onClick={onDecline}>
            <X size={24} aria-hidden />
            ปฏิเสธ
          </button>
        </div>
      ) : (
        <div className="muted">เฉพาะหัวหน้าหน่วยกดรับหรือปฏิเสธได้</div>
      )}
    </section>
  );
}
