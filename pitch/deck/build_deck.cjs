// ภัยมา-ช่วยมา · team 11 pitch deck (10 minutes, Thai). Kiro: edit the slides below, then `npm run deck` → out/phaima-pitch.pptx.
// animate.cjs (run by `npm run deck` after this) adds the Morph transitions, the slow Ken Burns zoom on photos and one short entrance per
// content block (every shape whose objectName starts with "anim"). Speaker notes on each slide are the demo script (with timings).
// No made-up statistics: numbers on the slides come from our own code, tests and seed data at build time (deck/facts.py).
//
// Direction (unslop pass, 17 Nov): a night shift in a flood. Dark ink throughout, wet street light, one accent, the orange of a life jacket,
// used once per slide for the thing a person decides (the score, the team, "ยืนยัน"). Headings in Kanit SemiBold, body in Tahoma.
// Kanit is not embedded (pptxgenjs cannot): install pitch/animation/site/fonts/kanit/Kanit-SemiBold.ttf on the laptop that presents,
// or PowerPoint falls back to another font for headings.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const pptxgen = require('pptxgenjs');
const loadFacts = require('./facts.cjs');

const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.resolve(__dirname, '..', 'out');
// one ink ramp, three text roles, one accent
const C = { bg: '0B1116', raised: '141C23', track: '24313A', bar: '8C9AA3', text1: 'F2F4F5', text2: 'B7C2C9', text3: '7D8B94', accent: 'F2822E', hair: 'FFFFFF' };
const FONT = 'Tahoma', HEAD = 'Kanit SemiBold'; // Tahoma has Thai on Windows and macOS PowerPoint
const SW = 13.333, SH = 7.5, M = 0.75; // slide size and outer margin (inches)
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'ภัยมา-ช่วยมา · Team 11'; pres.author = 'Team 11'; pres.theme = { headFontFace: HEAD, bodyFontFace: FONT };
pres.defineSlideMaster({ title: 'INK', background: { color: C.bg }, objects: [], slideNumber: { x: 12.45, y: 6.98, w: 0.4, h: 0.3, color: C.text3, fontSize: 9, fontFace: FONT, align: 'right' } });

// every number and example below is read from our own code at build time: pytest result, classifier output (Bedrock first), seed data
const facts = loadFacts();
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'requests.json'), 'utf8'));
const TH = { flood: 'น้ำท่วม', landslide: 'ดินถล่ม', fire: 'ไฟไหม้', wildfire_haze: 'ไฟป่า/ควัน', storm: 'พายุ', earthquake: 'แผ่นดินไหว', medical: 'เจ็บป่วย', other: 'อื่น ๆ' };
const counts = Object.keys(TH).map((k) => seed.filter((r) => r.expected_hazard === k).length);

let n = 0; const T = (s, text, o) => s.addText(text, { isTextBox: true, fontFace: FONT, margin: 0, color: C.text1, objectName: o.anim ? `anim${++n}` : `t${++n}`, ...o, anim: undefined });
const H = (s, text, o) => T(s, text, { fontFace: HEAD, bold: false, ...o });
const title = (s, text, o = {}) => H(s, text, { x: M, y: 0.6, w: SW - 2 * M, h: 0.9, fontSize: 38, ...o });
const hair = (s, x, y, w, h = 0) => s.addShape(pres.shapes.LINE, { x, y, w, h, line: { color: C.hair, transparency: 86, width: 0.75 }, objectName: `l${++n}` });

// Photos are AI-generated stand-ins (Canva), never real events or people; every slide that shows one says so (pitch.md: label simulated).
// "!!" names let PowerPoint's Morph carry the photo and its shade from slide to slide; "kb" = slow Ken Burns zoom (animate.cjs).
const IMG = path.join(__dirname, 'images'), IMG_ASPECT = 1920 / 1084;
const photo = (s, file, box = { x: 0, y: 0, w: SW, h: SH }) => {
  const w = Math.max(box.w, box.h * IMG_ASPECT), h = w / IMG_ASPECT; // cover: fill the box, crop the overflow
  s.addImage({ path: path.join(IMG, file), x: box.x, y: box.y, w, h, sizing: { type: 'cover', w: box.w, h: box.h }, objectName: '!!photo kb', altText: 'ภาพจำลองที่สร้างด้วย AI' }); };

