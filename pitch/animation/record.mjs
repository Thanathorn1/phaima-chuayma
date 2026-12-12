// ภัยมา-ช่วยมา demo clip: render the 3D scene in site/ to out/demo-clip.mp4 (1080×1920, 30 fps, silent), and a poster frame.
//   npm run clip                      (from pitch/)
//   node animation/record.mjs --from 4 --to 7 --out out/test.mp4      (a part only, for a quick check)
// What to edit (Kiro):
//   site/pp/shots-phaima.js  — the scenes themselves: p1 flood in the home, p2 the phone chat, p3 the team-lead screen (texts, colours, cameras)
//   site/cues.json           — which shot plays when: scenes[{ id, shot, start }] and duration (seconds). Scene modules are written from it below.
// Every frame is a pure function of its time, so a re-render gives the same pixels. Needs: Node 20+, ffmpeg (brew install ffmpeg),
// and a Chromium for playwright-core (npx playwright install chromium).
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import loadFacts from '../deck/facts.cjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, 'site'), OUT = path.resolve(HERE, '..', 'out');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };

// 0. our own tests + classifier output, read fresh (the classify card in shot p3 shows the real result for its message; the page fetches /facts.json)
const facts = JSON.stringify(loadFacts());
// 1. scene modules from cues.json (one tiny module per scene: it draws its shot at the scene's own time)
const cues = JSON.parse(readFileSync(path.join(SITE, 'cues.json'), 'utf8'));
for (const f of readdirSync(path.join(SITE, 'scenes'))) rmSync(path.join(SITE, 'scenes', f));
for (const s of cues.scenes) writeFileSync(path.join(SITE, 'scenes', `${s.id}.js`), `import { shoot } from '/timeline.js';\nexport function draw(ctx, o) { return shoot(ctx, ${JSON.stringify(s.shot)}, o.t + (o.from ?? 0)); }\n`);

// 2. a local server for site/ only
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
const server = http.createServer((req, res) => { if (req.url === '/facts.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(facts); } const p = path.join(SITE, decodeURIComponent(req.url.split('?')[0])); if (!p.startsWith(SITE) || !existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(p)] ?? 'application/octet-stream' }); res.end(readFileSync(p)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/index.html`;

// 3. render every frame, then encode
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } }); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url); const { frames } = await page.evaluate(() => window.LAOVIO.ready);
const fps = 30, f0 = Math.round(+arg('from', 0) * fps), f1 = Math.min(frames, Math.round(+arg('to', cues.duration) * fps)), tmp = mkdtempSync(path.join(tmpdir(), 'phaima-clip-'));
for (let f = f0; f < f1; f++) { const png = await page.evaluate((i) => { window.LAOVIO.renderFrame(i); return window.LAOVIO.png(); }, f); writeFileSync(path.join(tmp, `f${String(f - f0).padStart(5, '0')}.png`), Buffer.from(png, 'base64')); if ((f - f0) % 30 === 0) process.stdout.write(`\rframe ${f - f0 + 1}/${f1 - f0}`); }
await browser.close(); server.close(); console.log('');
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
mkdirSync(OUT, { recursive: true }); const out = path.resolve(arg('out', path.join(OUT, 'demo-clip.mp4')));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(tmp, 'f%05d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', out]);
if (!process.argv.includes('--out')) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1.0', '-i', out, '-frames:v', '1', path.join(OUT, 'demo-poster.png')]);
rmSync(tmp, { recursive: true }); console.log(`wrote ${out} (${(f1 - f0) / fps} s)`);
