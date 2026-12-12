import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "@/utils/supabase/env";

/**
 * POST /api/mission-location — a crew member shares their phone's position from the mission link page on phaima-line
 * (Film, 27 Nov 2026). Body: { token, lat, lng, accuracy?, heading? }. The secret link token is the only credential;
 * the DB function mission_report_location checks it and the job state (no login, anon key, nothing else exposed).
 * Called cross-site from the LINE app, so only that origin is allowed.
 */
const ALLOWED = new Set(["https://phaima-line.vercel.app"]);

function cors(origin: string | null): Record<string, string> {
  return origin && ALLOWED.has(origin)
    ? { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" }
    : { vary: "origin" };
}

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: Request) {
  const headers = { "content-type": "application/json", ...cors(req.headers.get("origin")) };
  let b: { token?: unknown; lat?: unknown; lng?: unknown; accuracy?: unknown; heading?: unknown };
  try {
    b = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "VALIDATION" }), { status: 400, headers });
  }
  const token = typeof b.token === "string" ? b.token : "";
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!/^[0-9a-f]{64}$/.test(token) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return new Response(JSON.stringify({ error: "VALIDATION" }), { status: 400, headers });
  }
  const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);
  const sb = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.rpc("mission_report_location", {
    p_token: token,
    p_lat: lat,
    p_lng: lng,
    p_accuracy_m: int(b.accuracy),
    p_heading: int(b.heading),
  });
  if (error) {
    const code = /NOT_FOUND/.test(error.message) ? 404 : /INVALID_STATE/.test(error.message) ? 409 : /VALIDATION/.test(error.message) ? 400 : 502;
    return new Response(JSON.stringify({ error: code === 404 ? "NOT_FOUND" : code === 409 ? "INVALID_STATE" : code === 400 ? "VALIDATION" : "FAILED" }), { status: code, headers });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
