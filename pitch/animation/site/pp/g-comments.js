// NARA REUNION EP2, part G · r202: the comments under her EP1 reel, on a FICTIONAL short-video app (no real app's look, name or logo). Made-up handles,
// plain coloured-circle avatars with an initial, no like counts, no swear words. Registered as the phone screen state 'comments':
//   key 'comments:<scroll units>:<highlight bitmask>' (540×1110 app units; the content scrolls under a fixed top bar and a fixed input bar).
export const COMMENTS = [
  { h: 'mm.mintt', c: '#e0a33a', txt: 'รำคาญแมลงมากค่ะ', fly: true },
  { h: 'pond_p', c: '#4f8fc0', txt: 'เสียงแมงวันแหมะสู', fly: true, icon: 'fly' },
  { h: 'kaew.kk', c: '#5aa36b', txt: 'ทำความสะอาดก่อนนน ละเดะมาอาบน้ำ จะได้สกปรกทีเดียว' },
  { h: 'jj_noodle', c: '#c0584f', txt: 'รำคาญเสียงแมลงวันเด้', fly: true },
  { h: 'ploy.pp', c: '#9a6cc4', txt: 'หนูให้เวลาพี่10วิ ทำต่อให้จบค่ะ!!!!' },
  { h: 'fern.ny', c: '#d07aa0', txt: 'เสียงแมลงแบบเริ่ด55', fly: true, icon: 'laugh' },
];
const TOP = 70, BOT = 980, LIST0 = 300, TXT = 27, LH = 35, WRAP = 400;
/** Lines of a comment, wrapped at spaces to WRAP units (Thai words, so a space is the only safe break). */
function lines(x, s) { x.font = `500 ${TXT}px Anuphan`; const out = []; let cur = ''; for (const w of s.split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && x.measureText(t).width > WRAP) { out.push(cur); cur = w; } else cur = t; } out.push(cur); return out; }
const rowH = (n) => 78 + n * LH + 26;
/** Each row's top (content units, before scrolling) and height. */
export function layout(x) { let y = LIST0; return COMMENTS.map((r) => { const L = lines(x, r.txt), top = y, hh = rowH(L.length); y += hh; return { top, h: hh, L }; }); }
/** How far the list can scroll (units) for this layout: the last row ends 24 units above the input bar. */
let MAX = null; export const scrollMax = () => MAX ??= (() => { const L = layout(document.createElement('canvas').getContext('2d')), end = L.at(-1).top + L.at(-1).h; return Math.max(0, end - BOT + 24); })();
/** Which rows the reader's eye has reached: a row lights once its first line is above the reading line readY (screen units, after scrolling). */
export const reached = (scroll, readY) => { const L = layout(document.createElement('canvas').getContext('2d')); let m = 0; L.forEach((r, i) => { if (COMMENTS[i].fly && r.top + 60 - scroll < readY) m |= 1 << i; }); return m; };

function fly(x, cx, cy, k = 1) { x.save(); x.translate(cx, cy); x.scale(k, k); x.fillStyle = 'rgba(170,200,230,0.85)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 7, -7, 8, 4.5, s * 0.5, 0, 7); x.fill(); }
  x.fillStyle = '#1b1c20'; x.beginPath(); x.ellipse(0, 1, 6, 9, 0, 0, 7); x.fill(); x.beginPath(); x.arc(0, -8, 4.5, 0, 7); x.fill(); x.restore(); }
function laugh(x, cx, cy) { x.save(); x.fillStyle = '#ffcf3d'; x.beginPath(); x.arc(cx, cy, 14, 0, 7); x.fill(); x.strokeStyle = '#6b4a14'; x.lineWidth = 2.4; x.lineCap = 'round';
  for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 5, cy - 3, 3.2, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); } x.fillStyle = '#6b4a14'; x.beginPath(); x.arc(cx, cy + 3, 6.5, 0, Math.PI); x.fill(); x.restore(); }
