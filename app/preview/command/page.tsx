import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewCommand } from "./client";

/** The กอ.ปภ. screen with in-memory mock data (lib/command-mock.ts), no login needed. Off with NEXT_PUBLIC_PREVIEW_OFF=1. */
export default async function PreviewCommandPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!PREVIEW_ON) notFound();
  const q = await searchParams;
  return <PreviewCommand problem={q.problem === "1"} late={q.problem === "late"} center={q.center} />;
}
