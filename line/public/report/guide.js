// Step-by-step guide on the report form for older reporters (Donnie, 3 Dec 2026). Rules live in guide-core.js.
// Everything except the one thing to tap is blurred, a big card says what to do (and the phone reads it out when it
// has a voice for the language), and a finger taps on the button. Always skippable; never blocks sending a report.
import { blockedMessage, layout, nextIndex, pickVoice, pointTurn, shouldOffer, stepDone, STEPS, unionRect } from './guide-core.js';
import { HAND_URL } from './pointer.js';

const SEEN_KEY = 'reportGuideSeen';
const T = (th, p) => (window.I18N ? window.I18N.t(th, p) : th);
const lang = () => (window.I18N?.lang === 'en' ? 'en' : 'th');
const $ = (id) => document.getElementById(id);
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ─── voice: the phone's own speech (free, no server). No voice for the language = text only. ─────────────
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let voices = synth ? synth.getVoices() : [];
if (synth) synth.addEventListener?.('voiceschanged', () => { voices = synth.getVoices(); });
/** true / false once the phone lists its voices; while the list is still empty, try (iOS fills it late) */
const canSpeak = () => !!synth && (voices.length === 0 || !!pickVoice(voices, lang()));
let muted = false;
function speak(text) {
  if (!synth || muted || !canSpeak()) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(voices, lang());
  if (v) u.voice = v;
  u.lang = lang() === 'en' ? 'en-US' : 'th-TH';
  u.rate = 0.85; // a little slower than normal for older listeners
  synth.speak(u);
}
const hush = () => synth?.cancel();

// ─── DOM ─────────────────────────────────────────────────────────────────────────────────────────────
const root = document.createElement('div');
root.id = 'guide';
root.hidden = true;
root.innerHTML = `
  <div class="g-blur"></div><div class="g-blur"></div><div class="g-blur"></div><div class="g-blur"></div>
  <div class="g-ring" aria-hidden="true"></div>
  <div class="g-finger" aria-hidden="true"><span class="g-ripple"></span><img class="g-hand" src="${HAND_URL}" alt="" width="56" height="56"></div>
  <div class="g-card" role="dialog" aria-modal="false" aria-labelledby="g-say">
    <p class="g-count" id="g-count"></p>
    <p class="g-say" id="g-say" aria-live="polite"></p>
    <p class="g-warn" id="g-warn" role="alert" hidden></p>
    <p class="g-hot" id="g-hot" hidden></p>
    <div class="g-row">
      <button type="button" class="g-btn" id="g-listen"></button>
      <button type="button" class="g-btn main" id="g-next"></button>
    </div>
    <button type="button" class="g-close" id="g-close"></button>
  </div>`;
document.body.append(root);
const blurs = [...root.querySelectorAll('.g-blur')];
const ring = root.querySelector('.g-ring');
const finger = root.querySelector('.g-finger');
const card = root.querySelector('.g-card');

/** -2 = closed, -1 = the "ให้ช่วยบอกไหม" question, 0.. = a step */
let at = -2;
let raf = 0;
let autoTimer = 0;

const form = () => ({
  who: document.querySelector('[data-who][aria-pressed="true"]')?.dataset.who ?? null,
  pinned: pinned,
  phone: $('phone')?.value ?? '',
});
let pinned = false;
window.addEventListener('report-pin', () => {
  pinned = true;
  tick();
});

function place(el, r) {
  el.style.left = `${r.left}px`;
  el.style.top = `${r.top}px`;
  el.style.width = `${r.width}px`;
  el.style.height = `${r.height}px`;
}

/** where everything goes this frame (the page may scroll, the keyboard may open, the map may load) */
function frame() {
  raf = 0;
  if (at < -1) return;
  const vw = window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const step = STEPS[at];
  const els = step ? step.targets.map($).filter(Boolean) : [];
  const rect = unionRect(els.map((e) => e.getBoundingClientRect()));
  if (!step || !rect) {
    // the question card (or a target that is not on the page): blur the whole screen, card in the middle
    place(blurs[0], { left: 0, top: 0, width: vw, height: vh });
    for (const b of blurs.slice(1)) place(b, { left: 0, top: 0, width: 0, height: 0 });
    ring.hidden = true;
    finger.hidden = true;
    card.dataset.pos = 'mid';
  } else {
    const choices = step.point ? [...document.querySelectorAll(step.point)] : [els[0]];
    const pointAt = choices[pointTurn(choices.length, performance.now(), reduceMotion())] ?? els[0];
    const L = layout(rect, vw, vh, 8, pointAt.getBoundingClientRect());
    L.panels.forEach((p, i) => place(blurs[i], p));
    ring.hidden = false;
    place(ring, L.hole);
    finger.hidden = false;
    finger.style.left = `${L.finger.x}px`;
    finger.style.top = `${L.finger.y}px`;
    finger.dataset.up = String(L.finger.up);
    card.dataset.pos = L.cardAtTop ? 'top' : 'bottom';
  }
  raf = requestAnimationFrame(frame);
}

