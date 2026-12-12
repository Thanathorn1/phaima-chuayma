// Step-by-step guide on the report form for older reporters (Donnie, 3 Dec 2026): everything except the one thing to
// tap is blurred, a big card says (and reads out) what to do, and a finger taps on it.
// Pure decisions only, no browser APIs, so node --test runs it (line/test/guide-core.test.js). guide.js does the DOM.

/**
 * The steps, in form order. Optional fields (people count, photos) are left out: fewer steps for someone in trouble.
 * targets: element ids, the bright hole is the box around all of them; the finger points at the first one,
 *          or takes turns on each element matching `point` (a CSS selector) when there is more than one right answer.
 * done:    'who' (a who-button pressed) | 'pin' (a pin is on the map) | 'phone' (valid number) | null (tap ถัดไป)
 * say:     what the card says and the phone reads out (Thai; English in /i18n.js)
 */
export const STEPS = [
  // two right answers: the finger goes back and forth between them instead of pointing at the gap
  { id: 'who', targets: ['who'], point: '[data-who]', done: 'who',
    say: 'แตะปุ่มนี้ ว่าใครต้องการความช่วยเหลือ ตัวคุณเอง หรือคนอื่น' },
  { id: 'gps', targets: ['gps', 'map'], done: 'pin',
    say: 'แตะปุ่มนี้ เพื่อบอกตำแหน่ง ถ้าแจ้งแทนคนอื่นที่อยู่ไกล ให้แตะบนแผนที่ตรงบ้านของเขาแทน' },
  { id: 'map', targets: ['map', 'where'], done: null,
    say: 'หมุดสีฟ้าคือตำแหน่งที่จะส่ง ถ้าไม่ตรง ให้ลากหมุดไปที่บ้าน ถ้าตรงแล้ว แตะ ถัดไป' },
  { id: 'what', targets: ['message', 'voice'], done: null,
    say: 'เล่าสั้น ๆ ว่าเกิดอะไรขึ้น พิมพ์ หรือแตะไมค์แล้วพูดก็ได้ เสร็จแล้วแตะ ถัดไป' },
  { id: 'phone', targets: ['phone'], done: 'phone',
    say: 'ใส่เบอร์โทรของคุณ ทีมกู้ภัยจะโทรหาเบอร์นี้' },
  { id: 'send', targets: ['send'], done: null, last: true,
    say: 'ครบแล้ว แตะปุ่มสีส้มนี้ เพื่อส่งเรื่องให้ทีมกู้ภัย' },
];

/** Thai phone the form accepts (same rule as the submit check in index.html) */
export const phoneOk = (v) => /^0\d{8,9}$/.test(String(v ?? ''));

/** form state → is this step finished? `form` = { who, pinned, phone } */
export function stepDone(step, form) {
  if (step.done === 'who') return !!form.who;
  if (step.done === 'pin') return !!form.pinned;
  if (step.done === 'phone') return phoneOk(form.phone);
  return false;
}

/**
 * The step to show from index i on. A step finished before the guide reached it (phone saved from last time, pin
 * already set) is still shown, so the person sees it and can check it; the guide never jumps past things silently.
 * Returns -1 when there are no steps left.
 */
export const nextIndex = (i) => (i + 1 < STEPS.length ? i + 1 : -1);

/** What "ถัดไป" does on a step that has a done-rule but is not done yet: say what is missing instead of moving on. */
export function blockedMessage(step, form) {
  if (step.done === 'phone' && !phoneOk(form.phone)) return 'ใส่เบอร์โทร 10 หลัก ขึ้นต้นด้วย 0 ก่อนนะ';
  if (step.done === 'who' && !form.who) return 'แตะเลือก ตัวฉันเอง หรือ แจ้งแทนคนอื่น ก่อนนะ';
  return null;
}

/** Which of n choices the finger is on at time ms (1.4 s each); always the first when motion is reduced. */
export const pointTurn = (n, ms, reduced = false) => (reduced || n < 2 ? 0 : Math.floor(ms / 1400) % n);

/** Smallest box holding every rect ({left, top, width, height}); null when none are visible. */
export function unionRect(rects) {
  const vis = rects.filter((r) => r && r.width > 0 && r.height > 0);
  if (!vis.length) return null;
  const left = Math.min(...vis.map((r) => r.left));
  const top = Math.min(...vis.map((r) => r.top));
  const right = Math.max(...vis.map((r) => r.left + r.width));
  const bottom = Math.max(...vis.map((r) => r.top + r.height));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * The bright hole (target + pad, kept inside the screen) and the four blurred panels around it.
 * The panels catch taps outside the hole; the hole itself lets taps through to the real button.
 */
export function layout(rect, vw, vh, pad = 8, point = rect) {
  const hole = {
    left: Math.max(0, rect.left - pad),
    top: Math.max(0, rect.top - pad),
    right: Math.min(vw, rect.left + rect.width + pad),
    bottom: Math.min(vh, rect.top + rect.height + pad),
  };
  hole.width = Math.max(0, hole.right - hole.left);
  hole.height = Math.max(0, hole.bottom - hole.top);
  const panels = [
    { left: 0, top: 0, width: vw, height: hole.top },                                  // above
    { left: 0, top: hole.bottom, width: vw, height: Math.max(0, vh - hole.bottom) },   // below
    { left: 0, top: hole.top, width: hole.left, height: hole.height },                 // left
    { left: hole.right, top: hole.top, width: Math.max(0, vw - hole.right), height: hole.height }, // right
  ];
  // the card goes on the side with more room, the finger points at the hole from the card's side
  const cardAtTop = hole.top + hole.height / 2 > vh / 2;
  // the finger tip sits on the middle of `point` (the button to tap), kept inside the hole
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const finger = {
    x: Math.round(clamp(point.left + point.width / 2, hole.left + 4, hole.right - 4)),
    y: Math.round(clamp(point.top + point.height / 2, hole.top + 4, hole.bottom - 4)),
    up: !cardAtTop,
  };
  return { hole, panels, cardAtTop, finger };
}

/** Show the guide by itself? First visit on this phone, or ?guide=1 (e.g. a "แจ้งเหตุ มีคนช่วยบอก" link). ?guide=0 never. */
export function shouldOffer(search, seen) {
  const g = new URLSearchParams(search).get('guide');
  if (g === '0') return false;
  if (g === '1') return true;
  return !seen;
}

/** Speech voice for the page language: the first voice whose lang starts with th / en; null = text only. */
export function pickVoice(voices, lang) {
  const want = lang === 'en' ? 'en' : 'th';
  const list = Array.isArray(voices) ? voices : [];
  return list.find((v) => String(v?.lang ?? '').toLowerCase().replace('_', '-').startsWith(want)) ?? null;
}
