// Mic button for the report form (Donnie for Film, spec .kiro/specs/voice-intake §3).
// Speak instead of typing: the five topic cards tick as you speak, the cleaned text goes into the message box, and
// what was found (people, phone, self/on behalf) is OFFERED as buttons. Nothing is sent: the person edits and presses
// the form's own send button. Works through the form's DOM only (#message, #people, #phone, [data-who]).
//
// Speech → text, in this order: our STT server (POST /api/transcribe) → the browser's own recognition (Web Speech,
// th-TH) → typing. Each piece of speech is cut by silence (segmenter.js) and converted while the next one records.
import { createOrderedText, createSegmenter, externalUrl, extFor, inLineApp, pickMimeType, rms } from './segmenter.js';
import {
  answerKind, ASKS, autoChips, createLiveChecker, createTokenBox, createUndo, expiredMessage, mergeTopics, MESSAGES,
  missingToSend, noteFor, pickEngine, showRedo, withIncident, allTicked, clock, reusableAnswer, mayFill,
} from './voice-core.js';
import { createPointer } from './pointer.js';

// Thai is the source text. window.I18N (public/i18n.js) gives English after the person taps EN (Film 21 Nov).
const T = (s, p) => (window.I18N ? window.I18N.t(s, p) : String(s).replace(/\{(\w+)\}/g, (m, k) => (p && k in p ? String(p[k]) : m)));
const isEn = () => window.I18N?.lang === 'en';

// The link token: from ?t= now, or from the LIFF sign-in later (index.html sends the 'report-token' event).
// No token = no calls (they would all be 401).
const token = createTokenBox(new URLSearchParams(location.search).get('t') || '');
window.addEventListener('report-token', (e) => token.set(e.detail));

// own stylesheet, so index.html needs only the #voice div and the script line
if (!document.querySelector('link[data-voice-css]')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./voice.css', import.meta.url).href;
  css.dataset.voiceCss = '';
  document.head.append(css);
}
const FRAME_MS = 50;
const MAX_IN_FLIGHT = 2;
const CARDS = [
  ['where', 'อยู่ที่ไหน / จุดสังเกต'],
  ['people', 'กี่คน'],
  ['vulnerable', 'มีเด็ก ผู้สูงอายุ ผู้ป่วยติดเตียง หรือคนท้องไหม'],
  ['water', 'เกิดอะไรขึ้น'], // Film 21 Nov: was 'น้ำสูงแค่ไหน กำลังขึ้นไหม' (the key stays 'water': classify server)
  ['contact', 'เบอร์ติดต่อกลับ'],
];
// card 4 is ticked by the page too (voice-core withIncident): the server's 'water' rules know floods only

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
};

