"use client";
import { useState } from "react";
import { AlertTriangle, Ambulance, CheckCircle2, MapPinCheck, Navigation, RotateCcw } from "lucide-react";
import { actionsFor, previousStatus, STATUS_TH, type Dispatch, type StepStatus } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { ActionError } from "./parts";
import { useAction } from "./useAction";

/**
 * Big status buttons (R5.1), one tap each, one hand. Buttons that make no sense in the current status are off
 * (lib/dispatch actionsFor). "ขัดข้อง" and "จบงาน" open a sheet; the others send at once.
 */
export function StatusButtons({
  d,
  leader,
  onChanged,
  onDeparted,
  onProblem,
  onComplete,
  taken = false,
}: {
  d: Dispatch;
  leader: boolean;
  onChanged: () => void;
  /** "ออกเดินทาง" went through: send the GPS now */
  onDeparted: () => void;
  onProblem: () => void;
  onComplete: () => void;
  /** the centre gave this job to another unit: "จบงาน" is the one thing to press (marked with !) */
  taken?: boolean;
}) {
  const on = actionsFor(d.status, leader);
  const act = useAction(onChanged);
  const back = previousStatus(d);
  const [pressed, setPressed] = useState<StepStatus | null>(null);

  async function step(s: StepStatus) {
    setPressed(s);
    const r = await act.run(() => unitApi.status(d.id, s));
    if (r) {
      if (s === "en_route") onDeparted();
      onChanged();
    }
  }

  const btn = (key: "en_route" | "on_scene" | "transporting", label: string, Icon: typeof Navigation, pri = false) => (
    <button className={`btn big ${pri ? "pri" : "sec"} dp-sbtn`} disabled={act.busy || !on.has(key)} onClick={() => void step(key)}>
      <Icon size={26} aria-hidden />
      {act.busy && pressed === key ? "กำลังส่ง…" : label}
    </button>
  );
  // the next step is the green one
  const next = on.has("en_route") ? "en_route" : on.has("on_scene") ? "on_scene" : on.has("transporting") ? "transporting" : null;

  return (
    <div className="dp-status">
      <div className="dp-now">
        สถานะตอนนี้: <b>{STATUS_TH[d.status]}</b>
        {d.status === "problem" && d.status_note ? ` · ${d.status_note}` : ""}
      </div>
      {d.status === "problem" ? (
        <button className="btn pri big dp-sbtn" disabled={act.busy || !on.has("resolve") || taken} onClick={() => void step(back)}>
          <RotateCcw size={26} aria-hidden />
          {act.busy && pressed === back ? "กำลังส่ง…" : `แก้ไขแล้ว · กลับไป${STATUS_TH[back]}`}
        </button>
      ) : (
        <>
          {btn("en_route", "ออกเดินทาง", Navigation, next === "en_route")}
          {on.has("en_route") && <div className="dp-hint">กดแล้วระบบจะส่งลิงก์ติดตามให้ผู้แจ้งทาง LINE และเริ่มส่งตำแหน่งทันที</div>}
          {btn("on_scene", "ถึงแล้ว", MapPinCheck, next === "on_scene")}
          {btn("transporting", "นำส่ง", Ambulance, next === "transporting")}
        </>
      )}
      <div className="dp-two">
        <button className="btn sec big dp-sbtn dp-problem" disabled={act.busy || !on.has("problem")} onClick={onProblem}>
          <AlertTriangle size={24} aria-hidden />
          ขัดข้อง
        </button>
        <button
          className={`btn dan big dp-sbtn${taken ? " dp-flag" : ""}`}
          disabled={act.busy || !on.has("complete")}
          onClick={onComplete}
          aria-label={taken ? "จบงาน ต้องกด: กอ.ปภ. ย้ายหน่วยอื่นมาทำแทนแล้ว" : undefined}
        >
          <CheckCircle2 size={24} aria-hidden />
          จบงาน
          {taken && <span className="dp-bang" aria-hidden>!</span>}
        </button>
      </div>
      {!leader && <div className="muted">จบงานได้เฉพาะหัวหน้าหน่วย</div>}
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onChanged())} busy={act.busy} />
    </div>
  );
}
