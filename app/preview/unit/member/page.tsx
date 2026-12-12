import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewUnit } from "../client";
/** A crew member on the /unit screen with mock data: status buttons on, accept / decline / complete off. */
export const metadata: Metadata = { title: "ตัวอย่าง: ลูกทีม · ภัยมา-ช่วยมา" };
export default function PreviewUnitMemberPage() {
  if (!PREVIEW_ON) notFound();
  return <PreviewUnit role="member" />;
}