function mount(root) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && (window.AudioContext || window.webkitAudioContext));
  const mime = canRecord ? pickMimeType((t) => MediaRecorder.isTypeSupported(t)) : '';
  // decided before the first tap (see voice-core pickEngine); until the check answers, the phone's own recognition
  // English: the phone's own recognition (en-US); our STT server understands Thai only
  let sttReady = false;
  const choose = () => (isEn() && SpeechRec ? 'browser' : pickEngine({ canRecord, mime, speech: !!SpeechRec, sttReady }));
  let engine = choose();
  let sttChecked = false;
  const sttCheck = (async () => {
    if (!(canRecord && mime)) return;
    try {
      const r = await fetch('/api/transcribe', { signal: AbortSignal.timeout(3500) });
      const d = r.ok ? await r.json() : {};
      sttReady = d.ready === true;
      if (!on) engine = choose();
    } catch { /* stays on the phone's recognition */ }
    sttChecked = true;
    if (!on) setNote();
  })();

  // ---------- UI ----------
  const cards = el('ol', { class: 'vc-cards', 'data-t-aria': '', 'aria-label': 'หัวข้อที่ควรพูด' });
  const cardEls = {};
  CARDS.forEach(([k, label], i) => {
    const li = el('li', { 'data-topic': k }, el('i', { 'aria-hidden': 'true' }, String(i + 1)), el('span', { 'data-t': '' }, label));
    cardEls[k] = li;
    cards.append(li);
  });
  const mic = el('button', { type: 'button', class: 'vc-mic', 'aria-pressed': 'false' });
  const micLabel = el('span', {}, 'แตะเพื่อพูด');
  // the orb: mic icon + 3 rings that spread out while recording (like a phone's calling screen)
  const orb = el('span', { class: 'vc-orb' },
    el('span', { class: 'vc-ring', 'aria-hidden': 'true' }), el('span', { class: 'vc-ring', 'aria-hidden': 'true' }),
    el('span', { class: 'vc-ring', 'aria-hidden': 'true' }), micIcon(), stopIcon());
  mic.append(orb, micLabel);
  // 3 Dec: while recording, the screen reads like LINE's voice message: timer on top, ลบทิ้ง left, stop in the middle,
  // เสร็จ right (stop and เสร็จ do the same: older people look for the arrow they know from LINE)
  const time = el('div', { class: 'vc-time', 'aria-hidden': 'true' }, '00:00');
  const trash = el('button', { type: 'button', class: 'vc-side vc-trash', 'data-t-aria': '', 'aria-label': 'ลบเสียงที่พูด แล้วพูดใหม่' },
    sideIcon('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>'), el('span', { 'data-t': '' }, 'ลบทิ้ง'));
  const doneBtn = el('button', { type: 'button', class: 'vc-side vc-done', 'data-t-aria': '', 'aria-label': 'ใช้ข้อความนี้' },
    sideIcon('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'), el('span', { 'data-t': '' }, 'เสร็จ'));
  const ctl = el('div', { class: 'vc-ctl' }, trash, mic, doneBtn);
  const pointer = createPointer();
  const level = el('div', { class: 'vc-level', 'aria-hidden': 'true' }, el('b'));
  const status = el('div', { class: 'vc-status', role: 'status', 'aria-live': 'polite' });
  const heard = el('div', { class: 'vc-heard', 'aria-live': 'polite' });
  const ask = el('div', { class: 'vc-ask', 'aria-live': 'polite', hidden: '' });
  const offers = el('div', { class: 'vc-offers', hidden: '' });
  const note = el('div', { class: 'vc-note' });
  // "พูดใหม่": clear the box and record again in the same tap (iPhone allows the mic only inside a tap)
  const redo = el('button', { type: 'button', class: 'vc-redo', 'data-t': '', hidden: '' }, MESSAGES.redo);
  const undoBar = el('div', { class: 'vc-undo', role: 'status', 'aria-live': 'polite', hidden: '' },
    el('span', { 'data-t': '' }, MESSAGES.redoCleared), el('button', { type: 'button', 'data-t': '' }, MESSAGES.undo));
  // 21 Nov: the topic list shows only while recording (Film hid it from the resting form). Rules tick at once,
  // Bedrock confirms a moment later (createLiveChecker).
  const aiNote = el('span', { class: 'vc-ai', 'data-t': '', hidden: '' }, 'AI กำลังตรวจ…');
  const live = el('div', { class: 'vc-live' },
    el('p', { class: 'vc-live-head' }, el('b', { 'data-t': '' }, 'พูดให้ครบหัวข้อนี้'), aiNote), cards);
  root.append(
    el('div', { class: 'vc-head' }, el('b', { 'data-t': '' }, 'ไม่สะดวกพิมพ์? พูดแทนได้'), el('span', { 'data-t': '' }, 'แตะปุ่มแล้วพูด ตรวจข้อความก่อนส่ง')),
    time, ctl, live, redo, undoBar, level, status, heard, ask, offers, note,
  );
  window.I18N?.apply(root); // marked [data-t] texts follow the TH/EN button from here on

  // ---------- state ----------
  let on = false;
  let stream = null, ctx = null, analyser = null, timer = null, recorder = null, rec = null;
  let pieces = [];
  let inFlight = 0;
  const waiting = [];
  let order = null;
  let lastTopicsCall = 0;
  let spoke = false; // the mic has put text in the box on this page: only then is "พูดใหม่" offered
  let round = 0; // bumped when a recording is thrown away (undo): its late pieces are dropped
  let cancelled = false;
  let lastLive = null; // the last Bedrock answer while speaking: { text, d }
  let roundFilled = []; // what the voice filled while speaking this round: ลบทิ้ง takes it back
  let clockTimer = null;
  const undo = createUndo();
  let undoTimer = null;
  queueMicrotask(() => setNote()); // after every const/let below exists

  const text = () => pieces.join(' ').replace(/\s+/g, ' ').trim();
  // what the box held when this round of speaking started + what was said since: checked and cleaned as one text
  let base = '';
  const combined = () => `${base} ${text()}`.replace(/\s+/g, ' ').trim();
  // what is on screen is kept in Thai (+ its values) so the TH/EN button can redraw it
  let said = ['', null];
  const say = (t, p) => {
    said = [t, p];
    const q = p && Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => T(x)).join(' · ') : v]));
    status.textContent = t ? T(t, q) : '';
  };
  const showHeard = (interim = '') => {
    heard.textContent = '';
    if (!pieces.length && !interim) return;
    heard.append(el('span', {}, text()), interim ? el('em', {}, ' ' + interim) : '');
  };

  let noteExtra;
  function setNote(extra) {
    noteExtra = extra;
    note.textContent = '';
    const n = noteFor(engine, extra === 'switched' ? 'switched' : null);
    if (n) note.append(el('p', { class: n.level === 'info' ? 'vc-info' : '' }, T(n.text)));
    if (extra && extra !== 'switched') note.append(el('p', {}, T(extra)));
    if ((engine === 'none' || (extra && extra !== 'switched')) && inLineApp(navigator.userAgent)) {
      note.append(el('a', { class: 'vc-ext', href: externalUrl(location.href), target: '_blank', rel: 'noopener' }, T('เปิดใน Safari / Chrome เพื่อใช้ไมค์')));
    }
    syncMic();
  }

  function syncMic() {
    mic.disabled = engine === 'none' || !token.ready;
    if (!on) micLabel.textContent = T(!token.get() ? MESSAGES.preparing : token.expired ? 'ลิงก์หมดอายุ' : pieces.length ? 'แตะเพื่อพูดเพิ่ม' : 'แตะเพื่อพูด');
    syncRedo();
  }

  function syncRedo() {
    redo.hidden = !showRedo({ on, finishing, spoke, boxText: $('message').value, micUsable: engine !== 'none' && token.ready });
  }
  token.onChange(() => {
    note.textContent = '';
    syncMic();
  });

  function linkExpired() {
    if (token.expired) return;
    token.expire();
    for (const [m] of waiting.splice(0)) order.put(m, '');
    if (on) {
      stopAll();
      stopServerRecording();
      try { rec?.stop(); } catch { /* not started */ }
    }
    const heardSoFar = combined();
    putTextInBox(heardSoFar);
    say('');
    note.textContent = '';
    noteExtra = undefined;
    note.append(el('p', {}, T(expiredMessage(heardSoFar))));
    syncMic();
  }

  function putTextInBox(t) {
    if (!t) return;
    const box = $('message');
    box.value = t;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }

  let askTh = null;
  // text: what the topics were checked on, for the page's own card-4 check. The question comes from ASKS.
  function tick(topics, missing, text) {
    ({ topics, missing } = withIncident(topics, missing, text));
    for (const [k] of CARDS) {
      cardEls[k].classList.toggle('ok', !!topics?.[k]);
      cardEls[k].classList.toggle('need', !!missing && missing[0] === k);
      cardEls[k].querySelector('i').textContent = topics?.[k] ? '✓' : String(CARDS.findIndex((c) => c[0] === k) + 1);
    }
    askTh = (missing?.[0] && ASKS[missing[0]]) || null;
    if (askTh) { ask.hidden = false; ask.textContent = T(askTh); } else ask.hidden = true;
    return topics;
  }

  async function clean(mode, text = combined()) {
    if (!text || !token.ready) return null;
    try {
      const r = await fetch('/api/voice-clean', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ t: token.get(), text, mode }),
      });
      if (answerKind(r.status) === 'expired') { linkExpired(); return null; }
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  // While speaking, the list ticks twice: the fast rules at once (mode "topics"), then Bedrock (mode "full", about 3 s,
  // one call at a time, only when the text changed). A topic stays ticked when either one heard it.
  let rulesTopics = null, aiTopics = null;
  const showLive = () => {
    const t = tick(mergeTopics(rulesTopics, aiTopics), null, combined());
    const all = on && allTicked(t);
    doneBtn.classList.toggle('go', all);
    if (all && !pointer.on) {
      pointer.show(doneBtn.querySelector('svg'), { from: 'above' }); // from above: the word เสร็จ stays readable
      say('ครบทุกหัวข้อแล้ว แตะ "เสร็จ"');
    }
  };
  const checker = createLiveChecker({
    run: async (t) => {
      aiNote.hidden = false;
      try { return await clean('full', t); } finally { aiNote.hidden = true; }
    },
    onAnswer: (d, t) => {
      if (!on) return;
      aiTopics = d.topics;
      lastLive = { text: t, d };
      void autoFill(d, t, true); // 3 Dec: fill the form while the person is still speaking, not only after
      showLive();
    },
  });
  async function liveTopics() {
    const id = ++lastTopicsCall;
    const d = await clean('topics');
    if (d && id === lastTopicsCall) { rulesTopics = d.topics; showLive(); }
  }

  function addPiece(t) {
    if (!t || cancelled) return;
    pieces.push(t);
    showHeard();
    void liveTopics();
    if (on) checker.push(combined());
  }

  // ---------- engine: our STT server ----------
  async function sendPiece(n, blob) {
    if (!token.ready) { order.put(n, ''); return; } // no link token: nothing can be converted, say nothing more
    if (inFlight >= MAX_IN_FLIGHT) { waiting.push([n, blob]); return; }
    inFlight += 1;
    say(on ? 'กำลังฟัง… (กำลังแปลงเสียงท่อนก่อนหน้า)' : 'กำลังแปลงเสียง…');
    try {
      const fd = new FormData();
      fd.append('audio', blob, `piece.${extFor(mime)}`);
      const r = await fetch('/api/transcribe', { method: 'POST', headers: { 'x-report-token': token.get() }, body: fd });
      if (answerKind(r.status) === 'expired') { order.put(n, ''); linkExpired(); return; }
      if (r.status === 503 || r.status >= 500) throw new Error('down');
      const d = await r.json().catch(() => ({}));
      order.put(n, r.ok ? d.text : '');
    } catch {
      order.put(n, '');
      serverDown();
    } finally {
      inFlight -= 1;
      if (waiting.length && engine === 'server' && token.ready) { const [m, b] = waiting.shift(); void sendPiece(m, b); }
      else if (!on && inFlight === 0) void finish();
      else if (on) say('กำลังฟัง…');
    }
  }

  function serverDown() {
    if (engine !== 'server') return;
    engine = SpeechRec ? 'browser' : 'none';
    for (const [m] of waiting.splice(0)) order.put(m, ''); // dropped pieces must not hold back the rest
    const was = on;
    stopServerRecording();
    switchedNow = true;
    setNote(engine === 'none' ? MESSAGES.none : 'switched');
    if (was && engine === 'browser') startBrowser();
    else if (was) stopAll();
  }

  function newRecorder() {
    const r = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      if (!r.keep) return;
      void sendPiece(r.seq, new Blob(chunks, { type: mime }));
    };
    r.start();
    return r;
  }

  async function startServer() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      engine = SpeechRec && e?.name !== 'NotAllowedError' ? 'browser' : 'none';
      setNote(e?.name === 'NotAllowedError' ? 'ไม่ได้อนุญาตให้ใช้ไมค์ อนุญาตในการตั้งค่าเบราว์เซอร์ หรือพิมพ์แทน' : 'เปิดไมค์ไม่ได้');
      if (engine === 'browser') return startBrowser();
      return stopAll();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const seg = createSegmenter();
    order = order || createOrderedText(addPiece);
    recorder = newRecorder();
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      const v = rms(buf);
      level.firstChild.style.width = `${Math.min(100, Math.round(v * 600))}%`;
      root.style.setProperty('--vc-lv', Math.min(1, v * 6).toFixed(2)); // the mic circle swells with the voice
      const cut = seg.push(v, performance.now());
      if (!cut) return;
      const done = recorder;
      done.keep = cut.keep;
      if (cut.keep) done.seq = order.take();
      recorder = newRecorder(); // the next piece records at once: the mic never waits for a result
      done.stop();
    }, FRAME_MS);
    say('กำลังฟัง…');
  }

  function stopServerRecording(keepLast = true) {
    clearInterval(timer);
    timer = null;
    if (recorder && recorder.state !== 'inactive') {
      recorder.keep = keepLast; // the last piece: keep it (the person pressed stop after speaking), not on undo
      if (keepLast) recorder.seq = order.take();
      recorder.stop();
    }
    recorder = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    void ctx?.close();
    ctx = null;
    level.firstChild.style.width = '0%';
    root.style.removeProperty('--vc-lv');
  }

  // ---------- engine: the browser's own recognition ----------
  function startBrowser() {
    rec = new SpeechRec();
    rec.lang = isEn() ? 'en-US' : 'th-TH';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) addPiece(r[0].transcript.trim());
        else interim += r[0].transcript;
      }
      showHeard(interim);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        engine = 'none';
        setNote('เบราว์เซอร์นี้ไม่ให้ใช้การฟังเสียง กรุณาพิมพ์แทน');
        stopAll();
      }
    };
    rec.onend = () => { if (on && engine === 'browser') { try { rec.start(); } catch { /* already started */ } } else if (!on) void finish(); };
    rec.start();
    say('กำลังฟัง… (ระบบของเบราว์เซอร์)');
  }

  // ---------- start / stop ----------
  let switchedNow = false;
  async function start() {
    if (!token.ready) { syncMic(); return; }
    if (!sttChecked) await sttCheck; // never start recording before we know which engine works
    switchedNow = false;
    cancelled = false;
    if (engine !== 'none') setNote();
    on = true;
    mic.setAttribute('aria-pressed', 'true');
    micLabel.textContent = T('แตะเพื่อหยุด');
    mic.classList.add('on');
    root.classList.add('vc-on', engine === 'server' ? 'vc-lv' : 'vc-breathe'); // server: real loudness; else a soft pulse
    document.documentElement.classList.add('vc-lock'); // full-screen while recording: the page behind does not scroll
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', T('กำลังอัดเสียง'));
    root.scrollTop = 0;
    mic.focus({ preventScroll: true });
    offers.hidden = true;
    base = $('message').value.trim();
    pieces = [];
    showHeard();
    rulesTopics = aiTopics = null;
    lastLive = null;
    roundFilled = [];
    doneBtn.classList.remove('go');
    pointer.hide();
    const t0 = Date.now();
    time.textContent = '00:00';
    clearInterval(clockTimer);
    clockTimer = setInterval(() => { time.textContent = clock(Date.now() - t0); }, 500);
    tick(null, null, '');
    if (base) checker.push(base); // typed text may already cover some topics
    const r = round;
    order = createOrderedText((t) => { if (r === round) addPiece(t); }); // pieces of a thrown-away round are dropped
    if (engine === 'server') await startServer();
    else if (engine === 'browser') startBrowser();
  }

  function stopAll() {
    on = false;
    checker.stop(); // the final check in finish() replaces any live answer still on its way
    clearInterval(clockTimer);
    pointer.hide();
    doneBtn.classList.remove('go');
    mic.setAttribute('aria-pressed', 'false');
    mic.classList.remove('on');
    root.classList.remove('vc-on', 'vc-lv', 'vc-breathe');
    document.documentElement.classList.remove('vc-lock');
    root.removeAttribute('role');
    root.removeAttribute('aria-label');
    syncMic();
  }

  function stop() {
    stopAll();
    if (engine === 'server' || recorder) {
      stopServerRecording();
      say(order && order.pending ? 'กำลังแปลงเสียง…' : '');
      if (!inFlight && !(order && order.pending)) void finish();
    } else if (rec) {
      try { rec.stop(); } catch { void finish(); }
    } else void finish();
  }

  let finishing = false;
  async function finish() {
    if (finishing || on || (order && order.pending) || inFlight) return;
    finishing = true;
    try {
      if (token.expired || cancelled) return; // expired: linkExpired() said why. cancelled: undo put the old text back
      if (!text()) { say(switchedNow ? '' : 'ไม่ได้ยินเสียงพูด ลองแตะแล้วพูดอีกครั้ง หรือพิมพ์แทน'); return; }
      say('กำลังตรวจข้อความ…');
      const box = $('message');
      // 3 Dec: the words go into the box at once (no waiting on the check); the cleaned text replaces them only if the
      // person has not started editing. The live answer is reused when it was for exactly these words.
      const raw = combined();
      box.value = raw;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      const d = reusableAnswer(lastLive, raw) ?? await clean('full', raw);
      // what was typed before stays first, speech after it, as one checked text. Everything can be edited before sending.
      if (d?.clean_text && box.value === raw) {
        box.value = d.clean_text;
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
      base = box.value;
      pieces = [];
      spoke = true;
      if (d) {
        tick(d.topics, d.missing, box.value);
        await autoFill(d, box.value);
      } else if (!token.expired) {
        say(MESSAGES.checkFailed);
      }
    } finally {
      finishing = false;
      syncRedo();
    }
  }

  // ---------- พูดใหม่ / เลิกทำ ----------
  // Throw away the recording in progress: stop the mic and drop every piece still being converted.
  function cancelRound() {
    cancelled = true;
    round += 1;
    for (const [m] of waiting.splice(0)) order?.put(m, '');
    if (on) {
      stopAll();
      stopServerRecording(false);
      try { if (rec?.abort) rec.abort(); else rec?.stop(); } catch { /* not started */ }
    }
    pieces = [];
    showHeard();
  }

  function hideUndo() {
    clearTimeout(undoTimer);
    undoBar.hidden = true;
  }

  redo.addEventListener('click', () => {
    const box = $('message');
    if (!undo.save(box.value)) return;
    box.value = '';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    base = '';
    pieces = [];
    showHeard();
    tick(null, null, '');
    offers.hidden = true;
    offers.textContent = '';
    undoBar.hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { undoBar.hidden = true; undo.drop(); }, 10_000);
    void start(); // same tap: iPhone allows the mic only inside it
  });

  undoBar.querySelector('button').addEventListener('click', () => {
    const t = undo.take();
    hideUndo();
    if (t === null) return;
    if (on || inFlight || order?.pending) cancelRound();
    putTextInBox(t);
    base = t;
    say(MESSAGES.undone);
    syncRedo();
    void clean('topics', t).then((d) => { if (d) tick(d.topics, d.missing, t); });
  });

  // 21 Nov: what was heard is FILLED IN (it used to be offered as buttons), through the form's own buttons and search,
  // as if the person tapped them. Only empty fields are filled, nothing the person chose is removed, each filled item
  // is marked "จากเสียง", and the person still checks and presses ส่ง. Nothing is ever sent by itself.
  const marked = new Set();
  function mark(node) {
    if (!node || marked.has(node)) return;
    marked.add(node);
    node.classList.add('vc-auto');
    // the person touched it: it is theirs now, drop the mark
    const clear = (e) => { if (e.isTrusted) { node.classList.remove('vc-auto'); marked.delete(node); } };
    node.addEventListener(node.tagName === 'INPUT' ? 'input' : 'click', clear, { once: true });
  }
  const isPinned = () => !!document.querySelector('#map .leaflet-marker-icon');
  const waitFor = (ok, ms) => new Promise((done) => {
    const t0 = Date.now();
    const id = setInterval(() => { if (ok() || Date.now() - t0 > ms) { clearInterval(id); done(ok()); } }, 150);
  });

  async function autoFill(d, spokenText, live = false) {
    const f = d.fields || {};
    const got = [];
    const own = (node) => node && marked.has(node);
    const pressed = new Set([...document.querySelectorAll('.chip[aria-pressed="true"]')].map((c) => `${c.dataset.g}:${c.dataset.k}`));
    for (const [g, k] of autoChips(f, spokenText, pressed)) {
      const c = document.querySelector(`.chip[data-g="${g}"][data-k="${k}"]`);
      if (!c) continue;
      c.click();
      mark(c);
      if (live) roundFilled.push({ node: c, kind: 'chip' });
      got.push(c.textContent.trim());
    }
    const fillInput = (id, v) => {
      const i = $(id);
      if (!i || i.value === v || !mayFill(i.value, own(i))) return false;
      if (live && !roundFilled.some((x) => x.node === i)) roundFilled.push({ node: i, kind: 'input', prev: i.value });
      setInput(id, v);
      mark(i);
      return true;
    };
    if (f.people && fillInput('people', String(f.people))) got.push(T('{n} คน', { n: f.people }));
    const ph = typeof f.phone === 'string' ? f.phone.replace(/\D/g, '') : '';
    if (/^0\d{8,9}$/.test(ph) && fillInput('phone', ph)) got.push(T('เบอร์ {ph}', { ph }));
    if (live) return; // who and the map pin wait for the end: they cannot be taken back cleanly by ลบทิ้ง
    if ((f.reporter_type === 'self' || f.reporter_type === 'on_behalf') && !document.querySelector('[data-who][aria-pressed="true"]')) {
      const b = document.querySelector(`[data-who="${f.reporter_type}"]`);
      if (b) { b.click(); mark(b); got.push(b.textContent.trim()); }
    }
    // location: only a place Bedrock copied word for word, through the map search; never the phone's GPS (when
    // reporting for someone else, the pin must be at the victim, not here)
    let place = '';
    if (typeof f.place === 'string' && f.place.trim().length >= 2 && !isPinned() && $('q') && $('qbtn')) {
      place = f.place.trim().slice(0, 80);
      $('q').value = place;
      $('qbtn').click();
      await waitFor(isPinned, 4000);
      if (isPinned()) got.push(T('ตำแหน่ง "{place}"', { place }));
    }
    showFilled(got, place && isPinned());
    readyToSend();
  }

  function showFilled(got, pinnedFromVoice) {
    offers.textContent = '';
    if (!got.length) { offers.hidden = true; return; }
    offers.append(el('p', {}, el('b', {}, T('เลือกให้ {n} อย่างจากที่พูด: ', { n: got.length })), got.join(' · ')));
    if (pinnedFromVoice) offers.append(el('p', { class: 'vc-warn' }, T('หมุดเป็นตำแหน่งโดยประมาณจากที่พูด ลากหมุดให้ตรงบ้านผู้ประสบภัย')));
    offers.append(el('p', { class: 'vc-info' }, T('ตรวจแล้วแก้ได้ทุกช่อง ข้อที่มีป้าย "จากเสียง" ระบบเลือกให้')));
    offers.hidden = false;
  }

  // the same checks as the form's submit: say what is left, or bring the send button into view
  function readyToSend() {
    const hasText = $('message').value.trim().length >= 3 || !!document.querySelector('.chip[aria-pressed="true"]');
    const left = missingToSend({
      who: !!document.querySelector('[data-who][aria-pressed="true"]'),
      pinned: isPinned(),
      phone: $('phone')?.value || '',
      hasText,
    });
    const send = $('send');
    send?.classList.toggle('vc-ready', !left.length);
    window.dispatchEvent(new CustomEvent('voice-filled', { detail: { ready: !left.length } })); // guide.js moves on
    if (!left.length) {
      say('พร้อมส่งแล้ว ตรวจข้อมูลอีกครั้ง แล้วกด "ส่งเรื่องให้ทีมกู้ภัย"');
      send?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (!document.body.classList.contains('guiding')) pointer.show(send);
      return;
    }
    say('อีกนิดเดียว ยังขาด: {left}', { left });
    if (left.length === 1 && left[0] === 'เบอร์โทรติดต่อกลับ') $('phone')?.focus();
    // 3 Dec: the hand goes to the first thing still missing, so nobody has to guess where to tap next
    const next = $(NEXT_FOR[left[0]]);
    if (next && !document.body.classList.contains('guiding')) {
      next.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pointer.show(next, next.id === 'who' ? { choices: next.querySelectorAll('[data-who]') } : {});
    }
  }

  function setInput(id, v) {
    const i = $(id);
    if (!i) return;
    i.value = v;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('blur'));
  }

  mic.addEventListener('click', () => (on ? stop() : start()));
  doneBtn.addEventListener('click', () => { if (on) stop(); });
  // ลบทิ้ง: throw away this round (the box keeps what it had before) and take back what it filled while speaking
  trash.addEventListener('click', () => {
    if (!on) return;
    cancelRound();
    for (const x of roundFilled.reverse()) {
      if (!marked.has(x.node)) continue; // the person changed it: theirs now
      if (x.kind === 'chip' && x.node.getAttribute('aria-pressed') === 'true') x.node.click();
      if (x.kind === 'input') setInput(x.node.id, x.prev);
      x.node.classList.remove('vc-auto');
      marked.delete(x.node);
    }
    roundFilled = [];
    tick(null, null, '');
    say('ลบเสียงที่พูดแล้ว แตะไมค์เพื่อพูดใหม่');
  });
  $('f')?.addEventListener('submit', () => pointer.hide());
  // TH/EN button (also shown over the recording view): stop a recording in the old language (what was heard is kept),
  // pick the engine for the new one, and redraw what is on screen
  window.addEventListener('langchange', () => {
    if (on) stop();
    if (engine !== 'none') engine = choose();
    if (noteExtra !== undefined || !token.expired) setNote(noteExtra);
    say(...said);
    if (askTh) ask.textContent = T(askTh);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && on) stop(); }); // keyboard: Esc stops like the button
  // "ready" is only true at the moment it was checked: any change by the person removes the highlight
  for (const ev of ['input', 'click']) $('f')?.addEventListener(ev, (e) => { if (e.isTrusted && e.target !== $('send')) { $('send')?.classList.remove('vc-ready'); if (!on) pointer.hide(); } });
  // typing in the box counts too: re-check the cards (rules only) a moment after the person stops typing
  let typing;
  $('message').addEventListener('input', (e) => {
    if (e.isTrusted && undo.open) { undo.drop(); hideUndo(); } // they typed after พูดใหม่: undo must not erase it
    syncRedo();
  });
  $('message').addEventListener('input', (e) => {
    if (!e.isTrusted || on) return;
    clearTimeout(typing);
    typing = setTimeout(async () => {
      const t = $('message').value.trim();
      if (t.length < 3) return;
      const d = await clean('topics', t);
      if (d) tick(d.topics, d.missing, t);
    }, 1200);
  });
}

function micIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'vc-ic-mic');
  s.innerHTML = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/><path d="M8 22h8"/>';
  return s;
}

function stopIcon() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'vc-ic-stop');
  s.innerHTML = '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>';
  return s;
}
function sideIcon(paths) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = paths;
  return s;
}
// what missingToSend() says is still missing → the element to tap for it
const NEXT_FOR = {
  'เลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน': 'who',
  'ปักหมุดตำแหน่งผู้ประสบภัย': 'gps',
  'เล่าสั้น ๆ ว่าเกิดอะไรขึ้น': 'message',
  'เบอร์โทรติดต่อกลับ': 'phone',
};
const root = document.getElementById('voice');
if (root) mount(root);