// Shades: a soft fade from the ink background into the photo, so text sits on calm dark space and the photo keeps its light.
// pptxgenjs has no gradient fills, so each shade is a small PNG written here (no binary in git): alpha eases from `a` at one edge to 0.
const png = (w, h, px) => { // px(x, y) → [r, g, b, a]
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) raw.set(px(x, y), y * (w * 4 + 1) + 1 + x * 4); }
  const crcT = Array.from({ length: 256 }, (_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const ink = [11, 17, 22];
const ease = (t) => (t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t)); // 1 at the edge, smooth to 0
const shadeData = (dir, a, reach) => { // dir: from which edge the dark comes; reach: fraction of the box it covers
  const horiz = dir === 'left' || dir === 'right', w = horiz ? 512 : 4, h = horiz ? 4 : 512;
  const buf = png(w, h, (x, y) => { const t = dir === 'left' ? x / w : dir === 'right' ? 1 - x / w : dir === 'top' ? y / h : 1 - y / h; return [...ink, Math.round(255 * a * ease(t / reach))]; });
  return 'image/png;base64,' + buf.toString('base64'); };
const shade = (s, dir, a, reach, box = { x: 0, y: 0, w: SW, h: SH }) => s.addImage({ data: shadeData(dir, a, reach), ...box, objectName: `!!shade-${dir}` });
const aiLabel = (s, x = M, y = 7.0) => T(s, 'ภาพจำลองที่สร้างด้วย AI ไม่ใช่เหตุการณ์หรือบุคคลจริง', { x, y, w: 6.5, h: 0.28, fontSize: 9, color: C.text3 });
const num = (s, k, x, y) => T(s, String(k).padStart(2, '0'), { x, y, w: 0.5, h: 0.3, fontSize: 12, color: C.text3 });

// 1 · title: the flooded neighbourhood at blue hour, the name on the dark sky
{ const s = pres.addSlide({ masterName: 'INK' }); photo(s, 'title-flood-aerial.jpg'); shade(s, 'left', 0.92, 0.72); shade(s, 'bottom', 0.7, 0.45);
  H(s, 'ภัยมา-ช่วยมา', { x: M, y: 2.2, w: 8, h: 1.5, fontSize: 80, anim: true });
  T(s, 'คัดแยกคำขอช่วยตอนน้ำท่วม แล้วเสนอทีมที่มีเรือ\nหัวหน้าทีมเป็นคนยืนยันเสมอ', { x: M + 0.05, y: 3.8, w: 7.2, h: 1.0, fontSize: 22, color: C.text2, lineSpacingMultiple: 1.15, anim: true });
  T(s, 'ทีม 11 · AI for All Hackathon · Kiro Bootcamp', { x: M + 0.05, y: 6.35, w: 7, h: 0.3, fontSize: 12, color: C.text2 }); aiLabel(s, M + 0.05);
  s.addNotes('[0:00–0:40] สวัสดีครับ ทีม 11 · ภัยมา-ช่วยมา. เวลาเกิดภัย ข้อความขอความช่วยเหลือเข้ามาพร้อมกันเยอะมาก เราทำให้ข้อความแต่ละอันไปถึงทีมที่ใช่ได้เร็วขึ้น โดยที่คนยังเป็นคนตัดสินใจ'); }

// 2 · problem: the phones lighting up at once fill the right half and fade into the ink (Morph carries the title photo here)
{ const s = pres.addSlide({ masterName: 'INK' }); const P = { x: 6.2, y: 0, w: SW - 6.2, h: SH }; photo(s, 'problem-phones.jpg', P); shade(s, 'left', 1, 0.55, P);
  H(s, 'ปัญหาไม่ใช่ไม่มีคนช่วย\nแต่จัดคิวไม่ทัน', { x: M, y: 0.6, w: 6, h: 1.6, fontSize: 40, lineSpacingMultiple: 0.95 });
  [['ข้อความท่วม', 'หลายช่องทางเข้ามาพร้อมกัน ทั้งไทยและอังกฤษ ไม่มีรูปแบบเดียวกัน'], ['คัดแยกด้วยมือ', 'อาสาต้องอ่านทีละข้อความ ว่าเป็นภัยอะไร ด่วนแค่ไหน มีผู้สูงอายุหรือเด็กไหม'], ['ส่งทีมผิดประเภท', 'น้ำท่วมต้องใช้เรือ ส่งทีมที่ไม่มีเรือคือเสียเวลาที่มีค่าที่สุด']]
    .forEach(([h, b], i) => { const y = 2.7 + i * 1.3; hair(s, M, y - 0.2, 5.2); num(s, i + 1, M, y); T(s, h, { x: M + 0.6, y: y - 0.06, w: 4.6, h: 0.4, fontSize: 20, bold: true, anim: true }); T(s, b, { x: M + 0.6, y: y + 0.38, w: 4.6, h: 0.6, fontSize: 14, color: C.text2, valign: 'top', anim: true }); });
  aiLabel(s, 6.5);
  s.addNotes('[0:40–1:40] เล่าปัญหา 3 ข้อ (ไม่ต้องใส่ตัวเลขที่ไม่มีแหล่ง) · ถ้ามีตัวเลขจริงจาก submission ของทีม ให้ Kiro ใส่ในข้อ 1 พร้อมอ้างที่มา'); }

// 3 · the story clip (3D, simulated) inside a phone frame
{ const s = pres.addSlide({ masterName: 'INK' });
  const F = { x: 1.05, y: 0.62, w: 3.45, h: 6.26 }, V = { x: F.x + 0.2, y: F.y + 0.2, w: F.w - 0.4 }; V.h = (V.w * 16) / 9;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { ...F, fill: { color: '05080A' }, line: { color: '34414B', width: 1 }, rectRadius: 0.42, objectName: 'phone', shadow: { type: 'outer', color: '000000', opacity: 0.45, blur: 18, offset: 6, angle: 90 } });
  const clip = path.join(OUT, 'demo-clip.mp4'), poster = path.join(OUT, 'demo-poster.png');
  if (fs.existsSync(clip)) s.addMedia({ type: 'video', path: clip, cover: fs.existsSync(poster) ? 'data:image/png;base64,' + fs.readFileSync(poster).toString('base64') : undefined, ...V, objectName: 'video' });
  else { s.addShape(pres.shapes.RECTANGLE, { ...V, fill: { color: C.raised }, line: { color: C.raised } }); T(s, 'npm run clip', { x: V.x, y: V.y + V.h / 2 - 0.2, w: V.w, h: 0.4, align: 'center', fontSize: 14, color: C.text3 }); }
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: F.x + F.w / 2 - 0.4, y: F.y + 0.08, w: 0.8, h: 0.07, fill: { color: '1C262E' }, line: { color: '1C262E' }, rectRadius: 0.035 });
  T(s, 'คลิปจำลอง 3 มิติ ไม่ใช่ระบบจริง ข้อมูลสมมติ', { x: F.x, y: F.y + F.h + 0.12, w: F.w, h: 0.28, fontSize: 9, color: C.text3, align: 'center' });
  title(s, 'หนึ่งข้อความ หนึ่งชีวิต', { x: 5.4, w: 7.2 });
  [['น้ำท่วมเข้าบ้าน', 'คุณตาติดอยู่บนเตียง หลานพิมพ์ขอความช่วยเหลือ'], ['ส่งเข้าแชต ภัยมา-ช่วยมา', 'ผู้ช่วย AI รับเรื่อง แนบพิกัด บอกให้อยู่บนที่สูง'], ['หน้าจอหัวหน้าทีม', 'ประเภทภัย คะแนนจากกฎ และทีมที่แนะนำพร้อมเหตุผล'], ['คนกดยืนยัน', 'โค้ดธรรมดามอบหมายทีมเรือ หลังคนยืนยันเท่านั้น']]
    .forEach(([h, b], i) => { const y = 1.95 + i * 1.18; num(s, i + 1, 5.4, y + 0.05); T(s, h, { x: 6.0, y, w: 6.6, h: 0.42, fontSize: 20, bold: true, color: i === 3 ? C.accent : C.text1, anim: true }); T(s, b, { x: 6.0, y: y + 0.44, w: 6.6, h: 0.4, fontSize: 14, color: C.text2, anim: true }); });
  s.addNotes('[1:40–2:30] กดเล่นวิดีโอ 13 วินาที แล้วเล่าทีละขั้น · ย้ำว่าเป็นภาพจำลอง ระบบจริงโชว์ในเดโมสด'); }

