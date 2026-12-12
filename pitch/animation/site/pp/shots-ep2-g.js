// NARA REUNION EP2, part G (owner 2026-11-14): 09:42–09:52, back from taking the rubbish out with a can of bug spray bought downstairs (HUD −฿89).
//   r201 she sprays the cockroaches coming out from under the kitchen cupboards and round the bin; caught in the mist they slow, flip, twitch and stop.
//   r202 she reads the comments under her EP1 reel (a fictional app, made-up handles) about the flies' buzzing: embarrassed, then determined.
//   r203 (the owner chose to show it) she sprays her own hair: the lice and the flies circling her head drop dead; she coughs, eyes shut and watering.
//        An on-screen warning chip stays up for the whole shot: "ห้ามเลียนแบบ · ยาฆ่าแมลงอันตรายต่อร่างกาย".
// This module never imports shots-ep2.js (the registry imports it); every pose is a function of the shot's own time.
import { frame, fitSun } from '/pp/stage.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, softHand, solveArm } from '/pp/rig.js';
import { R, flyAt } from '/pp/room.js';
import { THREE } from '/pp/gl.js';
import { V3, clamp, sm, lerp, hash, dayRoomG, gp, gripCan, poseMist, poseRoach, thumbOn } from '/pp/g-props.js';
import { naraSeat, holdPhone, HEAD } from '/pp/shots.js';
import { scrollMax, reached } from '/pp/g-comments.js';

const f4 = (x) => +(+x).toFixed(4);
const chip = (...a) => globalThis.__chip(...a);

// ---- r201: the cockroaches ----------------------------------------------------------------------------------------------------------------------------
// Each roach runs a fixed floor path from t0 at speed v; the spray reaches it at tk (its aim is the roach itself, so the hit is by construction and is
// measured in the marks); after tk it slows within ~0.15 s, flips onto its back by tk+0.65, the legs twitch and stop by tk+1.7.
const ROACHES = [
  { path: [[0.585, 3.1], [0.68, 3.02], [0.72, 2.85], [0.74, 2.7]], t0: 0.15, v: 0.26, tk: 1.0 },
  { path: [[0.585, 3.62], [0.67, 3.52], [0.71, 3.3], [0.73, 3.15]], t0: 0.7, v: 0.3, tk: 1.75 },
  { path: [[0.03, 2.3], [0.25, 2.38], [0.45, 2.45], [0.68, 2.5], [0.85, 2.55]], t0: 0.5, v: 0.3, tk: 2.45 },
  { path: [[0.25, 2.15], [0.45, 2.25], [0.62, 2.3], [0.8, 2.36]], t0: 1.4, v: 0.28, tk: 2.85 },
];
const lenOf = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
function along(P, s) { for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= L || i === P.length - 1) { const k = clamp(s / L), x = lerp(P[i - 1][0], P[i][0], k), y = lerp(P[i - 1][1], P[i][1], k); return { p: V3(x, y, 0), yaw: Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]) - Math.PI / 2 }; } s -= L; } }
/** Where roach i is at t, and its state. */
function roachAt(i, t) { const R0 = ROACHES[i], tau = 0.15, run = Math.max(0, Math.min(t, R0.tk) - R0.t0), after = Math.max(0, t - R0.tk), s = Math.min(lenOf(R0.path), R0.v * run + R0.v * tau * (1 - Math.exp(-after / tau)));
  const { p, yaw } = along(R0.path, s); return { p, yaw, s, flip: sm(R0.tk + 0.25, R0.tk + 0.65, t), kick: t < R0.tk + 0.45 ? 0 : 1 - sm(R0.tk + 0.6, R0.tk + 1.7, t), alive: t < R0.tk }; }
