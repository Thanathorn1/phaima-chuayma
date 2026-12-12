// NARA REUNION EP2 part B: grips the B shots share. Each returns its contact error in metres (what the hand misses the surface it holds by).
import { THREE } from '/pp/gl.js';
import { solveArm, softHand, V3, clamp } from '/pp/rig.js';
import { curlFinger, curlThumb, padWorld } from '/pp/beam.js';

export const W = (o) => { o.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(o.matrixWorld); };
/** The centre of the palm's skin on the palm side (the wrist's local −z 0.046, then 0.013 to the palm face). */
export function palmPoint(A) { A.wr.updateWorldMatrix(true, true); return V3(-A.s * 0.013, 0, -0.05).applyMatrix4(A.wr.matrixWorld); }
const elbowOut = (J, k, out = 0.35, down = 0.3) => { const A = J.arm[k], sh = W(A.sh), lf = V3(1, 0, 0).applyQuaternion(J.chest.getWorldQuaternion(new THREE.Quaternion())); return sh.clone().addScaledVector(lf, (k === 'l' ? 1 : -1) * out).add(V3(0, 0, -down)); };
export { elbowOut };
/**
 * A wrap grip on an upright cylinder (bottle, cup): palm against the side facing `from` (the hand comes from there), fingers around it.
 * c: the axis point at grip height, r: radius. Returns the palm's miss of the surface.
 */
export function wrapGrip(J, k, c, r, from, o = {}) { const A = J.arm[k], s = A.s, n = c.clone().sub(from).setZ(0).normalize(), up = V3(0, 0, 1), fing = up.clone().cross(n).multiplyScalar(k === 'l' ? -1 : 1).add(V3(0, 0, o.tilt ?? -0.25)).normalize();
  const target = c.clone().addScaledVector(n, -r); let Wp = target.clone().addScaledVector(n, -0.013).addScaledVector(fing, -0.05);
  for (let it = 0; it < 3; it++) { solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, n); const e = palmPoint(A).sub(target); Wp.sub(e); }
  solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, n); A.hand.fingers.forEach((f, i) => curlFinger(f, (o.curl ?? 0.95) + i * 0.06, 0, s)); curlThumb(A.hand.thumb, 0.55, 0.85, s);
  const fe = A.hand.fingers.slice(0, 2).map((f) => { const p = padWorld(f, s); return Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - r); });
  return { palm: +palmPoint(A).distanceTo(target).toFixed(4), fingers: +Math.min(...fe).toFixed(4) }; }
/**
 * A hand gripping a thin edge (a bag's rim, a basket's rim): the fingers hook over the edge, the palm against its outside. p: the edge point, out: the
 * horizontal outward normal there, down: how far the fingers hang past the edge. Returns how far the palm misses the edge point.
 */
export function rimGrip(J, k, p, out, o = {}) { const A = J.arm[k], s = A.s, n = out.clone().setZ(0).normalize().negate(), fing = V3(0, 0, -1).addScaledVector(n, 0.55).normalize(), target = p.clone().addScaledVector(out.clone().setZ(0).normalize(), 0.012).add(V3(0, 0, -0.025));
  let Wp = target.clone().addScaledVector(fing, -0.05).addScaledVector(n, -0.013); for (let it = 0; it < 3; it++) { solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, n); Wp.sub(palmPoint(A).sub(target)); }
  solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, n); A.hand.fingers.forEach((f, i) => curlFinger(f, (o.curl ?? 0.7) + i * 0.05, 0, s)); curlThumb(A.hand.thumb, 0.4, 0.6, s);
  return +palmPoint(A).distanceTo(target).toFixed(4); }
/**
 * A cupped hand sweeping things across a surface towards `dir`: the little-finger edge on the surface (top z), the palm facing the way it moves.
 * p: the palm's lowest point on the surface. Returns how far the lowest fingertip is from the surface (positive above it; it must not go below).
 */
