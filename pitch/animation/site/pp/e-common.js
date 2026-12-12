// NARA REUNION EP2, part E: small helpers its shots share (scale, case, lunch, the clean bed, the feed, the poll).
// Everything is a function of the shot's own time; nothing here remembers a previous frame.
import { V3 } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { solveArm, softHand, clamp } from '/pp/rig.js';
import { curlFinger, curlThumb, padWorld } from '/pp/beam.js';
import { HEAD, lapHand } from '/pp/shots.js';

export const ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a))), lerpV = (a, b, k) => a.clone().lerp(b, k), mix = (a, b, k) => a + (b - a) * k;
export const chip = (...a) => globalThis.__chip(...a), text = (...a) => globalThis.__text(...a);
export const BADGE = '30 วันก่อนงานเลี้ยงรุ่น · EP2/30 · เรื่องแต่ง';
/** The series badge, low in the safe area (the HUD owns the top-left; a task card never shows in part E's shots). */
export const badge = (alpha = 1, y = 1488, size = 26) => chip(BADGE, y < 600 ? 56 : 540, y, { size, align: y < 600 ? 'left' : 'center', role: 'badge', alpha, fill: 'rgba(15,17,19,0.78)', color: '#fff6df' });
/** A person's forward and left on the floor (world), from their yaw. */
export const axes = (P) => { const y = P.root.rotation.z; return { fw: V3(Math.sin(y), -Math.cos(y), 0), left: V3(Math.cos(y), Math.sin(y), 0) }; };
/** Rotate a yaw-0 offset (written for someone facing −y) into this person's frame. */
export const rel = (P, v) => v.clone().applyAxisAngle(V3(0, 0, 1), P.root.rotation.z);

/**
 * The EP1 r6 one-hand back grip (shots.js holdPhone with { back: true }), copied so it also works when she does not face −y: the phone lies on her right
 * palm, the fingers run up its back, the heel of the hand under its bottom edge. The only change from EP1: the elbow's pole is turned with her yaw (EP1
 * always sat at the desk facing −y). o.thumb: { on: screen point (phone local), … } curls the thumb onto the glass (see thumbOn). Returns the phone frame,
 * the wrist error and how far the hand comes in front of the phone's back (must stay below −0.0039).
 */
export function gripBack(P, ph, at, o = {}) { const J = P.J, eye = o.eye ?? HEAD(P); ph.position.copy(at); ph.up.set(0, 0, 1); ph.lookAt(eye); if (o.tilt) ph.rotateX(o.tilt); if (o.roll) ph.rotateZ(o.roll); ph.updateMatrixWorld(true);
  const X = V3(1, 0, 0).applyQuaternion(ph.quaternion), Y = V3(0, 1, 0).applyQuaternion(ph.quaternion), Z = V3(0, 0, 1).applyQuaternion(ph.quaternion);
  const A = J.arm.r, s = A.s, W = at.clone().addScaledVector(Y, -0.118).addScaledVector(Z, o.backZ ?? -0.046).addScaledVector(X, -0.049), sh = V3().setFromMatrixPosition(A.sh.matrixWorld);
  solveArm(J, 'r', W, sh.clone().add(rel(P, V3(s * 0.35, 0.1, -0.35))), Y.clone().addScaledVector(Z, -0.06).normalize(), Z.clone()); const H = A.hand; H.fingers.forEach((f, i) => curlFinger(f, 0.14 + i * 0.09, (i - 1.5) * 0.05, s));
  curlThumb(H.thumb, 0.3, 0.2, s); if (o.left !== false) lapHand(P, 'l');
  let front = -1; A.wr.updateWorldMatrix(true, true); A.wr.traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position, v = V3(); for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); ph.worldToLocal(v); if (Math.abs(v.x) < 0.036 && Math.abs(v.y) < 0.074) front = Math.max(front, v.z); } });
  return { X, Y, Z, err: V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(W), front }; }

/**
 * The right thumb onto the phone's glass (after gripBack): solves the thumb's fold and swing (two angles) so its pad lands on the glass plane at the screen
 * height ly (phone local y, metres), lifted by `lift` (0 on the glass). Starts from the same guess every frame (no memory). Returns { gap: pad to glass
 * (m, + above), at: pad in phone local space }.
 */
export function thumbOn(P, ph, ly, lift = 0) { const A = P.J.arm.r, T = A.hand.thumb, s = A.s, GLASS = 0.0043;
  const at = (c, o) => { curlThumb(T, c, o, s); return ph.worldToLocal(padWorld(T, s)); }, f = (c, o) => { const q = at(c, o); return [q.z - GLASS - lift, q.y - ly]; };
  let c = 0.55, o = 0.6; for (let it = 0; it < 30; it++) { const [a, b] = f(c, o), h = 0.004, [a1, b1] = f(c + h, o), [a2, b2] = f(c, o + h), j11 = (a1 - a) / h, j12 = (a2 - a) / h, j21 = (b1 - b) / h, j22 = (b2 - b) / h, det = j11 * j22 - j12 * j21;
    if (Math.abs(a) + Math.abs(b) < 2e-5 || Math.abs(det) < 1e-9) break; let dc = (j22 * a - j12 * b) / det, dO = (-j21 * a + j11 * b) / det; const n = Math.hypot(dc, dO); if (n > 0.15) { dc *= 0.15 / n; dO *= 0.15 / n; } c = clamp(c - dc, -0.3, 1.4); o = clamp(o - dO, -0.4, 1.4); }
  const q = at(c, o); return { gap: +(q.z - GLASS).toFixed(4), at: q, c, o }; }

/** A hand flat on a horizontal surface at W (world), fingers along fwd, the elbow towards pole. */
export function palmDown(P, k, W, fwd, pole, c = 0.22) { const A = P.J.arm[k]; solveArm(P.J, k, W.clone().add(V3(0, 0, 0.023)), pole, fwd, V3(0, 0, -1)); A.hand.fingers.forEach((f, i) => curlFinger(f, c, (i - 1.5) * 0.05, A.s));
  // the thumb lies along the surface beside the palm: pick the fold/swing (same small grid every frame) whose lowest point sits closest above the surface
  let best = null; for (const tc of [-0.2, 0, 0.2, 0.4]) for (const to of [-0.4, -0.1, 0.2, 0.5]) { curlThumb(A.hand.thumb, tc, to, A.s); const lo = handLow(P, k, (H) => H.thumb.base) - W.z, sc = lo < -0.001 ? 10 - lo : lo; if (!best || sc < best[0]) best = [sc, tc, to]; }
  curlThumb(A.hand.thumb, best[1], best[2], A.s); return A; }
/** The distance from a hand's palm centre to a world point (contact check for grips). */
export function palmAt(P, k) { const A = P.J.arm[k]; A.wr.updateWorldMatrix(true, true); return V3(0, 0, -0.05).applyMatrix4(A.wr.matrixWorld); }
/** Lowest world z of a hand's meshes (sampled): must not dip below a surface it rests on. */
export function handLow(P, k, who = null) { const A = P.J.arm[k]; let lo = 9; A.wr.updateWorldMatrix(true, true); (who ? who(A.hand) : A.wr).traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position, v = V3(); for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); lo = Math.min(lo, v.z); } }); return lo; }
export { V3, THREE, HEAD };
