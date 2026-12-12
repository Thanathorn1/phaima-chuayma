// Photos / videos the reporter sends in the LINE chat → the case chat on the dashboard (Aum 21 Nov).
// LINE keeps message content only for a while, so the webhook copies it right away:
//   LINE Content API → POST {API_URL}/line/users/:uid/media (x-intake-key, finds the newest case) → PUT the bytes to the
//   signed Storage link → POST …/done. Backend contract: backend/FRONTEND_GUIDE.md §8d. No dependencies.
import { bi } from './line.js';

const DATA_API = 'https://api-data.line.me/v2/bot/message';
const MB = 1024 * 1024;
/** Same limits as the backend (media-rules.ts). */
export const MAX_BYTES = { photo: 10 * MB, video: 25 * MB };

/** 'photo' | 'video' for a LINE message event, else null. Only images/videos, never files or audio. */
export function mediaKind(ev) {
  const t = ev?.type === 'message' ? ev.message?.type : null;
  return t === 'image' ? 'photo' : t === 'video' ? 'video' : null;
}

/** The type LINE sends can be missing or generic; fall back to what LINE always serves for that kind. */
export function contentType(kind, header) {
  const t = String(header || '').toLowerCase().split(';')[0].trim();
  if (kind === 'photo') return ['image/jpeg', 'image/png', 'image/webp'].includes(t) ? t : 'image/jpeg';
  return ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'].includes(t) ? t : 'video/mp4';
}

/** Thai + English reply for each outcome (a reply, so it costs no push quota). */
export function mediaText(result, kind) {
  const th = mediaTextTh(result, kind);
  const what = kind === 'video' ? 'video' : 'photo';
  const en = {
    ok: `Got your ${what}. Rescue teams and the command center can see it. You can send more any time.`,
    no_case: `Got your ${what}, but you have no report yet. Please report first, then send the ${what} again.`,
    too_large: kind === 'video' ? 'The video is too long. Please send a short one, 30 seconds at most.' : 'The photo is too large. Please send another one.',
    limit: 'This report already has the most photos and videos it can take. If there is something important, type it in this chat.',
    processing: 'The video is still processing. Please send it again in a moment.',
  }[result] ?? `Could not send the ${what} right now. Please try again.`;
  return bi(th, en);
}

function mediaTextTh(result, kind) {
  const what = kind === 'video' ? 'วิดีโอ' : 'รูป';
  switch (result) {
    case 'ok':
      return `ได้รับ${what}แล้ว ส่งให้ทีมกู้ภัยและศูนย์สั่งการดูแล้ว ส่งเพิ่มได้ตลอด`;
    case 'no_case':
      return `ได้รับ${what}แล้ว แต่ยังไม่มีเรื่องที่แจ้งไว้ กรุณาแจ้งเหตุก่อน แล้วส่ง${what}อีกครั้ง`;
    case 'too_large':
      return kind === 'video' ? 'วิดีโอยาวเกินไป กรุณาส่งวิดีโอสั้น ไม่เกิน 30 วินาที' : 'รูปใหญ่เกินไป กรุณาส่งรูปใหม่';
    case 'limit':
      return `เรื่องนี้มีรูปและวิดีโอครบจำนวนแล้ว ถ้ามีข้อมูลสำคัญ พิมพ์เล่าในแชทนี้ได้`;
    case 'processing':
      return 'วิดีโอยังประมวลผลไม่เสร็จ กรุณาส่งวิดีโออีกครั้งในอีกสักครู่';
    default:
      return `ส่ง${what}ไม่สำเร็จชั่วคราว ลองส่งอีกครั้ง`;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Copy one LINE image/video into the reporter's case. Returns 'ok' | 'no_case' | 'too_large' | 'limit' |
 * 'processing' | 'error'. Never throws, never logs the user id or content.
 * deps = { fetch, apiUrl, intakeKey, lineToken, wait } (injectable for tests).
 */
export async function forwardMedia(ev, deps) {
  const kind = mediaKind(ev);
  const uid = ev?.source?.userId;
  const id = ev?.message?.id;
  if (!kind || !uid || !/^\d+$/.test(String(id))) return 'error';
  const f = deps.fetch ?? fetch;
  const wait = deps.wait ?? sleep;
  const auth = { authorization: `Bearer ${deps.lineToken}` };
  try {
    // a video may still be converting on LINE's side: wait a little (the webhook must answer within ~10 s)
    if (kind === 'video') {
      for (let i = 0; ; i++) {
        const s = await f(`${DATA_API}/${id}/content/transcoding`, { headers: auth, signal: AbortSignal.timeout(4000) });
        const st = s.ok ? (await s.json().catch(() => ({}))).status : 'succeeded';
        if (st === 'succeeded') break;
        if (st === 'failed') return 'error';
        if (i >= 3) return 'processing';
        await wait(1000);
      }
    }
    const res = await f(`${DATA_API}/${id}/content`, { headers: auth, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return 'error';
    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > MAX_BYTES[kind]) return 'too_large';
    const body = new Uint8Array(await res.arrayBuffer());
    if (!body.length) return 'error';
    if (body.length > MAX_BYTES[kind]) return 'too_large';
    const type = contentType(kind, res.headers.get('content-type'));

    const key = { 'content-type': 'application/json', 'x-intake-key': deps.intakeKey };
    const start = await f(`${deps.apiUrl}/line/users/${encodeURIComponent(uid)}/media`, {
      method: 'POST',
      headers: key,
      body: JSON.stringify({ kind, content_type: type, size_bytes: body.length }),
      signal: AbortSignal.timeout(10000),
    });
    if (start.status === 404) return 'no_case';
    const s = await start.json().catch(() => ({}));
    if (start.status === 409 && s.code === 'MEDIA_LIMIT') return 'limit';
    if (start.status === 413) return 'too_large';
    if (!start.ok || !s.upload?.url || !s.case_id || !s.media?.id) return 'error';

    const put = await f(s.upload.url, { method: 'PUT', headers: s.upload.headers ?? { 'content-type': type }, body, signal: AbortSignal.timeout(20000) });
    if (!put.ok) return 'error';
    const done = await f(`${deps.apiUrl}/line/cases/${s.case_id}/media/${s.media.id}/done`, { method: 'POST', headers: key, signal: AbortSignal.timeout(10000) });
    return done.ok ? 'ok' : 'error';
  } catch (err) {
    console.error('line media', err?.name ?? 'error'); // no user id, no content
    return 'error';
  }
}
