"use client";

import { useMemo, useState } from "react";
import { DashboardView, type Tab } from "@/components/DashboardView";
import { buildMock } from "@/lib/mock";

export function PreviewClient({
  tab,
  sel,
  as,
  v,
  offline,
  team,
}: {
  tab?: string;
  sel?: string;
  as?: string;
  v?: string;
  offline: boolean;
  team: boolean;
}) {
  const [data] = useState(() =>
    buildMock(Date.now(), as === "member" ? "member" : "leader", v === "accepted" || v === "support" ? v : undefined),
  );
  // Duplicate suggestion between two cases of the mock set (same house reported twice).
  const suggestions = useMemo(() => {
    const a = data.cases.find((c) => c.id === "c6");
    const b = data.cases.find((c) => c.id === "c1");
    if (!a || !b) return [];
    return [{ id: "ms1", case_a_id: a.id, case_b_id: b.id, distance_m: 40, time_diff_min: 28, match_reasons: ["ห่างกัน 40 ม.", "ข้อความคล้ายกัน"], status: "pending" as const, created_at: a.created_at, case_a: a, case_b: b }];
  }, [data.cases]);
  return (
    <DashboardView
      data={data}
      forceOffline={offline}
      initialTab={tab as Tab | undefined}
      initialSelected={sel ?? null}
      initialTeamOpen={team}
      previewSuggestions={suggestions}
    />
  );
}
