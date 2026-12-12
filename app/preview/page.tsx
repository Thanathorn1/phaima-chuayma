import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewClient } from "./client";

/** Dev-only: renders the dashboard with mock data so the UI can be compared with the Figma mock without logging in. */
export default async function PreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!PREVIEW_ON) notFound();
  const q = await searchParams;
  return <PreviewClient tab={q.tab} sel={q.sel} as={q.as} v={q.v} offline={q.offline === "1"} team={q.team === "1"} />;
}
