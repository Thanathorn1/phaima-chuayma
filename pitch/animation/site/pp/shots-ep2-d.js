// NARA REUNION EP2 part D: e210 the sweep (and the shoes), e213 the mop, e214 the same room before and after, May's voice note, "ห้องสะอาดแล้ว… เหลือเรา".
// Every frame is a function of its own time: the broom's bristle edge, the dust it pushes, the mop's cords and the water they leave are all derived from the same
// stroke functions of t that pose the tools and the hands, so dirt only goes where a tool has been. Contacts are solved and their misses returned in marks.
import { dayRoom, WIDE } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { R, flyAt } from '/pp/room.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, softHand, solveArm, clamp } from '/pp/rig.js';
import { pinchAt } from '/pp/beam.js';
import { along, pathOf, yawOf } from '/pp/gait.js';
import { holdPhone, HEAD, lapHand } from '/pp/shots.js';
import { clockAt } from '/pp/state.js';
import { e213 } from '/pp/d-mop.js';
import { e214 } from '/pp/d-after.js';
import { kit, poseBroom, posePan, poseMop, gripStick, gripSlide, sweepables, paintWet, stickDepth, bodyDepth, SHOES_K, BR, BROOM_TOP, BROOM_LOW, seg, ease } from '/pp/d-kit.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r4 = (x) => +(+x).toFixed(4), chip = (...a) => globalThis.__chip(...a);
const shoulder = (J, k) => V3().setFromMatrixPosition(J.arm[k].sh.matrixWorld);
const DEBUG = () => globalThis.D_DEBUG;
// the lower hand on the broom slides along the handle (from a little below BROOM_LOW to 14 cm above it) to where her arm reaches, so the fist closes on the stick
const gripLow = (J, br, a, pole) => gripSlide(J, 'r', br.at, a, BR.r, shoulder(J, 'r'), -1, pole, BROOM_LOW, BROOM_LOW - 0.06, BROOM_LOW + 0.14);
// dev only: a close camera on a contact (the 'x' sub-shots below call a shot with this set; the film never does)
const dbg = { cam: null }, shoot = (ctx, cam, focus) => frame(ctx, dbg.cam && focus ? dbg.cam(focus) : cam);

// ================================================================== e210 SWEEP =============================================================================
// One camera from the window end of the room looking north (the entry wall, the door and the heap of shoes behind her), so the two beats are the same picture
// twenty minutes apart. Beat A: in the middle of the room Nara faces the camera and flicks the soft broom right-to-left three times; each flick's bristle edge
// carries every dust blot and crumb it passes over to one pile in front of her, and the boards it crossed are bare (the rest of the floor is still dusty).
// Jump cut. Beat B: the whole floor is bare, the shoes stand in pairs by the wall, the long-handled pan's lip is on the boards at the pile, and she draws the pile
// into it with the broom in her right hand.
// (beat B from higher and further south-east, so her whole head is in frame left of the owner's HUD panel and the pan is above the task card)
const CAM210 = { pos: [2.3, 0.3, 1.95], look: [2.24, 3.2, 0.7], vfov: 60 }, CAM210B = { pos: [3.4, 1.5, 2.2], look: [2.35, 3.3, 0.6], vfov: 62 };
const NA = V3(2.25, 3.55), FA = V3(0, -1, 0), RA = V3(-1, 0, 0), locA = (f, r, z = 0) => NA.clone().addScaledVector(FA, f).addScaledVector(RA, r).setZ(z);
const PILE = locA(0.6, 0.0), HW = 0.16;
const strokesA = (tA) => [[0.62, 0.46], [0.82, 0.46], [0.95, 0.3]].map(([f, r], i) => { const t0 = tA * (0.07 + 0.3 * i), t1 = t0 + tA * 0.2; return { t0, t1, A: locA(f, r), B: locA(0.58 + 0.012 * i, 0.03 - 0.015 * i) }; });
/** Where the bristle edge is at t: centre T (z = lift), its motion m, and whether it is on the boards. */
function tipA(S, t, tA) { const n = S.length; if (t < S[0].t0) { const w = seg(t, 0, S[0].t0); return { T: S[0].A.clone().setZ(0.05 * (1 - w)), m: S[0].B.clone().sub(S[0].A).normalize(), on: w > 0.99 }; }
  for (let i = 0; i < n; i++) { const s = S[i]; if (t <= s.t1) { const u = ease(clamp((t - s.t0) / (s.t1 - s.t0))); return { T: s.A.clone().lerp(s.B, u), m: s.B.clone().sub(s.A).normalize(), on: true, i, u }; }
    if (i < n - 1 && t < S[i + 1].t0) { const w = seg(t, s.t1, S[i + 1].t0), T = s.B.clone().lerp(S[i + 1].A, w); T.z = 0.06 * Math.sin(Math.PI * w); return { T, m: S[i + 1].B.clone().sub(S[i + 1].A).normalize(), on: false, back: S[i + 1].A.clone().sub(s.B).normalize() }; } }
  const s = S[n - 1], w = seg(t, s.t1, tA); return { T: s.B.clone().setZ(0.03 * w), m: s.B.clone().sub(s.A).normalize(), on: w < 0.01 }; }
