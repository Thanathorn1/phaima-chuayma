// POST /api/webhook — LINE Messaging API webhook.
// CHAT_INTAKE=on: chat intake (spec .kiro/specs/line-chat-intake): texts + a LINE location become ONE case, no form needed.
// Otherwise (or if the backend fails): every message gets a button to the report form + the hotlines.
// Message text is never executed or used as instructions; it is only stored and forwarded as data.
import { verifySignature, makeReportToken, reply, reportPrompt, caseRef, trackUrl, trackButton, HOTLINE_TEXT, bi, biShort } from '../lib/line.js';
import { decide, menuCommand, toInput } from '../lib/chat.js';
import { replies } from '../lib/replies.js';
import { store as defaultStore } from '../lib/store.js';
import { forwardMedia, mediaKind, mediaText } from '../lib/media.js';

const env = (k) => process.env[k] ?? '';
let store = defaultStore;
/** Tests swap the backend client. */
export const _setStore = (s) => {
  store = s;
};

export async function POST(request) {
  const raw = await request.text();
  if (!verifySignature(raw, request.headers.get('x-line-signature'), env('LINE_CHANNEL_SECRET'))) {
    return new Response('bad signature', { status: 401 });
  }
  let events = [];
  try {
    events = JSON.parse(raw).events ?? [];
  } catch {
    return new Response('bad json', { status: 400 });
  }
  // LINE's "Verify" button sends no events: answer 200. One user's events run in order (their draft is shared).
  const byUser = new Map();
  for (const ev of events) {
    if (seenBefore(ev.webhookEventId)) continue; // a redelivered event: do not make a second case / AI call
    if (overUserLimit(ev.source?.userId)) continue; // one LINE user flooding the bot (the backend also caps cases per hour)
    const k = ev.source?.userId ?? '';
    byUser.set(k, [...(byUser.get(k) ?? []), ev]);
  }
  await Promise.all([...byUser.values()].map(async (list) => {
    for (const ev of list) await handle(ev);
  }));
  return new Response('ok');
}

// Security review 2 Dec (findings 8, 11). Per serverless instance, so best effort: the backend's per-reporter limit
// (recent_cases_by_reporter) and the same-reporter auto-merge are the shared guards.
const SEEN_MS = 10 * 60_000;
const seen = new Map();
export function seenBefore(id, now = Date.now()) {
  if (!id) return false;
  for (const [k, at] of seen) if (now - at > SEEN_MS) seen.delete(k); else break; // oldest first
  if (seen.has(id)) return true;
  if (seen.size > 5000) seen.clear();
  seen.set(id, now);
  return false;
}
const USER_WINDOW_MS = 60_000;
const USER_MAX = 30; // events per minute per LINE user: far above a person typing, far below a script
const perUser = new Map();
export function overUserLimit(userId, now = Date.now()) {
  if (!userId) return false;
  const h = perUser.get(userId);
  if (!h || now - h.start > USER_WINDOW_MS) {
    if (perUser.size > 5000) perUser.clear();
    perUser.set(userId, { start: now, n: 1 });
    return false;
  }
  return ++h.n > USER_MAX;
}

const formUrl = (userId) => `${env('PUBLIC_URL')}/report/?t=${makeReportToken(userId, env('REPORT_TOKEN_SECRET'))}`;
const callUrl = () => `${env('PUBLIC_URL')}/call/`;
const send = (ev, messages) =>
  reply(ev.replyToken, messages.slice(0, 5), env('LINE_CHANNEL_ACCESS_TOKEN')).catch((err) => console.error('reply failed', err.message));

