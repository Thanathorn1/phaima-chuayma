"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DashboardView } from "@/components/DashboardView";
import { useDashboardData } from "@/lib/use-dashboard";

export default function DashboardPage() {
  const data = useDashboardData();
  const router = useRouter();
  const role = (data.me as { role?: string } | null)?.role;
  // the กอ.ปภ. account has no team: its home is the command screen, not "งานของฉัน" (it showed up as "ลูกทีม")
  // a unit leader's home is /unit: jobs come from the กอ.ปภ., not from this old self-pick queue (FLOW.md)
  const home = role === "dispatcher" ? "/command" : role === "leader" ? "/unit" : null;
  useEffect(() => {
    if (home) router.replace(home);
  }, [home, router]);
  if (home) return null;
  return <DashboardView data={data} />;
}