// her stand (feet planted), facing west-north-west towards the cupboards
const R201 = { x: 1.12, y: 3.0, yaw: -Math.PI / 2 }, CUT201 = 2.25;
const BURSTS = [[0.72, 1.3, 0], [1.42, 2.02, 1], [2.2, 3.08, 2]];
/** Where the nozzle aims at t: each burst follows its roach (the third burst sweeps from roach 2 to roach 3); between bursts the aim swings over. */
function aimAt(t) { const tgt = (i, tt) => roachAt(i, tt).p.clone().add(V3(0, 0, 0.006)), b3 = (tt) => tgt(2, tt).lerp(tgt(3, tt), sm(2.5, 2.8, tt));
  const key = [[0.4, tgt(0, 0.72)], ...BURSTS.flatMap(([a, b, i]) => [[a, i === 2 ? b3(a) : tgt(i, a)], [b, i === 2 ? b3(b) : tgt(i, Math.min(b, ROACHES[i].tk + 0.3))]])];
  for (const [a, b, i] of BURSTS) if (t >= a && t <= b) return i === 2 ? b3(t) : tgt(i, Math.min(t, ROACHES[i].tk + 0.3));
  if (t < key[0][0]) return key[0][1]; for (let j = 1; j < key.length; j++) if (t < key[j][0]) return key[j - 1][1].clone().lerp(key[j][1], sm(key[j - 1][0], key[j][0], t)); return key.at(-1)[1]; }
const sprayOn = (t) => { let on = 0; for (const [a, b] of BURSTS) on = Math.max(on, sm(a - 0.04, a + 0.04, t) * (1 - sm(b - 0.04, b + 0.04, t))); return on; };
/** The nozzle at t: the right hand out in front at waist height, towards the aim; the can shakes (0.05–0.6 s) before the first burst. */
function nozzleAt(t) { const tg = aimAt(t), base = V3(R201.x, R201.y, 0), h = tg.clone().sub(base).setZ(0).normalize(), right = V3(h.y, -h.x, 0);
  const shake = 0.035 * Math.sin(t * Math.PI * 2 * 4.5) * sm(0.05, 0.15, t) * (1 - sm(0.5, 0.62, t)); return base.clone().addScaledVector(h, 0.44).addScaledVector(right, 0.2).add(V3(0, 0, 1.02 + shake)); }
/** Her chest turns a little towards the aim (feet planted). */
const twistAt = (t) => { const a = aimAt(t).sub(V3(R201.x, R201.y, 0)), yaw = Math.atan2(a.x, -a.y); let d = yaw - R201.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return clamp(d * 0.6, -0.45, 0.45); };
/** The mist leaves a surface where it would go into one: the floor, the west wall, the cupboard front, the bin. */
function clipRoom(p) { if (p.x < 0.005) p.x = 0.005; if (p.x < 0.6 && p.y > 2.5 && p.y < 3.9 && p.z < 0.86) p.x = 0.6; const b = V3(p.x - R.bin.x, p.y - R.bin.y, 0), L = b.length(); if (p.z < 0.38 && L < 0.16) p.copy(V3(R.bin.x, R.bin.y, p.z).addScaledVector(b.normalize(), 0.16)); return p; }

