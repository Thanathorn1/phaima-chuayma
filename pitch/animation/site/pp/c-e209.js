// EP2 part C · e209 THE BED (13:30–13:50). Four cuts on one clock (built for 4.2 s; another length scales the whole action):
//   A STRIP (0 … 1.5): at the bed's west side she grips the dirty fitted sheet's hem with both hands and pulls it up and back, so the sheet slides off the
//     mattress towards her (the far flap comes up over the east edge); she gathers it, with the stained pillowcase lying on it, into a bundle between her
//     palms, turns with a step to the laundry bag west of the bed's foot and drops it in.
//   B SPREAD (1.5 … 2.6): the clean sheet, held by its west hem, is flicked out over the mattress: an air pocket lifts it, travels east and goes out of it
//     while she lowers the hem and lets go; the sheet lies loose, its flaps flaring, the corners hanging out as ears.
//   C CORNER (2.6 … 3.6): at the foot's west corner (she stands south of the bag) she holds the loose corner a few cm out and pulls it down round the
//     mattress corner, lets go (it snaps in) and puts that palm on the top, while her other palm holds the
//     top; the fit spreads from the corner and the whole sheet settles (the mesh deforms from loose to fitted), then the palm smooths the top.
//   D DONE (3.6 … 4.2): the clean pillow at the head, the duvet folded at the foot; her palms smooth the folded duvet. From here the 'bed' layer (c-bed.js)
//     keeps the clean bed and the full bag for every later shot.
// Every cloth point is a function of the shot time (c-bed.js shapes); the hands are posed on the cloth points they hold, and the marks report each contact.
import { frame, fitSun, V3 } from '/pp/stage.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { aimHead } from '/pp/rig.js';
import { face, setSweat } from '/pp/cast.js';
import { THREE, seg, lerpV, wpos, r4, palmOn, leanTo, blendArm, poleOf, clamp, segDist, PALM } from '/pp/c-kit.js';
import { BEDF, BAG, bedProps, bedShow, shapeSheet, fitted, heldFn, morphFn, blendFn, ballFn, ballGrip, inBagFn, BAG_C, BAG_R, BAG_LF, poseCase, looseFn, dome, fitField, CORNER, cleanBed, sheetInBag, FOLDED_AT, PC } from '/pp/c-bed.js';

const CUT = { A: 0, B: 1.5, C: 2.6, D: 3.6, end: 4.2 };
const PI2 = Math.PI / 2;

// ---- checks: cloth inside the mattress, cloth against her arms (away from the hands that hold it), the bundle against her body
const MAT = { x: [2.52, 3.5], y: [0.14, 2.1], z: [0.28, 0.5] };
function clothInside(m) { const p = m.geometry.getAttribute('position'); let n = 0; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
  if (x > MAT.x[0] + 0.004 && x < MAT.x[1] - 0.004 && y > MAT.y[0] + 0.004 && y < MAT.y[1] - 0.004 && z > MAT.z[0] + 0.004 && z < MAT.z[1] - 0.004) n++; } return n; }
/** The smallest gap between the cloth and her arms (upper arm r 0.06, forearm r 0.045), leaving out cloth within `free` of a gripping hand. */
function armClear(m, P, grips = [], free = 0.12) { const p = m.geometry.getAttribute('position'), segs = []; for (const k of ['l', 'r']) { const A = P.J.arm[k], s = wpos(A.sh), e = wpos(A.el), w = wpos(A.wr); segs.push([s, e, 0.06], [e, w, 0.045]); }
  let best = Infinity, at = null; const v = V3(), names = ['l.upper', 'l.fore', 'r.upper', 'r.fore']; for (let i = 0; i < p.count; i += 2) { v.set(p.getX(i), p.getY(i), p.getZ(i)); if (grips.some((g) => g.distanceTo(v) < free)) continue;
    segs.forEach(([a, b, r], j) => { const g = segDist(v, a, b) - r; if (g < best) { best = g; at = [names[j], ...v.toArray().map(r4)]; } }); }
  armClear.at = at; return best; }
