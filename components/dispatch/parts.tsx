"use client";
import { Minus, Plus, RotateCcw } from "lucide-react";

/** Big − n + control, one hand. `max` null = no limit known. */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max,
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max: number | null;
  hint?: string;
}) {
  const top = max ?? 500;
  return (
    <div className="dp-step">
      <div>
        <div className="dp-step-label">{label}</div>
        {hint && <div className="muted dp-step-hint">{hint}</div>}
      </div>
      <div className="dp-step-ctl">
        <button type="button" aria-label={`ลด${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          <Minus size={24} aria-hidden />
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`เพิ่ม${label}`} disabled={value >= top} onClick={() => onChange(Math.min(top, value + 1))}>
          <Plus size={24} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Error line with "ลองใหม่" when the same request can be sent again. */
export function ActionError({ error, canRetry, onRetry, busy }: { error: string | null; canRetry: boolean; onRetry: () => void; busy: boolean }) {
  if (!error) return null;
  return (
    <div className="dp-err" role="alert">
      <span>{error}</span>
      {canRetry && (
        <button type="button" className="btn sec" disabled={busy} onClick={onRetry}>
          <RotateCcw size={18} aria-hidden />
          ลองใหม่
        </button>
      )}
    </div>
  );
}
