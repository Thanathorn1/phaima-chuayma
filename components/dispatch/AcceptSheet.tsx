"use client";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { acceptBody, itemTh, validateAccept, type Dispatch, type EquipmentLeft } from "@/lib/dispatch";
import { unitApi, type AcceptResult } from "@/lib/dispatch-api";
import { ActionError, Stepper } from "./parts";
import { useAction } from "./useAction";

/**
 * "ยืนยันรับเคส" (R3.2): how many people and which equipment go. Max = what is left at base; the form checks it and
 * the server checks again (409 NOT_ENOUGH_LEFT, shown in Thai).
 */
export function AcceptSheet({
  d,
  peopleLeft,
  equipment,
  onClose,
  onDone,
  onStale,
}: {
  d: Dispatch;
  peopleLeft: number | null;
  equipment: EquipmentLeft[];
  onClose: () => void;
  onDone: (r: AcceptResult) => void;
  onStale: () => void;
}) {
  const kinds = useMemo(() => equipment.filter((e) => e.total > 0), [equipment]);
  const [people, setPeople] = useState(() => Math.min(2, peopleLeft ?? 2) || 1);
  const [eq, setEq] = useState<Record<string, number>>({});
  const act = useAction(onStale);
  const form = { people, equipment: eq };
  const errs = validateAccept(form, { people: peopleLeft, equipment });
  const noPeople = peopleLeft === 0;

  async function submit() {
    if (errs.length) return;
    const b = acceptBody(form);
    const r = await act.run(() => unitApi.accept(d.id, b.people, b.equipment));
    if (r) onDone(r);
  }

  return (
    <Sheet title="ยืนยันรับเคส" onClose={onClose} sub={d.case?.code ?? undefined}>
      {noPeople && <div className="dp-warn">หน่วยไม่มีคนเหลือที่ฐานแล้ว (ทุกคนออกงานอยู่)</div>}
      <Stepper
        label="ส่งไปกี่คน"
        value={people}
        min={1}
        max={peopleLeft != null ? Math.max(1, peopleLeft) : null}
        onChange={setPeople}
        hint={peopleLeft != null ? `เหลือที่ฐาน ${peopleLeft} คน` : "หน่วยยังไม่ได้ลงจำนวนคน"}
      />
      {kinds.length > 0 && <div className="sh">อุปกรณ์ที่เอาไป</div>}
      {kinds.map((k) => (
        <Stepper
          key={k.item}
          label={itemTh(k.item)}
          value={eq[k.item] ?? 0}
          max={Math.max(0, k.left)}
          onChange={(n) => setEq((cur) => ({ ...cur, [k.item]: n }))}
          hint={`เหลือ ${Math.max(0, k.left)}/${k.total}`}
        />
      ))}
      {errs.length > 0 && (
        <div className="dp-warn" role="alert">
          {errs.join(" · ")}
        </div>
      )}
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onDone(r as AcceptResult))} busy={act.busy} />
      <button className="btn pri big" disabled={act.busy || errs.length > 0 || noPeople} onClick={() => void submit()}>
        <Check size={24} aria-hidden />
        {act.busy ? "กำลังส่ง…" : "ยืนยันรับเคส"}
      </button>
    </Sheet>
  );
}
