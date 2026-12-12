// NARA REUNION EP2 part B · e205 LAUNDRY (10:45–11:05). Three cuts on one clock (written for 3.6 s; times scale with the shot's length):
//   1 HEAP: kneeling at the heap on the floor, her two hands close in from either side and gather it (a piece moves only when a hand, or her forearm line
//     between them, has reached it), then she lifts the armful to her chest.
//   2 BED (a time cut: the armful AND the two other garments from the bed are in the basket now, on top of what was there): bent over the bed's foot, she
//     pinches the last garment, the tee, lifts it — it hangs from her fingers — swings it over the basket and lets go; it falls, lands bottom first and
//     folds down onto the pile, a crumpled heap of cloth.
//   3 OUT: the full basket (everything above in it, carried with it) held by both handles in front of her belly, she walks it towards the entry door.
// The laundry layer (registered here) keeps the result: from e206 on the heap and the bed's clothes are gone and the basket stands empty at its place.
import { THREE } from '/pp/gl.js';
import { getStage, frame, fitSun, V3 } from '/pp/stage.js';
import { R } from '/pp/room.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, solveArm, softHand, clamp } from '/pp/rig.js';
import { curlFinger, curlThumb } from '/pp/beam.js';
import { walk, pathOf } from '/pp/gait.js';
import { addLayer } from '/pp/state.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { link, sm, kneelPose, makeCloth, poseCloth } from '/pp/b-props.js';
import { palmPoint, elbowOut, faceMark } from '/pp/b-hands.js';

const seg = (t, a, b) => sm(a, b, t), lerpV = (a, b, k) => a.clone().lerp(b, k);

// ---- the room's laundry pieces, sorted once by where room.js put them: the basket's overflow, the floor heap, the clothes lying on the bed
let SORT = null;
function sorted(rm) { if (SORT) return SORT; const over = [], heap = [], bed = []; rm.layers.laundry.children.forEach((o) => { if (!o.isMesh) return; const p = o.position;
    if (o.geometry.type !== 'SphereGeometry') bed.push(o); else if (Math.hypot(p.x - R.basket.x, p.y - R.basket.y) < 0.3) over.push(o); else heap.push(o); });
  // the tee on the bed (#e2d6bf, the patch nearest the basket): its grid, for the cloth that replaces it when she lifts it
  const tee = bed.reduce((a, b) => (gridMid(b).distanceTo(V3(R.basket.x, R.basket.y, 0.5)) < gridMid(a).distanceTo(V3(R.basket.x, R.basket.y, 0.5)) ? b : a));
  for (const o of [...over, ...heap]) soften(o);
  return (SORT = { over, heap, bed, tee, others: bed.filter((o) => o !== tee), homes: new Map([...over, ...heap].map((o) => [o, o.position.clone()])), scales: new Map([...over, ...heap].map((o) => [o, o.scale.clone()])) }); }
/** Dent a room cloth lump (a scaled sphere) with fixed folds and a flattened underside, once: a lump of fabric, not a smooth pebble. */
function soften(o) { const g = o.geometry.clone(), p = g.getAttribute('position'), a = o.position.x * 7.3, b = o.position.y * 5.1; let lo = Infinity; for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getZ(i));
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, y) || 1, ang = Math.atan2(y, x), f = 1 + 0.1 * Math.sin(ang * 5 + a) + 0.06 * Math.sin(ang * 11 - b) + 0.05 * Math.sin(r * 60 + a);
    p.setXYZ(i, x * f, y * f, z < 0 ? z * 0.45 : z * (1 + 0.35 * Math.sin(ang * 3 + b) * Math.sin(r * 40))); void lo; }
  g.computeVertexNormals(); o.geometry = g; }