const RAY = new THREE.Raycaster();
/** Gap from the bundle's surface to her body, measured along the line from the bundle's centre to her chest. */
function bundleGap(P, C, R) { const target = wpos(P.J.chest).add(V3(0, 0, -0.12)), dir = target.clone().sub(C).normalize(); RAY.set(C, dir); RAY.far = 2;
  const meshes = []; P.root.traverse((o) => { if (o.isMesh && o.visible && !o.material?.isShaderMaterial) meshes.push(o); }); const hit = RAY.intersectObjects(meshes, false)[0]; return hit ? hit.distance - R * 1.1 : null; }

/** A hand holding a hem at G: palm on the cloth's upper face (N), fingers along fwd, curled round it. */
const gripAt = (P, k, G, N, fwd, pole, curl = 0.85) => palmOn(P, k, G, N.clone().normalize(), fwd.clone().normalize(), pole, { curl });

// ======================================================================================================================================== A · strip
const SA = { x: 2.08, y: 1.45, bR: 0.0, bL: 0.5 };
/** Her stance through cut A: facing east at the bed, then a step turning her left, to the north, where the bag stands (left foot first). */
const YAW_BAG = 2.9;
function stanceA(T) { const turn = seg(T, 0.95, 1.25), yaw = PI2 + (YAW_BAG - PI2) * turn, fl = seg(T, 0.95, 1.12), fr = seg(T, 1.08, 1.25);
  const lx = V3(2.08, 1.56, 0).lerp(V3(2.0, 1.66, 0), fl).add(V3(0, 0, 0.05 * Math.sin(Math.PI * fl))), rx = V3(2.08, 1.34, 0).lerp(V3(2.22, 1.56, 0), fr).add(V3(0, 0, 0.05 * Math.sin(Math.PI * fr)));
  return { x: SA.x + 0.03 * turn, y: SA.y + 0.14 * turn, yaw, feet: { l: lx, r: rx }, twist: 0.25 * Math.sin(Math.PI * turn) }; }
/** The hands' grip points while pulling: at the side of the mattress (hem under her fingers), then up and back towards her. */
function pullHands(T) { const k = seg(T, 0.1, 0.7), out = [];
  for (const [b, inY] of [[SA.bR, 0.05], [SA.bL, -0.05]]) { const side = fitted(-BEDF.hx - 0.075, b).add(V3(-0.012, 0, 0)), up = V3(2.25, BEDF.cy + b + inY, 0.98); out.push(side.lerp(up, k).add(V3(0, 0, 0.05 * Math.sin(Math.PI * k)))); }
  return { HR: out[0], HL: out[1], bR: SA.bR, bL: SA.bL, k }; }
/** The bundle's centre, size and long axis through the gather, the carry and the drop. */
function bundleA(T, G) { const C1 = V3(2.53, BEDF.cy + (SA.bR + SA.bL) / 2, 0.86), lf1 = V3(0, 1, 0), above = V3(BAG.x + 0.03, BAG.y - 0.05, BAG.h + 0.26), rim = V3(BAG.x, BAG.y, BAG.h + 0.15), carry = seg(T, 0.95, 1.25), lower = seg(T, 1.25, 1.36), drop = seg(T, 1.36, 1.46);
  const mid = G.HR.clone().add(G.HL).multiplyScalar(0.5); let C = C1.clone(); if (T < 0.95) C = mid.lerp(C1, seg(T, 0.68, 0.95));
  if (carry > 0) C = C1.clone().lerp(above, carry).add(V3(0, 0, 0.08 * Math.sin(Math.PI * carry))); if (lower > 0) C = above.clone().lerp(rim, lower);
  // dropped: it falls (accelerating) into the bag and settles to its rest
  if (drop > 0) { const f = clamp((T - 1.36) / 0.1); C = rim.clone().lerp(BAG_C, f * f); }
  const lf = lf1.clone().lerp(BAG_LF, seg(T, 0.95, 1.4)).normalize(), R = 0.16 - 0.01 * seg(T, 1.36, 1.46); return { C, lf, R, carry, lower, drop }; }