function r201(ctx, t, d) { const { s, rm, st } = dayRoomG('r201', t, d), P = s.people.nara, J = P.J, G = gp(); setSweat(P, 0.32);
  standPose(P, { ...R201, lean: 0.16 + 0.06 * sm(0.6, 1.0, t), side: 0.04, twist: twistAt(t) }); G.gap.visible = true;
  // the left hand: resting on the outside of her thigh, then cupped over her nose and mouth against the smell while she sprays
  aimHead(J, aimAt(t), 0.8); const lh = leftHand(P, sm(0.42, 0.72, t) * (1 - sm(3.25, 3.65, t)));
  // the can in the right hand: nozzle at nozzleAt(t), spraying at the aim; the index presses while a burst is on
  const tg = aimAt(t), Pn = nozzleAt(t), D = tg.clone().sub(Pn).normalize(), on = sprayOn(t), shR = V3().setFromMatrixPosition(J.arm.r.sh.matrixWorld);
  const g = gripCan(J, 'r', Pn, D, V3(0, 0, 1), shR.clone().add(V3(0.15, -0.35, -0.35)), { press: on }); 
  // the mist: droplets born at the nozzle while a burst is on
  poseMist(t, (tb) => { if (sprayOn(tb) < 0.05) return null; const n = nozzleAt(tb), dd = aimAt(tb).sub(n).normalize(); return { n, d: dd, on: sprayOn(tb) }; }, { spread: 0.15, speed: 3.3, life: 0.8, clip: clipRoom });
  // the roaches: posed on the floor; marks give the walking legs' lowest tip (≈0 on the floor) and how far each was from the mist's axis when it was hit
  const legLo = [], hitOff = []; ROACHES.forEach((R0, i) => { const r = roachAt(i, t), run = r.s * 95; const lo = poseRoach(G.roaches[i], { p: r.p, yaw: r.yaw, run, flip: r.flip, kick: r.kick, t, seed: i * 1.7 });
    if (lo != null) legLo.push(f4(lo)); const pk = roachAt(i, R0.tk).p, nk = nozzleAt(R0.tk), ak = aimAt(R0.tk).sub(nk).normalize(), off = pk.clone().sub(nk), along = off.dot(ak); hitOff.push(f4(off.addScaledVector(ak, -along).length() / Math.max(0.1, along))); });
  // look where the spray goes; the face pulls back from the smell while it sprays
  face(P, { look: tg, lid: 0.3 + 0.12 * on, squint: 0.35 * on, brow: -0.15 * on + 0.1, browIn: 0.5 * on + 0.2, smile: -0.25 * on, open: 0.04 });
  // flies: two round her head, one over the sink's dirty plates (the rubbish is out; the dishes are still to do)
  const hc = J.head.getWorldPosition(V3()); flyAt(rm, t, hc.clone().add(V3(0, 0, 0.12)), { from: 3, n: 2, r: 0.24 }); flyAt(rm, t + 2, V3(0.32, 3.22, 1.0), { n: 1, r: 0.12 });
  // camera: (A) high from above the desk's west end: her (head left of the HUD panel), the cupboard foot and the floor where they run; a slow push in.
  // (B) from 2.25 s a low insert on the floor by the cupboard foot: the last two get caught in the mist, flip, twitch and stop; the first two lie behind.
  fitSun(V3(0.8, 2.7, 0.5), 2.2); const k = sm(0, 2.25, t), cam = t < CUT201 ? { pos: [lerp(0.45, 0.5, k), lerp(0.7, 0.9, k), lerp(2.3, 2.2, k)], look: [lerp(1.2, 1.1, k), 2.85, 0.6], vfov: lerp(78, 74, k) }
    : (() => { const u = sm(CUT201, 4, t); return { pos: [lerp(1.22, 1.17, u), lerp(2.2, 2.22, u), lerp(0.52, 0.48, u)], look: [0.65, 2.41, 0.02], vfov: 40 }; })(); frame(ctx, cam);
  return { grip: g.errs, leftWrist: lh, legTipZ: legLo, hitOffAxis: hitOff, spray: f4(on), state: { trash: st.trash, dishes: st.dishes } }; }