/** Replay the strokes up to t for one loose bit resting at q: a bit the bristle edge reaches rides just ahead of it, drawn in towards the stroke's line, and stays
 * where the edge leaves it. Pure: the same t always gives the same place. Returns [x, y, moved]. */
function pushed(S, q0, t, j) { let x = q0[0], y = q0[1], moved = false;
  for (const s of S) { if (t <= s.t0) break; const u = ease(clamp((t - s.t0) / (s.t1 - s.t0))), m = s.B.clone().sub(s.A), len = m.length(); m.divideScalar(len); const n = V3(-m.y, m.x, 0), dx = x - s.A.x, dy = y - s.A.y;
    const al = dx * m.x + dy * m.y, la = dx * n.x + dy * n.y, Lc = len * u; if (al > -0.03 && al < Lc && Math.abs(la) < HW) { const g = clamp((Lc - Math.max(al, 0)) / Math.max(0.05, len - Math.max(al, 0))), a2 = Lc + 0.012 + 0.03 * j, l2 = la * (1 - 0.8 * g);
      x = s.A.x + m.x * a2 + n.x * l2; y = s.A.y + m.y * a2 + n.y * l2; moved = true; } }
  return [x, y, moved]; }
const jit = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };

function e210(ctx, t, d) { const tA = d * 0.5; if (t < tA) return sweepA(ctx, t, tA, d); return panB(ctx, t - tA, d - tA, d, t); }

function sweepA(ctx, t, tA, d) { const S = strokesA(tA);
  const { s, rm } = dayRoom('e210', t, d, { k: 0 }), P = s.people.nara, J = P.J, K = kit(); setSweat(P, 0.6);
  // the loose bits the bristle edge has reached so far; the room-state k is the share of them it has moved (the rest of the floor is swept off screen)
  const bits = sweepables(rm); let moved = 0; bits.forEach((b, i) => { const [x, y, mv] = pushed(S, b.userData.xy, t, jit(i)); b.position.x = x; b.position.y = y; if (mv) moved++; });
  // the pile grows with what has reached the end of a stroke
  const atPile = bits.filter((b) => Math.hypot(b.position.x - PILE.x, b.position.y - PILE.y) < 0.09).length, pk = Math.min(1, atPile / 60); K.pile.visible = atPile > 2; K.pile.position.set(PILE.x, PILE.y, 0); K.pile.scale.set(0.04 + 0.1 * Math.sqrt(pk), 0.04 + 0.09 * Math.sqrt(pk), 0.02 + 0.05 * Math.sqrt(pk));
  const tip = tipA(S, t, tA), lat = clamp(tip.T.clone().sub(NA).dot(RA) / 0.5, -0.3, 1);
  // body: feet planted in a short stagger, knees soft, leaning over the broom, the chest turning a little after the bristles
  standPose(P, { x: NA.x, y: NA.y, yaw: yawOf(FA), lean: 0.42, height: J.standZ - 0.09, twist: -0.3 * lat + 0.08, side: 0.03, feet: { l: locA(0.12, -0.17), r: locA(-0.08, 0.17) } });
  // the handle points from the bristles up towards her left hip; the hands sit at fixed places on it (the top hand under the cap), drifting with the bristles
  // (the top end aims at a point well in front of her left hip, so the cap above the top hand stays clear of her tee and belly)
  const anchor = locA(0.6, -0.08 + 0.16 * lat, 0.86), a = anchor.clone().sub(tip.T).normalize(), br = poseBroom(tip.T, a, tip.m, tip.on ? tip.m : (tip.back ?? tip.m));
  const gl = gripStick(J, 'l', br.at(BROOM_TOP), a, BR.r, shoulder(J, 'l'), -1, shoulder(J, 'l').add(V3(0.25, 0.15, -0.45))), gr = gripLow(J, br, a, shoulder(J, 'r').add(V3(-0.3, 0.2, -0.4)));
  const handleInBody = stickDepth(J, br.at(BR.len + 0.05), br.top, BR.r);
  aimHead(J, tip.T.clone().lerp(PILE, 0.4).setZ(0.05), 0.7); face(P, { look: tip.T.clone().setZ(0.02), lid: 0.38, brow: 0.05, browIn: 0.3, smile: -0.05 });
  fitSun(V3(2.1, 3.0, 0.4), 2.0); shoot(ctx, CAM210, br.at(BROOM_TOP));
  return { k: r4(0.3 * moved / bits.length), gripL: gl, gripR: gr, handleInBody, bristleMinZ: r4(br.minZ), bristleLift: r4(tip.T.z), moved, atPile }; }

