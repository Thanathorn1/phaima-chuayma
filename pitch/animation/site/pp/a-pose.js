// NARA REUNION EP2, part A: posing helpers for the bathroom shots: kneeling with the knees on the floor, power grips on a handle, palm-flat contacts, and a
// few measurements the shots report (how far a hand missed, how close a body comes to the door leaf).
import { THREE } from '/pp/gl.js';
import { V3, clamp, legSpec, restPose, plantFoot, aimWorld, solveArm, softHand } from '/pp/rig.js';

export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, k) => a + (b - a) * k;
/** Facing and left (floor plane) from a yaw (people face −y at yaw 0). */
export const axesOf = (yaw) => ({ fw: V3(Math.sin(yaw), -Math.cos(yaw), 0), left: V3(Math.cos(yaw), Math.sin(yaw), 0) });
export const yawTo = (d) => Math.atan2(d.x, -d.y);
const wp = (o) => { o.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(o.matrixWorld); };
export { wp };
/** v with its component along a removed, normalised (a fallback if v ∥ a). */
export const orth = (v, a, fb = V3(0, 0, 1)) => { const an = a.clone().normalize(), r = v.clone().addScaledVector(an, -v.dot(an)); if (r.lengthSq() < 1e-8) return orth(fb, a, V3(1, 0, 0)); return r.normalize(); };

/**
 * Kneeling on both knees: knee joints just above the floor, shins back along it, feet with the toes pointing back (insteps down). The pelvis height and the
 * torso lean are given; each knee goes straight forward of its hip by whatever the thigh's length leaves. o: x, y, yaw, h (pelvis), lean, twist, side, pelvisX.
 * Returns { knee: { l, r } heights above the floor, err: ankle IK misses }.
 */
export function kneelPose(P, o) { const { root, J } = P; legSpec(J); restPose(J); root.position.set(o.x, o.y, 0); root.rotation.z = o.yaw; const lean = o.lean ?? 0.4;
  J.pelvis.position.set(0, o.py ?? 0, o.h ?? 0.48); J.pelvis.rotation.set(o.pelvisX ?? 0.12, 0, 0); J.spine.rotation.set(lean, o.side ?? 0, (o.twist ?? 0) * 0.5); J.chest.rotation.set(lean * 0.6, (o.side ?? 0) * 0.6, (o.twist ?? 0) * 0.5); root.updateMatrixWorld(true);
  const { fw, left } = axesOf(o.yaw), kz = 0.09, az = 0.065, out = { knee: {}, err: {}, kneeAt: {} };
  for (const k of ['l', 'r']) { const s = k === 'l' ? 1 : -1, L = J.leg[k], [a, b] = L.L, S = wp(L.hip), dz = S.z - kz, wide = s * (o.wide ?? 0.025), h = Math.sqrt(Math.max(0.0004, a * a - dz * dz - wide * wide));
    const K = V3(S.x, S.y, kz).addScaledVector(fw, h).addScaledVector(left, wide), A = K.clone().addScaledVector(fw, -Math.sqrt(Math.max(0, b * b - (kz - az) ** 2))).setZ(az);
    out.err[k] = +plantFoot(J, k, A.clone().setZ(az - L.ankleH), K.clone().sub(S), fw.clone().negate(), 0).toFixed(4);
    aimWorld(L.an, V3(0, 0, 1).addScaledVector(fw, -0.35).normalize(), left); L.an.updateWorldMatrix(false, false);
    const kn = wp(L.kn); out.knee[k] = +kn.z.toFixed(3); out.kneeAt[k] = kn; }
  return out; }

/**
 * A power grip on a round handle: the handle's axis passes through G (world) along D (pointing out past the little finger, e.g. towards a brush head),
 * the palm facing palmN (towards the axis). r: the handle's radius. Returns the wrist's miss (m).
 */
export function gripAt(J, k, G, D, palmN, pole, { r = 0.012, curl = 0.9, th = 0.6, op = 0.7, reach = 0.066 } = {}) { const A = J.arm[k], s = A.s, Dn = D.clone().normalize(), pn = orth(palmN, Dn), hd = pn.clone().cross(Dn).multiplyScalar(s).normalize();
  const W = G.clone().addScaledVector(pn, -(0.013 + r)).addScaledVector(hd, -reach); solveArm(J, k, W, pole, hd, pn); softHand(A.hand, curl, th, op); return wp(A.wr).distanceTo(W); }
