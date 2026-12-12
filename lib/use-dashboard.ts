"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/utils/supabase/client";
import type { Assignment, Case, CaseUnit, Member, Team, Update } from "./types";

export type CaseFull = Case & {
  case_units: (CaseUnit & { team: Team | null })[];
  case_updates: (Update & { member: { name: string } | null })[];
  case_assignments: (Assignment & { member: { name: string } | null })[];
};
export type Me = Member & { team: Team };

const CASE_SELECT = `*,
  case_units(*, team:teams(*)),
  case_updates(*, member:members(name)),
  case_assignments(*, member:members!case_assignments_member_id_fkey(name))`;

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}

/** Re-render every 30 s so "รอแล้ว X นาที" stays current. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useDashboardData() {
  const supabase = useMemo(() => createClient(), []);
  const [me, setMe] = useState<Me | null>(null);
  const [cases, setCases] = useState<CaseFull[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [noMember, setNoMember] = useState(false);
  const meRef = useRef<Me | null>(null);

  const load = useCallback(async () => {
    try {
      if (!meRef.current) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) return;
        const { data: m, error: mErr } = await supabase
          .from("members")
          // !members_team_id_fkey: since migration 20261119060000 teams.registered_by also points at members,
          // so a bare team:teams(*) is ambiguous (PGRST201) and the whole dashboard failed to load
          .select("*, team:teams!members_team_id_fkey(*)")
          .eq("auth_user_id", auth.user.id)
          .maybeSingle();
        if (mErr) throw mErr;
        if (!m) {
          setNoMember(true);
          return;
        }
        meRef.current = m as unknown as Me;
        setMe(meRef.current);
      }
      const [c, t, mem] = await Promise.all([
        supabase.from("cases").select(CASE_SELECT).neq("status", "done").order("created_at", { ascending: true }),
        supabase.from("teams").select("*"),
        supabase.from("members").select("*"),
      ]);
      if (c.error) throw c.error;
      if (t.error) throw t.error;
      if (mem.error) throw mem.error;
      setCases(c.data as unknown as CaseFull[]);
      setTeams(t.data as Team[]);
      setMembers(mem.data as Member[]);
      setLastSync(new Date());
      setError(null);
    } catch (e) {
      // Supabase errors are plain objects, not Error: show their message so a failure is diagnosable
      const msg = e instanceof Error ? e.message : typeof (e as { message?: unknown })?.message === "string" ? (e as { message: string }).message : "";
      setError(msg || "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 300);
    };
    const channel = supabase
      .channel("dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "cases" }, debounced)
      .on("postgres_changes", { event: "*", schema: "public", table: "case_units" }, debounced)
      .on("postgres_changes", { event: "*", schema: "public", table: "case_updates" }, debounced)
      .subscribe();
    // case_assignments is not in the realtime publication, so poll as a fallback.
    const poll = setInterval(() => void load(), 30000);
    const onOnline = () => void load();
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("online", onOnline);
      void supabase.removeChannel(channel);
    };
  }, [load, supabase]);

  return { me, cases, teams, members, loading, error, lastSync, noMember, refresh: load };
}

const WIDE_QUERY = "(min-width: 1024px)";

/** true on iPad landscape and larger. Matches the 1023px breakpoint in figma-match.css. */
export function useIsWide() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE_QUERY);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

/** When the lead team accepted the case (from case_units), or null while pending. */
export const acceptedAt = (c: CaseFull) => (c.status === "pending" ? null : (c.case_units.find((u) => u.role === "lead")?.assigned_at ?? null));

/** Sort for the queue: most urgent first, then longest waiting. */
export const byUrgencyThenAge = (a: Case, b: Case) =>
  b.urgency - a.urgency || new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