// Beat B: the pile where beat A left it (now all of the floor's dust: the floor around it is bare); she stands behind the pan, its lip just north of the pile
// (she stands a step to the right of the pan, so its long handle rises beside her left hip and her left hand holds the grip out at her side, not against her belly)
const NB = V3(1.95, 3.74), LIP = V3(2.3, 3.07, 0);
function panB(ctx, u, dB, d, t) { const K = kit(), f = u / dB, pushes = [[0.1, 0.42], [0.56, 0.86]]; // two draws of the broom, as fractions of the beat
  // the broom's edge: from beyond the pile (south) to the pan's lip, lifted on the way back
  // (the last draw ends with the bristle tips just over the lip, so the whole pile goes in)
  const yFar = PILE.y - 0.2, yEnd = LIP.y + 0.012; let yT, lift = 0, onB = false;
  if (f < pushes[0][0]) { yT = yFar; lift = 0.05 * (1 - f / pushes[0][0]); } else if (f < pushes[0][1]) { yT = yFar + (yEnd - 0.05 - yFar) * ease((f - pushes[0][0]) / (pushes[0][1] - pushes[0][0])); onB = true; }
  else if (f < pushes[1][0]) { const w = (f - pushes[0][1]) / (pushes[1][0] - pushes[0][1]); yT = yEnd - 0.05 + (PILE.y - 0.1 - yEnd + 0.05) * ease(w); lift = 0.06 * Math.sin(Math.PI * w); } else if (f < pushes[1][1]) { yT = PILE.y - 0.1 + (yEnd - PILE.y + 0.1) * ease((f - pushes[1][0]) / (pushes[1][1] - pushes[1][0])); onB = true; }
  else { yT = yEnd; lift = 0.04 * seg(f, pushes[1][1], 1); }
  // the pile rides just ahead of the edge; past the lip it is in the pan
  const pileY = Math.max(PILE.y, yT + 0.07), inPan = clamp((pileY - (LIP.y - 0.03)) / 0.1), k = 0.9 + 0.099 * inPan;
  const { s, rm } = dayRoom('e210', t, d, { k }), P = s.people.nara, J = P.J; setSweat(P, 0.68); for (const b of sweepables(rm)) b.visible = false;
  const pan = posePan(LIP, V3(0, -1, 0), 0), pileAt = V3(PILE.x + (LIP.x - PILE.x) * inPan, pileY, inPan * 0.006);
  K.pile.visible = inPan < 0.98; K.pile.position.copy(pileAt); K.pile.scale.set(0.15 * (1 - 0.3 * inPan), 0.13 * (1 - 0.3 * inPan), 0.07); K.panDust.visible = inPan > 0.02; K.panDust.position.set(0, 0.05 + 0.04 * inPan, 0.01); K.panDust.scale.set(0.08 * Math.sqrt(inPan), 0.05 * Math.sqrt(inPan), 0.03 * Math.sqrt(inPan));
  standPose(P, { x: NB.x, y: NB.y, yaw: 0, lean: 0.36, height: J.standZ - 0.07, twist: 0.08, feet: { l: V3(NB.x + 0.14, NB.y - 0.05, 0), r: V3(NB.x - 0.13, NB.y + 0.06, 0) } });
  const gl = gripStick(J, 'l', pan.grip, pan.axis, 0.0155, shoulder(J, 'l'), 1, shoulder(J, 'l').add(V3(0.4, 0.05, -0.4)));
  const T = V3(PILE.x - 0.02, yT, lift), anchor = V3(NB.x - 0.08, NB.y - 0.42, 0.98), a = anchor.clone().sub(T).normalize(), m = V3(0, 1, 0), br = poseBroom(T, a, m, onB ? m : m.clone().negate());
  const gr = gripStick(J, 'r', br.at(BROOM_TOP), a, BR.r, shoulder(J, 'r'), -1, shoulder(J, 'r').add(V3(-0.35, 0.1, -0.35)));
  J.arm.l.wr.updateWorldMatrix(true, true); const panHand = bodyDepth(J, J.arm.l.wr.localToWorld(V3(0, 0, -0.06)), 0.035), panHandle = stickDepth(J, pan.grip.clone().addScaledVector(pan.axis, -0.7), pan.grip, 0.012);
  const broomInBody = stickDepth(J, br.at(BR.len + 0.05), br.top, BR.r);
  aimHead(J, pileAt.clone().setZ(0.05), 0.75); face(P, { look: pileAt, lid: 0.36, browIn: 0.2 });
  fitSun(V3(2.1, 3.1, 0.4), 2.0); shoot(ctx, CAM210B, pan.grip);
  return { k: r4(k), gripPan: gl, panHand, panHandle, gripR: gr, broomInBody, panLipZ: r4(pan.lip.z), bristleMinZ: r4(br.minZ), inPan: r4(inPan), shoesNeat: k >= SHOES_K }; }

export const SHOTS_D = { e210: { f: e210 }, e213: { f: e213 }, e214: { f: e214 } };
// dev: the same shots through a close camera on the main contact (front-left of it); remove from the film edit
const near = (o) => (p) => ({ pos: [p.x + o[0], p.y + o[1], p.z + o[2]], look: p.toArray(), vfov: 30 });
SHOTS_D.e210x = { f: (ctx, t, d) => { dbg.cam = near([0.35, -0.55, 0.25]); try { return e210(ctx, t, d); } finally { dbg.cam = null; } } };
