// NARA REUNION EP2, part A: e215 the shower (19:00–19:15), seen from the bedroom through the bathroom doorway. No vote: she decides by herself.
// Sweaty Nara carries a folded change of clothes with a towel on top, walks into the bathroom, and shuts the door from inside. Hold on the shut door: a strip
// of light on the floor under it, faint steam at the gaps (the water is Foley). The story clock runs on (HUD). The door opens again and naraClean (pink tee,
// blue pants, hair in a towel) steps out. No nudity, no silhouette, no washing: the door stays shut while she washes.
//
// The door is a leaf hinged at the doorway's south jamb that swings INTO the small bathroom, so the only place she can stand clear of its sweep (and of the
// basin cabinet north, the toilet south) is by the shower drain, C0. From there (her LEFT hand, so no arm ever crosses her face or the stack):
//   shutting   — the leaf starts at 30°; she pulls it by the bedroom-face lever while that face still faces her (to 40°), takes her hand round its free edge to
//                the bathroom-face lever and pushes it shut, stepping in to C1 only once the leaf has swung past where she stands;
//   opening    — the same in reverse: pull by the bathroom-face lever (stepping back to C0 while the leaf is still near the frame), round the edge, push
//                the bedroom face out to 25° (the widest the toilet allows), and walk out round the leaf's end.
// While she works the door, the folded stack rides on her right forearm at her right hip (the side away from the leaf); it never goes near the door.
// Angles θ: degrees from open-against-the-south-wall (0) to shut (90).
import { dayRoom } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { face, setSweat } from '/pp/cast.js';
import { V3, clamp, aimHead, standPose, softHand, solveArm } from '/pp/rig.js';
import { pathOf, walk, along } from '/pp/gait.js';
import { bath, BATH, bathDoor, doorPoint, steamAt } from '/pp/a-bath.js';
import { sm, lerp, axesOf, yawTo, wp, orth, gripAt, palmAt, mixGrip, isArm } from '/pp/a-pose.js';

const f4 = (x) => +(+x).toFixed(4), NOM = 6.6, D2R = Math.PI / 180, H = BATH.hinge;
/** Door angle θ (degrees from open-against-the-wall) → bathDoor's open01. */
const openOf = (deg) => 1 - deg / 90;
/** The leaf at θ: its direction from the hinge, its bathroom-face normal, its free end (plan). */
function leafAt(deg) { const th = deg * D2R, dir = V3(Math.cos(th), Math.sin(th), 0), nb = V3(Math.sin(th), -Math.cos(th), 0); return { deg, dir, nb, end: H.clone().addScaledVector(dir, 0.88) }; }
// where she stands to work the door (see the header): C0 by the shower drain (1.23 m from the hinge: the leaf's end, 0.88, passes her belly by > 4 cm);
// C1 just inside the shut door, reached only after the leaf has swung past her
const C0 = V3(4.65, 3.5, 0), C1 = V3(4.2, 3.44, 0);
// her path in (from the bedroom's north end, through the doorway's north half, past the 30° leaf's end, to C0) and out (C0 round the 25° leaf, out)
const PATH_IN = pathOf([[2.95, 3.95, 0], [3.1, 3.88, 0], [3.28, 3.45, 0], [3.82, 3.33, 0], [C0.x, C0.y, 0]]), IN_S0 = 0.17;
const PATH_OUT = pathOf([[C0.x, C0.y, 0], [4.0, 3.45, 0], [3.72, 3.3, 0], [3.3, 3.05, 0], [2.95, 2.88, 0]]);
// the timeline (nominal seconds)
const T_IN = 1.45, T_TURN = 1.75, T_PULL = [1.8, 2.15], T_ROUND = [2.15, 2.35], T_PUSH = [2.35, 3.2], T_SHUT = 3.25, T_OPEN = 4.45;
const O_CRACK = [4.45, 4.75], O_PULL = [4.75, 5.1], O_ROUND = [5.1, 5.22], O_PUSH = [5.22, 5.45], O_WALK = 5.45;
/** The door's angle over the shot. */
function doorDeg(T) { if (T < T_PULL[0]) return 30; if (T < T_ROUND[0]) return 30 + 10 * sm(...T_PULL, T); if (T < T_PUSH[0]) return 40 + 3 * sm(...T_ROUND, T); if (T < T_OPEN) return 43 + 47 * sm(T_PUSH[0], T_PUSH[1], T);
  if (T < O_PULL[0]) return 90 - 10 * sm(...O_CRACK, T); if (T < O_ROUND[0]) return 80 - 38 * sm(...O_PULL, T); if (T < O_PUSH[0]) return 42 - 2 * sm(...O_ROUND, T); return 40 - 15 * sm(...O_PUSH, T); }