const gridMid = (m) => { const p = m.geometry.getAttribute('position'), i = (p.count - 1) / 2; return V3(p.getX(i), p.getY(i), p.getZ(i)); };
/** A point of a room cloth patch's own grid (23 × 23, row-major) at u, v ∈ 0 … 1: the cloth's flat shape on the bed, exactly where room.js drew it. */
function patchAt(m, u, v) { const p = m.geometry.getAttribute('position'), n = Math.round(Math.sqrt(p.count)) - 1, x = clamp(u) * n, y = clamp(v) * n, i = Math.min(n - 1, Math.floor(x)), j = Math.min(n - 1, Math.floor(y)), fx = x - i, fy = y - j;
  const P = (a, b) => V3(p.getX(b * (n + 1) + a), p.getY(b * (n + 1) + a), p.getZ(b * (n + 1) + a)); return P(i, j).multiplyScalar((1 - fx) * (1 - fy)).add(P(i + 1, j).multiplyScalar(fx * (1 - fy))).add(P(i, j + 1).multiplyScalar((1 - fx) * fy)).add(P(i + 1, j + 1).multiplyScalar(fx * fy)); }

addLayer('laundry', (rm, k, { id }) => { const bp = getStage().sets.bprops; link(rm, bp); const S = sorted(rm); for (const [o, p] of S.homes) { o.position.copy(p); o.scale.copy(S.scales.get(o)); o.visible = true; } for (const o of S.bed) o.visible = true; if (TEE) TEE.m.visible = false; for (const c of bp.cloths) c.m.visible = false;
  if (k >= 1) { rm.layers.laundry.visible = false; bp.inBasket.visible = false; return; } void id; });

// ---- the lifted tee: a soft cloth the size of the bed's tee (0.3 × 0.28), built once
let TEE = null;
function tee(bp) { if (!TEE) { TEE = makeCloth(0.3, 0.28, '#e2d6bf', 9); bp.g.add(TEE.m); } return TEE; }

// ---- what is in the basket after the heap and the bed's garments went in: every piece placed in the basket's own frame (local x, y; z up from its floor),
// so the same load rides with the basket when she carries it. Toward the middle so nothing pokes through the wall (inner radius ~0.21 at the rim).
const PILE_Z = 0.56, TEE_C = V3(0.0, 0.01, 0); // the top of the pile the tee lands on (basket local)
/** A garment lying crumpled in the basket: its own cloth grid squeezed into a low lumpy mound (fixed folds), centre c (basket local), turned by rot. */
function moundAt(c, w, h, u, v, rot, seed, z0) { const du = (u - 0.5) * w, dv = (v - 0.5) * h, r = Math.hypot(du / w, dv / h) * 2, a = Math.atan2(dv, du) + rot;
  const rr = Math.hypot(du, dv) * (0.42 + 0.12 * Math.sin(u * 9 + v * 5 + seed)), fold = 0.018 * Math.sin(u * 13 + seed) * Math.cos(v * 11 - seed);
  return V3(c.x + Math.cos(a) * rr + fold, c.y + Math.sin(a) * rr * 0.85 - fold, z0 + 0.055 * (1 - Math.min(1, r) ** 2) + 0.016 * Math.sin(u * 17 + v * 9 + seed) + 0.01 * Math.cos(u * 7 - v * 15)); }
/** Pose a makeCloth garment as a mound in the basket (toW: basket local → world). */
function moundCloth(C, c, rot, z0, toW, flip = false) { const p = C.geo.getAttribute('position'), n = C.n; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = toW(moundAt(c, C.w, C.h, i / n, flip ? 1 - j / n : j / n, rot, C.seed, z0)); p.setXYZ(j * (n + 1) + i, q.x, q.y, q.z); }
  p.needsUpdate = true; C.geo.computeVertexNormals(); C.m.visible = true; }
