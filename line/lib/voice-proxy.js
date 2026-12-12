// Shared bits of the two voice proxies (api/transcribe.js, api/voice-clean.js). Donnie for Film. Pure, tested.

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Vercel accepts request bodies up to 4.5 MB; the STT server up to 5 MB. A piece is ≤ 15 s (~100 KB), so 4 MB is plenty. */
export const MAX_PIECE_BYTES = 4 * 1024 * 1024;
const AUDIO_TYPES = /^(audio\/(webm|mp4|x-m4a|m4a|aac|ogg|mpeg|wav|x-wav)|video\/(webm|mp4))(;.*)?$/i;

/** null if the uploaded piece is acceptable, else {status, code, error}. */
export function pieceOk(audio) {
  if (!audio || typeof audio === 'string' || typeof audio.size !== 'number') return { status: 400, code: 'BAD_REQUEST', error: 'no audio' };
  if (audio.size === 0) return { status: 400, code: 'BAD_REQUEST', error: 'empty audio' };
  if (audio.size > MAX_PIECE_BYTES) return { status: 413, code: 'TOO_LARGE', error: 'ท่อนเสียงใหญ่เกินไป' };
  if (audio.type && !AUDIO_TYPES.test(audio.type)) return { status: 415, code: 'NOT_AUDIO', error: 'not audio' };
  return null;
}

/** Best-effort per-user limit (per serverless instance): 15 s pieces plus topic checks stay well under this. */
const LIMIT = 120;
const WINDOW_MS = 10 * 60 * 1000;
const seen = new Map();
export function allow(userId, now = Date.now()) {
  if (seen.size > 5000) seen.clear();
  const s = seen.get(userId);
  if (!s || now - s.since > WINDOW_MS) {
    seen.set(userId, { n: 1, since: now });
    return true;
  }
  s.n += 1;
  return s.n <= LIMIT;
}

/**
 * Is our STT server usable right now? Not configured = no call. `healthOk(url)` returns true when {url}/health answers ok.
 * The page asks this before the first tap, so it never records for a server that is down.
 */
export async function sttReadiness(env, healthOk) {
  if (!env.WHISPER_URL || !env.STT_SHARED_SECRET) return { ready: false, why: 'not_configured' };
  try {
    return (await healthOk(`${env.WHISPER_URL.replace(/\/+$/, '')}/health`)) ? { ready: true } : { ready: false, why: 'down' };
  } catch {
    return { ready: false, why: 'down' };
  }
}