/** The left hand's spec on the door at θ: a power grip on a lever ('out' bedroom face, 'in' bathroom face; the bar points back towards the hinge), or a flat
 * palm round the leaf's free edge (between the two). */
function leverSpec(L, which) { const s = which === 'in' ? 1 : -1, G = H.clone().addScaledVector(L.nb, which === 'in' ? 0.088 : -0.048).addScaledVector(L.dir, 0.75).setZ(1.0);
  return { G, D: L.dir.clone().negate(), palmN: L.nb.clone().multiplyScalar(-s), r: 0.0095, reach: 0.05, curl: 0.9 }; }
function edgeSpec(L) { return { G: L.end.clone().addScaledVector(L.dir, 0.055).addScaledVector(L.nb, 0.02).setZ(1.0), D: V3(0, 0, -1), palmN: L.dir.clone().negate(), r: -0.012, reach: 0.04, curl: 0.35 }; }
/** Round the edge from one lever to the other, w 0 … 1. */
function roundSpec(L, from, to, w) { return w < 0.5 ? mixGrip(leverSpec(L, from), edgeSpec(L), sm(0, 0.5, w)) : mixGrip(edgeSpec(L), leverSpec(L, to), sm(0.5, 1, w)); }

/** Her half-width (from her own vertices, arms excluded) towards `side` (world, unit) in a height band: where something held at her side can go. */
function halfWidth(P, side, z0, z1) { const R0 = P.root.position; let m = 0.2; P.root.updateWorldMatrix(true, true); const v = V3();
  P.root.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || o.material?.isShaderMaterial || isArm(P.J, o)) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z < z0 || v.z > z1) continue; m = Math.max(m, v.clone().sub(R0).setZ(0).dot(side)); } }); return m; }
/** How far her body's front reaches (from her own vertices, arms excluded) in a height band. */
const frontOf = (P, fw, z0, z1) => halfWidth(P, fw, z0, z1);
/** The folded stack: carried in front of her chest (both hands; 'front'), or on her right forearm at her right hip ('hip'), or between (w). Returns the
 * stack's bottom centre and its axes. */
function stackAt(P, fw, lf, w) { const R0 = P.root.position, front = R0.clone().addScaledVector(fw, frontOf(P, fw, 1.0, 1.2) + 0.012 + 0.115).addScaledVector(lf, 0.04).setZ(1.04);
  const hip = R0.clone().addScaledVector(lf, -(halfWidth(P, lf.clone().negate(), 0.8, 1.0) + 0.012 + 0.1)).addScaledVector(fw, 0.16).setZ(0.86), c = front.lerp(hip, w);
  if (w > 0 && w < 1) c.z += 0.05 * Math.sin(Math.PI * w);
  const B = bath(); B.stack.visible = true; B.stack.position.copy(c); B.stack.rotation.set(0, 0, Math.atan2(fw.y, fw.x) + Math.PI / 2 * (1 - w)); B.stack.updateMatrixWorld(true); return c; }
