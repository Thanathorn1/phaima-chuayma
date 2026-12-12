// EP2 part C: small helpers shared by the desk, window and bed shots. Hands placed flat on a surface (with the miss measured), a soft rag that lies under
// the hand, a canvas "film" (dust, grime) that clears only where a stamp has passed, and the posture search that leans her just far enough to reach.
import { THREE, toon } from '/pp/gl.js';
import { V3, clamp, solveArm, standPose } from '/pp/rig.js';
import { curlFinger, curlThumb, padWorld } from '/pp/beam.js';

export const ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a))), lerpV = (a, b, k) => a.clone().lerp(b, k);
export const wpos = (o) => { o.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(o.matrixWorld); };
export const r4 = (x) => +(+x).toFixed(4);
export const PALM = 0.013, PALM_IN = 0.046; // half the palm's thickness; palm centre from the wrist along the fingers (beam.js buildHand)

/** Fingers lying flat along the palm (a hand pressing a cloth onto a surface), thumb alongside. */
export function flatOn(hand, c = 0.03) { const s = hand.s; hand.fingers.forEach((f, i) => curlFinger(f, c + i * 0.01, (i - 1.5) * 0.04, s)); curlThumb(hand.thumb, 0.08, 0.55, s); }
/**
 * Palm flat on a surface: the palm's centre lands on C (on the surface, outward normal N), fingers along fwd, elbow towards pole. Returns the wrist miss (m):
 * 0 when the arm reaches; anything larger means the palm would float above the surface by about that much.
 */
export function palmOn(P, k, C, N, fwd, pole, { curl = 0.03 } = {}) { const J = P.J, A = J.arm[k], f = fwd.clone().sub(N.clone().multiplyScalar(fwd.dot(N))).normalize(), W = C.clone().addScaledVector(f, -PALM_IN).addScaledVector(N, PALM);
  solveArm(J, k, W, pole, f, N.clone().negate()); flatOn(A.hand, curl); A.wr.updateWorldMatrix(true, true); return wpos(A.wr).distanceTo(W); }
/** How far the hand's finger pads and palm sit above (+) or inside (−) a plane: the smallest signed distance. */
export function handClear(P, k, C, N) { const A = P.J.arm[k], s = A.s; let m = Infinity; for (const f of [...A.hand.fingers, A.hand.thumb]) m = Math.min(m, padWorld(f, s).sub(C).dot(N)); return m; }
/** Shoulder (world) of arm k. */
export const shoulder = (P, k) => wpos(P.J.arm[k].sh);
/** The wrist position a target needs is within the arm (0.27 + 0.245, a little slack kept so the elbow never locks straight). */
export const REACH = 0.5;

/**
 * Stand her with the smallest forward lean (and knee bend) that lets every wrist target be reached: lean grows smoothly with how far the targets are, so it is
 * still a pure function of the targets. base: standPose options; need: [[k, W]] wrist points. Returns { lean, over } (over: how far the worst target is still
 * out of reach after the lean, 0 when all reach).
 */
export function leanTo(P, base, need, { max = 0.95, hip = 0.45, dip = 0.12 } = {}) { const pose = (l) => { const e = l / max; standPose(P, { ...base, lean: (base.lean ?? 0) + l * (1 - hip), pelvisX: (base.pelvisX ?? 0) + l * hip, height: (base.height ?? P.J.standZ - 0.02) - dip * e * e }); P.root.updateMatrixWorld(true); };
  const worst = () => Math.max(...need.map(([k, W]) => shoulder(P, k).distanceTo(W) - REACH)); let lo = 0, hi = max; pose(0); if (worst() <= 0) return { lean: 0, over: 0 };
  pose(max); if (worst() > 0) return { lean: max, over: worst() }; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; pose(m); if (worst() > 0) lo = m; else hi = m; } pose(hi); return { lean: hi, over: 0 }; }

// ---- a rag: a small square of cloth that lies on a surface under the palm (or bunches in a hand)
export function makeRag(color = '#4fa3c7', w = 0.2, h = 0.15, n = 12) { const g = new THREE.PlaneGeometry(w, h, n, n), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true; m.userData = { w, h, n, base: Float32Array.from(g.getAttribute('position').array) }; m.matrixAutoUpdate = true; return m; }
/** Lay the rag on a surface: centre C, outward normal N, its long side along U. bunch 0 flat … 1 gathered under the palm (edges lift, cloth draws in). */
export function poseRag(m, C, N, U, { bunch = 0.25, seed = 0 } = {}) { const p = m.geometry.getAttribute('position'), b = m.userData.base, n = N.clone().normalize(), u = U.clone().sub(n.clone().multiplyScalar(U.dot(n))).normalize(), v = n.clone().cross(u);
  m.position.copy(C); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n)); m.updateMatrixWorld(true);
  for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], r = Math.hypot(x / (m.userData.w / 2), y / (m.userData.h / 2)), k = 1 - 0.32 * bunch * Math.min(1, r);
    // edges lift off the surface a little (never below it): a soft wave along the hem plus the gathered middle
    const z = 0.002 + bunch * 0.022 * Math.max(0, r - 0.45) ** 1.5 + 0.003 * (0.5 + 0.5 * Math.sin(x * 70 + seed) * Math.sin(y * 55 + seed * 1.7)) + 0.006 * bunch * Math.max(0, Math.sin(x * 38 + seed));
    p.setXYZ(i, x * k, y * k, z); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }
