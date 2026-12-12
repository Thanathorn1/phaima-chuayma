import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewUnitJob } from "./client";

/** The job card of /unit with a mock job, no login. ?taken=1 = the centre has moved the job to another unit. */
export default async function PreviewUnitJobPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!PREVIEW_ON) notFound();
  const q = await searchParams;
  return <PreviewUnitJob taken={q.taken === "1"} />;
}