/** The left hand between resting on the outer thigh (u 0) and cupped over the nose (u 1). Returns the wrist target miss. */
function leftHand(P, u) { const J = P.J, A = J.arm.l, s = A.s; J.root?.updateMatrixWorld?.(true); P.root.updateMatrixWorld(true);
  const fw = V3(0, -1, 0).applyQuaternion(P.root.quaternion), lat = V3(-fw.y, fw.x, 0), hip = V3().setFromMatrixPosition(J.leg.l.hip.matrixWorld), kn = V3().setFromMatrixPosition(J.leg.l.kn.matrixWorld);
  // thigh: the outer side, a third of the way down, palm in
  const th = hip.clone().lerp(kn, 0.3).addScaledVector(lat, 0.155), thDir = kn.clone().sub(hip).normalize().addScaledVector(fw, 0.25).normalize(), thW = th.clone().addScaledVector(thDir, -0.07).addScaledVector(lat, 0.012);
  // nose: the palm a little in front of the nose, fingers up across the right cheek, palm towards the face
  J.head.updateWorldMatrix(true, false); const hq = new THREE.Quaternion(); J.head.getWorldQuaternion(hq); const hf = V3(0, -1, 0).applyQuaternion(hq), hu = V3(0, 0, 1).applyQuaternion(hq), hl = hf.clone().cross(hu).negate(),
    hc = J.head.getWorldPosition(V3()), nose = hc.clone().addScaledVector(hf, 0.15).addScaledVector(hu, -0.045), nDir = hu.clone().multiplyScalar(0.55).addScaledVector(hl, -0.84).normalize(), nPalm = hf.clone().negate(), nW = nose.clone().addScaledVector(hf, 0.035).addScaledVector(nDir, -0.055).addScaledVector(nPalm, -0.012);
  const W = thW.clone().lerp(nW, u), dir = thDir.clone().lerp(nDir, u).normalize(), palm = lat.clone().negate().lerp(nPalm, u).normalize(), sh = V3().setFromMatrixPosition(A.sh.matrixWorld);
  solveArm(J, 'l', W, sh.clone().addScaledVector(lat, 0.35).add(V3(0, 0, -0.35)).addScaledVector(fw, -0.1 + 0.15 * u), dir, palm); softHand(A.hand, 0.25 + 0.15 * u, 0.2, 0.25); A.wr.updateWorldMatrix(true, true);
  return +V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(W).toFixed(4); }
/** r201z (dev only): the grip, close. */
function r201z(ctx, t, d, side = 1) { const m = r201(ctx, t, d), J = gp().can; J.updateMatrixWorld(true); const c = J.localToWorld(V3(0, 0, 0.13)), p = J.localToWorld(V3(0.12, side * 0.3, 0.2)); frame(ctx, { pos: p.toArray(), look: c.toArray(), vfov: 38 }); return { ...m, noHud: true }; }


// ---- r202: the comments under her EP1 reel ------------------------------------------------------------------------------------------------------------
// At the desk (EP1's seat), the phone in the EP1 one-hand back grip. (A) 0–FACE: the screen, upright and whole on the left of the frame (beside the HUD
// panel); her thumb lands low on the glass and drags the list up as she reads; each comment about the flies' noise lights as her reading line reaches it.
// (B) FACE–end: a cut to her face: embarrassed (brows up, eyes down at the phone), then determined (brows down, chin up, one small nod). Flies circle her head.
const FACE = 2.75, UNITS = 1110 / 0.95 / 0.1438, TY0 = -0.056, TY1 = -0.038, TREST = -0.0705, SW = { land: 0.45, go: 0.55, off: 1.55, settle: 2.3 };
/** The thumb on the glass and the list's scroll at t (all from t): the list follows the pad 1:1 while it drags (the thumb reaches no higher than
 * TY1 in this grip), then coasts on to the end after the thumb lifts, like any phone list. */
function swipe202(t) { const Y1 = TY1, drag = sm(SW.go, SW.off, t), down = sm(SW.land - 0.25, SW.land, t), up = sm(SW.off, SW.off + 0.15, t);
  const ly = t < SW.go ? lerp(TREST, TY0, down) : t < SW.off + 0.15 ? lerp(TY0, Y1, drag) : lerp(Y1, TREST, sm(SW.off + 0.15, SW.off + 0.6, t));
  const lift = t < SW.land ? 0.012 * (1 - down) : t <= SW.off ? 0 : 0.012 * up, dragU = (Y1 - TY0) * UNITS, scroll = Math.round(t < SW.go ? 0 : t <= SW.off ? dragU * drag : lerp(dragU, scrollMax(), 1 - Math.pow(1 - clamp((t - SW.off) / (SW.settle - SW.off)), 2)));
  return { ly, lift, on: t >= SW.land && t <= SW.off, scroll }; }
