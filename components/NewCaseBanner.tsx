"use client";

import { AlertTriangle, X } from "lucide-react";

export type NewCaseAlert = { id: string; title: string; urgency: number };

/**
 * New-case alerts as cards in the top-right corner (like most platforms). A card stays until the user
 * opens the case or dismisses it. Sound and system notifications are armed on the first tap (no buttons).
 */
export function NewCaseBanner({
  alerts,
  onOpen,
  onDismiss,
}: {
  alerts: NewCaseAlert[];
  onOpen: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="alertstack" aria-live="assertive">
      {alerts.map((a) => (
        <div key={a.id} className={`alertbar${a.urgency >= 5 ? " crit" : ""}`} role="alert">
          <div className="ahead">
            <AlertTriangle size={22} aria-hidden />
            <b>เคสใหม่ · ด่วน {a.urgency}</b>
            <button type="button" className="xbtn" aria-label="ปิดการแจ้งเตือน" onClick={() => onDismiss(a.id)} style={{ marginLeft: "auto" }}>
              <X size={22} aria-hidden />
            </button>
          </div>
          <div className="atxt">{a.title}</div>
          <button type="button" className="btn sec" onClick={() => onOpen(a.id)}>
            ดูเคสนี้
          </button>
        </div>
      ))}
    </div>
  );
}