/** bring the step's targets into view, above the card (the card sits at the bottom when there is room) */
function scrollTo(step) {
  const els = step.targets.map($).filter(Boolean);
  const rect = unionRect(els.map((e) => e.getBoundingClientRect()));
  if (!rect) return;
  const vh = window.innerHeight;
  const topWanted = Math.max(16, Math.min(vh * 0.25, vh - rect.height - 280));
  window.scrollTo({ top: window.scrollY + rect.top - topWanted, behavior: reduceMotion() ? 'auto' : 'smooth' });
}

function render() {
  const warn = $('g-warn');
  warn.hidden = true;
  $('g-listen').hidden = !canSpeak();
  $('g-listen').textContent = T('🔊 ฟังอีกครั้ง');
  $('g-close').textContent = T('ปิดคำแนะนำ กรอกเอง');
  if (at === -1) {
    $('g-count').textContent = '';
    $('g-say').textContent = T('ให้ช่วยบอกวิธีแจ้งเหตุทีละขั้นไหม มีเสียงอ่านให้ฟัง');
    $('g-hot').hidden = false;
    $('g-hot').innerHTML = '';
    $('g-hot').append(T('อันตรายถึงชีวิตตอนนี้ โทร') + ' ');
    for (const [i, n] of ['1669', '1784'].entries()) {
      if (i) $('g-hot').append(` ${T('หรือ')} `);
      const a = document.createElement('a');
      a.href = `tel:${n}`;
      a.textContent = n;
      $('g-hot').append(a);
    }
    $('g-listen').hidden = true;
    $('g-next').textContent = T('ช่วยบอกหน่อย');
    $('g-close').textContent = T('ไม่ต้อง กรอกเองได้');
    return;
  }
  $('g-hot').hidden = true;
  const step = STEPS[at];
  $('g-count').textContent = T('ขั้นที่ {n} จาก {all}', { n: at + 1, all: STEPS.length });
  $('g-say').textContent = T(step.say);
  $('g-next').textContent = step.last ? T('เข้าใจแล้ว') : T('ถัดไป');
}

function show(i) {
  clearTimeout(autoTimer);
  at = i;
  root.hidden = false;
  document.body.classList.add('guiding');
  render();
  if (i >= 0) {
    scrollTo(STEPS[i]);
    speak(T(STEPS[i].say));
  }
  if (!raf) raf = requestAnimationFrame(frame);
}

function close() {
  clearTimeout(autoTimer);
  hush();
  at = -2;
  root.hidden = true;
  document.body.classList.remove('guiding');
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  try { localStorage.setItem(SEEN_KEY, '1'); } catch {}
}

function next() {
  if (at === -1) return show(0);
  const step = STEPS[at];
  const why = step.done ? blockedMessage(step, form()) : null;
  if (why) {
    $('g-warn').textContent = T(why);
    $('g-warn').hidden = false;
    speak(T(why));
    return;
  }
  const n = nextIndex(at);
  if (n < 0) return close();
  show(n);
}

/** a step with a done-rule moves on by itself shortly after the person did it (they see their tap land first) */
function tick() {
  if (at < 0) return;
  const step = STEPS[at];
  if (!step.done || !stepDone(step, form())) return;
  $('g-warn').hidden = true;
  if (step.done === 'phone') return; // typing: wait for ถัดไป, a number can look complete while still being typed
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => { if (STEPS[at] === step) next(); }, 900);
}

$('g-next').addEventListener('click', next);
$('g-close').addEventListener('click', close);
$('g-listen').addEventListener('click', () => {
  if (at >= 0) speak(T(STEPS[at].say));
});
// a tap on the blurred part: show again where to tap
for (const b of blurs) b.addEventListener('click', () => {
  ring.classList.remove('nudge');
  void ring.offsetWidth;
  ring.classList.add('nudge');
});
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-who]')) setTimeout(tick, 0); });
$('phone')?.addEventListener('input', tick);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && at > -2) close(); });
// the report is sent (or being sent): the guide is done
$('f')?.addEventListener('submit', () => { if (at > -2) close(); });
window.addEventListener('langchange', () => { if (at > -2) render(); });
// the mic filled the form on the "เกิดอะไรขึ้น" step: go on (the next steps show what it filled, to check)
window.addEventListener('voice-filled', () => { if (at >= 0 && STEPS[at].id === 'what') setTimeout(() => { if (STEPS[at]?.id === 'what') next(); }, 1200); });

// the "ช่วยบอกวิธีกรอก" button in the header opens it again at any time
$('guideBtn')?.addEventListener('click', () => show(-1));

let seen = false;
try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch {}
if (shouldOffer(location.search, seen)) show(-1);