/** Both hands on the stack in front (left palm under, right palm on its right side), or the right palm under it at the hip. */
function holdStack(P, c, fw, lf, w, leftFree) { const J = P.J, out = {};
  const underR = c.clone().add(V3(0, 0, -0.002)), sideR = c.clone().addScaledVector(lf, -0.155).add(V3(0, 0, 0.06));
  if (w <= 0) out.r = palmAt(J, 'r', sideR, lf.clone(), fw.clone().add(V3(0, 0, -0.2)), wp(J.arm.r.sh).addScaledVector(lf, -0.4).add(V3(0, 0, -0.3)), { curl: 0.3 });
  else { const G = sideR.clone().lerp(underR, sm(0, 0.4, w)), n = lf.clone().lerp(V3(0, 0, 1), sm(0, 0.4, w)).normalize();
    out.r = palmAt(J, 'r', G, n, orth(fw, n), wp(J.arm.r.sh).addScaledVector(lf, -0.35).add(V3(0, 0, -0.35)).addScaledVector(fw, -0.15), { curl: 0.3 }); }
  if (!leftFree) out.l = palmAt(J, 'l', c.clone().addScaledVector(fw, -0.04).add(V3(0, 0, -0.002)), V3(0, 0, 1), lf.clone().negate().addScaledVector(fw, 0.4), wp(J.arm.l.sh).addScaledVector(lf, 0.45).add(V3(0, 0, -0.25)), { curl: 0.3 });
  return out; }
/** A free arm hanging at her side, almost straight, the hand by the front of her hip (her hips are wider than her shoulders, so a hand held out at
 * hip width reads as hands-on-hips), with a small swing s (−1 … 1). */
function armDown(P, k, s = 0) { const J = P.J, { fw, left } = axesOf(P.root.rotation.z), sg = k === 'l' ? 1 : -1, side = left.clone().multiplyScalar(sg), w = halfWidth(P, side, 0.62, 0.95);
  const W = P.root.position.clone().addScaledVector(side, 0.85 * w + 0.05).addScaledVector(fw, 0.14 + 0.12 * s).setZ(0.68 + 0.03 * Math.abs(s)), sh = wp(J.arm[k].sh);
  solveArm(J, k, W, sh.clone().addScaledVector(side, 0.3).addScaledVector(fw, -0.4), V3(0, 0, -1).addScaledVector(fw, 0.15 * s).normalize(), side.clone().negate()); softHand(J.arm[k].hand, 0.4, 0.3, 0.3); }
/** Her feet while she shuffles from a to b (k 0 … 1) facing yaw: the left foot steps first, then the right, each lifted a little on the way. */
function shuffleFeet(a, b, yaw, k) { const { left } = axesOf(yaw), out = {};
  for (const [f, k0, k1, sg] of [['l', 0, 0.6, 1], ['r', 0.4, 1, -1]]) { const e = sm(k0, k1, k); out[f] = a.clone().lerp(b, e).addScaledVector(left, 0.13 * sg).setZ(0.05 * Math.sin(Math.PI * e)); } return out; }
/** Standing at pos (feet given) facing yaw, leaning only as far as the left hand needs to reach G (≤ 0.4). Returns the lean. */
function reachStand(P, pos, yaw, G, feet) { const J = P.J; let best = 0.04; const pose = (l) => standPose(P, { x: pos.x, y: pos.y, yaw, lean: l, pelvisX: 0.03, feet });
  for (let l = 0.04; l <= 0.4 + 1e-6; l += 0.01) { pose(l); best = l; if (!G || wp(J.arm.l.sh).distanceTo(G) <= 0.5) break; } pose(best); return best; }
/** The door leaf must not pass through her: the least distance from her body (arms excluded) to the leaf's slab in plan (half thickness 0.02). */
function leafGap(P, L) { const a = H.clone().addScaledVector(L.dir, 0.05), b = H.clone().addScaledVector(L.dir, 0.88), ab = b.clone().sub(a), mid = L.nb.clone().multiplyScalar(0.02); let m = 9; P.root.updateWorldMatrix(true, true); const v = V3();
  P.root.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || o.material?.isShaderMaterial || isArm(P.J, o)) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z > 2.0) continue; const q = v.clone().setZ(0).sub(mid), t = clamp(q.clone().sub(a).dot(ab) / ab.lengthSq()), d = a.clone().addScaledVector(ab, t).setZ(0).distanceTo(q) - 0.02; if (d < m) m = d; } }); return m; }
