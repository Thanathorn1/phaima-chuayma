// NARA REUNION EP2 part B · e204 DISHES (10:00–10:25). Two cuts on one clock (written for 4.2 s; times scale with the shot's length):
//   1 WASH (from the north end of the counter): the desk's dishes are piled on the counter north of the sink (she brought them between shots). She holds the
//     top plate in her left hand (palm under it, thumb over the rim), pushes the leftover food off its edge into the sink strainer with the sponge in her right
//     hand, scrubs the plate (the grime clears only where the sponge has passed), lays the sponge on the counter and rinses the plate under the tap's stream.
//   2 RACK (20 minutes later, from the south): every other dish clean in the rack, the sink and the strainer empty; she slots the last plate into the rack and
//     pushes the tap's lever down; the stream stops.
// The dishes layer (registered here) keeps the result: from e205 on the clean dishes stand in the rack and the desk and sink are empty.
import { THREE } from '/pp/gl.js';
import { getStage, frame, fitSun, V3 } from '/pp/stage.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, solveArm, softHand, clamp } from '/pp/rig.js';
import { curlFinger, curlThumb, pointAt, padWorld } from '/pp/beam.js';
import { addLayer } from '/pp/state.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { link, sm } from '/pp/b-props.js';
import { palmPoint, elbowOut, faceMark } from '/pp/b-hands.js';

const seg = (t, a, b) => sm(a, b, t), lerpV = (a, b, k) => a.clone().lerp(b, k), Q = () => new THREE.Quaternion();
const SINK = { x: [0.115, 0.485], bottom: 0.705 }, STRAINER = V3(0.3, 3.2, 0.705), SPOUT = V3(0.25, 3.2, 1.117), CTR = 0.9;

// ---- the pile at the sink (e204's start): the desk group moved onto the counter north of the sink, the room's sink plates on top of the desk stack
const PILE = { dish: V3(-0.14, 3.04, 0.16), plates: V3(-0.08, 0.12, 0), mug: V3(0.36, 0.17, 0) };
let HOMES = null;
/** The meshes the dishes layer moves, found once by where room.js put them (the same every frame), with their home places. */
function homes(rm) { if (HOMES) return HOMES; const mug = rm.dish.children.find((o) => o.isMesh && Math.abs(o.position.x - 0.28) < 0.01 && Math.abs(o.position.y - 0.55) < 0.01);
  const sinkPlates = rm.sinkDishes.children.filter((o) => o.isMesh && o.position.y > 3.1), sp = new Map(); for (const o of [mug, ...sinkPlates]) sp.set(o, o.position.clone());
  return (HOMES = { mug, sinkPlates, sp }); }
function restore(rm) { const H = homes(rm); for (const [o, p] of H.sp) { o.position.copy(p); o.visible = true; } rm.sinkDishes.position.set(0, 0, 0); }
/** The dirty pile on the counter by the sink: desk stack + the sink's plates on it (the top one is the plate she washes, so it is left out), bowl, mug. */
function pileAtSink(rm) { const H = homes(rm); rm.dish.position.copy(PILE.dish); rm.plates.position.copy(PILE.plates); H.mug.position.copy(H.sp.get(H.mug)).add(PILE.mug);
  // the sink's four plates go on top of the desk stack (5 plates, 0.016 apart): stack centre (0.2, 3.52), its top at the counter + 0.08
  H.sinkPlates.forEach((o, i) => { o.position.set(0.2 + (i % 2) * 0.008, 3.52 + i * 0.004, CTR + 0.08 + i * 0.015 + 0.0065); o.visible = i < 3; }); }

addLayer('dishes', (rm, k, { id }) => { const bp = getStage().sets.bprops; link(rm, bp); restore(rm);
  if (k >= 1) { rm.layers.dishes.visible = false; bp.cleanDishes.visible = true; bp.cleanDishes.children.forEach((c) => (c.visible = true)); return; }
  if (id === 'e204') pileAtSink(rm); });

// ---- the plate she washes: its pose is a frame (centre C, normal n tilted by a towards her (+x), local x along the plate pointing west)
function placePlate(pl, C, a, spin = 0) { const n = V3(Math.sin(a), 0, Math.cos(a)), ex = V3(-Math.cos(a), 0, Math.sin(a)).applyAxisAngle(n, spin), ey = n.clone().cross(ex);
  pl.position.copy(C); pl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, n)); pl.updateMatrixWorld(true); return { n, ex, ey }; }
