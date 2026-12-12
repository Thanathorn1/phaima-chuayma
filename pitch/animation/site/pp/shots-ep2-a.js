// NARA REUNION EP2, part A: the bathroom. e211 the toilet (15:00–15:15), e212 basin + floor (15:35–15:55), e215 the shower behind the closed door (19:00–19:15).
// Every pose, tool and bit of dirt is a function of the shot's own time: the tool's path (a-bath.js) both poses the tool and erases the dirt it touched.
import { dayRoom } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { face, setSweat } from '/pp/cast.js';
import { V3, clamp, aimHead, solveArm, softHand, flatHand, standPose } from '/pp/rig.js';
import { pointAt } from '/pp/beam.js';
import { pathOf, walk, along } from '/pp/gait.js';
import { bath, BATH, bowlIn, bowlN, brushUV, toiletLook, setLid, lidEdge, basinZ, basinN, spongeXY, basinLook, floorBrushAt, floorLook, POUR_AT, bathDoor, doorPoint, doorSeg } from '/pp/a-bath.js';
import { sm, lerp, axesOf, yawTo, wp, orth, kneelPose, gripAt, palmAt, mixGrip, segDist, lowest, extent, zTo, reachLean, extentBody, isArm } from '/pp/a-pose.js';
import { e212 } from '/pp/a-e212.js';
import { e215 } from '/pp/a-e215.js';

const T = BATH.toilet, f4 = (x) => +(+x).toFixed(4);

// ---- e211: the toilet ---------------------------------------------------------------------------------------------------------------------------------
// 0.05–2.45 s she scrubs the bowl (one lap, 12 strokes; the stains go where the brush head passes). 2.45–2.95 she sits up a little and the brush comes up out
// of the bowl, out over its front rim and down to hang from her right hand at her right side, its head just above the floor in front of her right knee
// (the hand stays at chest height or lower, out to her right: never up at her face; the brush goes back in its holder after the shot). Her left hand:
// braced on the rim while she scrubs, 2.5–2.75 onto her left thigh as she sits up, 2.95–3.25 up to the raised lid's edge, 3.25–3.6 pulls it down (the
// seat comes down under it), 3.6–4.4 her index finger presses the flush button. She leans only as far as each reach needs (from her own shoulders, a
// pure function of where the hands must be), so the elbows stay bent and no finger or arm is ever stretched.
const KNEEL = { x: 4.1, y: 3.07, yaw: Math.PI / 2 };
const BRUSH_END = 2.45, PIVOT = V3(4.42, 2.9, 0.8), HANG = V3(4.5, 2.82, 0.085), HANG_DIR = V3(-0.25, -0.08, 1).normalize(), GRIP_UP = 0.38;
// the handle's direction at the lift and out over the front rim: tipped back to her right so her hand stays low and out to her right side (y ≥ 2.78, clear
// of the open door leaf at y ≤ 2.70)
const D1 = V3(-0.6, -0.45, 0.66).normalize(), D2 = V3(-0.25, -0.1, 0.96).normalize();
/** The brush at time t: its head centre, the handle direction (head → hand), and the brushing progress. */
function brushAt(t) { const s = sm(0.05, BRUSH_END, t) * 0.5 + clamp((t - 0.05) / (BRUSH_END - 0.05)) * 0.5;
  if (t <= BRUSH_END) { const { u, v } = brushUV(s), p = bowlIn(u, v), n = bowlN(u, v), hc = p.clone().addScaledVector(n, 0.036), q = PIVOT.clone().add(V3(0.02 * Math.sin(t * 9), 0.03 * Math.sin(t * 7.3), 0)); return { hc, dir: q.sub(hc).normalize(), s, contact: p, n }; }
  // out of the bowl: up to just over the rim (the head's underside ≥ 3 cm over it), out past the bowl's front-south edge, then down to hang beside it
  const a = brushAt(BRUSH_END), P1 = a.hc.clone().add(V3(-0.03, -0.06, 0)).setZ(0.49), P2 = V3(HANG.x - 0.02, HANG.y + 0.02, 0.49), e1 = sm(BRUSH_END, 2.6, t), e2 = sm(2.6, 2.78, t), e3 = sm(2.78, 2.95, t);
  const hc = a.hc.clone().lerp(P1, e1).lerp(P2, e2).lerp(HANG, e3).add(V3(0, 0, 0.004 * Math.sin(t * 5) * sm(2.95, 3.1, t))), dir = a.dir.clone().lerp(D1, e1).lerp(D2, e2).lerp(HANG_DIR, e3).normalize();
  return { hc, dir, s: 1 }; }
