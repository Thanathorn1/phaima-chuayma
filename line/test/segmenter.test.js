// Mic button logic (Donnie): cutting speech into pieces, keeping their order, picking a format. No audio needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderedText, createSegmenter, externalUrl, extFor, inLineApp, pickMimeType, rms } from '../public/report/segmenter.js';
import { allow, MAX_PIECE_BYTES, pieceOk } from '../lib/voice-proxy.js';

/** run the segmenter over [level, ms] steps at 50 ms frames; returns the cuts with their time */
function run(seg, steps) {
  const cuts = [];
  let t = 0;
  for (const [level, ms] of steps) {
    for (let i = 0; i < ms / 50; i++) {
      const r = seg.push(level, t);
      if (r) cuts.push({ ...r, at: t });
      t += 50;
    }
  }
  return cuts;
}

test('a piece ends after ~0.8 s of quiet that follows speech', () => {
  const cuts = run(createSegmenter(), [[0.001, 500], [0.2, 2000], [0.001, 1000]]);
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].keep, true);
  assert.ok(cuts[0].at >= 2450 + 800 && cuts[0].at <= 2450 + 900, String(cuts[0].at)); // last loud frame at 2450 ms
});

test('a piece never runs past 15 s, even while talking non-stop', () => {
  const cuts = run(createSegmenter(), [[0.001, 400], [0.2, 30700]]);
  assert.equal(cuts.length, 2);
  assert.deepEqual(cuts.map((c) => c.at), [15000, 30000]);
  assert.ok(cuts.every((c) => c.keep));
});

test('less than 0.5 s of speech (a cough, a click) is thrown away', () => {
  const cuts = run(createSegmenter(), [[0.001, 300], [0.2, 300], [0.001, 1000]]);
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].keep, false);
});

test('only silence: cut at 15 s and thrown away, so a quiet room never builds a huge file', () => {
  const cuts = run(createSegmenter(), [[0.002, 15100]]);
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].keep, false);
});

test('the threshold follows the background noise', () => {
  const seg = createSegmenter();
  const cuts = run(seg, [[0.02, 3000]]); // a noisy room: 0.02 is the background, not speech
  assert.ok(seg.threshold > 0.03, String(seg.threshold));
  assert.equal(cuts.length, 0);
});

test('pieces come back in the order they were spoken, whatever order they finish', () => {
  const out = [];
  const q = createOrderedText((t) => out.push(t));
  const a = q.take(), b = q.take(), c = q.take();
  q.put(c, 'สาม');
  q.put(a, 'หนึ่ง');
  assert.deepEqual(out, ['หนึ่ง']);
  assert.equal(q.pending, 2);
  q.put(b, ''); // silence or a failed piece must not block the next one
  assert.deepEqual(out, ['หนึ่ง', 'สาม']);
  assert.equal(q.pending, 0);
});

test('recording format: webm/opus on Android, mp4 on iPhone, nothing if unsupported', () => {
  assert.equal(pickMimeType((t) => t.startsWith('audio/webm')), 'audio/webm;codecs=opus');
  assert.equal(pickMimeType((t) => t === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickMimeType(() => false), '');
  assert.equal(pickMimeType(() => { throw new Error('old browser'); }), '');
  assert.equal(extFor('audio/mp4'), 'm4a');
  assert.equal(extFor('audio/webm;codecs=opus'), 'webm');
});

test('rms and LINE detection', () => {
  assert.equal(rms(new Float32Array([0.5, -0.5])), 0.5);
  assert.equal(rms(new Float32Array([])), 0);
  assert.equal(inLineApp('Mozilla/5.0 (iPhone) AppleWebKit Line/14.20.0'), true);
  assert.equal(inLineApp('Mozilla/5.0 (iPhone) Safari/604.1'), false);
  assert.match(externalUrl('https://phaima-line.vercel.app/report/?t=abc'), /t=abc&openExternalBrowser=1$/);
});

test('proxy: piece size and type checks, per-user limit', () => {
  assert.equal(pieceOk({ size: 1000, type: 'audio/webm;codecs=opus' }), null);
  assert.equal(pieceOk({ size: 1000, type: 'audio/mp4' }), null);
  assert.equal(pieceOk({ size: MAX_PIECE_BYTES + 1, type: 'audio/webm' }).status, 413);
  assert.equal(pieceOk({ size: 10, type: 'text/plain' }).status, 415);
  assert.equal(pieceOk('just a string').status, 400);
  assert.equal(pieceOk({ size: 0, type: 'audio/webm' }).status, 400);
  const now = 1_000_000;
  for (let i = 0; i < 120; i++) assert.equal(allow('Utest', now), true);
  assert.equal(allow('Utest', now), false);
  assert.equal(allow('Utest', now + 11 * 60 * 1000), true);
});