// 4 · the one must-have feature (R7), end to end: one line, five stops, the last one is a person
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'ฟีเจอร์เดียว ทำงานครบตั้งแต่ต้นจนจบ');
  const steps = [['รับข้อความ', 'ข้อความภาษาไทยแบบอิสระ'], ['hazard_questions\nfind_location', 'คีย์ที่อนุญาต พิกัดผู้ประสบภัย'], ['score_case', 'กฎให้คะแนน 0–100'], ['suggest_team', 'ทีมที่มีเรือ ว่าง ใกล้สุด'], ['หัวหน้าทีมยืนยัน', 'คนตัดสิน']];
  const colW = (SW - 2 * M) / steps.length, lineY = 3.55;
  hair(s, M + 0.09, lineY, (steps.length - 1) * colW);
  steps.forEach(([h, b], i) => { const x = M + i * colW, last = i === steps.length - 1, d = last ? 0.26 : 0.18;
    s.addShape(pres.shapes.OVAL, { x: x + 0.09 - d / 2, y: lineY - d / 2, w: d, h: d, fill: { color: last ? C.accent : C.text3 }, line: { color: last ? C.accent : C.text3 }, objectName: `anim${++n}` });
    T(s, h, { x, y: 2.15, w: colW - 0.2, h: 1.0, fontSize: 17, bold: true, color: last ? C.accent : C.text1, valign: 'bottom', anim: true });
    T(s, b, { x, y: 3.85, w: colW - 0.25, h: 0.7, fontSize: 13, color: C.text2, valign: 'top', anim: true }); });
  T(s, 'agent ไม่มี tool มอบหมายทีม การมอบหมายเป็นโค้ดธรรมดาที่รันหลังหัวหน้าทีมกดยืนยันเท่านั้น', { x: M, y: 5.55, w: 9.5, h: 0.8, fontSize: 18, color: C.text2, anim: true });
  s.addNotes('[2:30–3:00] ฟีเจอร์ must-have (R7) ตัวเดียว · deploy บน AgentCore Runtime · เหมือนหลัก PostPal: agent ร่าง คนตัดสิน'); }