function cutA(T, t, d) { const k = 0.02 + 0.31 * seg(T, 0.1, 0.7) + 0.02 * seg(T, 0.7, 1.46), { s, rm } = dayRoom('e209', t, d, { k }), P = s.people.nara, J = P.J, B = bedProps(rm); setSweat(P, 0.55);
  const drop = T >= 1.36; bedShow(rm, B, { dirty: true, pcase: true, bag: true });
  const G = pullHands(Math.min(T, 0.7)), held = heldFn(G), g = seg(T, 0.68, 0.95), bd = bundleA(T, G), ball = ballFn(bd.C, bd.R, bd.lf);
  let shape; if (T < 0.68) shape = held; else if (T < 0.95) shape = morphFn(held, ball, g); else shape = drop ? inBagFn(ball) : ball;
  shapeSheet(B.dirty, shape); poseCase(B.pcase, shape, T >= 0.8 ? bd.C : null);
  const st = stanceA(T), marks = { cut: 'A strip', k: r4(k) };
  // ---- the hands: on the hem (pulling), on the bundle's sides (gather, carry, lower), letting go over the bag
  const lfW = V3(Math.cos(st.yaw), Math.sin(st.yaw), 0), fwW = V3(Math.sin(st.yaw), -Math.cos(st.yaw), 0);
  const pk = G.k, N = V3(-1, 0, 0.15).lerp(V3(-0.35, 0, 0.94), pk), fwd = V3(0.1, 0, -1).lerp(V3(1, 0, -0.35), pk);
  const gripR = () => gripAt(P, 'r', G.HR, N, fwd, poleOf(P, 'r')), gripL = () => gripAt(P, 'l', G.HL, N, fwd, poleOf(P, 'l'));
  const ballR = () => palmOn(P, 'r', ballGrip(bd.C, bd.R, bd.lf, -1), bd.lf.clone().negate(), fwW.clone().add(V3(0, 0, -0.4)).normalize(), poleOf(P, 'r'), { curl: 0.35 });
  const ballL = () => palmOn(P, 'l', ballGrip(bd.C, bd.R, bd.lf, 1), bd.lf.clone(), fwW.clone().add(V3(0, 0, -0.4)).normalize(), poleOf(P, 'l'), { curl: 0.35 });
  const relC = V3(BAG.x, BAG.y, BAG.h + 0.15), rel = seg(T, 1.36, 1.5), relLF = BAG_LF;
  const openR = () => palmOn(P, 'r', relC.clone().addScaledVector(relLF, -(0.2 + 0.07 * rel)).add(V3(0, 0, 0.09 * rel)), relLF.clone().negate(), fwW.clone().add(V3(0, 0, -0.4)).normalize(), poleOf(P, 'r'), { curl: 0.2 }) * 0;
  const openL = () => palmOn(P, 'l', relC.clone().addScaledVector(relLF, 0.2 + 0.07 * rel).add(V3(0, 0, 0.09 * rel)), relLF.clone(), fwW.clone().add(V3(0, 0, -0.4)).normalize(), poleOf(P, 'l'), { curl: 0.2 }) * 0;
  // the lean that lets her reach: the targets she must reach this frame
  const need = T < 0.7 ? [['r', G.HR.clone().add(V3(-0.04, 0, 0.03))], ['l', G.HL.clone().add(V3(-0.04, 0, 0.03))]] : T < 1.36 ? [['r', ballGrip(bd.C, bd.R, bd.lf, -1).addScaledVector(bd.lf, -0.04)], ['l', ballGrip(bd.C, bd.R, bd.lf, 1).addScaledVector(bd.lf, 0.04)]] : [['r', relC.clone().addScaledVector(relLF, -0.24)], ['l', relC.clone().addScaledVector(relLF, 0.24)]];
  const L = leanTo(P, { ...st, lean: 0.05 }, need, { max: 0.95, hip: 0.5, dip: 0.3 }); marks.lean = r4(L.lean); marks.over = r4(L.over);
  let eR, eL;
  if (T < 0.68) { eR = gripR(); eL = gripL(); marks.hem = { R: r4(eR), L: r4(eL) }; }
  else if (T < 0.82) { const w = seg(T, 0.68, 0.82); eR = blendArm(P, 'r', gripR, ballR, w, poleOf(P, 'r'), 0.02); eL = blendArm(P, 'l', gripL, ballL, w, poleOf(P, 'l'), 0.02); }
  else if (T < 1.36) { eR = ballR(); eL = ballL(); marks.bundle = { R: r4(eR), L: r4(eL) }; }
  else { openR(); openL(); }
  void lfW;
  marks.inMattress = clothInside(B.dirty); const grips = T < 0.68 ? [G.HR, G.HL] : T < 1.36 ? [ballGrip(bd.C, bd.R, bd.lf, -1), ballGrip(bd.C, bd.R, bd.lf, 1)] : [];
  marks.clothArm = r4(armClear(B.dirty, P, grips)); if (T >= 0.82 && T < 1.36) { const gp = bundleGap(P, bd.C, bd.R); marks.bundleBody = gp == null ? null : r4(gp); }
  // ---- head and face: the hem, the bundle, the bag
  const look = T < 0.7 ? G.HR.clone().add(G.HL).multiplyScalar(0.5).add(V3(0.25, 0, -0.1)) : T < 1.1 ? bd.C.clone() : V3(BAG.x, BAG.y, BAG.h);
  aimHead(J, look, 0.8); face(P, { look, lid: 0.3, brow: 0.2, browIn: 0.35, smile: -0.08, squint: 0.1 });
  fitSun(V3(2.4, 0.8, 0.6), 1.5);
  // camera: high by the bathroom door (north-east), looking south-west at her face, the sheet coming towards her; she turns towards it to the bag
  const kc = seg(T, 0, 1.5), cam = { pos: lerpV(V3(3.35, 3.05, 1.95), V3(3.32, 3.1, 1.9), kc).toArray(), look: lerpV(V3(2.3, 1.45, 0.8), V3(2.2, 1.6, 0.72), kc).toArray(), vfov: 58 };
  return { cam, marks }; }