async function handle(ev) {
  const userId = ev.source?.userId;
  if (!ev.replyToken || !userId) return;

  if (ev.type === 'follow') {
    // The LINE OA greeting (OA Manager) introduces the service and the hotlines; the bot adds the way to report.
    const intro = biShort('แจ้งเหตุ: พิมพ์เล่าในแชทนี้แล้วกด "ส่งตำแหน่ง" หรือกดปุ่มด้านล่างเพื่อกรอกฟอร์ม', 'To report: type here and send your location, or tap below for the form.');
    return send(ev, [reportPrompt(formUrl(userId), env('CHAT_INTAKE') === 'on' ? intro : biShort('ต้องการแจ้งเหตุตอนนี้ กดปุ่มด้านล่าง ระบุตำแหน่งผู้ประสบภัย และเล่าสั้น ๆ ว่าเกิดอะไรขึ้น', 'To report now, tap below, pin the location and say what happened.'))]);
  }
  if (ev.type !== 'message' && ev.type !== 'postback') return;

  // Rich menu "ติดตามความช่วยเหลือ" (sends its label as text): works with or without CHAT_INTAKE, never becomes a case.
  if (ev.type === 'message' && ev.message?.type === 'text' && menuCommand(ev.message.text) === 'track') return send(ev, await trackReply(userId));

  // Photo / video in the chat → the reporter's newest case (dashboard case chat). Works with or without CHAT_INTAKE.
  const kind = mediaKind(ev);
  if (kind) {
    const result = await forwardMedia(ev, { apiUrl: env('API_URL'), intakeKey: env('INTAKE_API_KEY'), lineToken: env('LINE_CHANNEL_ACCESS_TOKEN') });
    const msgs = [{ type: 'text', text: mediaText(result, kind) }];
    return send(ev, result === 'no_case' ? [...msgs, reportPrompt(formUrl(userId), biShort('กดปุ่มด้านล่างเพื่อแจ้งเหตุพร้อมตำแหน่ง', 'Tap below to report with the location.'))] : msgs);
  }

  if (env('CHAT_INTAKE') !== 'on') return send(ev, formOnly(userId));

  const input = toInput(ev);
  if (!input) return;
  try {
    const before = await store.getDraft(userId);
    const { draft, action, reply: name } = decide(before, input, userId);
    let ref = '';
    let track = null;
    if (action?.type === 'submit') {
      const c = await store.createCase(action.body);
      draft.last_case_id = c?.id ?? null;
      ref = caseRef(c);
      track = trackUrl(c);
    } else if (action?.type === 'followup') {
      await store.followup(action.caseId, action.body);
    }
    await store.putDraft(userId, draft);
    return send(ev, replies(name, { formUrl: formUrl(userId), callUrl: callUrl(), ref, trackUrl: track, reporterType: draft.reporter_type }));
  } catch (err) {
    console.error('chat intake', err.message); // never log the user id or the message
    return send(ev, replies('error', { formUrl: formUrl(userId), callUrl: callUrl() }));
  }
}

/** The reporter's latest case → tracking button (a reply, so it costs no LINE push quota). */
async function trackReply(userId) {
  try {
    const c = await store.latestCase(userId);
    const url = trackUrl(c);
    if (c && url) {
      const what = c.closed ? 'เรื่องนี้ปิดแล้ว ดูผลและปลายทางได้จากปุ่มด้านล่าง' : 'กดปุ่มด้านล่างเพื่อดูว่าทีมกู้ภัยรับเรื่องหรือยัง และถึงไหนแล้ว';
      const whatEn = c.closed ? 'This case is closed. See the outcome and where they went with the button below.' : 'Tap below to see if a rescue team has taken it and where they are.';
      return [{ type: 'text', text: bi(`เรื่องล่าสุดของคุณ${c.code ? ` (รหัสเรื่อง ${c.code})` : ''}\n${what}`, `Your latest report${c.code ? ` (case ${c.code})` : ''}\n${whatEn}`) }, trackButton(url)];
    }
    return [reportPrompt(formUrl(userId), biShort('ยังไม่มีเรื่องที่ติดตามได้ (หรือปิดเกิน 7 วันแล้ว) ต้องการความช่วยเหลือ กดปุ่มด้านล่าง', 'No report to follow yet (or closed over 7 days). Need help? Tap below.'))];
  } catch (err) {
    console.error('latest case', err.message); // no user id
    return [{ type: 'text', text: bi('ดึงสถานะไม่สำเร็จชั่วคราว ลองกดอีกครั้ง หรือเปิดปุ่ม "ดูว่าทีมถึงไหนแล้ว" ในข้อความยืนยันที่ได้ตอนแจ้งเหตุ\nถ้าอาการแย่ลง โทร 1669 / 1784 ได้ทันที', 'Could not get the status right now. Try again, or open the "ดูว่าทีมถึงไหนแล้ว" (See where the team is) button in the confirmation you got when you reported.\nIf things get worse, call 1669 / 1784 right away.') }];
  }
}

function formOnly(userId) {
  return [
    reportPrompt(formUrl(userId), biShort('ได้รับข้อความแล้ว กรุณากดปุ่มด้านล่างเพื่อระบุตำแหน่งผู้ประสบภัยและส่งเรื่องถึงทีมกู้ภัย', 'Got it. Tap below to pin the location and send it to rescuers.')),
    { type: 'text', text: HOTLINE_TEXT, quickReply: { items: [{ type: 'action', action: { type: 'uri', label: 'โทรสายด่วน', uri: callUrl() } }] } },
  ];
}