/** The basket's load: the room's overflow pressed in, the gathered heap on it, the bed's two garments (as cloths of their colours) on top. */
function basketLoad(bp, S, toW) { for (const o of S.over) { const h = S.homes.get(o).clone().sub(V3(R.basket.x, R.basket.y, 0)); h.x *= 0.6; h.y *= 0.6; h.z = Math.max(h.z - 0.03, 0.42); o.position.copy(toW(h)); o.visible = true; }
  S.heap.forEach((o, i) => { const a = i * 2.39 + 0.4, r = i < 6 ? 0.11 : 0.04, h = V3(Math.cos(a) * r, Math.sin(a) * r * 0.9, i < 6 ? 0.49 : 0.53); o.position.copy(toW(h)); o.scale.copy(S.scales.get(o)).multiplyScalar(0.62); o.visible = true; });
  for (const o of S.others) o.visible = false; const [navy, blue] = bp.cloths; moundCloth(navy, V3(-0.04, 0.03, 0), 0.6, 0.53, toW); moundCloth(blue, V3(0.05, -0.04, 0), 2.1, 0.545, toW); }
/** The tee from the moment she lets go: the shape it hangs in falls (it drops freely); every point that reaches the pile's top lands there and folds onto
 * its place in the crumpled mound (its lowest part first, the gripped edge last). hang: the hanging positions (world) at release; fall: m dropped so far. */
function settleTee(T, hang, fall, u, toW) { const p = T.geo.getAttribute('position'), n = T.n, top = toW(V3(0, 0, PILE_Z)).z, slump = sm(0, 0.12, u), side = V3(-0.6, -0.8, 0); let landed = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = j * (n + 1) + i, h = hang[k].clone(), d = Math.hypot((i / n - GU) * T.w, (j / n - GV) * T.h), near = Math.max(0, 1 - d / 0.3);
    // no hand holds it any more: the part that hung from the pinch drops faster than the rest and folds over to one side (no upright point)
    h.z -= fall + 0.22 * slump * near * near; h.addScaledVector(side, 0.12 * slump * near); const pen = clamp((top + 0.02 - h.z) / 0.1), m = toW(moundAt(TEE_C, T.w, T.h, i / n, 1 - j / n, 1.2, T.seed, PILE_Z));
    const q = pen > 0 ? h.lerp(m, sm(0, 1, pen)) : h; if (pen >= 1) landed++; p.setXYZ(k, q.x, q.y, q.z); }
  p.needsUpdate = true; T.geo.computeVertexNormals(); T.m.visible = true; return landed / ((n + 1) * (n + 1)); }

// ---- cut 1: the heap. She kneels south of it facing north; her hands come in from the sides (her left = west … right = east) and close to a bundle.
const HEAP = V3(R.heap.x, R.heap.y, 0), KNEEL = { x: R.heap.x, y: R.heap.y - 0.42, yaw: Math.PI };
const W0 = 0.42, W1 = 0.16, GATHER = [0.12, 0.62], LIFT = [0.66, 1.15];
/** Half the gap between her hands (m) and the bundle's lift (0 … 1) at cut time tt. */
const gap = (tt) => W0 + (W1 - W0) * seg(tt, GATHER[0], GATHER[1]), lift = (tt) => seg(tt, LIFT[0], LIFT[1]);
/** Where a heap piece is: its across-coordinate (along her left) kept between the hands (minus its own half width), its along-coordinate inside the V her
 * forearms make (0.8 of the gap); once gathered, the whole bundle rises with the hands' midpoint. */
function heapPiece(home, w, up, mid0, mid) { const lf = V3(-1, 0, 0), fw = V3(0, 1, 0), d = home.clone().sub(HEAP), u = d.dot(lf), v = d.dot(fw), half = 0.07, lim = Math.max(0, w - half), vl = Math.max(0, 0.85 * w - 0.04);
  const p = HEAP.clone().addScaledVector(lf, clamp(u, -lim, lim)).addScaledVector(fw, clamp(v, -vl, vl)); p.z = home.z + 0.06 * clamp((W0 - w) / (W0 - W1)) * (1 - Math.abs(u) / 0.4); if (up > 0) p.add(mid.clone().sub(mid0)); return p; }
