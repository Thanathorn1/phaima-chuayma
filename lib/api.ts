import { createClient } from "@/utils/supabase/client";
import { ERROR_TH } from "./labels";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
  get thai() {
    return ERROR_TH[this.code] ?? this.message;
  }
}

/** All writes go through the NestJS API with the user's Supabase access token. Reads use Supabase directly (RLS). */
async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("NETWORK", "network error", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (res.status === 404 && !json.code) throw new ApiError("NOT_IMPLEMENTED", "endpoint not found", 404);
  if (!res.ok) throw new ApiError(json.code ?? "ERROR", json.error ?? "เกิดข้อผิดพลาด", res.status);
  return json as T;
}

const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body);
const get = <T>(path: string) => request<T>("GET", path);

export type NewMember = { name: string; phone: string; email: string; role: "leader" | "member" };

export const api = {
  /**
   * NOT IN THE API YET (ask อั้ม). Adding a member needs a Supabase Auth user, which only the
   * backend can create with the service role. Proposed contract:
   *   POST /api/team/members  body NewMember  → 201 Member · 403 NOT_LEADER
   * The backend should create the auth user (invite email) and insert `members` with the
   * leader's team_id. Until it exists the call returns 404 and the UI shows ERROR_TH.NOT_IMPLEMENTED.
   */
  addMember: (m: NewMember) => post("/team/members", m),
  accept: (id: string) => post(`/cases/${id}/accept`),
  backup: (id: string, backup_note: string) => post(`/cases/${id}/backup`, { backup_note }),
  join: (id: string) => post(`/cases/${id}/join`),
  assign: (id: string, member_id: string) => post(`/cases/${id}/assign`, { member_id }),
  update: (id: string, note: string) => post(`/cases/${id}/updates`, { note }),
  close: (id: string) => post(`/cases/${id}/close`),
  /** Possible duplicate cases waiting for a person to decide (อั้ม: GET /api/merge-suggestions?status=pending). */
  mergeSuggestions: () => get<unknown>("/merge-suggestions?status=pending"),
  confirmMerge: (id: string) => post(`/merge-suggestions/${id}/confirm`),
  rejectMerge: (id: string) => post(`/merge-suggestions/${id}/reject`),
};