/** The EP1 reel's little cover (drawn, not a photo): her messy room, a figure with dark hair in a sage tee, three flies, a play mark. */
function thumb(x, X, Y, w, h) { x.save(); x.beginPath(); x.roundRect(X, Y, w, h, 12); x.clip(); x.fillStyle = '#cdbb9c'; x.fillRect(X, Y, w, h); x.fillStyle = '#8a5d3c'; x.fillRect(X, Y + h * 0.62, w, h * 0.38);
  x.fillStyle = '#6f7f99'; x.fillRect(X + 6, Y + h * 0.5, w * 0.55, h * 0.16); for (const [a, b, c] of [[0.6, 0.78, '#d9a441'], [0.15, 0.84, '#5c7a5c'], [0.72, 0.9, '#3d4d6a']]) { x.fillStyle = c; x.beginPath(); x.ellipse(X + w * a, Y + h * b, 14, 7, 0.3, 0, 7); x.fill(); }
  const cx = X + w * 0.5; x.fillStyle = '#7d9a78'; x.beginPath(); x.ellipse(cx, Y + h * 0.6, 26, 34, 0, 0, 7); x.fill(); x.fillStyle = '#c98f63'; x.beginPath(); x.arc(cx, Y + h * 0.33, 15, 0, 7); x.fill();
  x.fillStyle = '#1e1714'; x.beginPath(); x.arc(cx, Y + h * 0.31, 16, Math.PI, 0); x.fill(); x.fillRect(cx + 9, Y + h * 0.3, 8, 26); [[0.25, 0.2], [0.72, 0.24], [0.62, 0.12]].forEach(([a, b]) => fly(x, X + w * a, Y + h * b, 0.55));
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.arc(cx, Y + h * 0.5, 17, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(cx - 6, Y + h * 0.5 - 9); x.lineTo(cx + 10, Y + h * 0.5); x.lineTo(cx - 6, Y + h * 0.5 + 9); x.fill(); x.restore(); }

function drawComments(x, w, h, key) { const [, sc = '0', hm = '0'] = key.split(':'), scroll = +sc, hi = +hm, L = layout(x);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'left';
  x.save(); x.beginPath(); x.rect(0, TOP, w, BOT - TOP); x.clip(); x.translate(0, -scroll);
  // the reel this is under: its cover and a line about it
  thumb(x, 24, TOP + 14, 106, 188); x.fillStyle = '#15171c'; x.font = `600 25px Anuphan`; x.fillText('EP1 · 30 วันก่อน', 150, TOP + 44); x.fillText('งานเลี้ยงรุ่น', 150, TOP + 78);
  x.font = `500 21px Anuphan`; x.fillStyle = '#6a6f78'; x.fillText('nara.30days · เรื่องแต่ง', 150, TOP + 116); x.fillStyle = '#eef0f2'; x.fillRect(24, LIST0 - 14, w - 48, 2);
  COMMENTS.forEach((r, i) => { const { top, h: hh, L: ls } = L[i], on = (hi >> i) & 1;
    if (on) { x.fillStyle = '#fff3c4'; x.beginPath(); x.roundRect(10, top + 4, w - 20, hh - 8, 16); x.fill(); x.fillStyle = '#f2b41c'; x.beginPath(); x.roundRect(10, top + 14, 6, hh - 28, 3); x.fill(); }
    x.fillStyle = r.c; x.beginPath(); x.arc(56, top + 50, 26, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.font = `700 26px Anuphan`; x.textAlign = 'center'; x.fillText(r.h[0].toUpperCase(), 56, top + 51); x.textAlign = 'left';
    x.font = `600 21px Anuphan`; x.fillStyle = '#6a6f78'; x.fillText(r.h, 98, top + 34);
    x.font = `500 ${TXT}px Anuphan`; x.fillStyle = '#15171c'; ls.forEach((s, j) => x.fillText(s, 98, top + 70 + j * LH)); const lw = x.measureText(ls.at(-1)).width, ly = top + 70 + (ls.length - 1) * LH;
    if (r.icon === 'fly') fly(x, 98 + lw + 20, ly, 1.0); if (r.icon === 'laugh') laugh(x, 98 + lw + 22, ly);
    x.font = `500 19px Anuphan`; x.fillStyle = '#9aa0a8'; x.fillText(`${2 + i} ชม. · ตอบกลับ`, 98, top + 70 + ls.length * LH + 4); });
  x.restore();
  // the fixed top bar and input bar
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, TOP); x.fillStyle = '#eef0f2'; x.fillRect(0, TOP - 2, w, 2); x.fillStyle = '#15171c'; x.font = `700 29px Anuphan`; x.textAlign = 'center'; x.fillText('ความคิดเห็น', w / 2, TOP / 2 + 2);
  x.lineWidth = 4; x.strokeStyle = '#15171c'; x.lineCap = 'round'; x.beginPath(); x.moveTo(40, TOP / 2 - 12); x.lineTo(28, TOP / 2); x.lineTo(40, TOP / 2 + 12); x.stroke();
  x.fillStyle = '#ffffff'; x.fillRect(0, BOT, w, h - BOT); x.fillStyle = '#eef0f2'; x.fillRect(0, BOT, w, 2); x.beginPath(); x.roundRect(24, BOT + 14, w - 48, 52, 26); x.fill();
  x.fillStyle = '#9aa0a8'; x.font = `500 22px Anuphan`; x.textAlign = 'left'; x.fillText('แสดงความคิดเห็น…', 46, BOT + 41); }
(globalThis.__screens ??= {}).comments = drawComments;
