// DRAGON BREATH KING: posing helpers shared by Beam and the other people: leg IK with planted soles, seating, looking at something, and the whisper's mouth. Nothing here is a squeeze or a pimple pose.
import { THREE } from '/pp/gl.js';
import { curlFinger, curlThumb, padWorld, restPose, setFace, solveArm } from '/pp/beam.js';
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k, ease = (t) => t * t * (3 - 2 * t);
const Q = () => new THREE.Quaternion();
/** Set a joint's WORLD orientation: its −z along dir, its +x as close as possible to side. */
export function aimWorld(obj, dir, side) { const z = dir.clone().normalize().negate(), x = side.clone().sub(z.clone().multiplyScalar(side.dot(z))).normalize(), y = z.clone().cross(x), qw = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); obj.parent.updateWorldMatrix(true, false); const pq = Q(); obj.parent.matrixWorld.decompose(V3(), pq, V3()); obj.quaternion.copy(pq.invert().multiply(qw)); obj.updateWorldMatrix(false, false); }
/** Beam's rig has the same legs without the bookkeeping the people carry. */
export function legSpec(J) { for (const k of ['l', 'r']) { J.leg[k].L ??= [0.38, 0.355]; J.leg[k].ankleH ??= 0.065; } J.standZ ??= 0.84; J.seatDrop ??= 0.11; return J; }
/**
 * Two-bone leg: the ankle goes where the sole must stand, the knee bends towards `pole`. foot.fwd is the way the toes point (world); pitch lifts the toes. Returns how far the ankle missed: a real
 * contact check, because a leg that cannot reach must not be drawn as if it did.
 */