function r202(ctx, t, d) { const { s, rm } = dayRoomG('r202', t, d), P = s.people.nara, J = P.J, marks = {}; setSweat(P, 0.34); naraSeat(P, { lean: 0.18 });
  const fc = t >= FACE, emb = sm(FACE, FACE + 0.3, t), det = sm(FACE + 0.8, FACE + 1.15, t), nod = Math.sin(Math.PI * sm(FACE + 1.25, FACE + 1.6, t));
  aimHead(J, V3(0.95, 0.74, 0.98), 0.85); const ph = rm.phone; ph.visible = true;
  // the phone: EP1's reading place; in the face beat she lowers it a little (it stays in her hand, below her chin)
  const at = HEAD(P).add(V3(0.04, -0.26 - 0.02 * det, -0.2 - 0.07 * emb)), g = holdPhone(P, ph, at, { tilt: -0.05, back: true }); marks.grip = { wrist: f4(g.err), front: f4(g.front) };
  const sw = fc ? { ly: TREST, lift: 0.012, on: false, scroll: scrollMax() } : swipe202(t), th = thumbOn(P, ph, sw.ly, sw.lift); if (sw.on) marks.thumbGap = th.gap;
  const readY = lerp(330, 1000, sm(0.2, 2.5, t)), hi = fc ? reached(scrollMax(), 2000) : reached(sw.scroll, readY); ph.userData.tex.redraw(`comments:${sw.scroll}:${hi}`); marks.scroll = sw.scroll; marks.hi = hi;
  // her head and face: reading → (cut) embarrassed, eyes down at the phone → determined, chin up, eyes ahead, a small nod
  const Hc = J.head.getWorldPosition(V3()); if (fc) { const look = at.clone().lerp(Hc.clone().add(V3(0.45, -1.0, 0.06 - 0.12 * nod)), det); aimHead(J, look, 0.75);
    face(P, { look, lid: lerp(0.42, 0.08, det), lidLo: 0.1 + 0.1 * det, squint: 0.15 * det, brow: lerp(0.38, -0.45, det), browIn: lerp(0.85, 0.95, det), smile: lerp(-0.18, 0.06, det), purse: 0.15 * det, open: 0.02 }); }
  else face(P, { look: at, lid: 0.3, brow: 0.12 + 0.2 * sm(0.9, 1.6, t), browIn: 0.35 * sm(0.9, 1.6, t), smile: -0.08 * sm(1.2, 2.2, t) });
  flyAt(rm, t, J.head.getWorldPosition(V3()).add(V3(0, 0, 0.1)), { from: 3, n: 2, r: 0.2 });
  if (!fc) { // (A) the screen: the camera looks along the phone's own axis from in front of her eyes, rolled to it, shifted so the phone sits left of the HUD panel
    const k = sm(0, FACE, t), C0 = at.clone().addScaledVector(g.Y, 0.0026), shift = g.X.clone().multiplyScalar(0.0366).addScaledVector(g.Y, -0.0171), eye = C0.clone().addScaledVector(g.Z, 0.175 - 0.004 * k).add(shift);
    fitSun(at, 0.7); frame(ctx, { pos: eye.toArray(), look: C0.clone().add(shift).toArray(), up: g.Y.toArray(), vfov: 72.6 }); }
  else { // (B) her face from in front (over the desk), the head left of the HUD panel
    const H = J.head.getWorldPosition(V3()), u = sm(FACE, d, t); fitSun(H, 0.8); const pos = H.clone().add(V3(lerp(0.72, 0.68, u), lerp(-0.62, -0.58, u), -0.04)), f = H.clone().sub(pos).setZ(0).normalize(), right = V3(f.y, -f.x, 0);
    frame(ctx, { pos: pos.toArray(), look: H.clone().addScaledVector(right, 0.05).add(V3(0, 0, -0.04)).toArray(), vfov: 52 }); }
  // the context chip, drawn over the picture (below the phone / her chin, clear of the HUD boxes)
  const chipBox = chip('คอมเมนต์จาก EP1', 540, 1418, { size: 34, align: 'center', role: 'context', fill: 'rgba(15,17,19,0.78)', color: '#fff6df' });
  return { ...marks, boxes: [chipBox] }; }

