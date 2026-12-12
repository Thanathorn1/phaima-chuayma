/**
 * How the backend calls the AI service (21 Nov): CLASSIFY_URL now points at phaima-ai-proxy, a Lambda Function URL in
 * front of the PhaimaClassify runtime on Amazon Bedrock AgentCore. The URL is public, so every call carries the
 * x-classify-key header (CLASSIFY_KEY, kept in Vercel env, never in code or logs). Without CLASSIFY_KEY no header is sent,
 * so an old CLASSIFY_URL (Donnie's Mac) still works.
 * CLASSIFY_TIMEOUT_MS: how long to wait before using the keyword rules. A cold start (Lambda + runtime) can take ~9 s,
 * a warm call ~2 s, so the default is 12 s. Clamped to 1–25 s (Vercel cuts the whole request at 30 s).
 */
export const CLASSIFY_TIMEOUT_DEFAULT_MS = 12_000;
const MIN_MS = 1_000;
const MAX_MS = 25_000;

export function classifyTimeoutMs(raw: string | undefined): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return CLASSIFY_TIMEOUT_DEFAULT_MS;
  return Math.min(MAX_MS, Math.max(MIN_MS, Math.round(n)));
}

export function classifyHeaders(key: string | undefined): Record<string, string> {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  const k = (key ?? '').trim();
  if (k) h['x-classify-key'] = k;
  return h;
}