/** The plate's pose in cut 1 at time tt: held over the basin, tipped west while she pushes the food off, tipped towards her while she scrubs, under the tap to rinse. */
function plateAt(tt) { const hold = V3(0.36, 3.2, 1.0), rinse = V3(0.33, 3.21, 0.98), tip = -0.38 * seg(tt, 0.05, 0.3) * (1 - seg(tt, 0.85, 1.05)), face = 0.48 * seg(tt, 0.85, 1.1);
  const r = seg(tt, 2.35, 2.62), C = lerpV(hold, rinse, r); C.z += 0.04 * Math.sin(Math.PI * r); return { C, a: tip + face + 0.1 * r, spin: 0.25 * Math.sin(Math.PI * seg(tt, 2.62, 2.95)) * r }; }

// ---- the sponge: where its centre is on the plate's face (plate local x, y), as a function of cut-1 time. Scrape: east → west (pushing the food off the
// west rim); scrub: a looping pass over the whole face; then it leaves the plate for the counter.
const SCRAPE = [0.12, 0.62], SCRUB = [1.0, 2.25], DOWN = [2.25, 2.55];
function spongeLocal(tt) { if (tt < SCRAPE[1]) { const k = seg(tt, SCRAPE[0], SCRAPE[1]); return V3(-0.05 + 0.11 * k, -0.005, 0); }
  if (tt < SCRUB[0]) { const k = seg(tt, SCRAPE[1], SCRUB[0]); return V3(0.06 - 0.06 * k, -0.005 + 0.03 * k, 0); }
  const p = clamp((tt - SCRUB[0]) / (SCRUB[1] - SCRUB[0])), A = 0.058 * Math.min(1, p * 4 + 0.35); return V3(A * Math.sin(Math.PI * 2 * 2.2 * p), 0.025 * Math.cos(Math.PI * 2 * 1.1 * p) + A * 0.85 * Math.sin(Math.PI * 2 * 3.3 * p + 0.6) * 0.9, 0); }
/** The sponge's own long axis on the plate (it turns a little as her wrist works). */
const spongeSpin = (tt) => (tt < SCRUB[0] ? 0 : 0.35 * Math.sin((tt - SCRUB[0]) * 7.5));
/** The food remnant: it sits until the sponge's leading edge (half its length + the food's radius ahead of its centre) reaches it, then rides ahead of the
 * sponge; once its centre is past the rim it falls freely into the strainer. Returns { local } on the plate or { world } falling, or null (in the strainer). */
const FOOD0 = 0.02;
function foodAt(tt, plateFrame) { const lead = (u) => spongeLocal(u).x + 0.05 + 0.034; let tOff = Infinity; for (let u = SCRAPE[0]; u <= SCRAPE[1]; u += 0.002) if (lead(u) > 0.112) { tOff = u; break; }
  if (tt < tOff) return { local: V3(Math.max(FOOD0, Math.min(lead(tt), 0.112)), 0.01, 0.01) };
  const P0 = plateFrame(tOff).localToWorld(V3(0.112, 0.01, 0.01)), u = tt - tOff, fall = 0.5 * 9.8 * u * u, p = lerpV(P0, STRAINER.clone().add(V3(0, 0, 0.02)), clamp(u / 0.25)); p.z = Math.max(STRAINER.z + 0.02, P0.z - fall);
  return p.z <= STRAINER.z + 0.0201 ? null : { world: p }; }
/** The path the sponge has rubbed on the face up to tt, sampled at a fixed step (the same samples every frame): canvas u, v of the plate's face texture. */
function rubbed(tt) { const out = []; for (let u = SCRAPE[0]; u <= Math.min(tt, SCRUB[1]); u += 0.025) { const p = spongeLocal(u); out.push([0.5 + p.x / 0.2, 0.5 - p.y / 0.2]); }
  // the rinse: the stream runs over the whole face while she turns the plate under it (a spiral out from the middle), washing off what the sponge left
  for (let u = RINSE[0]; u <= Math.min(tt, RINSE[1]); u += 0.008) { const k = (u - RINSE[0]) / (RINSE[1] - RINSE[0]), a = k * 26, r = 0.04 + 0.42 * k; out.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]); }
  return out; }
