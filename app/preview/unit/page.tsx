import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewUnit } from "./client";
/** The unit leader's /unit screen with mock data (lib/unit-mock.ts), no login. Off with NEXT_PUBLIC_PREVIEW_OFF=1. */
export const metadata: Metadata = { title: "ตัวอย่าง: งานของหน่วย · ภัยมา-ช่วยมา" };
/** ?taken=1: the centre has moved our problem job to another unit (the finish button must show "!"). */
export default async function PreviewUnitPage({ searchParams }: { searchParams: Promise<{ taken?: string }> }) {
  if (!PREVIEW_ON) notFound();
  const { taken } = await searchParams;
  return <PreviewUnit role="leader" taken={taken === "1"} />;
}
