// ภัยมา-ช่วยมา (team 11, AI for All bootcamp): a ~13 s demo clip for the pitch deck. Made-up people and seed data only.
//   p1  a flood inside a home: the water rises round the bed; grandpa sits stranded on it; his granddaughter, knee-deep, types for help
//   p2  her phone, square-on: the help message goes out on the (made-up) ภัยมา-ช่วยมา chat; the agent answers that the case is received
//   p3  the team lead's screen: classify_hazard (Bedrock, rules as fallback) → score_case (rules, 0–100, every point explained) → suggest_team
//       (rules + reason) → a person taps ยืนยัน, and only then plain code assigns the boat team. "LLM อธิบาย · กฎตัดสิน · คนยืนยัน"
import { show, frame, fitSun, V3, CAST } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { SPECS, face } from '/pp/cast.js';
import { SPECS as PEOPLE } from '/pp/people.js';
import { room, holdPhone, HEAD, lapHand } from '/pp/shots.js';
import { sitPose, standPose, aimHead, softHand } from '/pp/rig.js';
import { applyState } from '/pp/state.js';
import { setClock } from '/pp/room.js';

SPECS.grandpa = { ...PEOPLE.prof, name: 'grandpa' }; SPECS.grand = { ...PEOPLE.lilac, name: 'grand' }; CAST.push('grandpa', 'grand');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
const MSG = 'น้ำท่วมถึงอกแล้ว น้ำยังขึ้นเรื่อย ๆ คุณตาติดเตียงอยู่ในบ้าน 1 คน แถวป่าแดด ขอเรือด่วน';
// the real results, computed by deck/facts.py on every `npm run clip`:
//   CL = classify_hazard for MSG (hazard, urgency, vulnerable, people, method, confidence)
//   RC = Film's rescue/rules.py for the spec R2.1 reference case (score_case parts, credibility, suggest_team + rejected closer teams).
//        MSG states exactly those facts; the 40-minute wait is set by the app (simulated), not by the message.
const FACTS = await (await fetch('/facts.json')).json(), CL = FACTS.clip, RC = FACTS.case;
if (CL.text !== MSG) throw new Error('facts.json was not computed for this MSG');

// ---- the flood: brown water over the whole floor, its surface a scrolling ripple texture; a sandal and a bottle bob on it
let W = null;
function water(rm) { if (W) return W; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#6e5a3a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(235,225,195,${0.18 + 0.2 * Math.random()})`; x.lineWidth = 3; x.beginPath(); const y = Math.random() * 256, x0 = Math.random() * 256; x.moveTo(x0, y); x.quadraticCurveTo(x0 + 20, y - 6, x0 + 40, y); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(5, 6); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2), new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.93, depthWrite: false })); m.position.set(1.8, 2.1, 0.2); m.renderOrder = 2; rm.g.add(m);
  const deb = [new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.03), new THREE.MeshLambertMaterial({ color: '#d94d4d' })), new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 12).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8fc3e0', transparent: true, opacity: 0.8 }))];
  deb.forEach((d) => rm.g.add(d)); return (W = { m, tex, deb }); }
function pose(rm, t, level) { const w = water(rm); w.m.visible = true; w.m.position.z = level; w.tex.offset.set(0.02 * t, 0.05 * t);
  w.deb[0].position.set(1.2 + 0.05 * Math.sin(t), 1.7 + 0.04 * t, level + 0.012 * Math.sin(t * 2.3)); w.deb[0].rotation.z = 0.3 + 0.1 * t; w.deb[1].position.set(2.2 - 0.03 * t, 3.0, level + 0.01 + 0.01 * Math.sin(t * 1.7)); w.deb[1].rotation.z = 0.8 - 0.05 * t; }

/** The home at a grey stormy evening, the clean EP2 room (her own room; here just "a home"), every person but ours hidden. */
function home(t, cast) { globalThis.__phoneTime = '18:15'; const s = show({ where: 'room', cast, mood: 'day', dayK: 0.45, sky: '#3a4250' }), rm = room(); setClock(rm, 1095); applyState(rm, 'e214', 0); rm.bag.visible = false; rm.contract.visible = false; return { s, rm }; }
/** Grandpa sits on the bed's edge with his feet tucked up off the water; the granddaughter stands in it beside the bed, phone in hand. */
function people(s, t) { const G = s.people.grandpa, N = s.people.grand; sitPose(G, { x: 2.7, y: 1.05, seat: 0.5, yaw: -2.41, lean: 0.14 }); lapHand(G, 'l'); lapHand(G, 'r');
  standPose(N, { x: 1.5, y: 1.6, yaw: -2.7, lean: 0.02 }); return { G, N }; }