const RINSE = [2.6, 2.84];

// ---- grips
/** The plate in a hand: the palm flat on its underside near the rim at angle `ang` (plate local), fingers under it towards the centre, the thumb over the
 * rim on the face. Returns how far the palm misses the plate's underside. */
function plateGrip(J, k, pl, ang, o = {}) { const A = J.arm[k], s = A.s, q = pl.getWorldQuaternion(Q()), n = V3(0, 0, 1).applyQuaternion(q), out = V3(Math.cos(ang), Math.sin(ang), 0).applyQuaternion(q);
  const target = pl.localToWorld(V3(Math.cos(ang) * (0.11 - (o.inset ?? 0.045)), Math.sin(ang) * (0.11 - (o.inset ?? 0.045)), -0.0062)), fing = out.clone().negate().addScaledVector(n, -0.14).normalize(), pole = o.pole ?? elbowOut(J, k, 0.3, 0.35);
  let Wp = target.clone().addScaledVector(n, -0.013).addScaledVector(fing, -0.05); for (let it = 0; it < 4; it++) { solveArm(J, k, Wp, pole, fing, n); Wp.sub(palmPoint(A).sub(target)); }
  solveArm(J, k, Wp, pole, fing, n); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.0 + i * 0.015, (i - 1.5) * 0.04, s)); curlThumb(A.hand.thumb, 0.75, 0.95, s); // straight fingers: a curl would lift the tips through the plate
  return +palmPoint(A).distanceTo(target).toFixed(4); }
/** The sponge in a hand: the palm on its top, fingers along it and curled over its far end. Returns how far the palm misses the sponge's top. */
function spongeGrip(J, k, sp, o = {}) { const A = J.arm[k], s = A.s, q = sp.getWorldQuaternion(Q()), n = V3(0, 0, 1).applyQuaternion(q), ax = V3(1, 0, 0).applyQuaternion(q), target = sp.localToWorld(V3(0, 0, 0.028)), pole = o.pole ?? elbowOut(J, k, 0.35, 0.3);
  let Wp = target.clone().addScaledVector(n, 0.013).addScaledVector(ax, -0.05); for (let it = 0; it < 4; it++) { solveArm(J, k, Wp, pole, ax, n.clone().negate()); Wp.sub(palmPoint(A).sub(target)); }
  solveArm(J, k, Wp, pole, ax, n.clone().negate()); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.5 + i * 0.05, 0, s)); curlThumb(A.hand.thumb, 0.4, 0.8, s);
  return +palmPoint(A).distanceTo(target).toFixed(4); }

// ---- the tap: the lever up = running; the stream falls from the spout to whatever is under it
function tap(bp, on, hitZ = SINK.bottom, t = 0) { bp.lever.rotation.y = -0.42 * on; bp.stream.visible = on > 0.5; bp.splash.visible = on > 0.5; if (on <= 0.5) return;
  const L = SPOUT.z - hitZ; bp.stream.scale.set(1, 1, L); bp.splash.children.forEach((d, i) => { const a = i * 1.05 + t * 9, f = ((t * 3.1 + i * 0.37) % 1); d.position.set(SPOUT.x + Math.cos(a) * 0.02 * f, SPOUT.y + Math.sin(a) * 0.02 * f, hitZ + 0.025 * Math.sin(Math.PI * f)); d.scale.setScalar(1 - 0.6 * f); }); }
/** The lever's free (east) end, top face: where her fingertip pushes it down. */
const leverTip = (on) => { const th = -0.42 * on; return V3(0.07 + 0.033 * Math.cos(th), 3.2, 1.03 - 0.033 * Math.sin(th) + 0.006); };