export function sweepHand(J, k, p, dir, o = {}) { const A = J.arm[k], s = A.s, d = dir.clone().setZ(0).normalize(), side = V3(0, 0, 1).cross(d).multiplyScalar(k === 'l' ? 1 : -1), fing = side.clone().multiplyScalar(0.55).add(V3(0, 0, -0.75)).addScaledVector(d, -0.25).normalize();
  const target = p.clone().add(V3(0, 0, 0.045)); let Wp = target.clone().addScaledVector(fing, -0.05).addScaledVector(d, -0.013);
  for (let it = 0; it < 3; it++) { solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, d); Wp.sub(palmPoint(A).sub(target)); }
  // the fingertips must rest ON the surface: measure the lowest pad and lift (or lower) the whole hand by the miss, twice
  const low = () => { A.wr.updateWorldMatrix(true, true); let lo = Infinity; A.hand.fingers.forEach((f) => { lo = Math.min(lo, padWorld(f, s).z - f.r * 0.9); }); return lo; };
  softHand(A.hand, 0.5, 0.3, 0.4); for (let it = 0; it < 3; it++) { solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, d); softHand(A.hand, 0.5, 0.3, 0.4); Wp.z += p.z - low(); }
  solveArm(J, k, Wp, o.pole ?? elbowOut(J, k), fing, d); softHand(A.hand, 0.5, 0.3, 0.4); return +(low() - p.z).toFixed(4); }
/** A fist closed around one or more bag necks (the knots ride in it): hand at H, fingers forward. */
export function fistAt(J, k, H, fwd, o = {}) { const A = J.arm[k], s = A.s; solveArm(J, k, H.clone().add(V3(0, 0, 0.06)), o.pole ?? elbowOut(J, k, 0.3, 0.2), V3(0, 0, -1).addScaledVector(fwd, 0.2).normalize(), fwd.clone().cross(V3(0, 0, 1)).multiplyScalar(k === 'l' ? 1 : -1));
  A.hand.fingers.forEach((f, i) => curlFinger(f, 1.05 + i * 0.03, 0, s)); curlThumb(A.hand.thumb, 0.8, 0.5, s); return palmPoint(A); }
export { clamp };
/** Where a world point lands on the 1080 × 1920 picture for the camera frame() returned (C.three), in pixels. */
export function onScreen(C, p) { const v = p.clone().project(C.three); return { x: Math.round((v.x + 1) * 540), y: Math.round((1 - v.y) * 960) }; }
/** Her face on the picture: centre (px), its radius (px), how frontal it is (1 = looking straight at the camera) and which HUD box it touches, if any
 * (the top-right panel x 548–1024 y 228–530, the task card y 1408–1558, the app's top 210 / bottom 360 px). Written to m.face for the shot's marks. */
export function faceMark(m, C, P) { const J = P.J; J.head.updateWorldMatrix(true, false); const h = J.head.getWorldPosition(V3()).add(V3(0, 0, 0.03)), c = onScreen(C, h), top = onScreen(C, h.clone().add(V3(0, 0, 0.11))), r = Math.round(Math.hypot(top.x - c.x, top.y - c.y));
  const e = J.head.matrixWorld.elements, fwd = V3(-e[4], -e[5], -e[6]).normalize(), cam = C.three.getWorldPosition(V3()), front = +fwd.dot(cam.clone().sub(h).normalize()).toFixed(2);
  const hits = []; if (c.x + r > 548 && c.y - r < 530 && c.y + r > 228) hits.push('panel'); if (c.y + r > 1408 && c.y - r < 1558) hits.push('card'); if (c.y - r < 210) hits.push('top'); if (c.y + r > 1560) hits.push('bottom'); if (c.x - r < 0 || c.x + r > 1080) hits.push('edge');
  m.face = { x: c.x, y: c.y, r, front, hud: hits.join(',') || 'clear', w: h.toArray().map((v) => +v.toFixed(3)) }; return m.face; }
