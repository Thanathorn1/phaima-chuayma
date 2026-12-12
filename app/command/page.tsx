"use client";
import { CommandView } from "@/components/command/CommandView";
import { chatApi } from "@/lib/case-chat";
import { commandApi } from "@/lib/command";
import { useLogout } from "@/lib/logout";
import { loadMe, saveMe } from "@/lib/me";
import { loadUnitHistory } from "@/lib/unit-history";
/** กอ.ปภ. command screen (spec command-center R1, R2, R3). Needs a dispatcher account; proxy.ts sends signed-out visitors to /login. */
export default function CommandPage() {
  const logout = useLogout();
  return <CommandView source={commandApi} onLogout={logout} reportsHref="/command/reports" loadMe={loadMe} saveMe={saveMe} loadUnitHistory={loadUnitHistory} loadChat={chatApi.list} />;
}
