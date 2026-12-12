import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routeKey, roadRoute, routeLabel, _clearRouteCache } from '../public/track/route.js';

const GEO = { type: 'FeatureCollection', data: { distance: 2686, interval: 324 }, features: [
  { type: 'Feature', geometry: { type: 'LineString', coordinates: [[100.5788, 13.7765], [100.5792, 13.7775]] }, properties: { distance: 113, interval: 20 } },
  { type: 'Feature', geometry: { type: 'LineString', coordinates: [[100.5792, 13.7775], [100.5702, 13.7699]] }, properties: { distance: 2573, interval: 304 } },
] };

beforeEach(() => _clearRouteCache());

test('route: Longdo GeoJSON -> lat/lng path (lng/lat swapped, joints not doubled) + totals', () => {
  const r = parseRoute(GEO);
  assert.deepEqual(r.latlngs, [[13.7765, 100.5788], [13.7775, 100.5792], [13.7699, 100.5702]]);
  assert.equal(r.meters, 2686);
  assert.equal(r.seconds, 324);
  assert.equal(parseRoute({ features: [] }), null);
  assert.equal(parseRoute(null), null);
  assert.equal(parseRoute({ features: [{ geometry: { type: 'Point', coordinates: [1, 2] } }] }), null);
});

test('route: nearby starts share one request (about 110 m grid)', () => {
  const to = { lat: 13.769968, lng: 100.570227 };
  assert.equal(routeKey({ lat: 13.77621, lng: 100.57901 }, to), routeKey({ lat: 13.77639, lng: 100.57919 }, to));
  assert.notEqual(routeKey({ lat: 13.7765, lng: 100.579 }, to), routeKey({ lat: 13.7785, lng: 100.579 }, to));
});

test('route: first call asks Longdo once and redraws when it arrives; no key = no call', async () => {
  const calls = [];
  const fake = async (url) => { calls.push(url); return new Response(JSON.stringify(parseRoute(GEO))); };
  const from = { lat: 13.7765, lng: 100.579 };
  const to = { lat: 13.769968, lng: 100.570227 };
  assert.equal(roadRoute('', from, to, null, 0, fake), null);
  let ready = 0;
  assert.equal(roadRoute('k', from, to, () => ready++, 0, fake), null);
  assert.equal(roadRoute('k', from, to, () => ready++, 1, fake), null, 'pending: no second request');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 1);
  assert.equal(calls[0], '/api/route?flat=13.7765&flon=100.579&tlat=13.769968&tlon=100.570227');
  assert.equal(ready, 1);
  assert.equal(roadRoute('k', from, to, null, Date.now(), fake).meters, 2686);
});

test('route: Longdo down never throws, falls back to null', async () => {
  const r = roadRoute('k', { lat: 1, lng: 1 }, { lat: 2, lng: 2 }, null, 0, async () => { throw new Error('down'); });
  assert.equal(r, null);
  await new Promise((res) => setTimeout(res, 10));
});

test('route: label', () => {
  assert.equal(routeLabel(2686), '2.7 กม. ตามถนน');
  assert.equal(routeLabel(450), '450 ม. ตามถนน');
  assert.equal(routeLabel(0), '');
});

test('api/route: rejects points outside Thailand, needs the server key, sends a Referer to Longdo, caches', async () => {
  process.env.LONGDO_API_KEY = 'srv';
  process.env.PUBLIC_URL = 'https://line.test';
  const { GET } = await import('../api/route.js');
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response(JSON.stringify(GEO)); };
  assert.equal((await GET(new Request('https://x/api/route?flat=51.5&flon=0.1&tlat=13.7&tlon=100.5'))).status, 400);
  assert.equal((await GET(new Request('https://x/api/route?flat=a'))).status, 400);
  const q = 'https://x/api/route?flat=13.7765&flon=100.579&tlat=13.769968&tlon=100.570227';
  const r = await GET(new Request(q));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).meters, 2686);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers.Referer, 'https://line.test/');
  assert.match(calls[0].url, /key=srv/);
  await GET(new Request(q));
  assert.equal(calls.length, 1, 'second viewer uses the cache');
  globalThis.fetch = async () => new Response("throw 'Route Service API Key Error';");
  assert.equal((await GET(new Request('https://x/api/route?flat=13.70&flon=100.50&tlat=13.71&tlon=100.51'))).status, 502);
});
