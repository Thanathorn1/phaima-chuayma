import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byFastest, cacheKey, parseRoute, routeUrl, straightLeg } from '../src/routing/route-data.ts';

const DIN_DAENG = { lat: 13.77, lng: 100.555 };
const PRACHACHUEN = { lat: 13.838, lng: 100.5435 };

test('Longdo key error and garbage give no route (caller falls back to straight line)', () => {
  assert.equal(parseRoute("throw 'Route Service API Key Error';"), null); // real reply without a valid key
  assert.equal(parseRoute('{}'), null);
  assert.equal(parseRoute('{"data":[]}'), null);
  assert.equal(parseRoute('{"data":[{"distance":0,"interval":10}]}'), null);
  assert.equal(parseRoute('not json'), null);
});

test('route reply: metres → km, seconds → minutes rounded up', () => {
  assert.deepEqual(parseRoute('{"data":[{"distance":9431,"interval":1325}]}'), {
    distance_km: 9.4, duration_min: 23, distance_source: 'road',
  });
  assert.deepEqual(parseRoute('{"distance":"12000","interval":"600"}'), {
    distance_km: 12, duration_min: 10, distance_source: 'road',
  });
  assert.equal(parseRoute('{"data":{"distance":5000}}')!.duration_min, null);
});

test('straight-line fallback is labelled and has no travel time', () => {
  const s = straightLeg(DIN_DAENG, PRACHACHUEN);
  assert.equal(s.distance_source, 'straight');
  assert.equal(s.duration_min, null);
  assert.ok(s.distance_km > 7 && s.distance_km < 8.5, String(s.distance_km));
});

test('fastest first; a nearer team that is slower by road comes later', () => {
  const legs = [
    { name: 'near-but-slow', distance_km: 4, duration_min: 30, distance_source: 'road' as const },
    { name: 'far-but-fast', distance_km: 9, duration_min: 14, distance_source: 'road' as const },
    { name: 'no-route', distance_km: 2, duration_min: null, distance_source: 'straight' as const },
  ];
  assert.deepEqual([...legs].sort(byFastest).map((l) => l.name), ['far-but-fast', 'near-but-slow', 'no-route']);
});

test('route URL: fastest with traffic (mode=t), key in query; cache key on a ~100 m grid', () => {
  const u = new URL(routeUrl(DIN_DAENG, PRACHACHUEN, 'K'));
  assert.equal(u.origin + u.pathname, 'https://api.longdo.com/RouteService/json/route/guide');
  assert.equal(u.searchParams.get('mode'), 't');
  assert.equal(u.searchParams.get('flat'), '13.77');
  assert.equal(u.searchParams.get('tlon'), '100.5435');
  assert.equal(u.searchParams.get('key'), 'K');
  assert.equal(cacheKey({ lat: 13.77012, lng: 100.55504 }, PRACHACHUEN), cacheKey(DIN_DAENG, PRACHACHUEN));
});