/** p1: the water rises round the bed; she types; grandpa looks at the water. */
function p1(ctx, t) { const { s, rm } = home(t, ['grandpa', 'grand']), { G, N } = people(s, t), level = 0.16 + 0.12 * seg(t, 0, 4.2); pose(rm, t, level);
  const ph = rm.phone; ph.visible = true; const fw = V3(Math.sin(-2.7), -Math.cos(-2.7), 0), at = HEAD(N).addScaledVector(fw, 0.26).add(V3(0, 0, -0.24)); holdPhone(N, ph, at, { back: true, tilt: -0.08 }); ph.userData.tex.redraw(`help:${clamp(t / 3.6).toFixed(2)}`);
  aimHead(N.J, at, 0.8); face(N, { look: at, lid: 0.3, brow: 0.6, browIn: 0.8 }); const wl = V3(2.6, 1.2, level); aimHead(G.J, wl, 0.6); face(G, { look: wl, lid: 0.35, brow: 0.5, browIn: 0.7, smile: -0.2 });
  fitSun(V3(2.4, 1.4, 0.5), 2.2); const k = seg(t, 0, 4.4); frame(ctx, { pos: [0.55 + 0.1 * k, 3.45 - 0.12 * k, 1.25], look: [2.05, 1.4, 0.85], vfov: 56 - 3 * k }); return { level }; }

/** p2: her phone square-on: the message is sent, then the agent's reply. */
function p2(ctx, t) { const { s, rm } = home(t, ['grandpa', 'grand']), { N } = people(s, t); pose(rm, t + 4, 0.28);
  const ph = rm.phone; ph.visible = true; const at = HEAD(N).add(V3(0.05, -0.24, -0.22)), { X, Y, Z } = holdPhone(N, ph, at, { back: true, tilt: -0.05 }); ph.userData.tex.redraw(`help:${(1 + clamp(t / 2.6)).toFixed(2)}`);
  aimHead(N.J, at, 0.85); face(N, { look: at, lid: 0.3, brow: 0.5, browIn: 0.6 }); fitSun(V3(2.2, 1.5, 1.1), 1.2);
  const C = at.clone().addScaledVector(Y, 0.004), pos = C.clone().addScaledVector(Z, 0.2 - 0.015 * seg(t, 0, 3)).addScaledVector(X, -0.012).addScaledVector(Y, 0.025); frame(ctx, { pos: pos.toArray(), look: C.toArray(), up: Y.toArray(), vfov: 46 }); return {}; }

// ---- the phone's chat (a made-up app; no real messenger branding). key 'help:<k>': 0…1 she types the message, 1…2 it is sent, the agent replies
globalThis.__screens = { ...(globalThis.__screens ?? {}), help: (x, w, h, key) => { const k = +key.split(':')[1];
  x.fillStyle = '#eef3f6'; x.fillRect(0, 0, w, h); x.fillStyle = '#0b6e8a'; x.fillRect(0, 0, w, 150); x.fillStyle = '#ffffff'; x.font = '600 40px Kanit'; x.textAlign = 'left'; x.fillText('ภัยมา-ช่วยมา', 40, 92); x.font = '500 22px Anuphan'; x.fillText('แชตขอความช่วยเหลือ · ตัวอย่าง', 40, 128);
  const seg = new Intl.Segmenter('th', { granularity: 'word' }), wrap = (s, max, font) => { x.font = font; const out = []; let line = ''; for (const { segment: wd } of seg.segment(s)) { if (line && x.measureText(line + wd).width > max) { out.push(line.trimEnd()); line = wd.trimStart(); } else line += wd; } if (line) out.push(line); return out; };
  if (k < 1) { const typed = MSG.slice(0, Math.round(MSG.length * k)), L = wrap(typed + (Math.floor(k * 12) % 2 ? '|' : ''), w - 120, '500 30px Anuphan'); x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(24, h - 60 - 60 - L.length * 40, w - 48, 60 + L.length * 40, 24); x.fill(); x.fillStyle = '#16181f'; L.forEach((l, i) => x.fillText(l, 50, h - 90 - (L.length - 1 - i) * 40)); return; }
  const L = wrap(MSG, w - 170, '500 30px Anuphan'), bh = 40 + L.length * 40, y0 = 200; x.fillStyle = '#d1fe17'; x.beginPath(); x.roundRect(w - 40 - (w - 130), y0, w - 130, bh, 26); x.fill(); x.fillStyle = '#141704'; L.forEach((l, i) => x.fillText(l, 130, y0 + 52 + i * 40));
  x.fillStyle = '#8a929c'; x.font = '500 20px Anuphan'; x.textAlign = 'right'; x.fillText('ส่งแล้ว · พิกัดแนบอัตโนมัติ', w - 40, y0 + bh + 28); x.textAlign = 'left';
  if (k > 1.35) { const a = clamp((k - 1.35) / 0.25), R = wrap('รับเรื่องแล้วครับ เจ้าหน้าที่กำลังจัดทีมเรือ ให้อยู่บนที่สูง อย่าลงน้ำ', w - 190, '500 28px Anuphan'), y1 = y0 + bh + 70; x.globalAlpha = a; x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(40, y1, w - 150, 40 + R.length * 38, 26); x.fill(); x.fillStyle = '#0b6e8a'; x.font = '600 22px Anuphan'; x.fillText('ผู้ช่วย AI', 64, y1 + 30); x.fillStyle = '#16181f'; x.font = '500 28px Anuphan'; R.forEach((l, i) => x.fillText(l, 64, y1 + 70 + i * 38)); x.globalAlpha = 1; } } };

