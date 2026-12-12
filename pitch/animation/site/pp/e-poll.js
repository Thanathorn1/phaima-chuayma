// NARA REUNION EP2, part E · e218 (19:30, the last shot): naraClean (pink tee, hair towel) on the clean bed, the phone lowered onto her right thigh in the EP1
// r6 back grip, her left palm on the mattress. She looks up from the phone and weighs the two roads: her eyes go to one side ("the gym"), then the other ("the
// doctor"), and she says N08 "พรุ่งนี้… เริ่มทางไหนดี?" (0.6 s). Then the end card (endCard style of shots.js): the question, two EQUAL cards with the
// owner's exact texts wrapped on natural Thai breaks, the small note about a doctor's assessment, the series badge. No result, no percentages, no votes.
import { frame, fitSun } from '/pp/stage.js';
import { aimHead } from '/pp/rig.js';
import { face } from '/pp/cast.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, HEAD, axes, gripBack, chip, text, BADGE } from '/pp/e-common.js';
import { bedSit, leftOnBed, readAt, MATTRESS } from '/pp/e-bed.js';
import { feedPics } from '/pp/e-feed.js';

const INK = '#141704', LIME = '#d1fe17';
// the owner's exact poll texts (joined they must equal these strings), and where each wraps
export const POLL = { q: 'พรุ่งนี้นาราควรเริ่มทางไหน?', A: ['หาเทรนเนอร์', 'ไปยิม+ปักปากกา'], B: ['ปรึกษาหมอ', 'ที่โรงพยาบาล', 'เรื่องดูดไขมัน'], note: 'ประเมินโดยแพทย์ก่อนใช้ยา/ทำหัตถการ' };
if (POLL.A.join('') !== 'หาเทรนเนอร์ไปยิม+ปักปากกา' || POLL.B.join('') !== 'ปรึกษาหมอที่โรงพยาบาลเรื่องดูดไขมัน') throw new Error('poll text changed');
const CARD_IN = [2.7, 3.2]; // N08 runs 0.6 … 2.87 s; the card comes in as she finishes the question

/** The end card at alpha a: a dark fade over the lower frame, the question, two equal cards side by side, the note, the badge. Returns the text boxes. */
export function pollCard(ctx, a) { const boxes = []; if (a <= 0) return boxes;
  ctx.save(); ctx.globalAlpha = 0.62 * a; const gr = ctx.createLinearGradient(0, 860, 0, 1920); gr.addColorStop(0, 'rgba(10,11,14,0)'); gr.addColorStop(0.22, 'rgba(10,11,14,0.82)'); gr.addColorStop(1, 'rgba(10,11,14,0.96)'); ctx.fillStyle = gr; ctx.fillRect(0, 860, 1080, 1060); ctx.restore();
  boxes.push(text(POLL.q, 540, 1052, { size: 58, role: 'question', alpha: a, color: '#ffffff' }));
  // two cards of the same size, colour and type; the letter in a lime disc on top, the text centred below it on 2–3 lines
  const W = 452, Hh = 292, Y = 1096, gap = 24, X0 = (1080 - 2 * W - gap) / 2;
  for (const [i, L] of ['A', 'B'].entries()) { const x = X0 + i * (W + gap), lines = POLL[L]; ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(24,26,31,0.94)'; ctx.beginPath(); ctx.roundRect(x, Y, W, Hh, 28); ctx.fill(); ctx.strokeStyle = LIME; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = LIME; ctx.beginPath(); ctx.arc(x + W / 2, Y + 52, 32, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.font = '600 42px Kanit'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L, x + W / 2, Y + 55);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 42px Kanit'; ctx.textBaseline = 'alphabetic'; const lh = 54, top = Y + 108 + (3 - lines.length) * lh / 2;
    lines.forEach((ln, j) => { const yy = top + 40 + j * lh, w = ctx.measureText(ln).width; ctx.fillText(ln, x + W / 2, yy); boxes.push({ role: `choice-${L}`, text: ln, left: x + W / 2 - w / 2, right: x + W / 2 + w / 2, top: yy - 42, bottom: yy + 12 }); });
    ctx.restore(); boxes.push({ role: `card-${L}`, text: lines.join(''), left: x, right: x + W, top: Y, bottom: Y + Hh }); }
  boxes.push(text(POLL.note, 540, 1438, { size: 28, weight: 500, role: 'note', alpha: a, color: '#e8e8e2', font: 'Anuphan' }));
  boxes.push(chip(BADGE, 540, 1470, { size: 26, align: 'center', role: 'badge', alpha: a, fill: 'rgba(15,17,19,0.78)', color: '#fff6df' }));
  return boxes; }

