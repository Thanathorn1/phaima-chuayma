import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { view, etaText } from '../public/track/view.js';
import { routeLabel } from '../public/track/route.js';

// The English table in public/i18n.js (a browser script), read as data.
const src = readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');
const EN = Function('return ' + src.match(/const EN = (\{[\s\S]*?\n  \});/)[1])();
const en = Object.assign((th, p) => {
  assert.ok(th in EN, `no English for: ${th}`);
  return EN[th].replace(/\{(\w+)\}/g, (m, k) => (p && k in p ? String(p[k]) : m));
}, { locale: 'en-GB' });

const PAGES = ['report', 'call', 'track'];

test('i18n: every marked text, placeholder, label and title on the reporter pages has English', () => {
  for (const page of PAGES) {
    const html = readFileSync(new URL(`../public/${page}/index.html`, import.meta.url), 'utf8');
    assert.match(html, /<script src="\/i18n\.js"><\/script>/, `${page} loads i18n.js`);
    const found = [
      ...[...html.matchAll(/<(\w+) data-t(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map((m) => m[2].trim()),
      ...[...html.matchAll(/data-t-ph placeholder="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-t-aria aria-label="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/<title data-t-title>([^<]+)</g)].map((m) => m[1]),
    ];
    assert.ok(found.length > 3, `${page}: marked text found`);
    for (const th of found) assert.ok(th in EN, `${page}: no English for "${th}"`);
  }
});

test('i18n: tracking page reads in English with a translator, Thai without', () => {
  const d = { step: 3, code: 'A1', lat: 18.79, lng: 98.98, units: [{ name: 'Unit 7', status: 'en_route', eta: { distance_km: 3.42, duration_min: 11.6 } }] };
  assert.equal(view(d, Date.now(), en).headline, 'Unit 7 is on the way');
  assert.equal(view(d, Date.now(), en).detail, '3.4 km away · about 12 min');
  assert.equal(view(d).headline, 'Unit 7 กำลังเดินทาง');
  assert.equal(view({ step: 1 }, Date.now(), en).headline, 'Report received, finding the nearest unit');
  assert.equal(etaText({ distance_km: 0.45, distance_source: 'straight' }, en), '450 m away (straight line)');
  assert.equal(routeLabel(2686, en), '2.7 km by road');
});

test('i18n: every Thai text the voice view shows has English', async () => {
  const js = readFileSync(new URL('../public/report/voice.js', import.meta.url), 'utf8');
  const { ASKS, MESSAGES, missingToSend } = await import('../public/report/voice-core.js');
  const thai = (s) => /[฀-๿]/.test(s);
  const lit = (re) => [...js.matchAll(re)].map((m) => m[1]);
  const found = [
    ...lit(/\bT\('([^']+)'/g), // T('…') calls
    ...lit(/\bsay\('([^']+)'/g), // status line, translated inside say()
    ...lit(/setNote\('([^']+)'/g), // notes, translated inside setNote()
    ...lit(/: '([^']+)'\)\);\s*$/gm), // setNote(cond ? 'a' : 'b') second branch
    ...lit(/\? '([^']+)' :/g), // ternaries in the mic label / notes
    ...lit(/\[\s*'\w+',\s*'([^']+)'\s*\]/g), // CARDS labels
    ...lit(/'data-t(?:-aria)?': ''[^)]*?, '([^']+)'\)/g), // marked static texts
    ...lit(/'aria-label': '([^']+)'/g),
    ...Object.values(ASKS),
    ...Object.values(MESSAGES),
    ...missingToSend({ who: false, pinned: false, phone: '', hasText: false }),
  ].filter(thai);
  assert.ok(found.length > 30, `voice texts found: ${found.length}`);
  for (const th of found) assert.ok(th in EN, `voice: no English for "${th}"`);
});

test('voice: card 4 asks what happened', () => {
  const js = readFileSync(new URL('../public/report/voice.js', import.meta.url), 'utf8');
  assert.match(js, /\['water', 'เกิดอะไรขึ้น'\]/);
  assert.doesNotMatch(readFileSync(new URL('../public/report/index.html', import.meta.url), 'utf8'), /html\[lang="en"\] #voice \{ display: none/);
});
