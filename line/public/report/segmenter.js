// Pure logic for the mic button (Donnie, voice-intake §3): where to cut speech into pieces, and putting the
// transcribed pieces back in order. No browser APIs here, so node --test can run it (line/test/segmenter.test.js).

/**
 * Feed it one loudness value (RMS, 0..1) every ~50 ms. It answers what to do with the recording:
 *   null                               keep recording this piece
 *   { cut: true, keep, speechMs }      end this piece now and start the next one at once;
 *                                      keep=false = throw it away (too little speech: noise, a cough, silence)
 * A piece ends after `silenceMs` of quiet following speech, or after `maxMs` in any case.
 * The threshold follows the room: speech = louder than ~3x the background noise (and never below `minLevel`).
 * The background is measured in the first `calibrateMs` after the button is pressed (people take a breath first),
 * then only from quiet frames.
 */
export function createSegmenter({ silenceMs = 800, maxMs = 15000, minSpeechMs = 500, minLevel = 0.012, ratio = 3, calibrateMs = 400 } = {}) {
  let start = null;
  let first = null;
  let last = null;
  let speechMs = 0;
  let lastSpeechAt = null;
  let noise = minLevel / ratio;
  let calSum = 0;
  let calN = 0;
  return {
    get threshold() {
      return Math.max(minLevel, noise * ratio);
    },
    push(rms, now) {
      if (start === null) start = first = now;
      const dt = last === null ? 0 : Math.min(now - last, 200);
      last = now;
      if (now - first < calibrateMs) {
        calSum += rms;
        calN += 1;
        noise = Math.max(noise, calSum / calN);
        return null;
      }
      const threshold = Math.max(minLevel, noise * ratio);
      if (rms > threshold) {
        speechMs += dt;
        lastSpeechAt = now;
      } else {
        noise = noise * 0.95 + rms * 0.05; // learn the background only from quiet frames
      }
      const quietFor = lastSpeechAt === null ? 0 : now - lastSpeechAt;
      const endBySilence = speechMs > 0 && quietFor >= silenceMs;
      const endByLength = now - start >= maxMs;
      if (!endBySilence && !endByLength) return null;
      const out = { cut: true, keep: speechMs >= minSpeechMs, speechMs };
      start = now;
      speechMs = 0;
      lastSpeechAt = null;
      return out;
    },
  };
}

/** Pieces finish converting in any order; text comes out only in the order they were spoken. */
export function createOrderedText(onText) {
  let next = 0;
  let seq = 0;
  const done = new Map();
  const flush = () => {
    while (done.has(next)) {
      const t = done.get(next);
      done.delete(next);
      next += 1;
      if (t) onText(t);
    }
  };
  return {
    /** reserve the next number when a piece is cut */
    take: () => seq++,
    /** a piece finished (text may be "" for silence or a failure: it still lets later pieces through) */
    put(n, text) {
      done.set(n, (text || '').trim());
      flush();
    },
    get pending() {
      return seq - next;
    },
  };
}

/** The best recording format this browser has: Android Chrome → webm/opus, iPhone Safari → mp4/aac. */
export function pickMimeType(isTypeSupported) {
  const order = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return order.find((t) => {
    try {
      return isTypeSupported(t);
    } catch {
      return false;
    }
  }) || '';
}

export const extFor = (mime) => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm');

/** RMS of one frame of samples (-1..1). */
export function rms(samples) {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
  return samples.length ? Math.sqrt(s / samples.length) : 0;
}

/** Inside LINE's own browser the mic or speech recognition may not work; we offer to open the page outside. */
export const inLineApp = (ua) => /\bLine\//i.test(ua);

export function externalUrl(href) {
  const u = new URL(href);
  u.searchParams.set('openExternalBrowser', '1'); // LINE opens such links in the phone's default browser
  return u.toString();
}
