"use client";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { DECLINE_REASONS, type DeclineReason, type Dispatch } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { ActionError } from "./parts";
import { useAction } from "./useAction";

/** R3.3: declining needs a reason; "อื่น ๆ" needs a few words. The case goes back to the centre. */
export function DeclineSheet({ d, onClose, onDone, onStale }: { d: Dispatch; onClose: () => void; onDone: () => void; onStale: () => void }) {
  const [reason, setReason] = useState<DeclineReason | null>(null);
  const [note, setNote] = useState("");
  const act = useAction(onStale);
  const needNote = reason === "other" && !note.trim();

  async function submit() {
    if (!reason || needNote) return;
    const r = await act.run(() => unitApi.decline(d.id, reason, note.trim() || undefined));
    if (r) onDone();
  }

  return (
    <Sheet title="ปฏิเสธงานนี้" onClose={onClose} sub="เคสจะกลับไปที่ศูนย์ พร้อมเหตุผลที่เลือก">
      <div className="sh">เหตุผล (ต้องเลือก)</div>
      <div className="choices">
        {DECLINE_REASONS.map((r) => (
          <button key={r.key} className="choice" aria-pressed={reason === r.key} onClick={() => setReason(r.key)}>
            {reason === r.key && <Check size={20} aria-hidden />}
            {r.th}
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={2}
        maxLength={300}
        placeholder={reason === "other" ? "บอกเหตุผลสั้น ๆ (ต้องใส่)" : "หมายเหตุ (ไม่บังคับ)"}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onDone())} busy={act.busy} />
      <button className="btn dan big" disabled={act.busy || !reason || needNote} onClick={() => void submit()}>
        <X size={24} aria-hidden />
        {act.busy ? "กำลังส่ง…" : "ปฏิเสธงาน"}
      </button>
    </Sheet>
  );
}