/** Lid angle at t (seat follows under it). */
const lidA = (t) => T.lidUp * (1 - sm(3.25, 3.6, t)), seatA = (t) => Math.min(T.seatUp, Math.max(0, lidA(t) - 0.035));
/** The flush finger's direction (into the button's face, a little down). */
const FLUSH_DIR = V3(0.92, -0.15, -0.36).normalize();

function e211(ctx, t, d) { const br = brushAt(t), k = t < BRUSH_END ? br.s : 1, { s, rm } = dayRoom('e211', t, d, { cast: ['nara'], k }), B = bath(), P = s.people.nara, J = P.J; if (k > 0 && k < 1) toiletLook(k);
  setSweat(P, 0.62); B.gloves(true); bathDoor(rm, 1); B.brush.visible = true; setLid(seatA(t), lidA(t));
  B.brush.position.copy(br.hc); B.brush.quaternion.copy(zTo(br.dir)); B.brush.updateMatrixWorld(true);
  // ---- where each hand must be at t (world), decided before the body where it can be: the body is then posed to reach them
  const G = br.hc.clone().addScaledVector(br.dir, GRIP_UP), pnG = orth(V3(0, 1, 0.2), br.dir);
  const uB = 2.6, rimIn = bowlIn(uB, 0), rimOut = V3(T.cx + T.ax * Math.cos(uB), T.cy + T.ay * Math.sin(uB), 0), brace = rimIn.clone().lerp(rimOut, 0.5).setZ(T.rimZ + 0.006);
  const flat = (G, curl = 0.3) => ({ G, D: V3(0, 1, 0), palmN: V3(0, 0, -1), r: -0.012, reach: 0.034, curl });
  const lidSpec = (a) => { const e = lidEdge(a, 0, 0.05), w = sm(1.2, 0.35, a), hook = { G: e.p, D: V3(0, 1, 0), palmN: e.out.clone().negate(), r: 0.012, reach: 0.06, curl: 0.95 }, top = { G: lidEdge(a, 0.055, 0.05).p.addScaledVector(e.n, 0.004), D: V3(0, 1, 0), palmN: e.n.clone().negate(), r: -0.012, reach: 0.034, curl: 0.35 }; return mixGrip(hook, top, w); };
  const btn = BATH.button, pr = sm(3.8, 3.88, t) * (1 - sm(3.98, 4.06, t)), press = t >= 3.6 ? 0.005 * pr : 0, phL = t < 2.5 ? 'brace' : t < 2.95 ? 'thigh' : t < 3.6 ? 'lid' : 'point';
  let tip = null, pa = 0, pback = 0; if (phL === 'point') { const top = btn.clone().setX(btn.x - 0.006 + press), pre = top.clone().addScaledVector(FLUSH_DIR, -0.05), from = lidEdge(0, 0.055, 0.05).p.add(V3(0, 0, 0.03)); pa = sm(3.6, 3.75, t); pback = sm(4.1, 4.4, t);
    tip = (pa < 1 ? from.clone().lerp(pre, pa) : pre.clone().lerp(top, sm(3.75, 3.82, t) * (1 - sm(3.98, 4.06, t)))).lerp(from, pback); }
  // ---- the body: kneeling in front of the bowl. Leaning in to scrub, sitting up as the brush comes out, then the least lean at which the hands reach
  const lean0 = 0.34 + 0.04 * Math.sin(t * 7.5) * (1 - sm(2.3, 2.5, t)) - 0.22 * sm(2.45, 2.75, t) * (1 - sm(2.95, 3.2, t)), tw = -0.1 + 0.18 * sm(2.95, 3.3, t);
  const ko = { ...KNEEL, x: KNEEL.x + 0.16 * sm(2.95, 3.3, t), h: 0.47 + 0.02 * sm(2.95, 3.3, t), twist: tw, pelvisX: 0.1 }, posed = (l) => kneelPose(P, { ...ko, lean: l });
  let lean = lean0, short = null;
  if (t > 2.4) { const tg = [['r', G, 0.5]];
    if (phL === 'lid') tg.push(['l', lidSpec(lidA(Math.max(t, 3.25))).G, 0.575 + 0.4 * (1 - sm(2.95, 3.2, t))]); else if (phL === 'point') tg.push(['l', tip.clone().addScaledVector(FLUSH_DIR, -0.17), 0.455]);
    let need = null; for (let l = lean0; l <= 0.95 + 1e-6; l += 0.01) { posed(l); let worst = 0; for (const [kk, W, r] of tg) worst = Math.max(worst, wp(J.arm[kk].sh).distanceTo(W) - r); if (worst <= 0) { need = l; short = 0; break; } if (short == null || worst < short) { short = worst; need = l; } }
    lean = lean0 + Math.max(0, need - lean0) * sm(2.4, 2.5, t); short = f4(short); }
  const kp = posed(lean), shR = wp(J.arm.r.sh), shL = wp(J.arm.l.sh), poleR = shR.clone().add(V3(-0.35, -0.06, -0.4)), poleL = shL.clone().add(V3(-0.1, 0.3, -0.3));
  // her left thigh's top (a palm resting on it, fingers towards the knee), from the posed leg
  const hipL = wp(J.leg.l.hip), knL = wp(J.leg.l.kn), thigh = hipL.clone().lerp(knL, 0.62).add(V3(0, 0.02, 0.135));
  // ---- the hands on their marks
  const errR = gripAt(J, 'r', G, br.dir.clone().negate(), pnG, poleR, { r: 0.012, curl: 0.92 });
  let errL, lidHand = null, padErr = null; B.button.position.x = btn.x + press;
  if (phL === 'brace') errL = palmAt(J, 'l', brace, V3(0, 0, -1), V3(0.55, -0.35, 0), poleL, { curl: 0.25 });
  else if (phL === 'thigh' || phL === 'lid') { const w1 = sm(2.5, 2.75, t), q1 = mixGrip(flat(brace.clone().add(V3(0, 0, 0.02)), 0.25), flat(thigh, 0.35), w1); if (w1 > 0 && w1 < 1) q1.G.z += 0.08 * Math.sin(Math.PI * w1);
    const w2 = sm(2.95, 3.25, t), q = w2 > 0 ? mixGrip(q1, lidSpec(lidA(Math.max(t, 3.25))), w2) : q1; if (w2 > 0 && w2 < 1) q.G.z += 0.1 * Math.sin(Math.PI * w2);
    errL = gripAt(J, 'l', q.G, q.D, q.palmN, poleL, { r: q.r, reach: q.reach, curl: q.curl }); lidHand = q.G; }
  else { padErr = pointAt(J, 'l', tip, FLUSH_DIR, V3(1, 0, 0), poleL, 0.06, { fold: lerp(0.3, 1.15, pa * (1 - pback)), thumb: 0.5, oppose: 0.3 }); errL = padErr; }
  // where she looks: the brush head, then her left hand on the lid, then the button
  const look = br.hc.clone().lerp(lidEdge(lidA(t), 0, 0.05).p, sm(2.9, 3.1, t)).lerp(BATH.button, sm(3.45, 3.65, t)); aimHead(J, look, 0.85); face(P, { look, lid: 0.32, squint: 0.3, brow: -0.25, browIn: 0.55, smile: -0.1 });
  fitSun(V3(4.55, 3.0, 0.5), 1.3); frame(ctx, globalThis.__aCam ?? { pos: [5.12, 4.12, 1.7], look: [4.62, 2.98, 0.6], vfov: 66 });
  // contact checks: the brush head against the bowl (bristles 4 cm, pressed in ≈4 mm), the handle above the rim, both hands
  let headGap = null; if (t <= BRUSH_END) { let m = 9; for (let i = 0; i < 64; i++) for (let j = 0; j <= 20; j++) m = Math.min(m, bowlIn((i / 64) * Math.PI * 2, j / 20).distanceTo(br.hc)); headGap = f4(m - 0.04); }
  let rimClr = 9; for (let i = 0; i <= 20; i++) { const p = br.hc.clone().addScaledVector(br.dir, 0.04 + i * 0.016); if (p.z > T.rimZ - 0.02 && p.z < T.rimZ + 0.03) { const dx = (p.x - T.cx) / T.ax, dy = (p.y - T.cy) / T.ay, r = Math.hypot(dx, dy); rimClr = Math.min(rimClr, r < 1 ? (r < (T.iax / T.ax) ? 9 : 0) : 9); } }
  return { task: 'toilet', k: f4(k), lean: f4(lean), reachShort: short, handLk: phL, armL: f4(wp(J.arm.l.sh).distanceTo(wp(J.arm.l.wr))), armR: f4(wp(J.arm.r.sh).distanceTo(wp(J.arm.r.wr))), brushHeadGap: headGap, brushHandleOverRim: rimClr > 0, handRerr: f4(errR), handL: f4(errL), padL: padErr == null ? null : f4(padErr), press: f4(press), lid: f4(lidA(t)), knees: kp.knee, ankle: kp.err,
    toilet: toiletClr(P, lidA(t)), floorMin: f4(lowest(P.root)), maxX: f4(extent(P.root, 'x', 1, 13, (v) => v.z < 0.42).v), doorClr: f4(Math.min(...[J.arm.r.el, J.arm.r.wr, J.chest, J.pelvis].map((o) => wp(o).y)) - 2.7) }; }

