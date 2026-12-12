// POST /api/voice-clean — the report form asks which of the five topics the person has covered, and gets a cleaned
// text + form fields to OFFER (Donnie for Film, voice-intake §2-3). We add x-intake-key here; the browser never sees it.
// Body {t, text, mode?: "full" | "topics"}. Nothing is stored; the text is never logged.
import { readReportToken } from '../lib/line.js';
import { allow, json } from '../lib/voice-proxy.js';

const env = (k) => process.env[k] ?? '';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'bad json', code: 'BAD_REQUEST' });
  }
  const userId = readReportToken(body?.t, env('REPORT_TOKEN_SECRET'));
  if (!userId) return json(401, { error: 'ลิงก์หมดอายุ กรุณาเปิดฟอร์มใหม่จากแชท LINE', code: 'UNAUTHORIZED' });
  if (!allow(userId)) return json(429, { error: 'ถี่เกินไป รอสักครู่', code: 'RATE_LIMITED' });
  const text = typeof body.text === 'string' ? body.text.slice(0, 4000) : '';
  const mode = body.mode === 'topics' ? 'topics' : 'full';
  const url = env('VOICE_CLEAN_URL') || 'https://phaima-classify.vercel.app/api/voice/clean';
  // VOICE_CLEAN_URL may point at phaima-ai-proxy (<function url>/voice/clean, AgentCore, no Mac). It wants
  // x-classify-key = CLASSIFY_KEY, the same secret the backend uses. Without CLASSIFY_KEY the old header alone is sent.
  const headers = { 'content-type': 'application/json', 'x-intake-key': env('INTAKE_API_KEY') };
  if (env('CLASSIFY_KEY')) headers['x-classify-key'] = env('CLASSIFY_KEY');
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, source: 'web_mic', mode }),
      // the proxy's first call after a quiet spell takes ~5 s (Lambda + runtime wake up)
      signal: AbortSignal.timeout(mode === 'topics' ? 8000 : 12000),
    });
    console.log('voice-clean status', res.status);
    if (!res.ok) return json(502, { error: 'voice clean failed', code: 'CLEAN_DOWN' });
    return json(200, await res.json());
  } catch (err) {
    console.warn('voice-clean unreachable', err.name);
    return json(502, { error: 'voice clean unreachable', code: 'CLEAN_DOWN' });
  }
}