// 4b · the team's real dashboard: two screenshots (leader on iPad, member on a phone) taken from the live site with test accounts
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'หน้าจอจริงของหน่วยกู้ภัย');
  T(s, 'หัวหน้าทีมดูเคสและกดรับบน iPad ลูกทีมอัปเดตสถานะงานจากมือถือ', { x: M, y: 1.45, w: 11.8, h: 0.35, fontSize: 16, color: C.text2 });
  const SH_ = 4.25, PAD = 0.15, ipadW = SH_ * (1180 / 820), phoneW = SH_ * (390 / 844), gap = 0.6, y = 2.0;
  const x0 = (SW - (ipadW + 2 * PAD + gap + phoneW + 2 * PAD)) / 2, x1 = x0 + ipadW + 2 * PAD + gap;
  const frame = (x, w, r, name) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: w + 2 * PAD, h: SH_ + 2 * PAD, fill: { color: '05080A' }, line: { color: '34414B', width: 1 }, rectRadius: r, objectName: `anim${++n}`, shadow: { type: 'outer', color: '000000', opacity: 0.45, blur: 18, offset: 6, angle: 90 } });
  frame(x0, ipadW, 0.25); s.addImage({ path: path.join(__dirname, 'screens', 'leader-case-ipad.png'), x: x0 + PAD, y: y + PAD, w: ipadW, h: SH_, objectName: `anim${++n}`, altText: 'หน้าจอหัวหน้าทีม: รายละเอียดเคสและปุ่มรับเคส' });
  frame(x1, phoneW, 0.3); s.addImage({ path: path.join(__dirname, 'screens', 'member-task-phone.png'), x: x1 + PAD, y: y + PAD, w: phoneW, h: SH_, objectName: `anim${++n}`, altText: 'หน้าจอลูกทีม: งานของฉันและสถานะ' });
  T(s, 'หัวหน้าทีม · iPad', { x: x0, y: y + SH_ + 2 * PAD + 0.12, w: 4, h: 0.3, fontSize: 12, color: C.text2 });
  T(s, 'ลูกทีม · มือถือ', { x: x1, y: y + SH_ + 2 * PAD + 0.12, w: 3, h: 0.3, fontSize: 12, color: C.text2 });
  T(s, 'ภาพหน้าจอจริงจาก phaima-chuayma.vercel.app ด้วยบัญชีทดสอบ ข้อมูลเคสเป็นข้อมูลทดสอบ', { x: M, y: 7.0, w: 9, h: 0.28, fontSize: 9, color: C.text3 });
  s.addNotes('[3:00–3:30] หน้าจอจริงของทีม (หนุน/อั้ม): หัวหน้าทีมเห็นคิว รายละเอียดเคส แผนที่ แล้วกดรับเอง · ลูกทีมกดสถานะ ออกเดินทาง → ถึงจุด → ช่วยออกมาแล้ว → ส่งต่อ · ข้อมูลเป็นบัญชีและเคสทดสอบ'); }