// ======================================================================================================================================= B · spread
const SB = { x: 2.06, y: 1.15, bR: -0.32, bL: 0.32 };
function handsB(u) { const up = seg(u, 0, 0.3), down = seg(u, 0.3, 0.72), out = [];
  for (const b of [SB.bR, SB.bL]) { const y = BEDF.cy + b * (1 - 0.08 * up), p0 = V3(2.3, y, 0.95), p1 = V3(2.33, y, 1.22), p2 = V3(2.45, y, 0.62); out.push(p0.lerp(p1, up).lerp(p2, down)); }
  return { HR: out[0], HL: out[1], bR: SB.bR, bL: SB.bL }; }
function cutB(T, t, d) { const u = T - CUT.B, k = 0.35 + 0.3 * seg(u, 0, 0.9), { s, rm } = dayRoom('e209', t, d, { k }), P = s.people.nara, J = P.J, B = bedProps(rm); setSweat(P, 0.55);
  bedShow(rm, B, { dirty: true, pcase: true, bag: true, clean: true }); sheetInBag(B);
  const A = (0.16 + 0.22 * seg(u, 0, 0.3)) * (1 - seg(u, 0.3, 0.9)), lift = dome(A, 2.8 + 0.6 * seg(u, 0, 0.9)), loose = looseFn(lift, 1);
  const G = handsB(Math.min(u, 0.72)), rel = seg(u, 0.72, 0.86); let shape = heldFn(G, loose); if (rel > 0) shape = blendFn(shape, loose, rel);
  shapeSheet(B.clean, shape);
  const st = { x: SB.x, y: SB.y, yaw: PI2, feet: { l: V3(2.04, 1.28, 0), r: V3(2.02, 1.0, 0) } }, marks = { cut: 'B spread', k: r4(k), air: r4(A) };
  const N = V3(-0.35, 0, 0.94), fwd = V3(1, 0, -0.35);
  const need = u < 0.72 ? [['r', G.HR.clone().add(V3(-0.05, 0, 0.03))], ['l', G.HL.clone().add(V3(-0.05, 0, 0.03))]] : [];
  const L = leanTo(P, { ...st, lean: 0.04 }, need, { max: 0.8, hip: 0.5, dip: 0.2 }); marks.lean = r4(L.lean); marks.over = r4(L.over);
  const gR = () => gripAt(P, 'r', G.HR, N, fwd, poleOf(P, 'r')), gL = () => gripAt(P, 'l', G.HL, N, fwd, poleOf(P, 'l'));
  // after letting go the hands open and come back towards her, low in front of her hips
  const restR = () => palmOn(P, 'r', V3(2.3, SB.y - 0.2, 0.86), V3(0.2, 0, 1), V3(1, 0, -0.6), poleOf(P, 'r'), { curl: 0.3 }) * 0, restL = () => palmOn(P, 'l', V3(2.3, SB.y + 0.2, 0.86), V3(0.2, 0, 1), V3(1, 0, -0.6), poleOf(P, 'l'), { curl: 0.3 }) * 0;
  if (u < 0.72) { marks.hem = { R: r4(gR()), L: r4(gL()) }; } else { const w = seg(u, 0.74, 1.05); blendArm(P, 'r', gR, restR, w, poleOf(P, 'r'), 0.03); blendArm(P, 'l', gL, restL, w, poleOf(P, 'l'), 0.03); }
  marks.inMattress = clothInside(B.clean); marks.clothArm = r4(armClear(B.clean, P, u < 0.8 ? [G.HR, G.HL] : []));
  const look = V3(2.95 + 0.3 * seg(u, 0, 0.9), SB.y, 0.6 + A); aimHead(J, look, 0.8); face(P, { look, lid: 0.25, brow: 0.25, browIn: 0.15, smile: 0.05 });
  fitSun(V3(2.7, 1.2, 0.7), 1.6);
  // camera: high over the bed's head (south-east), looking north-west: the billow in front, her face beyond it, the full bag at the left
  const cam = { pos: lerpV(V3(3.42, 0.2, 2.25), V3(3.4, 0.26, 2.2), seg(u, 0, 1.1)).toArray(), look: [2.35, 1.3, 0.8], vfov: 60 };
  return { cam, marks }; }