/** The stack's corners against the leaf (plan distance to its slab) and the doorway plane (x 3.72): both must stay positive. */
function stackGap(L) { const B = bath(); B.stack.updateMatrixWorld(true); let leaf = 9, jamb = 9; const a = H.clone().addScaledVector(L.dir, 0.05), b = H.clone().addScaledVector(L.dir, 0.88), ab = b.clone().sub(a), mid = L.nb.clone().multiplyScalar(0.02);
  for (const x of [-0.155, 0.155]) for (const y of [-0.115, 0.115]) for (const z of [0, 0.135]) { const p = B.stack.localToWorld(V3(x, y, z)).setZ(0), q = p.clone().sub(mid), t = clamp(q.clone().sub(a).dot(ab) / ab.lengthSq()); leaf = Math.min(leaf, a.clone().addScaledVector(ab, t).distanceTo(q) - 0.02); jamb = Math.min(jamb, p.x - 3.76); }
  return { leaf: f4(leaf), jamb: f4(jamb) }; }

export function e215(ctx, t, d) { const T = t * NOM / Math.max(0.5, d), B = bath(), deg = doorDeg(T), shut = T >= T_SHUT && T < T_OPEN;
  const { s, rm } = dayRoom('e215', t, d, { cast: ['nara', 'naraClean'], k: clamp((T - T_SHUT) / (T_OPEN - T_SHUT)) }), N = s.people.nara, C = s.people.naraClean;
  setSweat(N, 1); setSweat(C, 0); bathDoor(rm, openOf(deg)); const L = leafAt(deg), m = { deg: f4(deg) };
  const dirty = T < T_SHUT, P = dirty ? N : C; N.root.visible = dirty; C.root.visible = T >= T_OPEN; if (C.J.towel) C.J.towel.visible = true; B.stack.visible = false;
  // steam: while the door is shut it seeps from the gaps; a last breath of it follows her out when it opens
  steamAt(t, shut ? sm(T_SHUT + 0.05, T_SHUT + 0.5, T) : T >= T_OPEN ? 0.7 * (1 - sm(T_OPEN + 0.3, 6.0, T)) : 0);
  let look = null, door = null;
  if (dirty) {
    if (T < T_IN) { // walking in with the stack in front, both hands on it (no arm swing into her body)
      const sIn = IN_S0 + (PATH_IN.len - IN_S0) * (sm(0, T_IN, T) * 0.35 + clamp(T / T_IN) * 0.65), w = walk(N, PATH_IN, sIn, { stride: 0.5, arms: false, height: N.J.standZ + 0.03 }), { fw, left } = axesOf(N.root.rotation.z);
      const c = stackAt(N, fw, left, 0), h = holdStack(N, c, fw, left, 0, false); m.handR = f4(h.r); m.handL = f4(h.l); m.feet = [f4(w.errs.l), f4(w.errs.r)]; look = along(PATH_IN, Math.min(PATH_IN.len, sIn + 0.8)).p.setZ(1.4); }
    else { // at C0 (then C1): turned to the door; the stack goes to her right hip; the left hand works the door
      const turn = sm(T_IN, T_TURN, T), yaw0 = yawTo(PATH_IN.P.at(-1).clone().sub(PATH_IN.P.at(-2))), step = sm(80, 90, deg), pos = C0.clone().lerp(C1, step);
      let spec = null; if (T >= T_PULL[0] - 0.05) spec = T < T_ROUND[0] ? leverSpec(L, 'out') : T < T_PUSH[0] ? roundSpec(L, 'out', 'in', sm(...T_ROUND, T)) : leverSpec(L, 'in');
      const aim = spec ? spec.G : leverSpec(L, 'out').G, yawD = yawTo(aim.clone().sub(pos).setZ(0)), yaw = yaw0 + (((yawD - yaw0 + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * turn;
      // (no reach and no lean while she only turns; leaning starts with the reach for the lever)
      m.lean = f4(reachStand(N, pos, yaw, spec ? aim : null, shuffleFeet(C0, C1, yaw, step))); const { fw, left } = axesOf(yaw), wS = sm(T_IN, T_TURN, T), c = stackAt(N, fw, left, wS), h = holdStack(N, c, fw, left, wS, wS > 0.45); m.handR = f4(h.r);
      if (wS <= 0.45) m.handL = f4(h.l); else if (spec) door = spec;
      else { // the left hand leaves the stack (palm up under it, as holdStack had it) and goes to the bedroom-face lever
        const pre = leverSpec(L, 'out'), k = sm(T_IN + 0.45 * (T_TURN - T_IN), T_PULL[0] - 0.05, T), up = V3(0, 0, 1), hd = orth(left.clone().negate().addScaledVector(fw, 0.4), up);
        const q = mixGrip({ G: c.clone().addScaledVector(fw, -0.04).add(V3(0, 0, -0.002)), D: hd.clone().cross(up), palmN: up, r: 0, reach: 0.046, curl: 0.3 }, pre, k); q.G.z += 0.06 * Math.sin(Math.PI * k); door = q; }
      if (door) m.handL = f4(gripAt(N.J, 'l', door.G, door.D, door.palmN, wp(N.J.arm.l.sh).addScaledVector(left, 0.35).add(V3(0, 0, -0.35)), { r: door.r, reach: door.reach, curl: door.curl }));
      m.stack = stackGap(L); look = aim; }
    m.leafGap = f4(leafGap(N, L)); }
  else if (T >= T_OPEN) { // naraClean: pulls it open by the bathroom-face lever (stepping back to C0 while it is near the frame), round the edge, pushes it out
    if (T < O_WALK + 0.02) { const step = sm(...O_CRACK, T), pos = C1.clone().lerp(C0, step);
      const spec = T < O_ROUND[0] ? leverSpec(L, 'in') : T < O_PUSH[0] ? roundSpec(L, 'in', 'out', sm(...O_ROUND, T)) : (() => { const q = leverSpec(L, 'out'), let_ = sm(O_PUSH[1] - 0.05, O_WALK, T); return let_ > 0 ? mixGrip(q, { ...q, G: q.G.clone().add(V3(0, 0, -0.04)), curl: 0.35 }, let_) : q; })();
      const yaw = yawTo(spec.G.clone().sub(pos).setZ(0)); m.lean = f4(reachStand(C, pos, yaw, spec.G, shuffleFeet(C1, C0, yaw, step))); const { left } = axesOf(yaw);
      m.handL = f4(gripAt(C.J, 'l', spec.G, spec.D, spec.palmN, wp(C.J.arm.l.sh).addScaledVector(left, 0.35).add(V3(0, 0, -0.35)), { r: spec.r, reach: spec.reach, curl: spec.curl })); armDown(C, 'r'); look = spec.G; }
    else { const u = clamp((T - O_WALK) / (NOM - O_WALK)), sO = PATH_OUT.len * (sm(0, 1, u) * 0.4 + u * 0.6), w = walk(C, PATH_OUT, sO, { stride: 0.5, arms: false, height: C.J.standZ + 0.03 }), sw = Math.sin(Math.PI * sO / 0.56);
      armDown(C, 'l', -sw * 0.6); armDown(C, 'r', sw * 0.6); m.feet = [f4(w.errs.l), f4(w.errs.r)]; look = V3(1.7, 1.95, 1.55); }
    m.leafGap = f4(leafGap(C, L)); }
  if (P.root.visible && look) { aimHead(P.J, look, 0.7); face(P, dirty ? { look, lid: 0.35, brow: -0.15, browIn: 0.3, smile: -0.05 } : { look, lid: 0.18, smile: 0.25, brow: 0.05 }); }
  fitSun(V3(3.6, 3.2, 0.9), 2.2); frame(ctx, { pos: [1.7, 1.95, 1.55], look: [3.6, 3.35, 1.0], vfov: 64 });
  return { ...m, shut, who: P.root.visible ? (dirty ? 'nara' : 'naraClean') : 'none' }; }