// 5 · the principle, over the team leader in the command tent
{ const s = pres.addSlide({ masterName: 'INK' }); photo(s, 'leader-tent.jpg'); shade(s, 'bottom', 1, 0.72); shade(s, 'right', 0.55, 0.45); shade(s, 'top', 0.75, 0.3);
  title(s, 'LLM อธิบาย · กฎตัดสิน · คนยืนยัน');
  [['LLM อธิบาย', 'Claude บน Bedrock อ่านข้อความภาษาคน ติดป้ายประเภทภัย และเขียนเหตุผลให้คนอ่านเข้าใจ'], ['กฎตัดสิน', 'คะแนน 0–100 และทีมที่แนะนำมาจากกฎที่เขียนไว้ชัด ทุกคะแนนอธิบายได้ ตรวจสอบได้ ทดสอบได้'], ['คนยืนยัน', 'หัวหน้าทีมกดยืนยันก่อนทุกการมอบหมาย AI สั่งทีมเองไม่ได้ แม้ข้อความจะพยายามหลอก']]
    .forEach(([h, b], i) => { const x = M + i * 4.05; H(s, h, { x, y: 5.0, w: 3.7, h: 0.6, fontSize: 28, color: i === 2 ? C.accent : C.text1, anim: true }); T(s, b, { x, y: 5.65, w: 3.6, h: 1.2, fontSize: 14, color: C.text2, valign: 'top', anim: true }); });
  aiLabel(s);
  s.addNotes('[3:30–4:15] หลักการ 3 ข้อ · จุดขาย: ปลอดภัยกว่าระบบที่ให้ AI ตัดสินเอง'); }

// 6 · classify_hazard (Donnie): Bedrock first, rules as the fallback, measured on our seed data
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'classify_hazard: Bedrock ก่อน กฎคีย์เวิร์ดสำรอง');
  s.addChart(pres.charts.BAR, [{ name: 'ข้อความตัวอย่าง', labels: Object.values(TH), values: counts }], { x: M - 0.1, y: 1.65, w: 6.2, h: 5.1, barDir: 'bar', barGapWidthPct: 70,
    chartColors: Object.keys(TH).map((k) => (k === 'flood' ? C.accent : '4A5A65')), showValue: true, dataLabelPosition: 'outEnd', dataLabelColor: C.text2, dataLabelFontFace: FONT, dataLabelFontSize: 11,
    catAxisLabelColor: C.text2, catAxisLabelFontFace: FONT, catAxisLabelFontSize: 12, catAxisLineShow: false, valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false,
    showTitle: true, title: `ข้อความตัวอย่าง ${seed.length} ข้อความ แยกตามประเภทภัย (สมมติ)`, titleFontFace: FONT, titleFontSize: 12, titleColor: C.text3, objectName: 'anim-chart' });
  const ex = facts.demo, exMethod = ex.method === 'bedrock' ? 'Bedrock' : 'กฎสำรอง เพราะ Bedrock ไม่ตอบ';
  const exLine = `${ex.hazard} · urgency ${ex.urgency} · ${ex.vulnerable.length ? ex.vulnerable.join(', ') : 'ไม่มีกลุ่มเปราะบาง'} · ${ex.people == null ? 'ไม่ระบุจำนวนคน' : ex.people + ' คน'}`;
  H(s, `${facts.seed.rules_correct}/${facts.seed.total}`, { x: 7.4, y: 1.7, w: 3, h: 1.2, fontSize: 72, anim: true });
  T(s, 'ข้อความตัวอย่างที่กฎสำรองแยกประเภทถูก โดยไม่ต่อ AWS', { x: 7.45, y: 2.95, w: 5, h: 0.4, fontSize: 14, color: C.text2, anim: true });
  hair(s, 7.45, 3.65, 5.1);
  T(s, `ตัวอย่างจริงจากโค้ดของเรา (${exMethod})`, { x: 7.45, y: 3.9, w: 5.1, h: 0.3, fontSize: 12, color: C.text3, anim: true });
  T(s, `“${ex.text}”`, { x: 7.45, y: 4.25, w: 5.1, h: 0.45, fontSize: 18, anim: true });
  H(s, exLine, { x: 7.45, y: 4.75, w: 5.1, h: 0.5, fontSize: 22, color: C.accent, anim: true });
  T(s, `hazard: Bedrock อ่านก่อน ส่วน urgency 1–5, กลุ่มเปราะบาง และจำนวนคนมาจากกฎล้วน\nBedrock ช้า ล่ม หรือตอบนอกรายการ กฎตัดสินแทนทันที\nทดสอบ classify ${facts.tests.by_file['test_classify.py']} ข้อผ่านทั้งหมด`, { x: 7.45, y: 5.5, w: 5.1, h: 1.2, fontSize: 13, color: C.text2, valign: 'top', lineSpacingMultiple: 1.15, anim: true });
  s.addNotes('[4:15–4:40] ดอนนี่: ฟังก์ชันแยกประเภทภัย · โมเดล anthropic.claude-sonnet-5 ใน ap-southeast-1 (ตามกฎบัญชีทีม) · ถ้าเรียกไม่ได้ ใช้กฎคีย์เวิร์ด · classify ให้ครบ: hazard (Bedrock อ่านก่อน) + urgency 1–5 + กลุ่มเปราะบาง + จำนวนคน (กฎล้วน) · ยังไม่ได้รวมเข้า agent (รอฟิล์มตัดสิน) · ตัวเลขทดสอบและตัวอย่างบนสไลด์อ่านจากโค้ดตอน build · ผลบนข้อมูลตัวอย่าง (สมมติ) ไม่ใช่ข้อมูลจริง'); }

