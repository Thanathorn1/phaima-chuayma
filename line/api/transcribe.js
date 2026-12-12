// POST /api/transcribe — the report form's mic button sends one piece of speech here (Donnie for Film, voice-intake §3).
// The form's link token (header x-report-token) is the permission, so strangers cannot use our STT server.
// We forward the audio to Donnie's STT server with the shared secret, which never reaches the browser.
// Nothing is stored and nothing of the audio or the text is logged.
import { readReportToken } from '../lib/line.js';
import { allow, json, pieceOk, sttReadiness } from '../lib/voice-proxy.js';

const env = (k) => process.env[k] ?? '';
const STT_TIMEOUT_MS = 20000;

/** GET /api/transcribe → {ready}. The mic button asks before the first tap. Cached 30 s per instance. */
let cached = { at: 0, value: null };
export async function GET() {
  if (!cached.value || Date.now() - cached.at > 30_000) {
    const healthOk = async (url) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!r.ok) return false;
      const d = await r.json().catch(() => ({}));
      return d.ok === true && d.ready !== false;
    };
    cached = { at: Date.now(), value: await sttReadiness(process.env, healthOk) };
  }
  return json(200, { ready: cached.value.ready });
}

export async function POST(request) {
  const userId = readReportToken(request.headers.get('x-report-token'), env('REPORT_TOKEN_SECRET'));
  if (!userId) return json(401, { error: 'ลิงก์หมดอายุ กรุณาเปิดฟอร์มใหม่จากแชท LINE', code: 'UNAUTHORIZED' });
  if (!allow(userId)) return json(429, { error: 'ส่งเสียงถี่เกินไป รอสักครู่', code: 'RATE_LIMITED' });
  if (!env('WHISPER_URL') || !env('STT_SHARED_SECRET')) return json(503, { error: 'stt not configured', code: 'STT_DOWN' });
  let form;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: 'bad form', code: 'BAD_REQUEST' });
  }
  const audio = form.get('audio');
  const check = pieceOk(audio);
  if (check) return json(check.status, { error: check.error, code: check.code });
  const out = new FormData();
  out.append('audio', audio, audio.name || 'piece');
  let res;
  try {
    res = await fetch(`${env('WHISPER_URL').replace(/\/+$/, '')}/transcribe`, {
      method: 'POST',
      headers: { 'X-STT-Secret': env('STT_SHARED_SECRET') },
      body: out,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
    });
  } catch (err) {
    console.warn('stt unreachable', err.name); // no audio, no text
    return json(503, { error: 'stt down', code: 'STT_DOWN' });
  }
  console.log('stt status', res.status);
  if (res.status === 413) return json(413, { error: 'ท่อนเสียงยาวเกินไป', code: 'TOO_LARGE' });
  if (!res.ok) return json(503, { error: 'stt failed', code: 'STT_DOWN' });
  const d = await res.json().catch(() => null);
  if (!d || typeof d.text !== 'string') return json(503, { error: 'stt bad answer', code: 'STT_DOWN' });
  return json(200, { text: d.text.slice(0, 2000), seconds: Number(d.seconds) || 0 });
}
