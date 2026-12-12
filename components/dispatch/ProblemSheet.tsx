"use client";
import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { PROBLEM_REASONS, type Dispatch } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { ActionError } from "./parts";
import { useAction } from "./useAction";

/** R5.2 "เกิดเหตุขัดข้อง": quick reason (+ words). The centre is alerted at once; the victim is not told. */
export function ProblemSheet({ d, onClose, onDone }: { d: Dispatch; onClose: () => void; onDone: () => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const [more, setMore] = useState("");
  const act = useAction(onDone);
  const other = pick === "อื่น ๆ";
  const note = [other ? null : pick, more.trim() || null].filter(Boolean).join(" · ");
  const ready = !!pick && (!other || !!more.trim());

  async function submit() {
    if (!ready) return;
    const r = await act.run(() => unitApi.status(d.id, "problem", note));
    if (r) onDone();
  }

  return (
    <Sheet title="แจ้งเหตุขัดข้อง" onClose={onClose} sub="ศูนย์จะเห็นทันที ผู้แจ้งจะไม่ได้รับข้อความนี้">
      <div className="choices">
        {PROBLEM_REASONS.map((r) => (
          <button key={r} className="choice" aria-pressed={pick === r} onClick={() => setPick(r)}>
            {pick === r && <Check size={20} aria-hidden />}
            {r}
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={2}
        maxLength={400}
        placeholder={other ? "เกิดอะไรขึ้น (ต้องใส่)" : "รายละเอียดเพิ่ม (ไม่บังคับ)"}
        value={more}
        onChange={(e) => setMore(e.target.value)}
      />
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onDone())} busy={act.busy} />
      <button className="btn dan big" disabled={act.busy || !ready} onClick={() => void submit()}>
        <AlertTriangle size={24} aria-hidden />
        {act.busy ? "กำลังส่ง…" : "แจ้งศูนย์"}
      </button>
    </Sheet>
  );
}
