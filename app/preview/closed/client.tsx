"use client";
import { useState } from "react";
import { ClosedCases } from "@/components/closed/ClosedCases";
import { buildClosedMock } from "@/lib/closed-mock";

export function ClosedPreview({ scope }: { scope: "all" | "ours" }) {
  const [data] = useState(() => buildClosedMock(Date.now()));
  return <ClosedCases data={data} initialScope={scope} backHref="/preview" />;
}
