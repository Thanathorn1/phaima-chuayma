// Pure decisions for the mic button (Donnie): what an answer means, where the link token comes from, what to offer.
// No browser APIs, so node --test runs it (line/test/voice-core.test.js).

/** HTTP status of /api/transcribe or /api/voice-clean → what happened. */
export function answerKind(status) {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401) return 'expired'; // the form's link token is too old or missing: every call will fail the same way
  if (status === 413) return 'too_long';
  if (status === 429) return 'busy';
  return 'down';
}

export const MESSAGES = {
  preparing: 'กำลังเตรียม…',
  expired: 'ลิงก์หมดอายุ ส่งเสียงต่อไม่ได้ · ข้อความที่พูดไปแล้วยังอยู่ในช่องด้านล่าง กดค้างเพื่อคัดลอกไว้ แล้วเปิดฟอร์มใหม่จากแชท LINE',
  expiredNoText: 'ลิงก์หมดอายุ ส่งเสียงไม่ได้ · เปิดฟอร์มใหม่จากแชท LINE แล้วพูดอีกครั้ง หรือพิมพ์ในช่องด้านล่างแทน',
  checkFailed: 'ใส่ข้อความในช่องด้านล่างแล้ว · ตรวจหัวข้อไม่ได้ตอนนี้ ตรวจเองแล้วกดส่งได้',
  done: 'ใส่ข้อความในช่องด้านล่างแล้ว ตรวจและแก้ได้ก่อนกดส่ง',
  browser: 'ใช้ระบบฟังเสียงของเครื่อง',
  none: 'เครื่องนี้ใช้ไมค์ในหน้านี้ไม่ได้ กรุณาพิมพ์ในช่องด้านล่าง',
  switched: 'ระบบแปลงเสียงไม่ตอบ คำที่เพิ่งพูดหายไป เปลี่ยนไปใช้ระบบฟังเสียงของเครื่องแล้ว กรุณาพูดอีกครั้ง',
  redo: 'พูดใหม่',
  redoCleared: 'ล้างข้อความเดิมแล้ว',
  undo: 'เลิกทำ',
  undone: 'ใส่ข้อความเดิมกลับแล้ว',
};

/**
 * The form's link token. It arrives from ?t= in the URL, or later from the LIFF sign-in (event 'report-token').
 * The later one wins; an empty value never replaces a real one. After a 401 the token is spent until a new one comes.
 */
export function createTokenBox(initial) {
  let token = initial || '';
  let expired = false;
  const listeners = [];
  return {
    get: () => token,
    get ready() {
      return !!token && !expired;
    },
    get expired() {
      return expired;
    },
    set(t) {
      if (!t || typeof t !== 'string') return;
      token = t;
      expired = false;
      listeners.forEach((l) => l(t));
    },
    expire() {
      expired = true;
    },
    onChange(fn) {
      listeners.push(fn);
    },
  };
}

const WHO_TH = { self: 'ตัวฉันเอง', on_behalf: 'แจ้งแทนคนอื่น' };

/** Buttons that put what was heard into the form; never offered when the person already filled that field. */
export function offersFor(fields, form) {
  const f = fields || {};
  const out = [];
  if (f.people && !form.people) out.push({ kind: 'people', value: String(f.people), label: `ใส่จำนวนคน: ${f.people}` });
  if (f.phone && !form.phone) out.push({ kind: 'phone', value: f.phone, label: `ใส่เบอร์: ${f.phone}` });
  if (WHO_TH[f.reporter_type] && !form.whoChosen) out.push({ kind: 'who', value: f.reporter_type, label: `เลือก: ${WHO_TH[f.reporter_type]}` });
  return out;
}

/** What to say when the link expired: only promise the words are in the box if some were converted. */
export const expiredMessage = (heardText) => (heardText && heardText.trim() ? MESSAGES.expired : MESSAGES.expiredNoText);

/**
 * Which engine to use, decided BEFORE the first tap: our STT server only when it said it is ready, else the phone's own
 * speech recognition, else typing. (Picking the server and switching after a 503 lost the first sentence.)
 */
export function pickEngine({ canRecord, mime, speech, sttReady }) {
  if (canRecord && mime && sttReady) return 'server';
  if (speech) return 'browser';
  return 'none';
}

/**
 * "พูดใหม่" (start over): shown only when there is something of ours to start over from. Hidden while recording or
 * checking, before the person has used the mic on this page, when the box is empty, or when the mic cannot be used.
 */
export function showRedo({ on, finishing, spoke, boxText, micUsable }) {
  return !on && !finishing && !!spoke && !!micUsable && !!(boxText && boxText.trim());
}
/**
 * One undo for "พูดใหม่": the box text before it was cleared, kept for `ms` (default 10 s). take() gives it back once.
 * `now` is injectable for tests.
 */
