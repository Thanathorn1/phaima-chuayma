import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewReports } from "./client";

/** Dev-only: the "reports from units" page with mock data (lib/reports-mock.ts), no login needed. 404 in production. */
export default function PreviewReportsPage() {
  if (!PREVIEW_ON) notFound();
  return <PreviewReports />;
}