function cutHeap(ctx, tt, t, d, m) { const g = seg(tt, GATHER[0], GATHER[1]), { s, rm } = dayRoom('e205', t, d, { k: 0.05 + 0.3 * g + 0.15 * lift(tt) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, S = sorted(rm); setSweat(P, 0.45);
  const up = lift(tt), w = gap(tt), lean = 0.95 - 0.45 * up, legs = kneelPose(P, { x: KNEEL.x, y: KNEEL.y, yaw: KNEEL.yaw, hipZ: 0.42 + 0.06 * up, lean, twist: 0 });
  // the hands: palms facing each other on the heap's sides, low (their little-finger edge on the floor); lifted together with the bundle
  const lf = V3(-1, 0, 0), fw = V3(0, 1, 0), base = HEAP.clone().add(V3(0, -0.04, 0.085)), mid0 = base.clone(), chest = V3(KNEEL.x, KNEEL.y + 0.3, 0.62), mid = lerpV(mid0, chest, up);
  for (const k of ['l', 'r']) { const sg = k === 'l' ? 1 : -1, H = mid.clone().addScaledVector(lf, sg * (w + 0.02)), A = J.arm[k], inward = lf.clone().multiplyScalar(-sg), fing = fw.clone().multiplyScalar(0.75).add(V3(0, 0, -0.55 + 0.4 * up)).normalize();
    let Wp = H.clone().addScaledVector(fing, -0.05).addScaledVector(inward, -0.013); for (let i = 0; i < 4; i++) { solveArm(J, k, Wp, elbowOut(J, k, 0.35, 0.2), fing, inward); Wp.sub(palmPoint(A).sub(H)); }
    solveArm(J, k, Wp, elbowOut(J, k, 0.35, 0.2), fing, inward); softHand(A.hand, 0.35 + 0.25 * up, 0.3, 0.4); m['hand' + k] = +palmPoint(A).distanceTo(H).toFixed(4); m['floor' + k] = up > 0 ? null : +(palmPoint(A).z - 0.0).toFixed(3); }
  S.heap.forEach((o) => { o.position.copy(heapPiece(S.homes.get(o), w, up, mid0, mid)); });
  m.gap = +w.toFixed(3); m.legs = legs; const look = lerpV(HEAP.clone().add(V3(0, 0, 0.1)), V3(2.1, 4.15, 1.2), seg(tt, 0.95, 1.2) * 0.6); aimHead(J, look, 0.7); face(P, { look, lid: 0.4, lidLo: 0.14, brow: 0.12, browIn: 0.75, smile: -0.25 });
  fitSun(V3(1.75, 3.0, 0.4), 1.4); const C = frame(ctx, { pos: [2.1, 4.15, 1.25 + 0.2 * up], look: [1.75, 3.05 - 0.15 * up, 0.22 + 0.55 * up], vfov: 64 }); faceMark(m, C, P); }

// ---- cut 2: the tee from the bed into the basket. She stands north-west of the bed's foot facing the tee (south-east); the basket is at her front-left.
// the camera: high over the bed's foot, south-east of her, her face on the left clear of the HUD panel
const CAMB = V3(3.45, 1.2, 2.2), STAND = { x: 2.35, y: 2.45, yaw: 0.72 }, GU = 0.5, GV = 1, REACH = [0.0, 0.32], TAKE = 0.36, SWING = [0.4, 0.82], DROP = 0.86, OVER = V3(2.84, 2.48, 0.88), BTOP = V3(R.basket.x, R.basket.y, 0.47);
function cutBed(ctx, tt, t, d, m) { const { s, rm } = dayRoom('e205', t, d, { k: 0.6 + 0.3 * seg(tt, TAKE, DROP + 0.2) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, S = sorted(rm); setSweat(P, 0.48);
  // the time cut: the armful from the floor and the bed's other two garments are in the basket now (basketLoad); only the tee is left on the bed
  const bk = bp.basket; bk.updateMatrixWorld(true); const toW = (h) => bk.localToWorld(h.clone()); basketLoad(bp, S, toW);
  S.tee.visible = tt < TAKE; const T = tee(bp), flat = (u, v) => patchAt(S.tee, u, v), g0 = flat(GU, GV);
  // the body: bent over the bed for the reach, coming up and turning left (towards the basket) for the swing
  const bend = seg(tt, 0.0, 0.25) * (1 - seg(tt, TAKE + 0.02, SWING[1])), turn = seg(tt, SWING[0], SWING[1]);
  const legs = standPose(P, { x: STAND.x, y: STAND.y, yaw: STAND.yaw + 0.5 * turn, lean: 0.3 + 0.55 * bend, side: 0.0, twist: 0.35 * turn, height: J.standZ - 0.05 - 0.07 * bend });
  // the left hand: to the tee's near edge, pinches it, lifts it to over the basket, lets go
  const A = J.arm.l, s2 = A.s; let G; if (tt < TAKE) { const k = seg(tt, REACH[0], REACH[1]); G = lerpV(V3(2.75, 2.25, 0.95), g0.clone().add(V3(0, 0, 0.012)), k); } else if (tt < DROP) { const k = seg(tt, TAKE, SWING[1]); G = lerpV(g0.clone().add(V3(0, 0, 0.012)), OVER, k); G.z += 0.12 * Math.sin(Math.PI * k); } else { const k = seg(tt, DROP, DROP + 0.3); G = lerpV(OVER, OVER.clone().add(V3(-0.1, 0.05, 0.12)), k); }
  const dn = V3(0, 0, -1), fing = V3(0.15, -1, -0.9).normalize(); let Wp = G.clone().addScaledVector(dn, -0.013).addScaledVector(fing, -0.05);
  for (let i = 0; i < 4; i++) { solveArm(J, 'l', Wp, elbowOut(J, 'l', 0.35, 0.25), fing, dn); Wp.sub(palmPoint(A).sub(G)); } solveArm(J, 'l', Wp, elbowOut(J, 'l', 0.35, 0.25), fing, dn);
  const pinch = tt >= TAKE - 0.04 && tt < DROP ? 1 : 0; A.hand.fingers.forEach((f, i) => curlFinger(f, 0.25 + 0.7 * pinch + i * 0.05, 0, s2)); curlThumb(A.hand.thumb, 0.3 + 0.55 * pinch, 0.9, s2); m.hand = +palmPoint(A).distanceTo(G).toFixed(4);
  // the right hand rests on her right thigh, then hangs
  { const R2 = J.arm.r, sh = R2.sh.getWorldPosition(V3()); solveArm(J, 'r', sh.clone().add(V3(-0.08, -0.12, -0.5)), sh.clone().add(V3(-0.35, 0.1, -0.2)), V3(0, -0.3, -1).normalize(), V3(1, 0, 0)); softHand(R2.hand, 0.4, 0.3); }
  // the tee: flat on the bed until her fingers have it; then hanging from the pinch; after she lets go it falls into the basket and crumples there
  if (tt >= TAKE && tt < DROP) { const grip = palmPoint(A).add(V3(0, 0, -0.03)); poseCloth(T, { flat, grip, gu: GU, gv: GV, lift: seg(tt, TAKE, TAKE + 0.18), t: tt, across: V3(0.91, 0.41, 0) }); /* it hangs open across the camera's view */ m.teeGrip = +grip.distanceTo(palmPoint(A)).toFixed(4); }
  else if (tt >= DROP) { // the hanging shape at the moment she let go (her fingers were at OVER), then the fall and the landing
    poseCloth(T, { flat, grip: OVER.clone().add(V3(0, 0, -0.03)), gu: GU, gv: GV, lift: 1, t: DROP, across: V3(0.91, 0.41, 0) }); const pa = T.geo.getAttribute('position'), hang = []; for (let i = 0; i < pa.count; i++) hang.push(V3(pa.getX(i), pa.getY(i), pa.getZ(i)));
    const u = tt - DROP; m.teeLanded = +settleTee(T, hang, 4.9 * u * u, u, toW).toFixed(2); }
  m.legs = legs; const look = tt < TAKE + 0.1 ? g0 : tt < DROP + 0.1 ? OVER : CAMB; aimHead(J, look, 0.7); face(P, { look, lid: 0.4, lidLo: 0.14, brow: 0.1, browIn: 0.7, smile: -0.2 });
  fitSun(V3(2.8, 2.2, 0.5), 1.3); const C = frame(ctx, { pos: CAMB.toArray(), look: [2.9, 2.4, 0.6], vfov: 64 }); faceMark(m, C, P); }

// ---- cut 3: carrying the full basket towards the entry door. The basket hangs from her hands at its two handles, in front of her belly.
const OUTP = pathOf([[2.6, 2.75, 0], [2.0, 3.25, 0], [1.3, 3.75, 0], [0.95, 3.92, 0]]);
function cutOut(ctx, tt, t, d, m) { const { s, rm } = dayRoom('e205', t, d, { k: 0.92 + 0.07 * seg(tt, 0, 1) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, S = sorted(rm); setSweat(P, 0.5);
  const sW = Math.max(0, 0.65 * (tt - 0.05)), gt = walk(P, OUTP, sW, { stride: 0.5, arms: false, lean: 0.3 }), fw = gt.dir, lf = V3(-fw.y, fw.x, 0);
  // the basket: its handles (local ±x, z 0.39) along her left–right, 0.36 m in front of her, its bottom 0.16 m off the floor, swaying a little with her step
  const b = bp.basket, sway = Math.sin(Math.PI * sW / 0.5), c = P.root.position.clone().addScaledVector(fw, 0.42).setZ(0.33 + 0.012 * Math.abs(sway));
  b.position.copy(c); b.rotation.set(0, 0.03 * sway, Math.atan2(lf.y, lf.x)); b.updateMatrixWorld(true);
  // the whole load rides in it (the same places in the basket's frame as in the bed cut), the tee crumpled on top where it landed
  const toW = (h) => b.localToWorld(h.clone()); basketLoad(bp, S, toW); S.tee.visible = false; moundCloth(tee(bp), TEE_C, 1.2, PILE_Z, toW, true);
  for (const k of ['l', 'r']) { const sg = k === 'l' ? 1 : -1, H = b.localToWorld(V3(sg * 0.232, 0, 0.39 + 0.045 + 0.01)), A = J.arm[k], out = lf.clone().multiplyScalar(sg), fing = out.clone().multiplyScalar(0.6).add(V3(0, 0, -0.8)).normalize(), dn = V3(0, 0, -1);
    let Wp = H.clone().addScaledVector(dn, -0.013).addScaledVector(fing, -0.05); for (let i = 0; i < 4; i++) { solveArm(J, k, Wp, elbowOut(J, k, 0.3, 0.3), fing, dn); Wp.sub(palmPoint(A).sub(H)); } solveArm(J, k, Wp, elbowOut(J, k, 0.3, 0.3), fing, dn);
    A.hand.fingers.forEach((f, i) => curlFinger(f, 1.0 + i * 0.04, 0, A.s)); curlThumb(A.hand.thumb, 0.7, 0.5, A.s); m['handle' + k] = +palmPoint(A).distanceTo(H).toFixed(4); }
  m.walk = gt.errs; const cam = V3(0.22, 4.12, 1.78), look = lerpV(gt.pos.clone().add(V3(0, 0, 1.5)), cam, 0.0); aimHead(J, gt.pos.clone().addScaledVector(fw, 2).setZ(1.3), 0.5); face(P, { look: cam, lid: 0.45, lidLo: 0.14, brow: 0.14, browIn: 0.8, smile: -0.25 }); void look;
  fitSun(V3(1.8, 3.3, 0.6), 1.8); const C = frame(ctx, { pos: cam.toArray(), look: [2.0, 3.0, 0.72], vfov: 56 }); faceMark(m, C, P); }

/** e205: heap, bed, out (cuts at 1.3 and 2.5 s of 3.6). */
export function e205(ctx, t, d) { const tt = t * 3.6 / d, m = {}; if (tt < 1.3) { cutHeap(ctx, tt, t, d, m); m.cut = 'heap'; } else if (tt < 2.5) { cutBed(ctx, tt - 1.3, t, d, m); m.cut = 'bed'; } else { cutOut(ctx, tt - 2.5, t, d, m); m.cut = 'out'; } return m; }
void THREE;
