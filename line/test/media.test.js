// LINE chat photos/videos → case chat (Aum 21 Nov). No network: fetch is faked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentType, forwardMedia, MAX_BYTES, mediaKind, mediaText } from '../lib/media.js';

const UID = 'U' + 'a'.repeat(32);
const ev = (type, id = '123456') => ({ type: 'message', source: { userId: UID }, message: { type, id } });
const res = (status, body = {}, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
  arrayBuffer: async () => body.buf ?? new ArrayBuffer(0),
});

/** Fake LINE + backend + storage. Records every call. */
function fake({ transcoding = ['succeeded'], content, start = res(201, { case_id: 'c1', media: { id: 'm1' }, upload: { url: 'https://store/put', headers: { 'content-type': 'image/jpeg' } } }), put = res(200), done = res(200) } = {}) {
  const calls = [];
  let t = 0;
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers, body: init.body });
    if (url.endsWith('/content/transcoding')) return res(200, { status: transcoding[Math.min(t++, transcoding.length - 1)] });
    if (url.endsWith('/content')) return content ?? res(200, { buf: new Uint8Array([1, 2, 3]).buffer }, { 'content-type': 'image/jpeg', 'content-length': '3' });
    if (url.includes('/line/users/')) return start;
    if (url === 'https://store/put') return put;
    if (url.endsWith('/done')) return done;
    throw new Error('unexpected ' + url);
  };
  return { calls, deps: { fetch: f, apiUrl: 'https://api', intakeKey: 'k', lineToken: 'tok', wait: async () => {} } };
}

test('only images and videos are media; types fall back to what LINE serves', () => {
  assert.equal(mediaKind(ev('image')), 'photo');
  assert.equal(mediaKind(ev('video')), 'video');
  assert.equal(mediaKind(ev('audio')), null);
  assert.equal(mediaKind(ev('file')), null);
  assert.equal(mediaKind({ type: 'postback' }), null);
  assert.equal(contentType('photo', 'application/octet-stream'), 'image/jpeg');
  assert.equal(contentType('video', 'video/mp4; codecs=x'), 'video/mp4');
});

test('photo: LINE content → backend start (intake key, user id) → PUT bytes → done', async () => {
  const { calls, deps } = fake();
  assert.equal(await forwardMedia(ev('image'), deps), 'ok');
  assert.equal(calls[0].url, 'https://api-data.line.me/v2/bot/message/123456/content');
  assert.equal(calls[0].headers.authorization, 'Bearer tok');
  assert.equal(calls[1].url, `https://api/line/users/${UID}/media`);
  assert.equal(calls[1].headers['x-intake-key'], 'k');
  assert.deepEqual(JSON.parse(calls[1].body), { kind: 'photo', content_type: 'image/jpeg', size_bytes: 3 });
  assert.equal(calls[2].method, 'PUT');
  assert.equal(calls[3].url, 'https://api/line/cases/c1/media/m1/done');
});

test('video: waits for LINE transcoding; gives up politely if it takes too long', async () => {
  const ok = fake({ transcoding: ['processing', 'succeeded'], content: res(200, { buf: new Uint8Array([9]).buffer }, { 'content-type': 'video/mp4' }) });
  assert.equal(await forwardMedia(ev('video'), ok.deps), 'ok');
  assert.equal(ok.calls.filter((c) => c.url.endsWith('/transcoding')).length, 2);
  const slow = fake({ transcoding: ['processing'] });
  assert.equal(await forwardMedia(ev('video'), slow.deps), 'processing');
});

test('too big, no case, limit, and errors never throw', async () => {
  const big = fake({ content: res(200, {}, { 'content-length': String(MAX_BYTES.photo + 1) }) });
  assert.equal(await forwardMedia(ev('image'), big.deps), 'too_large');
  assert.equal(big.calls.some((c) => c.url.includes('/line/users/')), false); // nothing sent to the backend
  assert.equal(await forwardMedia(ev('image'), fake({ start: res(404, { code: 'NOT_FOUND' }) }).deps), 'no_case');
  assert.equal(await forwardMedia(ev('image'), fake({ start: res(409, { code: 'MEDIA_LIMIT' }) }).deps), 'limit');
  assert.equal(await forwardMedia(ev('image'), fake({ put: res(500) }).deps), 'error');
  const boom = { ...fake().deps, fetch: async () => { throw new Error('net'); } };
  assert.equal(await forwardMedia(ev('image'), boom), 'error');
  assert.equal(await forwardMedia(ev('image', 'not-a-number'), fake().deps), 'error');
});

test('Thai replies, no emoji', () => {
  assert.match(mediaText('ok', 'photo'), /^ได้รับรูปแล้ว/);
  assert.match(mediaText('no_case', 'video'), /แจ้งเหตุก่อน/);
  assert.match(mediaText('too_large', 'video'), /30 วินาที/);
  for (const r of ['ok', 'no_case', 'too_large', 'limit', 'processing', 'error']) {
    assert.ok([...mediaText(r, 'photo')].every((ch) => ch.codePointAt(0) < 0x2600), r);
  }
});