export function createUndo({ ms = 10_000, now = () => Date.now() } = {}) {
  let saved = null;
  let at = 0;
  return {
    save(text) {
      saved = text && text.trim() ? text : null;
      at = now();
      return saved !== null;
    },
    get open() {
      return saved !== null && now() - at < ms;
    },
    take() {
      const t = saved !== null && now() - at < ms ? saved : null;
      saved = null;
      return t;
    },
    drop() {
      saved = null;
    },
  };
}
/** Live checklist: a topic is ticked when the fast rules OR Bedrock heard it. Missing answers count as "not heard". */
export function mergeTopics(rules, ai) {
  const out = {};
  for (const k of ['where', 'people', 'vulnerable', 'water', 'contact']) out[k] = !!(rules?.[k] || ai?.[k]);
  return out;
}

/**
 * Bedrock check while the person speaks: run(text) at most once at a time, `delay` ms after the latest text, and
 * again afterwards only if the text changed meanwhile. A newer answer always wins over an older one.
 * `timers` is injectable for tests.
 */
// (wrapped: browsers throw "Illegal invocation" when setTimeout is called as a method of another object)
const realTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
export function createLiveChecker({ run, onAnswer, delay = 1000, timers = realTimers }) {
  let wanted = '', sent = '', busy = false, timer = null, gen = 0;
  const fire = async () => {
    timer = null;
    if (busy || !wanted || wanted === sent) return;
    busy = true;
    const text = wanted, g = gen;
    sent = text;
    let d = null;
    try { d = await run(text); } catch { d = null; }
    busy = false;
    if (g !== gen) return; // stopped or reset while waiting: drop it
    if (d) onAnswer(d, text);
    if (wanted !== sent) timer = timers.set(fire, delay);
  };
  return {
    push(text) {
      wanted = text || '';
      if (timer) timers.clear(timer);
      timer = timers.set(fire, delay);
    },
    stop() {
      gen += 1;
      if (timer) timers.clear(timer);
      timer = null;
      wanted = sent = '';
      busy = false;
    },
    get busy() { return busy; },
  };
}

// Bedrock's field keys → the form's chips (data-g / data-k in index.html). neck/head are above chest: the highest chip
// below them is chest (roof would claim more than was said); the exact words stay in the message text.
const WATER_CHIP = { ankle: 'ankle', knee: 'knee', waist: 'waist', chest: 'chest', neck: 'chest', head: 'chest', roof: 'roof' };
const PEOPLE_CHIP = { elderly: 'elderly', bedridden: 'bedridden', child: 'child', pregnant: 'pregnant', sick: 'patient' };
const TRAPPED_RE = /ติดอยู่|ออกไม่ได้|ติดค้าง|หนีไม่ได้|ออกจากบ้านไม่ได้/;
const FLOOD_RE = /น้ำท่วม|น้ำป่า|น้ำเข้าบ้าน/;

/**
 * Chips to switch ON from what was heard. Only adds: a chip the person already pressed stays, and a one-per-group chip
 * (water level) is never changed once the person picked one. `pressed` = Set of "group:key" already on.
 */
