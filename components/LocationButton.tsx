"use client";

import { useState } from "react";
import { LocateFixed } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { getPosition, locationNote } from "@/lib/progress";

/**
 * "ส่งตำแหน่งของฉัน": reads GPS and posts it as a case update, so the leader and other teams
 * see where this person is on the map (requested by the team, 17 Nov). Works with today's API.
 */
export function LocationButton({
  caseId,
  online,
  onSent,
  notify,
  className = "btn sec",
}: {
  caseId: string;
  online: boolean;
  onSent: () => void;
  notify: (m: string, err?: boolean) => void;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "gps" | "send">("idle");

  async function send() {
    try {
      setState("gps");
      const pos = await getPosition();
      setState("send");
      await api.update(caseId, locationNote(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy));
      notify("ส่งตำแหน่งแล้ว");
      onSent();
    } catch (e) {
      notify(e instanceof ApiError ? e.thai : e instanceof Error ? e.message : "ส่งตำแหน่งไม่สำเร็จ", true);
    } finally {
      setState("idle");
    }
  }

  return (
    <button className={className} disabled={!online || state !== "idle"} onClick={send}>
      <LocateFixed size={20} aria-hidden />
      {state === "gps" ? "กำลังหาตำแหน่ง…" : state === "send" ? "กำลังส่ง…" : "ส่งตำแหน่งของฉัน"}
    </button>
  );
}