/** Her body (arms excluded) against the toilet: the least height of her vertices over the bowl's footprint above its rim (or the closed lid's top), and
 * how far any of them reaches into the cistern (x > 4.99 below its top). Negative = inside. */
function toiletClr(P, lid) { const top = lid < 0.2 ? T.rimZ + 0.045 : T.rimZ + 0.005; let over = 9, cis = 9; P.root.updateWorldMatrix(true, true); const v = V3();
  P.root.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || o.material?.isShaderMaterial || isArm(P.J, o)) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const e = ((v.x - T.cx) / T.ax) ** 2 + ((v.y - T.cy) / T.ay) ** 2; if (e < 1) over = Math.min(over, v.z - top); if (v.z < 0.82 && Math.abs(v.y - T.cy) < 0.22) cis = Math.min(cis, 4.99 - v.x); } });
  return { over: f4(over), cistern: f4(cis) }; }

// ---- debug views of the set (dev only) ------------------------------------------------------------------------------------------------------------------
function e211z(ctx, t, d) { const { rm } = dayRoom('e211', 0, d, { cast: [], k: 0 }); bathDoor(rm, 1); setLid(t > 0.5 ? T.seatUp : 0, t > 0.5 ? T.lidUp : 0); fitSun(V3(4.45, 3.4, 0.5), 1.6);
  const views = [{ pos: [4.46, 3.4, 4.6], look: [4.46, 3.401, 0], vfov: 40 }, { pos: [3.0, 3.1, 1.6], look: [4.6, 3.3, 0.7], vfov: 60 }, { pos: [5.1, 4.1, 1.7], look: [4.4, 3.2, 0.4], vfov: 70 }, { pos: [4.2, 2.75, 1.4], look: [4.9, 3.0, 0.5], vfov: 55 }];
  frame(ctx, views[Math.min(3, Math.floor(t))]); return { debug: true, noHud: true }; }