// ======================================================================================================================================= C · corner
// she stands west of the bed's foot, south of the laundry bag, facing north-east at the west foot corner (the bag is off her left side)
const SC = { x: 2.22, y: 1.72, yaw: 2.32 };
function cutC(T, t, d) { const u = T - CUT.C, p = seg(u, 0.12, 0.6), g = seg(u, 0.35, 0.95), k = 0.65 + 0.25 * (0.6 * p + 0.4 * g), { s, rm } = dayRoom('e209', t, d, { k }), P = s.people.nara, J = P.J, B = bedProps(rm); setSweat(P, 0.55);
  bedShow(rm, B, { dirty: true, pcase: true, bag: true, clean: true }); sheetInBag(B);
  // her left hand holds the corner a few cm out from the mattress corner while it pulls it down (so the cloth, the hand and her forearm stay off the mattress),
  // then lets go (0.6 … 0.75): the corner snaps in round the mattress and the hand comes up onto the top by the corner
  const pullOut = 0.06 * seg(u, 0, 0.12) * (1 - seg(u, 0.6, 0.75)), fit = blendFn(looseFn(null, 1 - g), fitted, fitField(p, g)), OUT = V3(-Math.SQRT1_2, Math.SQRT1_2, 0);
  const shape = (a, b, o) => { fit(a, b, o); const w = Math.max(0, 1 - Math.hypot(a - CORNER.a, b - CORNER.b) / 0.3); return w > 0 ? o.addScaledVector(OUT, pullOut * w * w) : o; }; shapeSheet(B.clean, shape);
  const tip = shape(CORNER.a, CORNER.b, V3()), out = V3(-1, 1, -0.25).normalize(), rel = seg(u, 0.62, 0.85);
  const Q2 = V3(2.6, 1.98, 0); Q2.z = shape(Q2.x - BEDF.cx, Q2.y - BEDF.cy, V3()).z;
  // the right palm presses the top a little south of the corner, then smooths it south along the west half
  const sl = seg(u, 0.6, 1.0), Q = V3(2.66, 1.9 - 0.2 * sl, 0); Q.z = shape(Q.x - BEDF.cx, Q.y - BEDF.cy, V3()).z;
  const fw = V3(Math.sin(SC.yaw), -Math.cos(SC.yaw), 0), st = { x: SC.x, y: SC.y, yaw: SC.yaw, feet: { l: V3(2.17, 1.83, 0), r: V3(2.28, 1.6, 0) } }, marks = { cut: 'C corner', k: r4(k), pull: r4(p), settle: r4(g) };
  const need = [['l', rel < 0.5 ? tip.clone().addScaledVector(out, 0.05).add(V3(0, 0, 0.05)) : Q2.clone().add(V3(-0.04, -0.03, 0.03))], ['r', Q.clone().add(V3(-0.04, 0.03, 0.03))]];
  const L = leanTo(P, { ...st, lean: 0.12 }, need, { max: 0.65, hip: 0.45, dip: 0.42 }); /* knees bent deep so her back (and face) stays up */ marks.lean = r4(L.lean); marks.over = r4(L.over);
  const poleL = poleOf(P, 'l', 0.4, 0.1, 0.2), gripL = () => palmOn(P, 'l', tip, out, V3(0.15, -0.15, -1).normalize(), poleL, { curl: 0.75 }), topL = () => palmOn(P, 'l', Q2, V3(0, 0, 1), V3(0.6, 0.4, 0).normalize(), poleL, { curl: 0.05 });
  const eL = rel <= 0 ? gripL() : rel >= 1 ? topL() : blendArm(P, 'l', gripL, topL, rel, poleL, 0.05);
  const eR = palmOn(P, 'r', Q, V3(0, 0, 1), V3(1, -0.15, 0).normalize(), poleOf(P, 'r', 0.3, 0.35, -0.2), { curl: 0.05 }); void fw; // elbow back and up, off the mattress
  if (rel <= 0) marks.cornerL = r4(eL); else if (rel >= 1) marks.topL = r4(eL); marks.topR = r4(eR); marks.tipZ = r4(tip.z); marks.cornerOut = r4(pullOut);
  marks.inMattress = clothInside(B.clean); marks.clothArm = r4(armClear(B.clean, P, rel <= 0 ? [tip, Q] : rel >= 1 ? [Q2, Q] : [Q], 0.1)); marks.clothArmAt = armClear.at;
  const look = tip.clone().lerp(Q, 0.35); aimHead(J, look, 0.85); face(P, { look, lid: 0.3, brow: 0.15, browIn: 0.3, smile: 0.0, squint: 0.1 });
  fitSun(V3(2.5, 2.0, 0.5), 1.3);
  // camera: low in the room north of the bed's foot (west of the laundry basket), facing her: the corner going down round the mattress below, her face
  // bent over it seen from in front and a little below (a camera above only sees the top of her head while she bends this far); the face clears the HUD panel
  const cam = { pos: lerpV(V3(2.62, 3.1, 0.95), V3(2.6, 3.07, 0.94), seg(u, 0, 1)).toArray(), look: [2.4, 2.05, 0.55 + 0.14 * seg(u, 0.58, 0.85)], vfov: 70 }; // tilts up with her as she straightens after letting go
  return { cam, marks }; }