// ---- r203: she sprays her own hair (the owner chose to show it) ---------------------------------------------------------------------------------------
// Standing mid-room facing the window. 0–0.4 the can comes up beside her right ear; 0.45–2.4 she sprays the top of her head, eyes squeezed shut; the
// lice in her hair stop and drop off forward to the floor, the two flies circling her head drop; 2.4 the can comes down, she coughs (mouth only), eyes
// screwed up and watering, and waves the mist from her face. From 3.5 s a low insert on the floor in front of her slippers: the dead lice and flies.
// The warning chip stays up for the whole shot. Before 2.4 s her body and head do not move, so the hair (and every louse's spot) is the same then.
const R203 = { x: 1.5, y: 1.85, yaw: 0 }, CUT203 = 3.5, SPRAY = [0.45, 2.4], LICE_T = [0.7, 0.85, 1.0, 1.2, 1.38, 1.55], FLY_T = [1.15, 1.65];
const LICE_D = [[-0.34, -0.12, 0.93], [-0.22, 0.02, 0.97], [-0.4, 0.05, 0.9], [-0.15, -0.18, 0.97], [-0.3, 0.14, 0.94], [-0.45, -0.05, 0.88]];
const cough = (t) => [2.55, 3.05, 3.5, 3.95].reduce((a, c) => a + Math.sin(Math.PI * clamp((t - c) / 0.3)), 0);
function body203(P, t) { const J = P.J, c = cough(t); standPose(P, { ...R203, lean: 0.06 + 0.1 * c, side: 0.02 }); const fw = V3(0, -1, 0);
  // eyes shut, the face turned a little to her left, away from the can; each cough throws the head forward and down
  aimHead(J, V3(R203.x + 0.32, R203.y - 1.0, 1.32 - 0.25 * c), 0.7); P.root.updateMatrixWorld(true); J.head.updateWorldMatrix(true, true); return { c, fw }; }