/** Dev only: e212 seen from above the basin and the floor without her (t picks the moment as e212's own time at 4.0 s; even seconds hide her). */
function e212z(ctx, t, d) { const cams = [{ pos: [4.1, 3.75, 1.6], look: [4.1, 3.99, 0.8], vfov: 40 }, { pos: [4.45, 3.4, 3.2], look: [4.45, 3.401, 0], vfov: 50 }]; globalThis.__aDev = { cam: cams[t < 2 ? 0 : 1], hide: Math.floor(t * 2) % 2 === 0 };
  try { return { ...e212(ctx, t < 2 ? 0.5 + 0.35 * t : 1.6 + (t - 2) * 0.6, 4.0), noHud: true }; } finally { globalThis.__aDev = null; } }
/** Dev only: e211 at its own time 2.6 + t·0.4 seen close from the south (the flush hand and the brush hand). */
function e211y(ctx, t, d) { const V = [{ pos: [4.62, 2.66, 0.98], look: [4.92, 3.12, 0.76], vfov: 50 }, { pos: [3.95, 2.68, 1.25], look: [4.6, 2.9, 0.55], vfov: 62 }, { pos: [5.12, 4.14, 1.55], look: [4.64, 3.0, 0.62], vfov: 66 }, { pos: [5.12, 4.14, 1.7], look: [4.7, 2.95, 0.5], vfov: 70 }], i = Math.min(3, Math.floor(t));
  globalThis.__aCam = V[i]; try { return { ...e211(ctx, i === 1 ? 2.4 + (t - 1) * 0.8 : 3.85, 4.4), noHud: i < 2 }; } finally { globalThis.__aCam = null; } }
export const SHOTS_A = { e211y: { f: e211y }, e211: { f: e211 }, e212: { f: e212 }, e215: { f: e215 }, e211z: { f: e211z }, e212z: { f: e212z } };
