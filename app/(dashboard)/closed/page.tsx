"use client";
import { ClosedCases } from "@/components/closed/ClosedCases";
import { useClosedCases } from "@/lib/closed";

/** /closed: every closed case, or only our team's (Donnie, 19 Nov). Read-only. */
export default function ClosedPage() {
  const data = useClosedCases();
  return <ClosedCases data={data} />;
}
