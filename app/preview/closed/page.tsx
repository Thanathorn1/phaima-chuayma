import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { ClosedPreview } from "./client";

/** Dev-only: the closed-cases page with mock data, no login (same rule as /preview). */
export default async function ClosedPreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!PREVIEW_ON) notFound();
  const q = await searchParams;
  return <ClosedPreview scope={q.scope === "ours" ? "ours" : "all"} />;
}
