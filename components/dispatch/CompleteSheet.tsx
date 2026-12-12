"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2 } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { ApiError } from "@/lib/api";
import { errorTh, needsPlace, OUTCOMES, PLACE_KIND, type Destination, type Dispatch, type Outcome } from "@/lib/dispatch";
import { unitApi } from "@/lib/dispatch-api";
import { ActionError, Stepper } from "./parts";
import { useAction } from "./useAction";

const KIND_TH: Record<Destination["kind"], string> = { hospital: "โรงพยาบาล", shelter: "ศูนย์พักพิง", supply_point: "จุดแจกเสบียง", other: "อื่น ๆ" };
const STATUS_TH = { open: "เปิด", full: "เต็ม", closed: "ปิด" } as const;

/**
 * R6 "จบงาน": an outcome is required; hospital / shelter / handed over also need the place, picked from the centre's
 * list (R6b, only "เปิด" can be picked) or typed. People and equipment come back to base at once.
 */
export function CompleteSheet({
  d,
  onClose,
  onDone,
  handedTo,
}: {
  d: Dispatch;
  onClose: () => void;
  onDone: (closed: boolean) => void;
  /** the centre moved this job to another unit: start with "ส่งต่อหน่วยอื่น" and that unit's name */
  handedTo?: string;
}) {
  const [outcome, setOutcome] = useState<Outcome | null>(handedTo ? "handed_over" : null);
  const [destId, setDestId] = useState<string | null>(null);
  const [typed, setTyped] = useState(handedTo ?? "");
  const [helped, setHelped] = useState(0);
  const [note, setNote] = useState("");
  const [places, setPlaces] = useState<Destination[] | null>(null);
  const [placesErr, setPlacesErr] = useState<string | null>(null);
  const act = useAction(() => onDone(false));
  const place = outcome ? needsPlace(outcome) : false;

  useEffect(() => {
    let off = false;
    unitApi
      .destinations()
      .then((p) => !off && setPlaces(p))
      .catch((e) => !off && setPlacesErr(e instanceof ApiError ? errorTh(e.code, e.message) : "โหลดรายชื่อปลายทางไม่ได้ พิมพ์ชื่อแทนได้"));
    return () => {
      off = true;
    };
  }, []);

  const sorted = useMemo(() => {
    const want = outcome ? PLACE_KIND[outcome] : undefined;
    return [...(places ?? [])].sort(
      (a, b) => Number(b.kind === want) - Number(a.kind === want) || Number(a.status !== "open") - Number(b.status !== "open") || a.name.localeCompare(b.name, "th"),
    );
  }, [places, outcome]);

  const ready = !!outcome && (!place || !!destId || !!typed.trim());

  async function submit() {
    if (!ready || !outcome) return;
    const body = {
      outcome,
      ...(place && destId ? { destination_id: destId } : {}),
      ...(place && !destId && typed.trim() ? { destination: typed.trim() } : {}),
      ...(helped > 0 ? { people_helped: helped } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    const r = await act.run(() => unitApi.complete(d.id, body));
    if (r) onDone(r.case_closed);
  }

  return (
    <Sheet title="จบงาน" onClose={onClose} sub="คนและอุปกรณ์จะกลับมาว่างที่ฐานทันที">
      <div className="sh">ผลการช่วยเหลือ (ต้องเลือก)</div>
      <div className="choices">
        {OUTCOMES.map((o) => (
          <button key={o.key} className="choice" aria-pressed={outcome === o.key} onClick={() => setOutcome(o.key)}>
            {outcome === o.key && <Check size={20} aria-hidden />}
            {o.th}
          </button>
        ))}
      </div>
      {place && (
        <>
          <div className="sh">ปลายทาง (ต้องเลือก)</div>
          {placesErr && <div className="dp-warn">{placesErr}</div>}
          {places === null && !placesErr && <div className="muted">กำลังโหลดรายชื่อปลายทาง…</div>}
          <div className="dp-places">
            {sorted.map((p) => {
              const open = p.status === "open";
              return (
                <button
                  key={p.id}
                  className="choice"
                  aria-pressed={destId === p.id}
                  disabled={!open}
                  onClick={() => {
                    setDestId(p.id);
                    setTyped("");
                  }}
                >
                  {destId === p.id && <Check size={20} aria-hidden />}
                  <span>
                    {p.name}
                    <small className="muted">
                      {" "}
                      · {KIND_TH[p.kind]}
                      {!open && ` · ${STATUS_TH[p.status]}${p.status_note ? ` (${p.status_note})` : ""}`}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          <input
            className="input"
            maxLength={200}
            placeholder="ไม่อยู่ในรายชื่อ: พิมพ์ชื่อสถานที่"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (e.target.value) setDestId(null);
            }}
          />
        </>
      )}
      <Stepper label="ช่วยได้กี่คน" value={helped} max={10000} onChange={setHelped} hint="ไม่บังคับ" />
      <textarea className="input" rows={2} maxLength={500} placeholder="หมายเหตุ (ไม่บังคับ)" value={note} onChange={(e) => setNote(e.target.value)} />
      <ActionError error={act.error} canRetry={act.canRetry} onRetry={() => void act.retry().then((r) => r && onDone((r as { case_closed: boolean }).case_closed))} busy={act.busy} />
      <button className="btn dan big" disabled={act.busy || !ready} onClick={() => void submit()}>
        <CheckCircle2 size={24} aria-hidden />
        {act.busy ? "กำลังส่ง…" : "ยืนยันจบงาน"}
      </button>
    </Sheet>
  );
}