/** p3: the team lead's screen (2D), over a dimmed, blurred still of the flooded room. */
function p3(ctx, t) { p1(ctx, 4.4); ctx.save(); ctx.filter = 'blur(10px) brightness(0.45)'; ctx.drawImage(ctx.canvas, 0, 0); ctx.restore(); const W2 = 1080, x0 = 70, w = W2 - 140;
  const card = (y, h, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = 'rgba(250,251,252,0.97)'; ctx.beginPath(); ctx.roundRect(x0, y, w, h, 30); ctx.fill(); };
  const tx = (s, x, y, size, col, wt = 600, font = 'Anuphan', al = 'left') => { ctx.font = `${wt} ${size}px ${font}`; ctx.fillStyle = col; ctx.textAlign = al; ctx.fillText(s, x, y); };
  ctx.globalAlpha = 1; tx('หน้าจอหัวหน้าทีม · เคสอ้างอิง (spec R2.1)', x0, 300, 40, '#ffffff', 600, 'Kanit'); tx(`เชียงใหม่ · ${RC.place} · รอ ${RC.inputs.waited_minutes} นาที (จำลอง)`, x0, 350, 28, '#cfe3ea', 500);
  // 1. classify_hazard: the real result for MSG. hazard from Bedrock (rules if it did not answer); urgency, vulnerable and people from rules
  const a1 = seg(t, 0.2, 0.7), bedrock = CL.method === 'bedrock'; card(400, 290, a1); tx('1  classify_hazard', x0 + 36, 455, 28, '#0b6e8a', 600); ctx.fillStyle = '#0b6e8a'; ctx.beginPath(); ctx.roundRect(x0 + 36, 480, 190, 60, 30); ctx.fill(); tx(CL.label_th, x0 + 131, 522, 32, '#ffffff', 600, 'Kanit', 'center');
  tx(bedrock ? `Bedrock · Claude Sonnet 5 · ความมั่นใจ ${CL.confidence}` : `กฎคีย์เวิร์ด (Bedrock ไม่ตอบ) · ความมั่นใจ ${CL.confidence}`, x0 + 250, 520, 24, '#4a5560', 500);
  const chip = (label, x, col) => { ctx.font = '600 28px Kanit'; const cw = ctx.measureText(label).width + 44; ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, 575, cw, 56, 28); ctx.fill(); tx(label, x + 22, 614, 28, '#ffffff', 600, 'Kanit'); return x + cw + 16; };
  let cx = chip(`urgency ${CL.urgency}/5`, x0 + 36, CL.urgency >= 4 ? '#d64545' : '#e0a030');
  cx = chip(CL.vulnerable.length ? CL.vulnerable.join(', ') : 'ไม่มีกลุ่มเปราะบาง', cx, '#7a4fd1'); chip(CL.people == null ? 'ไม่ระบุจำนวนคน' : `${CL.people} คน`, cx, '#5e6e78');
  tx('hazard: Bedrock อ่าน · urgency / กลุ่มเปราะบาง / จำนวนคน: กฎล้วน', x0 + 36, 662, 20, '#8a929c', 500);
  // 2. score_case: rules, every point shown (below: shifted down 120px for the taller classify card)
  ctx.save(); ctx.translate(0, 120);
  // every number below is what rules.compute_score / rank_teams returned (no count-up animation, so no in-between numbers are shown)
  const a2 = seg(t, 0.9, 1.4); card(600, 380, a2); tx('2  score_case · กฎตัดสิน', x0 + 36, 655, 28, '#0b6e8a', 600);
  ctx.globalAlpha = a2 * seg(t, 1.2, 1.6); tx(String(RC.total), x0 + w - 40, 690, 80, RC.total >= 60 ? '#d64545' : '#e0a030', 600, 'Kanit', 'right'); tx('/100', x0 + w - 40, 722, 24, '#8a929c', 500, 'Anuphan', 'right');
  RC.parts.forEach((p, i) => { const ai = seg(t, 1.2 + i * 0.25, 1.5 + i * 0.25), y = 760 + i * 46; ctx.globalAlpha = a2 * ai; tx(p.label, x0 + 36, y, 26, '#22303a', 500); tx(`+${p.points}/${p.cap}`, x0 + 300, y, 26, '#d64545', 600, 'Kanit'); tx(p.detail, x0 + 420, y, 21, '#6a737c', 500); });
  ctx.globalAlpha = a2 * seg(t, 2.2, 2.5); tx(`ความน่าเชื่อถือ: ${RC.credibility} (ป้ายแยก ไม่บวกคะแนน)`, x0 + 36, 950, 22, '#4a5560', 500);
  // 3. suggest_team: the chosen team and every closer team that was rejected, with the reason rank_teams gave
  const a3 = seg(t, 2.6, 3.1), need = RC.required.join(' + '); card(1010, 400, a3); tx('3  suggest_team · กฎ + เหตุผล', x0 + 36, 1065, 28, '#0b6e8a', 600);
  if (RC.chosen) { tx(RC.chosen.name, x0 + 36, 1122, 40, '#16181f', 600, 'Kanit'); tx(`มี ${need} ✓ · ห่าง ${RC.chosen.distance_km} กม. · ว่าง ✓`, x0 + 36, 1168, 28, '#2f7a4b', 500); }
  else tx(`ไม่มีทีมที่ว่างและมี ${need}`, x0 + 36, 1122, 34, '#d64545', 600, 'Kanit');
  tx('ทีมที่ใกล้กว่าแต่ไม่ถูกเลือก:', x0 + 36, 1216, 22, '#8a929c', 500);
  RC.rejected_closer.forEach((rj, i) => { ctx.globalAlpha = a3 * seg(t, 2.9 + i * 0.15, 3.2 + i * 0.15); tx(`✗ ${rj.name} ห่าง ${rj.distance_km} กม. · ${rj.reasons.join(', ')}`, x0 + 36, 1258 + i * 40, 25, '#b04040', 500); });
  ctx.globalAlpha = a3; tx('ทีมและพื้นที่เป็นข้อมูลจำลอง (data/teams.json, places.json)', x0 + 36, 1258 + RC.rejected_closer.length * 40 + 8, 19, '#8a929c', 500);
  // 4. the person decides: the tap, then plain code assigns
  const a4 = seg(t, 3.4, 3.8), tap = seg(t, 4.1, 4.3), done = t > 4.35, by = 1440; ctx.globalAlpha = a4; ctx.fillStyle = done ? '#2f9e5b' : '#d1fe17'; ctx.beginPath(); ctx.roundRect(x0, by, w, 110, 55); ctx.fill();
  tx(done ? 'มอบหมายแล้ว ✓  (โค้ดธรรมดา หลังคนยืนยัน)' : 'ยืนยันมอบหมายทีม', x0 + w / 2, by + 70, done ? 34 : 40, done ? '#ffffff' : '#141704', 600, 'Kanit', 'center');
  if (a4 > 0 && !done) { const fx = x0 + w / 2 + 120, fy = by + 60 + 30 * (1 - tap); ctx.globalAlpha = a4; ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(fx, fy, 26 - 6 * tap, 0, 7); ctx.fill(); ctx.strokeStyle = '#141704'; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.globalAlpha = seg(t, 4.5, 5.0); tx('LLM อธิบาย · กฎตัดสิน · คนยืนยัน', 540, by + 200, 40, '#d1fe17', 600, 'Kanit', 'center'); ctx.restore(); ctx.globalAlpha = 1; ctx.textAlign = 'left'; return {}; }

export const SHOTS_PHAIMA = { p1: { f: p1 }, p2: { f: p2 }, p3: { f: p3 } };
