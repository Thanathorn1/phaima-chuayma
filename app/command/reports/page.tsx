"use client";
import { ReportsView } from "@/components/command/ReportsView";
import { chatApi } from "@/lib/case-chat";
import { commandApi } from "@/lib/command";
import { useLogout } from "@/lib/logout";
import { fetchSummary } from "@/lib/report-summary";
/** Reports for the กอ.ปภ.: case summary (with Word download) and photos / videos from units. Needs a dispatcher account; proxy.ts sends signed-out visitors to /login. */
export default function CommandReportsPage() {
  const logout = useLogout();
  return <ReportsView source={commandApi} loadChat={chatApi.list} loadSummary={fetchSummary} backHref="/command" onLogout={logout} />;
}
