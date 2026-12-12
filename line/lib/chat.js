// Chat intake (spec: .kiro/specs/line-chat-intake). One draft per LINE user collects texts + a location;
// it becomes ONE case when it has both. Pure: decide() returns what to do, the webhook does it. Tested in test/chat.test.js.
// Message text is data only: it is stored and forwarded, never read as an instruction.

export const DRAFT_TTL_MS = 30 * 60 * 1000; // a draft is forgotten 30 min after its last message
export const CASE_LINK_MS = 24 * 60 * 60 * 1000; // "same or new?" is asked for 24 h after a case
export const LOCATION_ONLY = '(ผู้แจ้งส่งตำแหน่งอย่างเดียว ยังไม่ได้เล่ารายละเอียด)';
const MAX_TEXTS = 20;
const MAX_TEXT = 1000;

// Rich menu buttons made in LINE OA Manager send their label as a normal text message. Those words are
// button taps, not part of a report, so they never go into the case. Exact match only (after trimming and
// squashing spaces): "แจ้งเหตุ น้ำท่วมถึงอก" is still a report.
const MENU = new Map([
  ['แจ้งเหตุ', 'start'],
  ['แจ้งเหตุใหม่', 'start'],
  ['แจ้งเหตุ ขอความช่วยเหลือ', 'start'],
  ['ขอความช่วยเหลือ', 'start'],
  ['สายด่วน', 'hotline'],
  ['โทรสายด่วน', 'hotline'],
  ['เบอร์ฉุกเฉิน', 'hotline'],
  // rich menu "ติดตามความช่วยเหลือ": answer with the tracking link of the latest case (api/webhook.js)
  ['ติดตามความช่วยเหลือ', 'track'],
  ['ติดตามเรื่อง', 'track'],
  ['ติดตามสถานะ', 'track'],
  ['ดูว่าทีมถึงไหนแล้ว', 'track'],
]);
export const menuCommand = (text) => MENU.get(String(text ?? '').replace(/\s+/g, ' ').trim()) ?? null;

/** Turn a LINE webhook event into a small input, or null if the bot ignores it. */
export function toInput(ev) {
  if (ev.type === 'postback') return { kind: 'postback', data: String(ev.postback?.data ?? '') };
  if (ev.type !== 'message') return null;
  const m = ev.message ?? {};
  if (m.type === 'text') return { kind: 'text', text: String(m.text ?? '').trim().slice(0, MAX_TEXT) };
  if (m.type === 'location') {
    const lat = Number(m.latitude);
    const lng = Number(m.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { kind: 'other' };
    return { kind: 'location', lat, lng, address: m.address ? String(m.address).slice(0, 300) : null };
  }
  return { kind: 'other' };
}

const empty = (uid) => ({ line_user_id: uid, texts: [], lat: null, lng: null, address: null, reporter_type: null, pending_text: null, last_case_id: null, last_case_at: null });
const hasContent = (d) => d.texts.length > 0 || d.lat !== null;
const recentCase = (d, now) => d.last_case_id && d.last_case_at && now - Date.parse(d.last_case_at) < CASE_LINK_MS;

/** Drop the half-written report if it is older than the TTL; keep the link to the last case. */
export function fresh(draft, uid, now) {
  const d = { ...empty(uid), ...(draft ?? {}) };
  d.texts = Array.isArray(d.texts) ? d.texts : [];
  if (draft?.updated_at && now - Date.parse(draft.updated_at) > DRAFT_TTL_MS) {
    Object.assign(d, { texts: [], lat: null, lng: null, address: null, reporter_type: null, pending_text: null });
  }
  if (!recentCase(d, now)) Object.assign(d, { last_case_id: null, last_case_at: null });
  return d;
}

/**
 * Decide what happens for one input.
 * Returns { draft, action, reply } where action is null | {type:'submit', body} | {type:'followup', caseId, body}
 * and reply names the answer to send (see replies() in webhook).
 */
export function decide(draftIn, input, uid, now = Date.now()) {
  const d = fresh(draftIn, uid, now);
  const submit = () => {
    const body = {
      line_user_id: uid,
      message: (d.texts.length ? d.texts.join('\n') : LOCATION_ONLY).slice(0, 2000),
      lat: d.lat,
      lng: d.lng,
      ...(d.address ? { address: d.address } : {}),
      ...(d.reporter_type ? { reporter_type: d.reporter_type } : {}),
    };
    const askWho = !d.reporter_type;
    const next = { ...empty(uid), last_case_at: new Date(now).toISOString() }; // last_case_id is filled in after the call
    return { draft: next, action: { type: 'submit', body }, reply: askWho ? 'submitted_ask_who' : 'submitted' };
  };

  if (input.kind === 'text') {
    if (!input.text) return { draft: d, action: null, reply: 'need_location' };
    const cmd = menuCommand(input.text);
    if (cmd === 'hotline') return { draft: d, action: null, reply: 'hotline' };
    if (cmd === 'start') {
      // mid-report: say what is still missing; otherwise explain how to report
      if (!hasContent(d)) return { draft: d, action: null, reply: 'start' };
      return { draft: d, action: null, reply: d.lat === null ? 'need_location' : 'need_text' };
    }
    if (recentCase(d, now) && !hasContent(d)) {
      d.pending_text = input.text; // wait for "same or new"
      return { draft: d, action: null, reply: 'ask_same_or_new' };
    }
    if (d.texts.length < MAX_TEXTS) d.texts.push(input.text);
    if (d.lat !== null) return submit();
    return { draft: d, action: null, reply: d.texts.length === 1 ? 'need_location_first' : 'need_location' };
  }

  if (input.kind === 'location') {
    Object.assign(d, { lat: input.lat, lng: input.lng, address: input.address, pending_text: null });
    if (d.texts.length) return submit();
    return { draft: d, action: null, reply: 'need_text' };
  }

  if (input.kind === 'postback') {
    const p = new URLSearchParams(input.data);
    const who = p.get('who');
    if (who === 'self' || who === 'on_behalf') {
      if (!hasContent(d) && recentCase(d, now)) {
        // the case already went out without it: send it as a follow-up
        return { draft: d, action: { type: 'followup', caseId: d.last_case_id, body: { line_user_id: uid, reporter_type: who } }, reply: 'thanks_who' };
      }
      d.reporter_type = who;
      return { draft: d, action: null, reply: d.lat === null ? 'need_location' : 'need_text' };
    }
    if (p.get('do') === 'send_now') {
      if (d.lat === null) return { draft: d, action: null, reply: 'need_location' };
      return submit();
    }
    if (p.get('do') === 'same') {
      if (!d.pending_text || !recentCase(d, now)) return { draft: d, action: null, reply: 'need_location' };
      const text = d.pending_text;
      d.pending_text = null;
      return { draft: d, action: { type: 'followup', caseId: d.last_case_id, body: { line_user_id: uid, text } }, reply: 'followup_added' };
    }
    if (p.get('do') === 'new') {
      const text = d.pending_text;
      Object.assign(d, { pending_text: null, texts: text ? [text] : [], lat: null, lng: null, address: null, reporter_type: null });
      return { draft: d, action: null, reply: 'need_location_first' };
    }
    return { draft: d, action: null, reply: 'need_location' };
  }

  return { draft: d, action: null, reply: 'unsupported' };
}
