import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLocation, isShortMapsLink, resolveShortLink } from '../lib/geo.js';

test('parseLocation: plain coordinates', () => {
  assert.deepEqual(parseLocation('18.7883, 98.9853'), { lat: 18.7883, lng: 98.9853 });
  assert.deepEqual(parseLocation('18.7883 98.9853'), { lat: 18.7883, lng: 98.9853 });
  assert.deepEqual(parseLocation('(13.7563,100.5018)'), { lat: 13.7563, lng: 100.5018 });
});

test('parseLocation: Google Maps URLs, place pin wins over map centre', () => {
  assert.deepEqual(parseLocation('https://www.google.com/maps/place/X/@18.80,98.90,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d18.7952!4d98.9531'), { lat: 18.7952, lng: 98.9531 });
  assert.deepEqual(parseLocation('https://www.google.com/maps/@13.75,100.50,14z'), { lat: 13.75, lng: 100.5 });
  assert.deepEqual(parseLocation('https://maps.google.com/?q=18.79,98.98'), { lat: 18.79, lng: 98.98 });
  assert.deepEqual(parseLocation('https://www.google.com/maps/search/?api=1&query=18.79%2C98.98'), { lat: 18.79, lng: 98.98 });
});

test('parseLocation: not coordinates', () => {
  for (const s of ['วัดป่าแดด', '', '0,0', '200, 50', 'บ้านเลขที่ 12 หมู่ 3', 'https://example.com']) assert.equal(parseLocation(s), null, s);
});

test('short links: only Google hosts are followed', async () => {
  assert.equal(isShortMapsLink('https://maps.app.goo.gl/abc'), true);
  assert.equal(isShortMapsLink('https://evil.example/abc'), false);
  assert.equal(isShortMapsLink('http://maps.app.goo.gl/abc'), false);
  const hops = { 'https://maps.app.goo.gl/abc': 'https://www.google.com/maps/place/X/data=!3d18.7!4d98.9' };
  const f = async (u) => new Response(null, { status: 302, headers: { location: hops[u] ?? '' } });
  assert.match(await resolveShortLink('https://maps.app.goo.gl/abc', f), /!3d18\.7!4d98\.9/);
  const bad = async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } });
  assert.equal(await resolveShortLink('https://maps.app.goo.gl/abc', bad), null);
});

test('placeText: address-only Maps links give their text for search', async () => {
  const { placeText, isGoogleMapsUrl } = await import('../lib/geo.js');
  assert.equal(placeText('https://www.google.com/maps?q=%E0%B8%A7%E0%B8%B1%E0%B8%94+%E0%B8%9B%E0%B9%88%E0%B8%B2'), 'วัด ป่า');
  assert.equal(placeText('https://www.google.com/maps/place/Wat+Phra+Singh/'), 'Wat Phra Singh');
  assert.equal(placeText('https://www.google.com/maps/@13,100,14z'), null);
  assert.equal(isGoogleMapsUrl('https://maps.google.com/?q=x'), true);
  assert.equal(isGoogleMapsUrl('https://www.google.com/maps/place/x'), true);
  assert.equal(isGoogleMapsUrl('https://www.google.com/search?q=x'), false);
});

test('cleanThaiAddress drops admin words, postcode and country', async () => {
  const { cleanThaiAddress } = await import('../lib/geo.js');
  assert.equal(cleanThaiAddress('12 ถ.ห้วยแก้ว ตำบลสุเทพ อำเภอเมืองเชียงใหม่ เชียงใหม่ 50200 ประเทศไทย'), '12 ห้วยแก้ว สุเทพ เมืองเชียงใหม่ เชียงใหม่');
  assert.equal(cleanThaiAddress('วัดพระสิงห์'), 'วัดพระสิงห์');
});