/** The tap's metal as points (the riser, the swan neck's half ring, the spout's drop) with their radius: for the arm's clearance check. */
const TAPPTS = (() => { const o = []; for (let z = 0.9; z <= 1.17; z += 0.02) o.push(V3(0.05, 3.2, z)); for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; o.push(V3(0.15 - 0.1 * Math.cos(a), 3.2, 1.17 + 0.1 * Math.sin(a))); } for (let z = 1.117; z <= 1.17; z += 0.01) o.push(V3(0.25, 3.2, z)); return o; })();
/** How far the arm (forearm r 0.04, hand r 0.025, index finger r 0.01) stays from the tap's metal (r 0.013): negative = through it. */
function spoutClear(A) { A.wr.updateWorldMatrix(true, true); const W = (o) => V3().setFromMatrixPosition(o.matrixWorld), E = W(A.el), Wr = W(A.wr), H = A.wr.localToWorld(V3(0, 0, -0.09)), F = padWorld(A.hand.fingers[0], A.s), segs = [[E, Wr, 0.04], [Wr, H, 0.025], [H, F, 0.01]];
  let best = Infinity; for (const [a, b, r] of segs) for (let i = 0; i <= 12; i++) { const p = a.clone().lerp(b, i / 12); for (const q of TAPPTS) best = Math.min(best, p.distanceTo(q) - r - 0.013); } return +best.toFixed(4); }

// ---- cut 1
function cutWash(ctx, tt, t, d, m) { const scrubK = clamp((tt - SCRAPE[0]) / (SCRUB[1] - SCRAPE[0])), { s, rm } = dayRoom('e204', t, d, { k: 0.05 + 0.5 * scrubK }), P = s.people.nara, J = P.J, bp = s.sets.bprops; setSweat(P, 0.38);
  const pl = bp.plate, sp = bp.sponge, tex = pl.userData.tex; pl.visible = true; sp.visible = true;
  const frameAt = (u) => { const f = plateAt(u); placePlate(pl, f.C, f.a, f.spin); return pl; }, pf = plateAt(tt); placePlate(pl, pf.C, pf.a, pf.spin);
  // the food: on the plate, falling, or in the strainer (scraps); computed before the plate is posed for this frame (foodAt poses it at the moment it leaves)
  const food = foodAt(tt, frameAt); placePlate(pl, pf.C, pf.a, pf.spin); const fm = pl.userData.food; bp.scraps.visible = false;
  if (food?.local) { fm.visible = true; fm.position.copy(food.local); } else if (food?.world) { fm.visible = true; fm.position.copy(pl.worldToLocal(food.world.clone())); } else { fm.visible = false; bp.scraps.visible = true; }
  tex.redraw('r' + rubbed(tt).length, { path: rubbed(tt), width: 80 });
  // the sponge: on the face (scrape, scrub), then laid on the counter east of the basin
  const onPlate = (u) => { const l = spongeLocal(u), f = plateAt(u); const n = V3(Math.sin(f.a), 0, Math.cos(f.a)); placePlate(pl, f.C, f.a, f.spin); const c = pl.localToWorld(V3(l.x, l.y, 0.0052 + 0.0101)), ax = V3(-1, 0, 0).applyAxisAngle(V3(0, 0, 1), 0).projectOnPlane(n).normalize().applyAxisAngle(n, spongeSpin(u) + f.spin);
    return { c, n, ax }; };
  const rest = { c: V3(0.56, 3.0, CTR + 0.0101), n: V3(0, 0, 1), ax: V3(-0.2, -1, 0).normalize() };
  let S = tt < DOWN[0] ? onPlate(tt) : null; if (!S) { const a = onPlate(DOWN[0] - 1e-3), k = seg(tt, DOWN[0], DOWN[1]); S = { c: lerpV(a.c, rest.c, k).add(V3(0, 0, 0.08 * Math.sin(Math.PI * k))), n: lerpV(a.n, rest.n, k).normalize(), ax: lerpV(a.ax, rest.ax, k).normalize() }; }
  placePlate(pl, pf.C, pf.a, pf.spin); sp.position.copy(S.c); sp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(S.ax, S.n.clone().cross(S.ax), S.n)); sp.updateMatrixWorld(true);
  // suds where the sponge is working (on the face, a few, drifting with it)
  bp.suds.visible = tt > SCRAPE[1] && tt < 2.6; if (bp.suds.visible) bp.suds.children.forEach((b, i) => { const l = spongeLocal(Math.max(SCRUB[0], Math.min(tt, SCRUB[1]) - 0.04 * i)), w = pl.localToWorld(V3(l.x + 0.04 * Math.cos(i * 2.3), l.y + 0.035 * Math.sin(i * 1.7), 0.008));
    b.position.copy(w); b.scale.setScalar((0.006 + 0.004 * ((i * 7) % 3)) * (1 - seg(tt, 2.4, 2.6))); });
  // the stream: onto the plate's face while she rinses (where the vertical line of the stream meets the plate's plane), else to the basin bottom
  const n = V3(Math.sin(pf.a), 0, Math.cos(pf.a)), hit = pf.C.z - (n.x * (SPOUT.x - pf.C.x) + n.y * (SPOUT.y - pf.C.y)) / n.z, under = Math.hypot(SPOUT.x - pf.C.x, SPOUT.y - pf.C.y) < 0.1; tap(bp, 1, under ? hit + 0.006 : SINK.bottom + 0.001, t);
  // her: standing at the counter's front edge facing the wall, leaning over the basin
  const legs = standPose(P, { x: 0.92, y: 3.22, yaw: -Math.PI / 2, lean: 0.36, side: 0.0, twist: 0.04, height: J.standZ - 0.04 });
  m.plate = plateGrip(J, 'l', pl, Math.PI / 2 + 0.25, { pole: elbowOut(J, 'l', 0.32, 0.35) }); m.sponge = spongeGrip(J, 'r', sp, { pole: elbowOut(J, 'r', 0.4, 0.3) });
  // contact checks: the sponge's scrub face on the plate's face (0 when it lies on it) while it is on the plate; the food off the plate only past the rim
  if (tt < DOWN[0]) { const local = pl.worldToLocal(sp.localToWorld(V3(0, 0, -0.01))); m.spongeFace = +(local.z - 0.0052).toFixed(4); } else m.spongeCounter = +(sp.localToWorld(V3(0, 0, -0.01)).z - CTR).toFixed(4);
  m.legs = legs; m.rubbed = rubbed(tt).length; m.food = food ? (food.local ? 'plate' : 'falling') : 'strainer';
  const look = pl.localToWorld(V3(0.02, 0, 0)); aimHead(J, look, 0.75); face(P, { look, lid: 0.42, lidLo: 0.14, brow: 0.12, browIn: 0.7, smile: -0.2 });
  fitSun(V3(0.4, 3.2, 1.0), 1.3, V3(0.6, -0.3, 1).normalize()); const C = frame(ctx, { pos: [0.5, 4.12, 1.95], look: [0.4, 3.18, 0.98], vfov: 46 }); faceMark(m, C, P); }

