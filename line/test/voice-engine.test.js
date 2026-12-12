// Bug 21 Nov (Donnie on iPhone, LINE in-app browser): STT was not set up, so the first tap recorded with MediaRecorder,
// /api/transcribe answered 503, the mic switched to the phone's own speech recognition mid-sentence, the first words were
// lost and the screen showed two red errors. Now the engine is picked BEFORE the first tap, from a readiness check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES, noteFor, pickEngine } from '../public/report/voice-core.js';
import { sttReadiness } from '../lib/voice-proxy.js';

const can = { canRecord: true, mime: 'audio/mp4', speech: true };

test('STT not ready: start with the phone speech recognition, never record for a server that is down', () => {
  assert.equal(pickEngine({ ...can, sttReady: false }), 'browser');
  assert.equal(pickEngine({ ...can, sttReady: true }), 'server');
  assert.equal(pickEngine({ ...can, speech: false, sttReady: false }), 'none');
  assert.equal(pickEngine({ canRecord: false, mime: '', speech: true, sttReady: true }), 'browser');
  assert.equal(pickEngine({ canRecord: false, mime: '', speech: false, sttReady: true }), 'none');
});

test('using the phone speech recognition is normal, not an error', () => {
  const n = noteFor('browser', null);
  assert.equal(n.level, 'info');
  assert.doesNotMatch(n.text, /ไม่พร้อม|ไม่สำเร็จ/);
  assert.equal(noteFor('server', null), null);
  assert.equal(noteFor('none', null).level, 'warn');
});

test('switching mid-speech says what happened once, plainly, and asks to say it again', () => {
  const n = noteFor('browser', 'switched');
  assert.equal(n.level, 'warn');
  assert.match(n.text, /พูดอีกครั้ง/);
  assert.equal(n.text, MESSAGES.switched);
  assert.doesNotMatch(MESSAGES.switched, /ไม่ได้ยินเสียง/);
});

test('readiness: not configured = not ready, no call made', async () => {
  let called = false;
  const r = await sttReadiness({}, async () => { called = true; return true; });
  assert.deepEqual(r, { ready: false, why: 'not_configured' });
  assert.equal(called, false);
});

test('readiness: configured and the STT server answers its health check = ready', async () => {
  const env = { WHISPER_URL: 'https://stt.example/', STT_SHARED_SECRET: 'x' };
  assert.deepEqual(await sttReadiness(env, async (url) => url === 'https://stt.example/health'), { ready: true });
  assert.deepEqual(await sttReadiness(env, async () => false), { ready: false, why: 'down' });
  assert.deepEqual(await sttReadiness(env, async () => { throw new Error('timeout'); }), { ready: false, why: 'down' });
});
