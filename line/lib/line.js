// LINE helpers: webhook signature check, reply/push, and the opaque report-link token.
// No dependencies: Node 20+ crypto and fetch only.
import crypto from 'node:crypto';

const LINE_API = 'https://api.line.me/v2/bot/message';
/** Thai first, English under it. Text messages get a blank line between; template texts (160 max) one newline. */
export const bi = (th, en) => `${th}\n\n${en}`;
export const biShort = (th, en) => `${th}\n${en}`;

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // a report link works for 2 hours

/** True when X-Line-Signature matches HMAC-SHA256(rawBody, channelSecret). Constant-time compare. */
export function verifySignature(rawBody, signature, channelSecret) {
  if (!signature || !channelSecret) return false;
  const expected = crypto.createHmac('sha256', channelSecret).update(rawBody).digest();
  let given;
  try {
    given = Buffer.from(signature, 'base64');
  } catch {
    return false;
  }
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function key(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Encrypt the LINE user id into a link token (AES-256-GCM), so the user id never shows in the URL
 * and nobody can forge a report for another LINE user.
 */
export function makeReportToken(userId, secret, now = Date.now()) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ u: userId, e: now + TOKEN_TTL_MS }), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

/** Returns the LINE user id, or null if the token is forged, broken or expired. */
export function readReportToken(token, secret, now = Date.now()) {
  try {
    const raw = Buffer.from(String(token), 'base64url');
    if (raw.length < 29) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', key(secret), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const p = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
    if (typeof p.u !== 'string' || typeof p.e !== 'number' || p.e < now) return null;
    return p.u;
  } catch {
    return null;
  }
}

async function callLine(path, body, accessToken) {
  const res = await fetch(`${LINE_API}/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`LINE ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export const reply = (replyToken, messages, accessToken) => callLine('reply', { replyToken, messages }, accessToken);
export const push = (to, messages, accessToken) => callLine('push', { to, messages }, accessToken);

/** The chat message with the big "แจ้งเหตุ" button. Same for every incoming message: the form collects everything at once. */
export function reportPrompt(url, intro) {
  return {
    type: 'template',
    altText: 'กดปุ่มเพื่อแจ้งเหตุพร้อมตำแหน่ง / Tap to report with the location',
    template: {
      type: 'buttons',
      text: intro.slice(0, 160),
      actions: [{ type: 'uri', label: 'แจ้งเหตุ ปักหมุด', uri: url }],
    },
  };
}

/** How a case is named to the reporter: the backend's readable code (เชียงใหม่ · สันทราย · หนองหาร · 017), else the id start. */
export function caseRef(c) {
  if (typeof c?.code === 'string' && c.code.trim()) return c.code.trim().slice(0, 80);
  return String(c?.id ?? '').slice(0, 8).toUpperCase();
}

/** The tracking page link the backend returns (only when TRACK_BASE_URL is set there). https only: LINE rejects the rest. */
export function trackUrl(c) {
  try {
    const u = new URL(String(c?.track_url ?? ''));
    return u.protocol === 'https:' && u.href.length <= 1000 ? u.href : null;
  } catch {
    return null;
  }
}

/** A message with one button to the tracking page. quickReply rides on it when it is the last message. */
export function trackButton(url, quickReply) {
  return {
    type: 'template',
    altText: 'ดูว่าทีมกู้ภัยถึงไหนแล้ว / See where the rescue team is',
    template: {
      type: 'buttons',
      text: biShort('ติดตามได้ตลอดว่าทีมกู้ภัยรับเรื่องหรือยัง และถึงไหนแล้ว', 'See if a rescue team has taken your case and where it is.'),
      actions: [{ type: 'uri', label: 'ดูว่าทีมถึงไหนแล้ว', uri: url }],
    },
    ...(quickReply ? { quickReply } : {}),
  };
}

export const HOTLINE_TEXT = bi(
  'อันตรายถึงชีวิตตอนนี้ โทร 1669 (เจ็บป่วยฉุกเฉิน) หรือ 1784 (สาธารณภัย) ได้ทันที ระบบนี้ช่วยประสานทีมกู้ภัย ไม่ได้แทนสายด่วน',
  'If a life is in danger now, call 1669 (medical emergency) or 1784 (disaster) right away. This service helps coordinate rescue teams; it does not replace the hotlines.',
);