// ---- cut 2: the last plate into the rack, the tap off
const SLOT = 8, SLOT_Y = 2.57 + SLOT * 0.044 + 0.012, SLOT_C = V3(0.21, SLOT_Y, CTR + 0.012 + 0.104);
function cutRack(ctx, tt, t, d, m) { const { s, rm } = dayRoom('e204', t, d, { k: 0.92 + 0.07 * seg(tt, 0.2, 0.6) }), P = s.people.nara, J = P.J, bp = s.sets.bprops; setSweat(P, 0.42);
  // the sink is empty now: no pile, no scraps; every other dish clean in the rack
  rm.layers.dishes.visible = false; bp.cleanDishes.visible = true; bp.cleanDishes.children.forEach((c, i) => (c.visible = i !== SLOT)); bp.scraps.visible = false; bp.suds.visible = false; bp.sponge.visible = true;
  bp.sponge.position.set(0.56, 3.0, CTR + 0.0101); bp.sponge.quaternion.setFromAxisAngle(V3(0, 0, 1), -1.77); bp.sponge.updateMatrixWorld(true);
  // the plate: from her hand at the tap (still dripping) down into the last slot, standing on its edge like the others; she lets go and her hand comes away
  const pl = bp.plate; pl.visible = true; pl.userData.food.visible = false; pl.userData.tex.redraw('clean', { clean: true });
  const tilt = 0.1, k = seg(tt, 0.0, 0.42), C0 = V3(0.34, 2.99, 1.06), C = lerpV(C0, SLOT_C, k); C.z += 0.05 * Math.sin(Math.PI * k) * (1 - k);
  const nIn = V3(0, 1, 0).applyAxisAngle(V3(1, 0, 0), tilt), ex = V3(0, 0, 1).cross(nIn).normalize(), a0 = 0.6, n0 = V3(Math.sin(a0), 0, Math.cos(a0)), e0 = V3(-Math.cos(a0), 0, Math.sin(a0));
  const q0 = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e0, n0.clone().cross(e0), n0)), q1 = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, nIn.clone().cross(ex), nIn));
  pl.position.copy(C); pl.quaternion.copy(q0).slerp(q1, seg(tt, 0.0, 0.36)); pl.updateMatrixWorld(true);
  // she stands a step further south than in cut 1 (the rack is south of the sink)
  const legs = standPose(P, { x: 0.84, y: 3.06, yaw: -Math.PI / 2 - 0.12, lean: 0.4 + 0.2 * seg(tt, 0.5, 0.7), twist: -0.05, height: J.standZ - 0.04 });
  // left hand: holding the plate's top rim (fingers down its back) until it stands in the slot, then away to rest on the counter edge
  const let_go = seg(tt, 0.46, 0.7); if (let_go < 0.02) m.plate = plateGrip(J, 'l', pl, Math.PI * 0.5 + 0.2, { inset: 0.04, pole: elbowOut(J, 'l', 0.35, 0.3) });
  else { const A = J.arm.l, from = pl.localToWorld(V3(0, 0.07, 0.03)), to = V3(0.66, 2.88, CTR + 0.038), W = lerpV(from, to, let_go); W.z += 0.06 * Math.sin(Math.PI * let_go); solveArm(J, 'l', W, elbowOut(J, 'l', 0.35, 0.35), V3(-1, -0.3, -0.6).normalize(), V3(0, 0, -1)); softHand(A.hand, 0.4, 0.3); if (let_go > 0.98) m.counterHand = +(palmPoint(A).z - CTR).toFixed(4); }
  m.inSlot = +(pl.position.distanceTo(SLOT_C)).toFixed(4);
  // right hand: on the sink's edge, then the index finger pushes the lever's free end down; the stream stops when the lever is down
  const push = seg(tt, 0.62, 0.95), on = 1 - push, tip = leverTip(on), A = J.arm.r; let off = 1;
  if (tt < 0.5) { const W = V3(0.56, 3.37, CTR + 0.045); solveArm(J, 'r', W, elbowOut(J, 'r', 0.4, 0.3), V3(-1, 0.1, -0.5).normalize(), V3(0, 0, -1)); softHand(A.hand, 0.5, 0.3); m.edgeHand = +(palmPoint(A).z - CTR).toFixed(4); }
  else { // her right arm is on the spout's north side (she faces west): the finger comes down onto the lever from the north-east, the wrist and forearm
    // staying north of the swan neck (marks.spoutClear: the arm's and hand's closest approach to the tap's metal, + = clear)
    const dir = V3(-0.3, -0.45, -0.84).normalize(), reach = seg(tt, 0.5, 0.64), above = tip.clone().addScaledVector(dir, -0.08), T = lerpV(V3(0.56, 3.37, CTR + 0.08), above, reach).lerp(tip, push > 0 ? 1 : 0);
    off = pointAt(J, 'r', push > 0 || reach >= 1 ? tip : T, dir, V3(0, 0, -1), elbowOut(J, 'r', 0.45, 0.25), 0.1); if (push > 0) m.lever = +off.toFixed(4); m.spoutClear = spoutClear(J.arm.r); }
  tap(bp, on > 0.5 ? 1 : 0, SINK.bottom + 0.001, t);
  m.legs = legs; const look = tt < 0.55 ? SLOT_C.clone() : tip.clone(); aimHead(J, look, 0.75); face(P, { look, lid: 0.36 + 0.1 * seg(tt, 0.9, 1.3), lidLo: 0.14, brow: 0.1, browIn: 0.6, smile: -0.1 });
  fitSun(V3(0.3, 3.0, 1.0), 1.4, V3(0.6, -0.4, 1).normalize()); const CF = frame(ctx, { pos: [0.68, 2.1, 1.8], look: [0.36, 3.0, 1.0], vfov: 54 }); faceMark(m, CF, P); }

/** e204: the wash, then the rack (cut at 2.85 s of 4.2). */
export function e204(ctx, t, d) { const tt = t * 4.2 / d, m = {}; if (tt < 2.85) { cutWash(ctx, tt, t, d, m); m.cut = 'wash'; } else { cutRack(ctx, tt - 2.85, t, d, m); m.cut = 'rack'; } return m; }