// 6b · score_case + suggest_team (Film's rescue/rules.py): the spec R2.1 reference case. The moment of the deck: the score, set like a title card
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'กฎตัดสิน ทุกคะแนนอธิบายได้');
  const rc = facts.case, need = rc.required.join(' + '), ruleTests = (facts.tests.by_file['test_rules.py'] || 0) + (facts.tests.by_file['test_tools.py'] || 0);
  T(s, `เคสอ้างอิง (spec R2.1): ${rc.place} · ผู้สูงอายุติดเตียง ${rc.inputs.immobile_people} คน · ${rc.parts[1].detail} · ${rc.parts[2].detail} · รอ ${rc.inputs.waited_minutes} นาที (จำลอง)`, { x: M, y: 1.45, w: 11.8, h: 0.35, fontSize: 14, color: C.text2 });
  H(s, String(rc.total), { x: M - 0.08, y: 1.85, w: 3.2, h: 2.2, fontSize: 150, color: C.accent, anim: true });
  T(s, '/100  score_case', { x: 3.75, y: 3.35, w: 2.6, h: 0.35, fontSize: 14, color: C.text3, anim: true });
  rc.parts.forEach((p, i) => { const y = 4.3 + i * 0.6, BW = 2.2;
    T(s, p.label, { x: M, y, w: 2.5, h: 0.3, fontSize: 15, anim: true }); T(s, p.detail, { x: M, y: y + 0.29, w: 2.6, h: 0.24, fontSize: 10, color: C.text3, anim: true });
    s.addShape(pres.shapes.RECTANGLE, { x: 3.4, y: y + 0.12, w: BW, h: 0.07, fill: { color: C.track }, line: { color: C.track }, objectName: `anim${++n}` });
    s.addShape(pres.shapes.RECTANGLE, { x: 3.4, y: y + 0.12, w: (BW * p.points) / p.cap, h: 0.07, fill: { color: C.bar }, line: { color: C.bar }, objectName: `anim${++n}` });
    T(s, `+${p.points}/${p.cap}`, { x: 5.75, y, w: 0.9, h: 0.3, fontSize: 15, align: 'right', anim: true }); });
  T(s, `ความน่าเชื่อถือ: ${rc.credibility} ป้ายแยก ไม่บวกเข้าคะแนน`, { x: M, y: 6.75, w: 6, h: 0.3, fontSize: 11, color: C.text3 });
  hair(s, 7.2, 1.95, 0, 4.8);
  const X = 7.65; T(s, 'suggest_team', { x: X, y: 1.95, w: 3, h: 0.3, fontSize: 13, color: C.text3, anim: true });
  if (rc.chosen) { H(s, rc.chosen.name, { x: X, y: 2.3, w: 5, h: 0.8, fontSize: 40, anim: true }); T(s, `มี ${need} · ห่าง ${rc.chosen.distance_km} กม. · ว่าง`, { x: X, y: 3.15, w: 5, h: 0.35, fontSize: 16, color: C.text2, anim: true }); }
  else H(s, `ไม่มีทีมที่ว่างและมี ${need}`, { x: X, y: 2.3, w: 5, h: 0.8, fontSize: 30, anim: true });
  T(s, 'ทีมที่ใกล้กว่าแต่ไม่ถูกเลือก', { x: X, y: 4.0, w: 5, h: 0.3, fontSize: 13, color: C.text3, anim: true });
  rc.rejected_closer.forEach((t, i) => { const y = 4.45 + i * 0.5; hair(s, X, y - 0.08, 4.95);
    T(s, t.name, { x: X, y, w: 2.3, h: 0.32, fontSize: 15, anim: true }); T(s, `${t.distance_km} กม.`, { x: X + 2.3, y, w: 1.0, h: 0.32, fontSize: 15, color: C.text2, anim: true }); T(s, t.reasons.join(', '), { x: X + 3.3, y, w: 1.65, h: 0.32, fontSize: 15, color: C.text2, anim: true }); });
  T(s, 'agent เสนอเท่านั้น หัวหน้าทีมกดยืนยันก่อน โค้ดธรรมดาจึงมอบหมาย', { x: X, y: 6.15, w: 5, h: 0.35, fontSize: 14, color: C.text2, anim: true });
  T(s, `ตัวเลขทั้งหมดคำนวณจาก rescue/rules.py ตอน build · ทดสอบกฎ ${ruleTests} ข้อผ่านทั้งหมด · ทีมและพื้นที่เป็นข้อมูลจำลอง`, { x: X, y: 6.75, w: 5, h: 0.3, fontSize: 10, color: C.text3 });
  s.addNotes(`[4:40–5:00] ฟิล์ม/ดอนนี่: เคสอ้างอิง ${rc.total} คะแนน แยก 4 หมวด (กลุ่มเปราะบาง /35 · ความรุนแรงของภัย /25 · ความเสี่ยงเฉพาะหน้า /20 · เวลารอ /20) · ทีมที่ใกล้กว่าแต่ไม่ถูกเลือกพร้อมเหตุผล · LLM ไม่ได้ตั้งคะแนนหรือเลือกทีม`); }