function e218(ctx, t, d) { feedPics(); /* the phone shows the feed: its pictures are rendered (in their own sets) before the room is posed */ const { s, rm } = dayRoom('e218', t, d, { cast: ['naraClean'] }), P = s.people.naraClean, J = P.J, marks = {};
  bedSit(P, { settle: 1, lean: 0.04 }); marks.leftOnBed = leftOnBed(P); marks.seatOverMattress = +(V3().setFromMatrixPosition(J.pelvis.matrixWorld).z - J.seatDrop - MATTRESS).toFixed(4);
  const { fw, left } = axes(P);
  // the phone has come down from reading to just above her right thigh (screen still lit, the clinic post), a little lower as she thinks
  const ph = rm.phone; ph.visible = true; const at = readAt(P, mix(0.42, 0.3, seg(t, 0, 1.0)), { out: 0.27, down: -0.19 }).addScaledVector(fw, 0.1), /* in front of her belly, not in it (armclear push stays small) */ g = gripBack(P, ph, at, { tilt: -0.05, left: false });
  ph.userData.tex.redraw('feed:760'); marks.grip = { wrist: +g.err.toFixed(4), front: +g.front.toFixed(4) };
  // her eyes: on the phone, then up and out to her right (the gym), across to her left (the doctor), back to the middle as she asks; still on the card
  const h = HEAD(P), mid = h.clone().addScaledVector(fw, 1.6).add(V3(0, 0, 0.05)), toR = mid.clone().addScaledVector(left, -0.75), toL = mid.clone().addScaledVector(left, 0.75);
  const up = seg(t, 0.25, 0.75), a1 = seg(t, 0.8, 1.25), a2 = seg(t, 1.6, 2.05), a3 = seg(t, 2.35, 2.75);
  let look = lerpV(at, toR, up); look = lerpV(look, toL, a2); look = lerpV(look, mid, a3);
  aimHead(J, look, 0.6); face(P, { look, lid: 0.24 - 0.04 * up, brow: 0.12 + 0.12 * a1 * (1 - a3), browIn: 0.32 * (a1 - a3 * 0.6), smile: 0.04 + 0.08 * a3, purse: 0.3 * a2 * (1 - a3) });
  // a medium close-up from her right front (north-west, the same side as e216's camera, clear of the desk chair at x 0.95): her face up in the LEFT half
  // (the HUD panel owns the top-right, the end card the lower half), the towel clear of the panel, the phone low in her hand; a slow push in. The aim is
  // shifted from her head along the camera's own right/up so the head lands near (370, 730) px whatever the push
  const k = seg(t, 0, d), cam = h.clone().addScaledVector(fw, 1.25 - 0.1 * k).addScaledVector(left, -0.62).add(V3(0, 0, -0.06)), dir = h.clone().sub(cam).normalize(), rt = dir.clone().cross(V3(0, 0, 1)).normalize(), upv = rt.clone().cross(dir);
  const dist = cam.distanceTo(h), vf = 54, mpp = 2 * dist * Math.tan(vf * Math.PI / 360) / 1920, aim = h.clone().addScaledVector(rt, 170 * mpp).addScaledVector(upv, -270 * mpp);
  fitSun(h, 1.2); const C = frame(ctx, { pos: cam.toArray(), look: aim.toArray(), vfov: vf });
  const q = C.math.toCam(h.toArray()); marks.headPx = q[2] > 0 ? C.math.toScreen(q).map(Math.round) : null;
  const a = seg(t, ...CARD_IN); marks.boxes = pollCard(ctx, a); marks.card = +a.toFixed(2); return marks; }

export const SHOTS_E_POLL = { e218: { f: e218 } };