function r203(ctx, t, d) { const { s, rm } = dayRoomG('r203', t, d), P = s.people.nara, J = P.J, G = gp(), marks = {}; setSweat(P, 0.36);
  // the head as it is while she sprays (t < 2.4; the same pose for any t in there): every louse spot, the nozzle path and the mist's stop are in it
  body203(P, 0); const M0 = J.head.matrixWorld.clone(), H0 = V3().setFromMatrixPosition(M0), W = (x, y, z) => V3(x, y, z).applyMatrix4(M0), hair = (dd, out) => J.hairAt(dd, out).applyMatrix4(M0);
  const nozIn = (tt) => { const sw = Math.sin(tt * 4.2), crown = W(-0.05 + 0.035 * sw, -0.02 + 0.025 * Math.cos(tt * 3.1), 0.11), n = W(-0.25, -0.045, 0.1); return { n, d: crown.sub(n).normalize() }; };
  const low = { n: V3(R203.x - 0.24, R203.y - 0.3, 0.98), d: V3(0, -1, -0.25).normalize() }, on = sm(SPRAY[0] - 0.04, SPRAY[0] + 0.04, t) * (1 - sm(SPRAY[1] - 0.04, SPRAY[1] + 0.04, t));
  const { c } = body203(P, t), up = sm(0.0, 0.42, t) * (1 - sm(2.42, 2.95, t)), sp = nozIn(t), Pn = low.n.clone().lerp(sp.n, up), D = low.d.clone().lerp(sp.d, up).normalize();
  const shR = V3().setFromMatrixPosition(J.arm.r.sh.matrixWorld), gr = gripCan(J, 'r', Pn, D, V3(0, 0, 1), shR.clone().add(V3(-0.35 * up - 0.1, 0.12, -0.25 + 0.15 * up)), { press: on }); marks.grip = gr.errs;
  poseMist(t, (tb) => { const o = sm(SPRAY[0] - 0.04, SPRAY[0] + 0.04, tb) * (1 - sm(SPRAY[1] - 0.04, SPRAY[1] + 0.04, tb)); if (o < 0.05) return null; const q = nozIn(tb); return { n: q.n, d: q.d, on: o }; },
    { spread: 0.22, speed: 1.3, life: 1.0, stop: { c: H0, r: 0.13 } });
  // the left hand: on the outside of her thigh while she sprays; then up in front of her face, waving the mist away
  const wave = sm(2.45, 2.75, t) * (1 - sm(4.05, 4.4, t)); marks.leftWrist = waveHand(P, t, wave);
  // lice: crawling in the hair until the spray reaches them, then they fall forward off her head and lie on the floor, on their backs
  const fwd = V3(-0.2, -0.95, 0).normalize(), liceZ = []; G.lice.forEach((L, i) => { const dd = LICE_D[i], tk = LICE_T[i], a = i * 1.7 + Math.min(t, tk) * (0.6 + 0.15 * i), spot = [dd[0] + 0.03 * Math.cos(a), dd[1] + 0.03 * Math.sin(a), dd[2]];
    const p0 = hair(spot, 0.021), nrm = p0.clone().sub(H0).normalize(); L.visible = true;
    if (t < tk) { L.position.copy(p0); L.quaternion.setFromUnitVectors(V3(0, 0, 1), nrm); L.rotateZ(a + Math.PI / 2); return; }
    const u = t - tk, dz = 0.5 * 9.8 * u * u, p = p0.clone().addScaledVector(fwd, 0.6 * (1 - Math.exp(-5 * u))); p.z = Math.max(0.003, p0.z - dz); L.position.copy(p); const landed = p.z <= 0.0031;
    L.rotation.set(landed ? Math.PI : u * 17 + i, landed ? 0 : u * 11, i * 1.3); if (landed) liceZ.push(f4(p.z)); });
  marks.liceFloorZ = liceZ;
  // flies: two circle her head; caught in the mist each drops, tumbling, forward and out, and lies still on the floor (wings still)
  const flyZ = []; [3, 4].forEach((fi, j) => { const tf = FLY_T[j], f = rm.flies[fi]; flyAt(rm, Math.min(t, tf), H0.clone().add(V3(0, 0, 0.12)), { from: fi, n: 1, r: 0.22 }); if (t < tf) return;
    const p0 = f.position.clone(), out = p0.clone().sub(H0).setZ(0).normalize().lerp(fwd, 0.85).normalize(), u = t - tf, p = p0.clone().addScaledVector(out, 0.45 * (1 - Math.exp(-3 * u))); p.z = Math.max(0.006, p0.z - 0.5 * 9.8 * u * u);
    f.position.copy(p); const landed = p.z <= 0.0061; f.rotation.set(landed ? Math.PI : u * 14, landed ? 0 : u * 9, j * 2); f.userData[-1].rotation.y = 0.15; f.userData[1].rotation.y = -0.15; if (landed) flyZ.push(f4(p.z)); });
  marks.flyFloorZ = flyZ;
  // her face: eyes squeezed shut from the first puff; after it a cough (the mouth only) at each pulse, tears from 2.6 s, eyes a watery slit at the end
  const shut = sm(0.25, 0.5, t) * (1 - 0.45 * sm(4.0, 4.35, t)); face(P, { lid: lerp(0.2, 0.92, shut), squint: shut, brow: -0.2 * shut, browIn: 0.95 * shut, smile: -0.3 * shut, open: 0.03 + 0.5 * Math.min(1, c) });
  const tk = sm(2.6, 3.7, t); G.tears.forEach((m, i) => { const T = J.tears?.[i ? 'r' : 'l']; if (!T || tk < 0.02) return; const q = new THREE.Quaternion(); J.head.getWorldQuaternion(q);
    m.visible = true; m.position.copy(J.head.localToWorld(T.a.p.clone().lerp(T.b.p, clamp(tk * 2 - 1)).addScaledVector(T.a.n, 0.005))); m.quaternion.copy(q); m.scale.setScalar(0.35 + 0.65 * clamp(tk * 2)); });
  // the warning: big, legible, for the whole shot, centred low (her face stays above it)
  // camera: (A) her head and shoulders from in front, a little to her right (the can's side); the head below the HUD panel. (B) from 3.5 s the floor
  // in front of her slippers, low: the dead lice and flies lying there
  if (t < CUT203) { const k = sm(0, CUT203, t); fitSun(H0, 1.0); const fr = sm(2.2, 3.0, t); // swings round to the front for the cough, so the waving hand stays in the picture
    frame(ctx, { pos: H0.clone().add(V3(lerp(lerp(-0.42, -0.36, k), -0.06, fr), lerp(-1.75, -1.62, k), -0.05)).toArray(), look: H0.clone().add(V3(lerp(-0.02, 0.05, fr), 0, -0.13)).toArray(), vfov: 44 }); }
  else { const u = sm(CUT203, d, t); fitSun(V3(R203.x, R203.y - 0.6, 0), 1.0); frame(ctx, { pos: [R203.x - 0.42, lerp(R203.y - 1.3, R203.y - 1.24, u), 0.42], look: [R203.x - 0.1, R203.y - 0.62, 0.02], vfov: 46 }); }
  // the warning: big, legible, for the whole shot, centred low (her face stays above it); drawn over the picture
  const warn = chip('ห้ามเลียนแบบ · ยาฆ่าแมลงอันตรายต่อร่างกาย', 540, 1272, { size: 42, align: 'center', role: 'warning', fill: 'rgba(176,22,22,0.92)', color: '#ffffff' });
  return { ...marks, spray: f4(on), cough: f4(c), boxes: [warn] }; }
