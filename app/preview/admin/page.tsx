import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { PreviewAdmin } from "./client";

/** Dev-only: the member management page with mock data (lib/admin-mock.ts), no login needed. 404 in production. */
export default function PreviewAdminPage() {
  if (!PREVIEW_ON) notFound();
  return <PreviewAdmin />;
}
