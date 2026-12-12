"use client";
/**
 * Closed cases (status = done), for the "เคสที่ปิดแล้ว" page (Donnie, 19 Nov). Read-only: reads go straight to Supabase under RLS,
 * the same way use-dashboard.ts reads open cases. Nothing here writes.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { isLocationNote } from "./progress";
import type { Team } from "./types";
import type { CaseFull, Me } from "./use-dashboard";

export const CLOSED_LIMIT = 200; // newest first; enough for a demo day, keeps the page fast on an iPad
const CLOSED_SELECT = `*,
  case_units(*, team:teams(*)),
  case_updates(*, member:members(name)),
  case_assignments(*, member:members!case_assignments_member_id_fkey(name))`;

export type ClosedScope = "all" | "ours";

/** When the case was closed. Older rows may have no closed_at, so fall back to the last update. */
export const closedAt = (c: CaseFull) => c.closed_at ?? c.updated_at;
/** Minutes from the report to closing. */
export const openMinutes = (c: CaseFull) => Math.max(0, Math.round((new Date(closedAt(c)).getTime() - new Date(c.created_at).getTime()) / 60000));
export const leadTeam = (c: CaseFull): Team | null => c.case_units.find((u) => u.role === "lead")?.team ?? null;
export const supportTeams = (c: CaseFull): Team[] => c.case_units.filter((u) => u.role === "support").map((u) => u.team).filter((t): t is Team => !!t);
/** Our team worked on it: as the lead team or as a support team. */
export const isOurs = (c: CaseFull, teamId: string | undefined) => !!teamId && c.case_units.some((u) => u.team_id === teamId);
export const newestClosedFirst = (a: CaseFull, b: CaseFull) => closedAt(b).localeCompare(closedAt(a));

/** "วันนี้ 14:05", "เมื่อวาน 09:30", "17 พ.ย. 21:10" */
export function fmtClosed(iso: string, now = Date.now()) {
  const d = new Date(iso), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date(now)) - day(d)) / 86400000);
  const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (diff === 0) return `วันนี้ ${time}`;
  if (diff === 1) return `เมื่อวาน ${time}`;
  return `${d.toLocaleDateString("th-TH", { day: "numeric", month: "short" })} ${time}`;
}

export type TimelineEntry = { key: string; at: string; who: string; text: string };
/** What happened in the case, oldest first (a closed case reads as a story, start to end). */
export function closedTimeline(c: CaseFull): TimelineEntry[] {
  const items: TimelineEntry[] = [{ key: "reported", at: c.created_at, who: "ผู้แจ้ง", text: "แจ้งเหตุ" }];
  for (const u of c.case_units) items.push({ key: `cu-${u.id}`, at: u.assigned_at, who: u.team?.name ?? "ทีม", text: u.role === "lead" ? "รับเคส (ทีมหลัก)" : "เข้าร่วมเป็นทีมเสริม" });
  for (const u of c.case_units) if (u.arrived_at) items.push({ key: `ar-${u.id}`, at: u.arrived_at, who: u.team?.name ?? "ทีม", text: "ถึงจุดเกิดเหตุ" });
  for (const a of c.case_assignments) items.push({ key: `a-${a.id}`, at: a.assigned_at, who: "หัวหน้าทีม", text: `มอบงานให้ ${a.member?.name ?? "สมาชิก"}` });
  for (const u of c.case_updates) items.push({ key: `u-${u.id}`, at: u.created_at, who: u.member?.name ?? "สมาชิก", text: isLocationNote(u.note) ? "ส่งตำแหน่งล่าสุด" : u.note });
  items.push({ key: "closed", at: closedAt(c), who: leadTeam(c)?.name ?? "ทีมหลัก", text: "ปิดเคส" });
  return items.sort((a, b) => a.at.localeCompare(b.at));
}

/** The two lists the page shows. `ours` is the subset our team worked on. */
export function splitClosed(cases: CaseFull[], me: Me | null) {
  const all = [...cases].sort(newestClosedFirst);
  return { all, ours: all.filter((c) => isOurs(c, me?.team_id)) };
}

export function useClosedCases() {
  const supabase = useMemo(() => createClient(), []);
  const [me, setMe] = useState<Me | null>(null);
  const [cases, setCases] = useState<CaseFull[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const [m, c] = await Promise.all([
        supabase.from("members").select("*, team:teams!members_team_id_fkey(*)").eq("auth_user_id", auth.user.id).maybeSingle(),
        supabase.from("cases").select(CLOSED_SELECT).eq("status", "done").order("closed_at", { ascending: false, nullsFirst: false }).limit(CLOSED_LIMIT),
      ]);
      if (m.error) throw m.error;
      if (c.error) throw c.error;
      setMe((m.data as unknown as Me) ?? null);
      setCases(c.data as unknown as CaseFull[]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [supabase]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // a case closed elsewhere appears here without a reload
    const channel = supabase.channel("closed-cases").on("postgres_changes", { event: "UPDATE", schema: "public", table: "cases" }, () => void load()).subscribe();
    return () => void supabase.removeChannel(channel);
  }, [load, supabase]);
  return { me, cases, loading, error, refresh: load };
}
export type ClosedData = ReturnType<typeof useClosedCases>;
