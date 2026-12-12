"use client";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { acceptBody, itemTh, validateAccept, type Dispatch, type EquipmentLeft } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { ActionError, Stepper } from "./parts";
import { useAction } from "./useAction";

/**
 * People + equipment for a job already accepted, before "ออกเดินทาง" (Film 21 Nov): a self-picked job had none, or the
 * leader changes what goes. The limit is what is left at base plus what this job already holds; the server checks
 * again (set_dispatch_crew, 409 NOT_ENOUGH_LEFT). The กอ.ปภ. sees the new "เหลือ x/y" straight away.
 */
export function CrewSheet({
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
  onDone: (label: string | null) => void;
  onStale: () => void;
}) {
  // what this job already holds goes back into the pool it can choose from
  const mine = useMemo(() => new Map(d.equipment.map((e) => [e.item, e.qty])), [d.equipment]);
  const pool = useMemo(
    () => equipment.filter((e) => e.total > 0).map((e) => ({ ...e, left: Math.max(0, e.left) + (mine.get(e.item) ?? 0) })),
    [equipment, mine],
  );
  const maxPeople = peopleLeft != null ? peopleLeft + (d.people ?? 0) : null;
  const [people, setPeople] = useState(() => d.people ?? (Math.min(2, maxPeople ?? 2) || 1));
  const [eq, setEq] = useState<Record<string, number>>(() => Object.fromEntries(d.equipment.map((e) => [e.item, e.qty])));
  const act = useAction(onStale);
  const form = { people, equipment: eq };
  const errs = validateAccept(form, { people: maxPeople, equipment: pool });

  async function submit() {
    if (errs.length) return;
    const b = acceptBody(form);
    const r = await act.run(() => unitApi.crew(d.id, b.people, b.equipment));
    if (r) onDone(r.label);
  }

  return (
    <Sheet title="คนและอุปกรณ์ที่ไป" onClose={onClose} sub={d.case?.code ?? undefined}>
      <div className="dp-hint">ส่งก่อนกดออกเดินทาง · กอ.ปภ. เห็นทันทีว่าหน่วยเหลือคนและอุปกรณ์เท่าไร</div>
      <Stepper
        label="ไปกี่คน"
        value={people}
        min={1}
        max={maxPeople != null ? Math.max(1, maxPeople) : null}
        onChange={setPeople}
        hint={maxPeople != null ? `เลือกได้สูงสุด ${maxPeople} คน` : "หน่วยยังไม่ได้ลงจำนวนคน"}
      />
      {pool.length > 0 && <div className="sh">รถ เรือ และอุปกรณ์ที่เอาไป</div>}
      {pool.map((k) => (
        <Stepper
          key={k.item}
          label={itemTh(k.item)}
          value={eq[k.item] ?? 0}
          max={k.left}
          onChange={(n) => setEq((cur) => ({ ...cur, [k.item]: n }))}
          hint={`เลือกได้ ${k.left} จาก ${k.total}`}
        />
      ))}
      {errs.length > 0 && (
        <div className="dp-warn" role="alert">
          {errs.join(" · ")}
        </div>
      )}
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onDone((r as { label: string | null }).label))} busy={act.busy} />
      <button className="btn pri big" disabled={act.busy || errs.length > 0} onClick={() => void submit()}>
        <Check size={24} aria-hidden />
        {act.busy ? "กำลังส่ง…" : "ส่งให้ กอ.ปภ."}
      </button>
    </Sheet>
  );
}