// ========================================================================================================================================= D · done
function cutD(T, t, d) { const u = T - CUT.D, k = Math.min(0.999, 0.9 + 0.099 * seg(u, 0, 0.6)), { s, rm } = dayRoom('e209', t, d, { k }), P = s.people.nara, J = P.J, B = bedProps(rm); setSweat(P, 0.55);
  bedShow(rm, B, { dirty: true, pcase: true, bag: true, clean: true, pillow: true, folded: true }); sheetInBag(B); cleanBed(B);
  // her palms on the folded duvet's top, smoothing it east
  const sw = seg(u, 0.05, 0.55), topZ = (x) => FOLDED_AT.z + 0.075 + 0.008 * Math.sin((x - FOLDED_AT.x) * 14 + 1), X = 2.66 + 0.12 * sw, PR = V3(X, 1.7, topZ(X)), PL = V3(X + 0.03, 1.94, topZ(X + 0.03));
  const st = { x: 2.17, y: 1.62, yaw: PI2 + 0.25, feet: { l: V3(2.2, 1.74, 0), r: V3(2.14, 1.5, 0) } }, marks = { cut: 'D done', k: r4(k) };
  const L = leanTo(P, { ...st, lean: 0.1 }, [['r', PR.clone().add(V3(-0.05, 0, 0.03))], ['l', PL.clone().add(V3(-0.05, 0, 0.03))]], { max: 0.9, hip: 0.5, dip: 0.2 }); marks.lean = r4(L.lean); marks.over = r4(L.over);
  const eR = palmOn(P, 'r', PR, V3(0, 0, 1), V3(1, -0.1, 0).normalize(), poleOf(P, 'r'), { curl: 0.05 }), eL = palmOn(P, 'l', PL, V3(0, 0, 1), V3(1, 0.1, 0).normalize(), poleOf(P, 'l'), { curl: 0.05 });
  marks.duvet = { R: r4(eR), L: r4(eL) };
  const look = V3(3.0, 1.95, 0.72); aimHead(J, look, 0.75); face(P, { look, lid: 0.22, brow: 0.1, smile: 0.3 }); // the duvet under her palms (towards the camera)
  fitSun(V3(2.7, 1.2, 0.5), 1.8);
  // camera: high past the bed's foot (north-east, by the bathroom door), looking down the whole clean bed: the folded duvet near, the clean pillow at the far
  // end, her face over the duvet below the owner's HUD panel
  const cam = { pos: lerpV(V3(3.3, 3.0, 2.05), V3(3.28, 2.97, 2.02), seg(u, 0, 0.6)).toArray(), look: [2.7, 1.3, 0.55], vfov: 62 };
  return { cam, marks }; }

