import { createClient } from "@/utils/supabase/client";
import { ApiError } from "./api";
import { clockFrom, type Clock, type DeclineReason, type Destination, type Dispatch, type EquipmentLeft, type EquipmentQty, type Outcome, type StepStatus } from "./dispatch";

/**
 * Calls for the unit screen (/unit), exactly as in backend/FRONTEND_GUIDE.md 8c (Aum). Every call carries the
 * signed-in leader's Supabase token; who may do what is checked in SQL. No mock data here.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type UnitMock = (method: "GET" | "POST" | "PATCH", path: string, body?: unknown) => Promise<unknown>;
let mock: UnitMock | null = null;
/** /preview/unit only: answer every unitApi call from memory (lib/unit-mock.ts). Nothing goes to the API. */
export function setUnitMock(m: UnitMock | null) {
  mock = m;
}

async function call<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  if (mock) return (await mock(method, path, body)) as T;
  const {
    data: { session },
  } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("NETWORK", "network error", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.code ?? "ERROR", json.error ?? "", res.status);
  return json as T;
}

export interface MyTeam {
  id: string;
  name: string;
  people_total: number | null;
  status: string;
  lat: number | null;
  lng: number | null;
  equipment: EquipmentLeft[];
  /** photo of the base (short-lived signed link) and when it was taken; null = none yet */
  base_photo_url?: string | null;
  base_photo_at?: string | null;
}

export interface AcceptResult {
  dispatch: Dispatch;
  role: "lead" | "support";
  label: string | null;
  mission_token: string | null;
  mission_url: string | null;
}

export const unitApi = {
  /** the unit's open jobs (offered, requested, accepted … problem) with the case */
  openJobs: () => call<Dispatch[]>("GET", "/dispatches?state=open"),
  /** a job by status (e.g. to see one that just ended) */
  jobsOfCase: (caseId: string) => call<Dispatch[]>("GET", `/dispatches?case_id=${encodeURIComponent(caseId)}`),
  /** own team + equipment [{item,total,in_use,left}] */
  team: () => call<MyTeam>("GET", "/team"),
  /** leader sets the unit's base (standby point): PATCH /team {lat, lng}; the centre then sees the unit in nearest-unit lists */
  setBase: (lat: number, lng: number) => call<MyTeam>("PATCH", "/team", { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }),
  destinations: () => call<Destination[]>("GET", "/destinations"),
  accept: (id: string, people: number, equipment: EquipmentQty[]) =>
    call<AcceptResult>("POST", `/dispatches/${id}/accept`, { people, ...(equipment.length && { equipment }) }),
  /** people + equipment for an accepted job, before leaving (self-picked job, or a change); the centre sees what is left */
  crew: (id: string, people: number, equipment: EquipmentQty[]) =>
    call<{ dispatch: Dispatch; label: string | null }>("POST", `/dispatches/${id}/crew`, { people, equipment }),
  /** photo of the base: 1) signed upload link 2) PUT 3) done */
  basePhotoStart: (contentType: string, sizeBytes: number) =>
    call<{ path: string; upload: { method: "PUT"; url: string; headers: Record<string, string> } }>("POST", "/team/base-photo", { content_type: contentType, size_bytes: sizeBytes }),
  basePhotoDone: (path: string) => call<{ base_photo_url: string | null; base_photo_at: string }>("POST", "/team/base-photo/done", { path }),
  decline: (id: string, reason: DeclineReason, note?: string) =>
    call<Dispatch>("POST", `/dispatches/${id}/decline`, { reason, ...(note && { note }) }),
  status: (id: string, status: StepStatus, note?: string) =>
    call<Dispatch>("POST", `/dispatches/${id}/status`, { status, ...(note && { note }) }),
  complete: (
    id: string,
    body: { outcome: Outcome; destination_id?: string; destination?: string; people_helped?: number; note?: string },
  ) => call<{ dispatch: Dispatch; case: unknown; case_closed: boolean }>("POST", `/dispatches/${id}/complete`, body),
  /** GPS; 409 = the job is no longer open, stop sending */
  location: (id: string, p: { lat: number; lng: number; accuracy_m?: number; heading?: number }) =>
    call<{ ok: boolean; at: string }>("POST", `/dispatches/${id}/location`, p),
  missionLink: (id: string) => call<{ mission_token: string; mission_url: string | null }>("POST", `/dispatches/${id}/mission-link`),
};

/**
 * Server clock for the 3-minute countdown. Uses GET /api/health → {ok, now} once Aum adds `now` (Blockers board,
 * 20 Nov). Today health has no time, so this returns null and the screen falls back (Realtime created_at, else the
 * phone clock) and says "เวลาโดยประมาณ".
 */
export async function serverClock(): Promise<Clock | null> {
  if (mock) return null;
  try {
    const sent = Date.now();
    const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
    const received = Date.now();
    const j = (await res.json().catch(() => ({}))) as { now?: unknown };
    return typeof j.now === "string" ? clockFrom(j.now, sent, received) : null;
  } catch {
    return null;
  }
}