// 7 · how it is built: four stages split by hairlines, three facts below
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'สร้างด้วย Kiro ตั้งแต่ spec ถึง deploy');
  const stages = [['Kiro', 'steering · spec · hooks · MCP'], ['Strands agent', 'system prompt + 4 tools'], ['AgentCore Runtime', 'deploy 21 พ.ย. · ap-southeast-1'], ['Amazon Bedrock', 'Claude Sonnet 5 · ap-southeast-1']];
  const cw = (SW - 2 * M) / stages.length;
  stages.forEach(([h, b], i) => { const x = M + i * cw; if (i) hair(s, x - 0.2, 1.95, 0, 1.5); num(s, i + 1, x, 1.95); H(s, h, { x, y: 2.25, w: cw - 0.3, h: 0.85, fontSize: 21, valign: 'top', anim: true }); T(s, b, { x, y: 3.15, w: cw - 0.3, h: 0.6, fontSize: 13, valign: 'top', color: C.text2, anim: true }); });
  hair(s, M, 4.15, SW - 2 * M);
  [['tools เป็นโค้ดธรรมดา', 'hazard_questions · find_location · score_case · suggest_team ทดสอบได้โดยไม่ต่อ AWS'], ['ไม่มี tool มอบหมาย', 'confirm_assignment() รันหลังหัวหน้าทีมตอบ y เท่านั้น'], ['ข้อมูล', 'seed data จำลอง ไม่มีข้อมูลส่วนบุคคลจริง']]
    .forEach(([h, b], i) => { const x = M + i * 4.0; T(s, h, { x, y: 4.5, w: 3.6, h: 0.4, fontSize: 17, bold: true, color: i === 1 ? C.accent : C.text1, anim: true }); T(s, b, { x, y: 5.0, w: 3.6, h: 1.1, fontSize: 14, color: C.text2, valign: 'top', anim: true }); });
  s.addNotes('[5:00–6:00] Kiro ช่วยตรงไหน: steering (product/tech/aws), spec ของฟีเจอร์เดียว (WHEN … THEN … SHALL), hooks รันเทสต์, MCP aws-mcp/strands · deploy ด้วย AgentCore CLI 0.30.0 · classify_hazard ของดอนนี่ยังไม่อยู่ใน agent (ข้อเสนอรอฟิล์มตัดสิน)'); }