/** The left hand up in front of her face (w 0 at the thigh … 1 waving), fanning side to side, palm out. */
function waveHand(P, t, w) { const J = P.J, A = J.arm.l; const H = J.head.getWorldPosition(V3()), sw = Math.sin(t * Math.PI * 2 * 2.6) * Math.min(1, w * 1.5);
  // rest: hanging beside her hip, out from the thigh; wave: well in front of her face and to her left, so the hand never covers or touches the face
  const Wv = H.clone().add(V3(0.21 + 0.06 * sw, -0.36, -0.12)), sh = V3().setFromMatrixPosition(A.sh.matrixWorld), rest = sh.clone().add(V3(0.2, -0.04, -0.52)), Wt = rest.clone().lerp(Wv, w);
  const dir = V3(0.25 * sw, -0.15, 1).normalize(), palm = V3(-0.35 * sw, -1, 0).normalize(); const dirR = V3(0.1, -0.2, -1).normalize(), palmR = V3(-1, 0, 0); solveArm(J, 'l', Wt, sh.clone().add(V3(0.4, 0.1, -0.35)), dirR.lerp(dir, w).normalize(), palmR.lerp(palm, w).normalize()); softHand(A.hand, 0.15 + 0.1 * (1 - w), 0.1, 0.2);
  A.wr.updateWorldMatrix(true, true); return f4(V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(Wt)); }

export const SHOTS_G = { r201: { f: r201 }, r202: { f: r202 }, r203: { f: r203 }, r201z: { f: (c, t) => r201z(c, 1.1, 4) } };
// dev hook (lead 2026-11-14): the registry also merges globalThis.__extraShots
Object.assign((globalThis.__extraShots ??= {}), SHOTS_G);