export function plantFoot(J, k, sole, pole, fwd = V3(0, -1, 0), pitch = 0) {
  const L = J.leg[k], [a, b] = L.L; L.hip.updateWorldMatrix(true, false); const S = V3().setFromMatrixPosition(L.hip.matrixWorld), W = sole.clone().add(V3(0, 0, L.ankleH)), D = W.clone().sub(S), d = clamp(D.length(), 0.05, a + b - 1e-3), n = D.clone().normalize(), along = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - along * along));
  const p = pole.clone(); p.sub(n.clone().multiplyScalar(p.dot(n))).normalize(); const E = S.clone().addScaledVector(n, along).addScaledVector(p, h), side = p.clone().cross(n);
  aimWorld(L.hip, E.clone().sub(S), side); L.hip.updateWorldMatrix(false, false); aimWorld(L.kn, S.clone().addScaledVector(n, d).sub(E), side); L.kn.updateWorldMatrix(false, false);
  const F = fwd.clone().setZ(0).normalize(), sd = F.clone().negate().cross(V3(0, 0, 1)), dn = V3(0, 0, -1); if (pitch) { const ax = sd.clone().normalize(); dn.applyAxisAngle(ax, -pitch); } aimWorld(L.an, dn, sd); L.an.updateWorldMatrix(false, false);
  return S.clone().addScaledVector(n, d).distanceTo(W);
}
/** Turn the head and neck together towards a world point; the eyes follow it in setFace. k: 0 not at all … 1 fully. */
export function aimHead(J, target, k = 1, neckShare = 0.4) { J.chest.updateWorldMatrix(true, false); const base = J.neck.getWorldPosition(V3()); base.z += 0.17; const l = J.chest.worldToLocal(target.clone()).sub(J.chest.worldToLocal(base)), yaw = Math.atan2(l.x, -l.y), pitch = Math.atan2(l.z, Math.hypot(l.x, l.y)); const q = Q().setFromEuler(new THREE.Euler(0, 0, yaw * k)).multiply(Q().setFromEuler(new THREE.Euler(-pitch * k, 0, 0))), qn = Q().slerp(q, neckShare); J.neck.quaternion.copy(qn); J.head.quaternion.copy(qn.clone().invert().multiply(q)); J.head.updateWorldMatrix(true, false); }
/** Where the lips are now and which way they face: the plume's source, read from the head's own transform. */
export function lipFrame(J) { J.mouth.updateWorldMatrix(true, false); const p = V3().setFromMatrixPosition(J.mouth.matrixWorld), e = J.head.matrixWorld.elements, d = V3(-e[4], -e[5], -e[6]).normalize(); return { p: p.addScaledVector(d, 0.006), d }; }
/** A person sat on a seat: pelvis on the seat, soles on the floor at foot targets, knees forward. o: x,y,floor,seat,yaw,lean(forward),side,twist,feet:{l,r} world soles */
export function sitPose(P, o) { const { root, J } = P; legSpec(J); restPose(J); root.position.set(o.x, o.y, o.floor ?? 0); root.rotation.z = o.yaw ?? 0; J.pelvis.position.set(0, 0, o.seat + J.seatDrop); J.pelvis.rotation.set(o.pelvisX ?? 0.05, 0, 0); J.spine.rotation.set(o.lean ?? 0, o.side ?? 0, (o.twist ?? 0) * 0.5); J.chest.rotation.set((o.lean ?? 0) * 0.6, (o.side ?? 0) * 0.6, (o.twist ?? 0) * 0.5); root.updateMatrixWorld(true); const fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), o.yaw ?? 0), errs = {}; for (const k of ['l', 'r']) { const s = k === 'l' ? 1 : -1, sole = o.feet?.[k] ?? root.localToWorld(V3(s * 0.13, -0.42, 0)).setZ(o.floor ?? 0); errs[k] = plantFoot(J, k, sole, fw.clone().add(V3(fw.y * s * -0.12, fw.x * s * 0.12, 0.3)), o.toe?.[k] ?? fw); } return errs; }
/** A person standing or walking: pelvis height from the leg, soles where given. */
export function standPose(P, o) { const { root, J } = P; legSpec(J); restPose(J); root.position.set(o.x, o.y, o.floor ?? 0); root.rotation.z = o.yaw ?? 0; J.pelvis.position.set(0, 0, (o.height ?? J.standZ - 0.02)); J.pelvis.rotation.set(o.pelvisX ?? 0, o.pelvisY ?? 0, o.pelvisZ ?? 0); J.spine.rotation.set(o.lean ?? 0, o.side ?? 0, (o.twist ?? 0) * 0.5); J.chest.rotation.set((o.lean ?? 0) * 0.6, (o.side ?? 0) * 0.6, (o.twist ?? 0) * 0.5); root.updateMatrixWorld(true); const fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), o.yaw ?? 0), errs = {}; for (const k of ['l', 'r']) { const s = k === 'l' ? 1 : -1, sole = o.feet?.[k] ?? root.localToWorld(V3(s * 0.11, 0, 0)).setZ(o.floor ?? 0); errs[k] = plantFoot(J, k, sole, fw.clone().add(V3(0, 0, 0.25)), o.toe?.[k] ?? fw, o.pitch?.[k] ?? 0); } return errs; }
/** Fingers softly curled by c; thumb with them. */
export function softHand(hand, c = 0.45, th = 0.3, op = 0.3) { const s = hand.s; hand.fingers.forEach((f, i) => curlFinger(f, c + i * 0.05, 0, s)); curlThumb(hand.thumb, th, op, s); }
export function flatHand(hand) { const s = hand.s; hand.fingers.forEach((f, i) => curlFinger(f, 0.08 + i * 0.02, (i - 1.5) * 0.05, s)); curlThumb(hand.thumb, 0.1, 0.7, s); }
export function fistHand(hand) { const s = hand.s; hand.fingers.forEach((f, i) => curlFinger(f, 1.15 + i * 0.03, 0, s)); curlThumb(hand.thumb, 0.85, 0.5, s); }
/** A hand resting palm-down at a world point on a surface, fingers along fwd, elbow out and back. */
export function restHand(J, k, W, fwd, out, o = {}) { const A = J.arm[k]; solveArm(J, k, W, W.clone().addScaledVector(out, 0.6).add(V3(0, 0.4, 0.1)), fwd, V3(0, 0, -1)); softHand(A.hand, o.c ?? 0.32, o.th ?? 0.22, o.op ?? 0.45); }
/** The mouth during a whisper: a small parted shape from the performance's own loudness, and closed again after. */
export function whisperOpen(env) { return 0.12 + 0.34 * env; }
/** Tears: k 0 none … 1 fully out, sliding from the lower lid down the cheek. */
export function setTears(J, k) { for (const key of ['l', 'r']) { const T = J.tears?.[key]; if (!T) continue; T.m.visible = k > 0.02; const a = clamp(k * 2), b = clamp(k * 2 - 1); T.m.position.copy(T.a.p).lerp(T.b.p, b).addScaledVector(T.a.n, 0.005); T.m.scale.setScalar(0.35 + 0.65 * a); } }
export { padWorld, restPose, setFace, solveArm };
