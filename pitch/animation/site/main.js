// NARA REUNION (30 วันก่อนงานเลี้ยงรุ่น) EP2: one 3D page (forked from EP1 r6). Shots draw their own in-world words (phone, contract, end card);
// a proof labels each excerpt with its shot and time. Every text box a frame draws is reported.
import { loadFonts } from '/kit/fonts.js';
import { renderer } from '/pp/gl.js';

const W = 1080, H = 1920, cv = document.getElementById('c'), ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true });
let piece, cues, scenes;
const ready = (async () => {
  piece = await (await fetch('/piece.json')).json(); cues = await (await fetch('/cues.json')).json(); const fonts = await loadFonts(piece.fonts);
  scenes = await Promise.all(cues.scenes.map(async (s, k) => ({ ...s, end: cues.scenes[k + 1]?.start ?? cues.duration, mod: await import(`/scenes/${s.id}.js`) })));
  // a speaker's mouth: the loudness envelope of whichever of their lines is playing at this film time (30 values per second)
  globalThis.__talk = (who) => { const T = globalThis.__filmT ?? -1; for (const l of cues.lines ?? []) if (l.who === who && l.env && T >= l.start && T < l.end) return l.env[Math.min(l.env.length - 1, Math.floor((T - l.start) * 30))] ?? 0; return 0; };
  globalThis.__cues = cues; globalThis.__fontsReady = true; return { fonts, frames: Math.round(cues.duration * piece.fps) };
})();
const M = { l: 90, r: W - 90, t: 210, b: H - 360 };
function text(str, x, y, { size = 54, weight = 600, color = '#ffffff', rim = '#141518', align = 'center', alpha = 1, role = 'caption', font = 'Kanit' } = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.font = `${weight} ${size}px ${font}`; let m = ctx.measureText(str), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; const room = M.r - M.l - size * 0.3; if (w > room) { size = Math.floor(size * room / w); ctx.font = `${weight} ${size}px ${font}`; m = ctx.measureText(str); w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; }
  let x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; x0 = Math.max(M.l + size * 0.15, Math.min(M.r - size * 0.15 - w, x0)); const yy = Math.max(M.t + m.actualBoundingBoxAscent + size * 0.15, Math.min(M.b - m.actualBoundingBoxDescent - size * 0.15, y));
  ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.18; ctx.strokeStyle = rim; ctx.strokeText(str, x0 + m.actualBoundingBoxLeft, yy); ctx.fillStyle = color; ctx.fillText(str, x0 + m.actualBoundingBoxLeft, yy); ctx.restore();
  const pad = size * 0.1; return { role, text: str, left: x0 - pad, right: x0 + w + pad, top: yy - m.actualBoundingBoxAscent - pad, bottom: yy + m.actualBoundingBoxDescent + pad };
}
function chip(str, x, y, { size = 30, alpha = 1, fill = 'rgba(20,18,24,0.72)', color = '#fff6df', align = 'left', role = 'chip' } = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = `600 ${size}px Anuphan`; const m = ctx.measureText(str), w = m.width + size * 1.0, h = size * 1.55; let x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; x0 = Math.max(12, Math.min(W - 12 - w, x0)); const y0 = Math.max(12, Math.min(H - 12 - h, y));
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, h / 2); ctx.fill(); ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(str, x0 + size * 0.5, y0 + h / 2 + 1); ctx.restore();
  return { role, text: str, left: x0, right: x0 + w, top: y0, bottom: y0 + h };
}
globalThis.__text = (s, x, y, o) => text(s, x, y, o); globalThis.__chip = (s, x, y, o) => chip(s, x, y, o);
function renderFrame(fi) { const time = fi / piece.fps, s = scenes.findLast((x) => time >= x.start - 1e-9) ?? scenes[0], t = time - s.start; ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0f1113'; ctx.fillRect(0, 0, W, H);
  globalThis.__filmT = time; globalThis.__sceneD = s.end - s.start; const marks = s.mod.draw(ctx, { t, d: s.end - s.start, time, cues, from: s.from ?? 0 }) ?? {}; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; const boxes = [...(marks.boxes ?? [])];
  if (piece.proof && s.label) boxes.push(chip(`${s.label} · ${(t + (s.from ?? 0)).toFixed(2)} s${cues.audio ? '' : ' · ไม่มีเสียง'}`, W / 2, M.b + 40, { size: 22, align: 'center', fill: 'rgba(15,17,19,0.82)', color: '#d1fe17', role: 'proof-label' }));
  delete marks.boxes; const i = renderer.info; marks.gl = { calls: i.render.calls, triangles: i.render.triangles }; return { scene: s.id, shot: marks.shot, boxes, marks }; }
async function pixelHash() { const d = await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, W, H).data); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
window.LAOVIO = { ready, renderFrame, pixelHash, extras: {}, png: () => cv.toDataURL('image/png').split(',')[1] };
