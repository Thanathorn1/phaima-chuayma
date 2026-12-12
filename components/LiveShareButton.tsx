"use client";

import { Radio, Square } from "lucide-react";
import { fmtTime } from "@/lib/geo";
import type { LiveShare } from "@/lib/live-share";

/** Starts or stops live location sharing for one case. Only one case can be shared at a time. */
export function LiveShareButton({ live, caseId, online, className = "btn sec" }: { live: LiveShare; caseId: string; online: boolean; className?: string }) {
  const mine = live.caseId === caseId;
  const other = live.caseId != null && !mine;
  if (mine) {
    return (
      <button type="button" className={`${className} liveon`} onClick={live.stop} aria-pressed="true">
        <Square size={18} aria-hidden />
        <span>
          หยุดแชร์ตำแหน่งสด
          <small className="livesub">{live.error ?? (live.lastSentAt ? `ส่งล่าสุด ${fmtTime(new Date(live.lastSentAt))}` : "กำลังหาตำแหน่ง…")}</small>
        </span>
      </button>
    );
  }
  return (
    <button type="button" className={className} disabled={!online || other} onClick={() => live.start(caseId)} title={other ? "กำลังแชร์ตำแหน่งสดในอีกเคสอยู่" : undefined}>
      <Radio size={20} aria-hidden />
      แชร์ตำแหน่งสด
    </button>
  );
}
