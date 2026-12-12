"use client";
import { JobCard } from "@/components/dispatch/JobCard";
import type { Dispatch } from "@/lib/dispatch";
import "@/components/dispatch/dispatch.css";

const iso = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();

/** Noon's job card preview (was /preview/unit): a job with a problem; ?taken=1 = the centre moved it to another unit. */
export function PreviewUnitJob({ taken }: { taken: boolean }) {
  const d: Dispatch = {
    id: "d1", case_id: "c3", team_id: "u2", status: "problem", self_pick: false, respond_by: null, people: 4,
    equipment: [{ item: "boat", qty: 1 }], note: null, status_note: "เรือเสีย", decline_reason: null, outcome: null, destination: null,
    created_at: iso(40), updated_at: iso(2), accepted_at: iso(35), en_route_at: iso(30), on_scene_at: null, transporting_at: null, completed_at: null,
    last_lat: null, last_lng: null, last_seen_at: null, replaced_by: taken ? "ทีมกู้ภัยเมืองใหม่" : null,
    case: { id: "c3", code: "เชียงใหม่ · สันทราย · 015", summary: "เด็กติดบนหลังคา", status: "problem", hazard_type: "flood", urgency: 5, lat: 18.865, lng: 99.02, address: "หมู่ 3 ต.หนองหาร" },
  };
  return (
    <main className="dp">
      <JobCard
        d={d} leader gpsHere={false} gps={{ kind: "off" }} onGpsHere={() => {}} mission={null} onMission={() => {}}
        onChanged={() => {}} onDeparted={() => {}} onEnded={() => {}}
      />
    </main>
  );
}