/** A palm laid on a surface: its centre at G, facing palmN (into the surface), the fingers along fingers. Returns the wrist's miss. */
export function palmAt(J, k, G, palmN, fingers, pole, { curl = 0.3, th = 0.25, op = 0.45 } = {}) { const A = J.arm[k], pn = palmN.clone().normalize(), hd = orth(fingers, pn); const W = G.clone().addScaledVector(pn, -0.013).addScaledVector(hd, -0.046); solveArm(J, k, W, pole, hd, pn); softHand(A.hand, curl, th, op); return wp(A.wr).distanceTo(W); }
/** Blend two grip specs ({ G, D, palmN, r, reach, curl }) by w. */
export const mixGrip = (a, b, w) => ({ G: a.G.clone().lerp(b.G, w), D: a.D.clone().lerp(b.D, w).normalize(), palmN: a.palmN.clone().lerp(b.palmN, w).normalize(), r: lerp(a.r ?? 0.012, b.r ?? 0.012, w), reach: lerp(a.reach ?? 0.066, b.reach ?? 0.066, w), curl: lerp(a.curl ?? 0.9, b.curl ?? 0.9, w) });

/** Distance in plan from point p to the segment ab. */
export function segDist(p, a, b) { const ab = b.clone().sub(a).setZ(0), t = clamp(p.clone().sub(a).setZ(0).dot(ab) / ab.lengthSq()); return a.clone().addScaledVector(ab, t).setZ(0).distanceTo(p.clone().setZ(0)); }
/** The lowest point of a person's meshes under a group (to check that nothing goes through the floor), sampled. */
export function lowest(obj, step = 9) { let lo = 9; obj.updateWorldMatrix(true, true); const v = V3(); obj.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position || m.material?.isShaderMaterial) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.z < lo) lo = v.z; } }); return lo; }
/** The largest x (or any axis) reached by a person's meshes, sampled; for wall/toilet clearance checks. */
export function extent(obj, axis = 'x', sign = 1, step = 11, filter = null) { let best = -1e9 * sign, at = null; obj.updateWorldMatrix(true, true); const v = V3(); obj.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position || m.material?.isShaderMaterial) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (filter && !filter(v)) continue; if ((v[axis] - best) * sign > 0) { best = v[axis]; at = v.clone(); } } }); return { v: best, at }; }
/** Quaternion turning +z onto dir. */
export const zTo = (dir) => new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), dir.clone().normalize());
/** The least lean (from `from` up to `to`) at which every target wrist point is within the arm's reach of its shoulder; pose(lean) poses the body. Bending
 * only as far as the reach needs keeps a big body upright instead of folding it over the work. Returns { lean, short } (short: the worst miss left, m). */
export function reachLean(J, pose, targets, { from = 0, to = 0.9, step = 0.04, reach = 0.5 } = {}) { let best = null;
  for (let l = from; l <= to + 1e-6; l += step) { pose(l); let worst = 0; for (const [k, W] of targets) worst = Math.max(worst, wp(J.arm[k].sh).distanceTo(W) - reach); if (worst <= 0) return { lean: l, short: 0 }; if (!best || worst < best.short) best = { lean: l, short: worst }; }
  pose(best.lean); return best; }
/** Is mesh m part of one of the person's arms (shoulder down, hands included)? Body-clearance checks skip the arms, which are meant to touch the work. */
export function isArm(J, m) { for (let o = m; o; o = o.parent) if (o === J.arm.l.sh || o === J.arm.r.sh || o === J.arm.l.up || o === J.arm.r.up) return true; return false; }
/** extent() without the arms. */
export function extentBody(P, axis = 'x', sign = 1, step = 9, filter = null) { const J = P.J; let best = -1e9 * sign; P.root.updateWorldMatrix(true, true); const v = V3();
  P.root.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position || m.material?.isShaderMaterial || isArm(J, m)) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (filter && !filter(v)) continue; if ((v[axis] - best) * sign > 0) best = v[axis]; } }); return best; }