/** Rag bunched in a hand in the air (between surfaces): gathered round a centre, hanging a little along −z. */
export function hangRag(m, C, U, { seed = 0 } = {}) { const p = m.geometry.getAttribute('position'), b = m.userData.base; m.position.copy(C); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(U.clone().normalize(), V3(0, 0, 1).cross(U).normalize(), V3(0, 0, 1)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))); m.updateMatrixWorld(true);
  for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1]; p.setXYZ(i, x * 0.45 + 0.008 * Math.sin(y * 60 + seed), y * 0.6 - 0.02, 0.012 * Math.sin(x * 45 + seed) + 0.01 * Math.cos(y * 30)); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }

// ---- a film over a surface (dust, grime): drawn on a canvas once per frame from the list of stamps the tool has made so far
/** A plane (w × h metres) whose canvas texture is redrawn on demand. draw(x, W, H) paints the dirty film; clear(x, stamps) erases where the tool passed. */
export function film(w, h, px, py, paint) { const c = document.createElement('canvas'); c.width = px; c.height = py; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  // the clean film is painted once and kept; each frame copies it and erases the tool's stamps
  const base = document.createElement('canvas'); base.width = px; base.height = py; paint(base.getContext('2d'), px, py); let key = null;
  m.userData.set = (k, stamps = []) => { if (k === key) return; key = k; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, px, py); x.drawImage(base, 0, 0); x.globalCompositeOperation = 'destination-out';
    for (const s of stamps) { x.save(); x.translate(s.u * px, (1 - s.v) * py); x.rotate(-(s.a ?? 0)); x.globalAlpha = s.k ?? 1; const rw = s.w * px / w, rh = s.h * py / h, g = x.createRadialGradient(0, 0, 0, 0, 0, Math.max(rw, rh) / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.75, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, rw / 2, rh / 2, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
    x.globalCompositeOperation = 'source-over'; t.needsUpdate = true; };
  m.userData.set('full'); return m; }

export { THREE, toon, V3, clamp, curlFinger, curlThumb, padWorld };

// ---- moving a hand between two contacts: each contact is a function that poses the arm; in between, the wrist travels on a raised arc and turns smoothly
const Qw = (o) => { o.updateWorldMatrix(true, false); const q = new THREE.Quaternion(); o.matrixWorld.decompose(V3(), q, V3()); return q; };
function capture(A) { const digits = [...A.hand.fingers, A.hand.thumb], q = []; for (const d of digits) for (const s of d.segs) q.push(s.quaternion.clone()); return { W: wpos(A.wr), q: Qw(A.wr), d: q }; }
/**
 * Pose arm k by contact a (w = 0), contact b (w = 1) or the travel between them (the wrist on an arc lifted by `lift`, its turn slerped, the fingers blended).
 * a, b: () => error (they pose the arm themselves). Returns the error of the contact in force (null while travelling).
 */
export function blendArm(P, k, a, b, w, pole, lift = 0.06) { if (w <= 0) return a(); if (w >= 1) return b(); const A = P.J.arm[k], s = A.s; a(); const ca = capture(A); b(); const cb = capture(A);
  const e = ease(w), W = ca.W.clone().lerp(cb.W, e).add(V3(0, 0, lift * Math.sin(Math.PI * e))), q = ca.q.clone().slerp(cb.q, e), x = V3(1, 0, 0).applyQuaternion(q), z = V3(0, 0, 1).applyQuaternion(q);
  solveArm(P.J, k, W, pole, z.clone().negate(), x.clone().multiplyScalar(-s)); const el = A.el; el.updateWorldMatrix(true, false); A.wr.quaternion.copy(Qw(el).invert().multiply(q)); A.wr.updateWorldMatrix(true, true);
  const digits = [...A.hand.fingers, A.hand.thumb]; let i = 0; for (const d of digits) for (const sg of d.segs) { sg.quaternion.copy(ca.d[i]).slerp(cb.d[i], e); i++; } A.wr.updateWorldMatrix(true, true); return null; }
/** The default elbow direction for arm k of a person: out to the side, back and down. */
export function poleOf(P, k, out = 0.35, back = 0.25, down = 0.35) { const s = P.J.arm[k].s, r = P.root; r.updateMatrixWorld(true); const side = V3(s, 0, 0).applyQuaternion(r.quaternion), bk = V3(0, 1, 0).applyQuaternion(r.quaternion); return shoulder(P, k).addScaledVector(side, out).addScaledVector(bk, back).add(V3(0, 0, -down)); }
/** Distance from a point to a segment AB. */
export const segDist = (p, A, B) => { const ab = B.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / ab.lengthSq()); return A.clone().addScaledVector(ab, t).distanceTo(p); };
/** A hooked grip on a bar (A–B, radius r): the gap between the bar's surface and the nearest phalanx of the index … ring fingers (0 = touching, < 0 inside). */
export function barGap(A, a, b, r) { let m = Infinity; for (const f of A.hand.fingers.slice(0, 3)) { const pts = [...f.segs.map(wpos), wpos(f.tip)]; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j <= 4; j++) { const p = pts[i].clone().lerp(pts[i + 1], j / 4); m = Math.min(m, segDist(p, a, b) - r - f.r); } } return m; }