// 8 · live demo cue, over the boat team the rules suggest
// the message is the clip's own message (facts.clip.text) and the expected result is what rescue/rules.py returns for the R2.1 case
{ const s = pres.addSlide({ masterName: 'INK' }); const P = { x: 7.0, y: 0, w: SW - 7.0, h: SH }; photo(s, 'boat-team.jpg', P); shade(s, 'left', 1, 0.5, P); const rc = facts.case;
  title(s, 'เดโมสด');
  [`ส่งข้อความ “${facts.clip.text}” (รอ ${rc.inputs.waited_minutes} นาที จำลอง)`, 'agent (Strands บน Bedrock, รันในเครื่อง) เรียก score_case แล้ว suggest_team · deploy ขึ้น AgentCore วันที่ 21 พ.ย.', `หน้าจอหัวหน้าทีม: ${rc.total} คะแนน เหตุผลทุกข้อ และ${rc.chosen ? rc.chosen.name : 'ไม่มีทีมที่เหมาะ'} พร้อมทีมที่ถูกตัด`, 'กดยืนยัน โค้ดจึงมอบหมายทีม · กดยกเลิก ไม่มีอะไรเกิดขึ้น']
    .forEach((t, i) => { const y = 1.85 + i * 1.08; num(s, i + 1, M, y + 0.06); T(s, t, { x: M + 0.6, y, w: 5.7, h: 0.9, fontSize: 16, color: i === 3 ? C.accent : C.text1, valign: 'top', anim: true }); });
  T(s, 'ถ้าเน็ตหรือระบบมีปัญหา: เล่นวิดีโอสาธิตสำรองที่อัดไว้ 21 พ.ย. 16:30', { x: M, y: 6.4, w: 6, h: 0.3, fontSize: 12, color: C.text2 }); aiLabel(s, 7.3);
  s.addNotes(`[6:00–8:30] เดโมสดบน agent ที่ deploy แล้ว (ฟิล์ม/ดอนนี่ควบคุม) · เคสอ้างอิง spec R2.1: ก่อนวางข้อความ พิมพ์ :wait ${rc.inputs.waited_minutes} ใน CLI (uv run agent.py) เพื่อจำลองเวลารอ · ผลที่ควรเห็น ${rc.total} คะแนน และ${rc.chosen ? rc.chosen.name : 'ไม่มีทีม'} (ถ้า agent ดึงข้อเท็จจริงได้ครบ) · ถ้าล้ม: เปิดวิดีโอสำรองทันที ไม่แก้บนเวที`); }

// 9 · what is next: three rows, the plan in plain words
{ const s = pres.addSlide({ masterName: 'INK' }); title(s, 'หลัง 22 พ.ย. ถ้าได้ไปต่อ');
  [['ช่องทางรับเรื่อง', 'เชื่อม LINE OA และฟอร์มเว็บของหน่วยงาน'], ['แผนที่และทีม', 'ตำแหน่งทีมแบบเรียลไทม์ และระยะทางตามถนนจริง'], ['หลายหน่วยงาน', 'แชร์คิวเดียวกันระหว่างอาสา ท้องถิ่น และมูลนิธิกู้ภัย']]
    .forEach(([h, b], i) => { const y = 2.1 + i * 1.25; hair(s, M, y - 0.3, SW - 2 * M); num(s, i + 1, M, y + 0.1); H(s, h, { x: M + 0.6, y, w: 4.2, h: 0.6, fontSize: 28, anim: true }); T(s, b, { x: 5.6, y: y + 0.1, w: 7.0, h: 0.5, fontSize: 17, color: C.text2, anim: true }); });
  T(s, 'ทั้งหน้านี้เป็นแผน ยังไม่ได้ทำในวัน build 3 ชั่วโมง', { x: M, y: 6.1, w: 8, h: 0.35, fontSize: 13, color: C.text3 });
  s.addNotes('[8:30–9:20] แผนต่อยอด (บอกชัดว่าเป็นแผน ไม่ใช่สิ่งที่ทำแล้ว)'); }

// 10 · close: sunrise after the flood
{ const s = pres.addSlide({ masterName: 'INK' }); photo(s, 'close-sunrise.jpg'); shade(s, 'left', 0.85, 0.65); shade(s, 'bottom', 0.6, 0.4);
  H(s, 'ภัยมา-ช่วยมา', { x: M, y: 2.3, w: 8, h: 1.4, fontSize: 72, anim: true });
  T(s, 'AI ช่วยอ่านและเรียงคิว คนตัดสินใจเสมอ', { x: M + 0.05, y: 3.75, w: 8, h: 0.6, fontSize: 24, anim: true });
  T(s, 'ขอบคุณครับ · ทีม 11', { x: M + 0.05, y: 6.3, w: 6, h: 0.4, fontSize: 16, color: C.text2 }); aiLabel(s, M + 0.05);
  s.addNotes('[9:20–10:00] สรุปหนึ่งประโยค + ขอบคุณ · เตรียมตอบคำถามเรื่องความปลอดภัย/ค่าใช้จ่าย Bedrock/ความแม่นของการแยกประเภท'); }

fs.mkdirSync(OUT, { recursive: true });
pres.writeFile({ fileName: path.join(OUT, 'phaima-pitch.pptx') }).then((f) => console.log('wrote', f));