export function autoChips(fields, text, pressed) {
  const f = fields || {};
  const want = [];
  const water = WATER_CHIP[f.water_level];
  if (water || FLOOD_RE.test(text || '')) want.push(['situation', 'flood']);
  if (f.rising) want.push(['situation', 'rising']);
  if (TRAPPED_RE.test(text || '')) want.push(['situation', 'trapped']);
  const waterPicked = [...pressed].some((x) => x.startsWith('water:'));
  if (water && !waterPicked) want.push(['water', water]);
  for (const v of Array.isArray(f.vulnerable) ? f.vulnerable : []) if (PEOPLE_CHIP[v]) want.push(['people', PEOPLE_CHIP[v]]);
  const seen = new Set();
  return want.filter(([g, k]) => {
    const id = `${g}:${k}`;
    if (pressed.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** What still stops the form from being sent (same checks as the form's submit), in Thai, in page order. */
export function missingToSend({ who, pinned, phone, hasText }) {
  const out = [];
  if (!who) out.push('เลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน');
  if (!pinned) out.push('ปักหมุดตำแหน่งผู้ประสบภัย');
  if (!hasText) out.push('เล่าสั้น ๆ ว่าเกิดอะไรขึ้น');
  if (!/^0\d{8,9}$/.test(phone || '')) out.push('เบอร์โทรติดต่อกลับ');
  return out;
}

/** The small line under the mic: null = nothing to say. 'info' is grey (normal), 'warn' is red (act on it). */
export function noteFor(engine, event) {
  if (event === 'switched') return { level: 'warn', text: MESSAGES.switched };
  if (engine === 'browser') return { level: 'info', text: MESSAGES.browser };
  if (engine === 'none') return { level: 'warn', text: MESSAGES.none };
  return null;
}

// ---------- card 4 "เกิดอะไรขึ้น" (Film 21 Nov) ----------
// The classify server's 'water' topic only knows floods. The page ticks card 4 itself whenever the text says what
// happened, whatever the hazard (Thai + English), so no server change is needed. Bare "น้ำ" / "ไฟ" are not enough
// (น้ำดื่ม, ห้องน้ำ, ไฟฉาย): they count only with a word that makes them an event.
const INCIDENT_RE = new RegExp([
  'น้ำ(?:ท่วม|ป่า|ขึ้น|เข้า|สูง|ถึง|ไหล|เชี่ยว|หลาก|ลด)', 'น้ำ\\S{0,8}(?:ขึ้น|ลด)', 'ท่วม', 'จมน้ำ', 'น้ำดื่ม',
  'ไฟไหม้', 'ไฟลุก', 'ไฟดับ', 'ไม่มีไฟ', 'ไฟฟ้าช็อต', 'ไฟดูด', 'ไฟช็อต', 'ควัน', 'ระเบิด', 'แก๊สรั่ว',
  'ดิน(?:ถล่ม|สไลด์|โคลน)', 'โคลน', 'แผ่นดินไหว', 'ถล่ม', 'บ้านพัง', 'พังลง', 'พังทลาย', 'ร้าว', 'พายุ', 'ลมแรง', 'ฟ้าผ่า', '(?:ต้นไม้|เสา\\S{0,3})ล้ม', 'ล้มทับ', 'ถูกทับ', 'ทับขา', 'ทับตัว',
  'รถชน', 'ชนกัน', 'อุบัติเหตุ', 'บาดเจ็บ', 'เจ็บ', 'เลือด', 'แผล', 'กระดูก', 'หมดสติ', 'ไม่รู้สึกตัว', 'ไม่หายใจ', 'หายใจไม่ออก',
  'ชัก', 'ป่วยหนัก', 'ไม่สบาย', 'อาการแย่', 'ไข้สูง', 'แน่นหน้าอก', 'ติดอยู่', 'ติดค้าง', 'ออกไม่ได้', 'หนีไม่ได้', 'ขาดอาหาร', 'ไม่มีอาหาร', 'ไม่มีข้าว',
  'อาหารหมด', 'ยาหมด', 'งู', 'สูญหาย', 'หาไม่เจอ', 'พลัดหลง',
  '\\b(?:flood|fire|smoke|burn|explo|gas leak|landslide|mudslide|earthquake|collaps|storm|lightning|accident|crash',
  'injur|hurt|bleed|broken|unconscious|not breathing|can\'t breathe|seizure|sick|fever|trapped|stuck|drown|missing',
  'no food|no power|power (?:is )?out|snake)', '\\bwater (?:is )?(?:rising|up to|coming|everywhere)',
].join('|'), 'i');

export const incidentHeard = (text) => INCIDENT_RE.test(String(text || ''));

/** The server's topics/missing + the page's own check for card 4: heard -> ticked, and out of the missing list. */
export function withIncident(topics, missing, text) {
  if (!incidentHeard(text)) return { topics, missing };
  return { topics: { ...(topics || {}), water: true }, missing: Array.isArray(missing) ? missing.filter((k) => k !== 'water') : missing };
}

/** The follow-up question for the first topic still missing (Thai; i18n.js has the English). Card 4 asks what happened. */
export const ASKS = {
  where: 'บอกจุดสังเกตใกล้บ้านหน่อยค่ะ เช่น ใกล้วัด โรงเรียน หรือซอยอะไร',
  people: 'ตอนนี้มีกี่คนที่ต้องช่วยคะ',
  vulnerable: 'มีเด็ก ผู้สูงอายุ คนป่วยติดเตียง หรือคนท้องอยู่ด้วยไหมคะ',
  water: 'เกิดอะไรขึ้น เล่าสั้น ๆ เช่น น้ำท่วมสูงแค่ไหน กำลังขึ้นไหม',
  contact: 'ขอเบอร์โทรที่ติดต่อกลับได้ค่ะ',
};

// ---------- 3 Dec (Donnie): recording view like LINE's voice message, live fill, "tap here next" ----------
/** every topic card is ticked: the hand points at "เสร็จ" */
export const allTicked = (topics) => ['where', 'people', 'vulnerable', 'water', 'contact'].every((k) => !!topics?.[k]);

/** "00:07" for the recording timer (minutes can pass 59: a long call just keeps counting) */
export function clock(ms) {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * After the person stops: the last live Bedrock answer can be used as the final one when it was for exactly the text
 * that is in the box now, so there is no second wait. Otherwise null (call voice-clean once more).
 */
export function reusableAnswer(last, text) {
  if (!last || !last.d || typeof text !== 'string') return null;
  return last.text.replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim() ? last.d : null;
}

/**
 * Fill a number field while the person is still speaking: only when it is empty, or still holds a value the voice put
 * there and the person did not touch (so "2 คน… ไม่ใช่ 3 คน" ends on 3). Never over what the person typed.
 */
export function mayFill(current, ownedByVoice) {
  return !current || !!ownedByVoice;
}
