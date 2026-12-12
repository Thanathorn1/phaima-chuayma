"use client";
import { useEffect, useRef } from "react";
import "./command.css";
import "./panels.css";

/** A pop-up that asks before something that cannot be undone from the screen. Cancel has the focus, so Enter never confirms by accident. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "ยกเลิก",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className="cf-back" onClick={() => !busy && onCancel()}>
      <div className="cf" role="alertdialog" aria-modal="true" aria-labelledby="cf-t" aria-describedby="cf-b" onClick={(e) => e.stopPropagation()}>
        <h2 id="cf-t">{title}</h2>
        <p id="cf-b">{body}</p>
        <div className="cf-act">
          <button ref={cancelRef} type="button" className="cc-btn" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={`cc-btn ${danger ? "danger" : "primary"}`} disabled={busy} onClick={onConfirm}>
            {busy ? "กำลังดำเนินการ…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
