import { CommandError } from "@/lib/command";
import { OUTCOMES } from "@/lib/dispatch";
import { createClient } from "@/utils/supabase/client";

/**
 * Summary report for the กอ.ปภ. (spec R7a): how many cases are left, how many were helped, per hazard / urgency / unit.
 * API: GET /api/reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD (dispatcher only, `to` is inclusive). FRONTEND_GUIDE §8c.
 * `open_cases` is every case that is still open right now (not limited to the dates); `totals` follow the dates.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export interface UnitStat {
  team_id: string;
  team: string;
  taken: number;
  dispatched: number;
  declined: number;
  problems: number;
  self_picked: number;
  avg_min_accept_to_arrive: number | null;
  avg_min_report_to_accept: number | null;
}

export interface OpenCase {
  code: string | null;
  units: string[];
  status: string;
  urgency: number;
  created_at: string;
  hazard_type: string;
}

export interface ReportSummary {
  from: string;
  to: string;
  center: string | null;
  totals: { received: number; taken: number; closed: number; merged: number; waiting: number; in_progress: number; people_helped: number };
  by_unit: UnitStat[];
  by_hazard: Record<string, number>;
  by_outcome: Record<string, number>;
  by_urgency: Record<string, number>;
  open_cases: OpenCase[];
  printed_by: string | null;
  generated_at: string;
}

export type SummaryFetcher = (from: string, to: string) => Promise<ReportSummary>;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const rec = (v: unknown): Record<string, number> =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, num(x)])) : {};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);

/** The API answer with every field present, so a missing one never crashes the page. */
export function normalizeSummary(raw: unknown): ReportSummary {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (r.totals && typeof r.totals === "object" ? r.totals : {}) as Record<string, unknown>;
  return {
    from: str(r.from),
    to: str(r.to),
    center: strOrNull(r.center),
    totals: {
      received: num(t.received),
      taken: num(t.taken),
      closed: num(t.closed),
      merged: num(t.merged),
      waiting: num(t.waiting),
      in_progress: num(t.in_progress),
      people_helped: num(t.people_helped),
    },
    by_unit: list(r.by_unit).map((u) => ({
      team_id: str(u.team_id),
      team: str(u.team),
      taken: num(u.taken),
      dispatched: num(u.dispatched),
      declined: num(u.declined),
      problems: num(u.problems),
      self_picked: num(u.self_picked),
      avg_min_accept_to_arrive: numOrNull(u.avg_min_accept_to_arrive),
      avg_min_report_to_accept: numOrNull(u.avg_min_report_to_accept),
    })),
    by_hazard: rec(r.by_hazard),
    by_outcome: rec(r.by_outcome),
    by_urgency: rec(r.by_urgency),
    open_cases: list(r.open_cases).map((c) => ({
      code: strOrNull(c.code),
      units: Array.isArray(c.units) ? c.units.filter((x): x is string => typeof x === "string") : [],
      status: str(c.status),
      urgency: num(c.urgency),
      created_at: str(c.created_at),
      hazard_type: str(c.hazard_type),
    })),
    printed_by: strOrNull(r.printed_by),
    generated_at: str(r.generated_at),
  };
}

export const fetchSummary: SummaryFetcher = async (from, to) => {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/reports/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, {
      headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
      cache: "no-store",
    });
  } catch {
    throw new CommandError("NETWORK", "network error", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CommandError(json.code ?? (res.status === 401 ? "UNAUTHORIZED" : "ERROR"), json.error ?? "เกิดข้อผิดพลาด", res.status);
  return normalizeSummary(json);
};

// ─── pure helpers ────────────────────────────────────────

/** YYYY-MM-DD of a moment in Thailand time (the API reads the dates as Thailand days). */
export const bangkokDate = (d: Date): string => d.toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });

/** The last `days` days ending today (days = 1 is just today). */
export function lastDays(days: number, now = new Date()): { from: string; to: string } {
  const to = bangkokDate(now);
  const start = new Date(now.getTime() - (days - 1) * 86_400_000);
  return { from: bangkokDate(start), to };
}

/** Open cases by what is happening: waiting for a unit / offered and not yet confirmed / being helped. */
export function openBreakdown(open: OpenCase[]): { waiting: number; offered: number; working: number } {
  let waiting = 0;
  let offered = 0;
  let working = 0;
  for (const c of open) {
    if (c.status === "pending") waiting += 1;
    else if (c.status === "dispatched") offered += 1;
    else working += 1;
  }
  return { waiting, offered, working };
}

export const OUTCOME_TH: Record<string, string> = Object.fromEntries(OUTCOMES.map((o) => [o.key, o.th]));
export const outcomeTh = (k: string): string => OUTCOME_TH[k] ?? k;

export const minutesTh = (m: number | null): string => (m === null ? "-" : `${Math.round(m)} นาที`);

/** "21 พฤศจิกายน 2569" for a YYYY-MM-DD date. */
export function thaiDate(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00+07:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
}

export const periodTh = (from: string, to: string): string => (from === to ? thaiDate(from) : `${thaiDate(from)} ถึง ${thaiDate(to)}`);

export const stampTh = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("th-TH", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
};