export function e209(ctx, t, d) { const T = (t * CUT.end) / Math.max(1, d);
  const r = T < CUT.B ? cutA(T, t, d) : T < CUT.C ? cutB(T, t, d) : T < CUT.D ? cutC(T, t, d) : cutD(T, t, d);
  frame(ctx, r.cam);
  // where her face and hands land on screen (px of the 1080 × 1920 frame), to keep them out of the HUD boxes (panel x ≥ 548, y ≤ 530; card y 1408–1558)
  const P = getStage().people.nara, C = camera(r.cam).three; C.updateMatrixWorld(true); const px = (v) => { const q = v.clone().project(C); return [Math.round((q.x + 1) * 540), Math.round((1 - q.y) * 960)]; };
  r.marks.px = { face: px(wpos(P.J.head).add(V3(0, 0, 0.02))), handR: px(wpos(P.J.arm.r.wr)), handL: px(wpos(P.J.arm.l.wr)) };
  r.marks.world = { head: wpos(P.J.head).toArray().map(r4), wrR: wpos(P.J.arm.r.wr).toArray().map(r4), wrL: wpos(P.J.arm.l.wr).toArray().map(r4) }; return r.marks; }
import { getStage } from '/pp/stage.js';
import { camera } from '/pp/gl.js';
void PALM; void PC;
