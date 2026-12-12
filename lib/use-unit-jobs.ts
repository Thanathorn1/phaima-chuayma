"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { ApiError } from "./api";
import { clockFromEvent, DEVICE_CLOCK, errorTh, type Clock, type Dispatch } from "./dispatch";
import { serverClock, unitApi, type MyTeam } from "./dispatch-api";
import type { Member } from "./types";

/** Safety net next to Realtime (LINE / phone browsers drop the socket when the screen sleeps). */
const POLL_MS = 20_000;

export type CancelledJob = { id: string; code: string | null; summary: string | null; reason: string | null; at: number };

export interface UnitData {
  me: Member | null;
  team: MyTeam | null;
  /** open jobs of the unit, newest offers first */
  jobs: Dispatch[];
  clock: Clock;
  loading: boolean;
  error: string | null;
  noMember: boolean;
  /** bumps when a new offer arrives (the screen plays a sound) */
  newOfferAt: number;
  /** jobs the centre cancelled since the page opened (newest first): the screen rings and shows them until closed */
  cancelled: CancelledJob[];
  dismissCancelled: () => void;
  refresh: () => Promise<void>;
}

const order = (a: Dispatch, b: Dispatch) =>
  Number(b.status === "offered") - Number(a.status === "offered") || b.updated_at.localeCompare(a.updated_at);

/**
 * The unit's jobs from Aum's API (GET /api/dispatches?state=open + GET /api/team), refreshed by Supabase Realtime on
 * `case_dispatches` for our team (staff RLS) and by polling. The clock for the 3-minute countdown comes from the
 * server when it can (GET /api/health `now`), else from the first Realtime offer, else the phone ("estimate").
 */
export function useUnitJobs(previewMe?: Member): UnitData {
  const supabase = useMemo(() => createClient(), []);
  const [me, setMe] = useState<Member | null>(null);
  const [team, setTeam] = useState<MyTeam | null>(null);
  const [jobs, setJobs] = useState<Dispatch[]>([]);
  const [clock, setClock] = useState<Clock>(DEVICE_CLOCK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noMember, setNoMember] = useState(false);
  const [newOfferAt, setNewOfferAt] = useState(0);
  const seenOffers = useRef<Set<string> | null>(null);
  const [cancelled, setCancelled] = useState<CancelledJob[]>([]);
  // the open jobs of the last load: a job that leaves the list is checked once (centre cancel vs our own finish)
  const prevJobs = useRef<Map<string, Dispatch>>(new Map());
  const meRef = useRef<Member | null>(null);

  const load = useCallback(async () => {
    try {
      // /preview/unit: the mock member, no sign-in (unitApi is answered by lib/unit-mock.ts)
      if (previewMe && !meRef.current) {
        meRef.current = previewMe;
        setMe(previewMe);
      }
      if (!meRef.current) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) return;
        const { data: m, error: e } = await supabase.from("members").select("*").eq("auth_user_id", auth.user.id).maybeSingle();
        if (e) throw e;
        if (!m) {
          setNoMember(true);
          return;
        }
        meRef.current = m as Member;
        setMe(meRef.current);
      }
      const [t, j] = await Promise.all([unitApi.team(), unitApi.openJobs()]);
      const sorted = [...j].sort(order);
      // a sound for offers we have not seen yet (not on the first load: those were waiting already)
      const offers = sorted.filter((d) => d.status === "offered").map((d) => d.id);
      if (seenOffers.current && offers.some((id) => !seenOffers.current!.has(id))) setNewOfferAt(Date.now());
      seenOffers.current = new Set([...(seenOffers.current ?? []), ...offers]);
      // a job that was open and is gone: ask the case's jobs whether the centre cancelled it
      // (our own finish or decline leaves it "completed" / "declined", which does not ring)
      const gone = [...prevJobs.current.values()].filter((d) => !sorted.some((x) => x.id === d.id));
      prevJobs.current = new Map(sorted.map((d) => [d.id, d]));
      if (gone.length && !previewMe) {
        void Promise.all(
          gone.map((d) =>
            unitApi.jobsOfCase(d.case_id).then(
              (list) => ({ d, now: list.find((x) => x.id === d.id) }),
              () => ({ d, now: undefined }),
            ),
          ),
        ).then((rows) => {
          const hit = rows
            .filter((r) => r.now?.status === "cancelled")
            .map((r) => ({ id: r.d.id, code: r.d.case?.code ?? null, summary: r.d.case?.summary ?? null, reason: r.now?.decline_reason ?? null, at: Date.now() }));
          if (hit.length) setCancelled((cur) => [...hit, ...cur.filter((c) => !hit.some((h) => h.id === c.id))].slice(0, 5));
        });
      }
      setTeam(t);
      setJobs(sorted);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? errorTh(e.code, e.message) : e instanceof Error ? e.message : "โหลดงานไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [supabase, previewMe]);

  // server clock once at start (only works after Aum adds `now` to /api/health)
  useEffect(() => {
    let off = false;
    void serverClock().then((c) => !off && c && setClock(c));
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const poll = setInterval(() => void load(), POLL_MS);
    const onBack = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("online", onBack);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("online", onBack);
    };
  }, [load]);

  const teamId = previewMe ? undefined : me?.team_id; // no Realtime in the preview
  useEffect(() => {
    if (!teamId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(`unit-jobs-${teamId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "case_dispatches", filter: `team_id=eq.${teamId}` }, (msg) => {
        const row = msg.new as Partial<Dispatch> | undefined;
        // fallback clock: an offer reaches us a moment after the server wrote created_at
        if (msg.eventType === "INSERT" && row?.status === "offered" && row.created_at) {
          const c = clockFromEvent(row.created_at, Date.now());
          if (c) setClock((cur) => (cur.source === "server" ? cur : c));
        }
        clearTimeout(timer);
        timer = setTimeout(() => void load(), 250);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [teamId, supabase, load]);

  const dismissCancelled = useCallback(() => setCancelled([]), []);
  return { me, team, jobs, clock, loading, error, noMember, newOfferAt, cancelled, dismissCancelled, refresh: load };
}
