// NARA REUNION EP2: her arms never go through her own body (owner 2026-11-14: "her hand overlaps the saggy belly", "her hand overlaps her leg — make it realistic").
// The shots pose her arms by two-bone IK (solveArm), which knows nothing of her large, soft body, so a forearm can cut through the belly and a hanging hand can sink
// into a thigh. Just before every picture (J.beforeDraw, called by stage.js), each arm is checked against her body and corrected the way a real person moves:
//   1. the elbow swings outward around the shoulder–wrist line (the hand keeps its exact place and grip, so contacts the shot solved stay true);
//   2. only if that cannot clear it — a hand or forearm that is itself inside the body — the wrist is pushed out to the body's surface (at most 7 cm) and the arm
//      re-solved with the same hand orientation, then step 1 runs again (at most 8 cm in all). A phone in that hand moves with it, so it never floats.
// The body: her tee's own surface as a radial table (chest space: the bust, the rolls, the hanging belly), her thighs as capsules and her seat/hips as spheres
// (the sizes cast.js gives them). The result of each correction is kept on J.clearMarks for the shots' marks.
import { THREE } from '/pp/gl.js';
import { solveArm } from '/pp/beam.js';
import { aimWorld } from '/pp/rig.js';
import { getStage } from '/pp/stage.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z0 = -0.42, DZ = 0.02, NB = 34, NA = 72;
/** The tee surface as a table: the largest radius (from the chest's z axis) in each height band and direction. */
function torsoTable(geo) { const p = geo.getAttribute('position'), T = new Float32Array(NB * NA), v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const b = Math.floor((v.z - Z0) / DZ), a = Math.floor(((Math.atan2(v.y, v.x) / (Math.PI * 2) + 1) % 1) * NA); if (b < 0 || b >= NB) continue; const r = Math.hypot(v.x, v.y); if (r > T[b * NA + a]) T[b * NA + a] = r; }
  for (let b = 0; b < NB; b++) for (let a = 0; a < NA; a++) if (!T[b * NA + a]) T[b * NA + a] = Math.max(T[b * NA + (a + 1) % NA], T[b * NA + (a + NA - 1) % NA]); return T; }

export function installArmClear(J) { const T = torsoTable(J.chest.children[0].geometry), cm = new THREE.Matrix4(), cmi = new THREE.Matrix4(), q = V3(), tmp = V3();
  // seat and hips (pelvis space) as spheres, the crotch, and the thighs (hip space, along −z) as capsules — the PANTS shapes cast.js builds for her
  const SPH = [[0.08, 0.085, -0.035, 0.13], [-0.08, 0.085, -0.035, 0.13], [0.15, 0, -0.05, 0.105], [-0.15, 0, -0.05, 0.105], [0, 0.11, -0.02, 0.112]];
  /** How deep a ball of radius r at world point p sits inside her body, and the way out (world). */
  function depth(p, r) { let best = { d: -1, n: null };
    q.copy(p).applyMatrix4(cmi); const b = Math.floor((q.z - Z0) / DZ); if (b >= 0 && b < NB) { const ang = Math.atan2(q.y, q.x), a = Math.floor(((ang / (Math.PI * 2) + 1) % 1) * NA), R = Math.max(T[b * NA + a], T[b * NA + (a + 1) % NA], T[b * NA + (a + NA - 1) % NA]), h = Math.hypot(q.x, q.y), d = R + r - h;
      if (d > best.d) best = { d, n: V3(Math.cos(ang), Math.sin(ang), 0).transformDirection(cm) }; }
    for (const [x, y, z, rr] of SPH) { const c = J.pelvis.localToWorld(tmp.set(x, y, z)), v = p.clone().sub(c), d = rr + r - v.length(); if (d > best.d) best = { d, n: v.normalize() }; }
    for (const k of ['l', 'r']) { const H = J.leg[k].hip, A = H.localToWorld(V3(0, 0, -0.03)), B = H.localToWorld(V3(0, 0, -0.29)), ab = B.clone().sub(A), t = Math.min(1, Math.max(0, p.clone().sub(A).dot(ab) / ab.lengthSq())), c = A.addScaledVector(ab, t), v = p.clone().sub(c), d = 0.12 + r - v.length(); if (d > best.d) best = { d, n: v.normalize() }; }
    return best; }
  const SEG = (S, E, W) => { const out = []; for (const t of [0.5, 0.65, 0.8, 0.92]) out.push([S.clone().lerp(E, t), 0.052]); for (const t of [0.0, 0.2, 0.4, 0.6, 0.8, 1.0]) out.push([E.clone().lerp(W, t), 0.043]); return out; };
  const worst = (pts) => { let w = { d: -1 }; for (const [p, r] of pts) { const x = depth(p, r); if (x.d > w.d) w = { ...x, p }; } return w; };
  function arm(k) { const A = J.arm[k], s = A.s, mk = { swivel: 0, push: 0, residual: 0 }; A.wr.updateWorldMatrix(true, true);
    for (let it = 0; it < 3; it++) { const S = V3().setFromMatrixPosition(A.sh.matrixWorld), E = V3().setFromMatrixPosition(A.el.matrixWorld), W = V3().setFromMatrixPosition(A.wr.matrixWorld), qW = new THREE.Quaternion(); A.wr.getWorldQuaternion(qW);
      const handPts = [[A.wr.localToWorld(V3(0, 0, -0.045)), 0.03], [A.wr.localToWorld(V3(0, 0, -0.095)), 0.026]], now = worst([...SEG(S, E, W), ...handPts]); if (now.d <= 0.002) { mk.residual = 0; break; }
      // 1. swing the elbow round the shoulder–wrist line: the smallest swing that clears, with a penalty for lifting the elbow above the shoulder
      const n = W.clone().sub(S).normalize(); let pick = { cost: Infinity, phi: 0, E }; for (let i = 0; i <= 16; i++) { const phi = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12), E2 = E.clone().sub(S).applyAxisAngle(n, phi).add(S), w = worst(SEG(S, E2, W)), cost = Math.max(0, w.d) * 40 + Math.abs(phi) * 0.02 + (E2.z > S.z - 0.04 ? 1 : 0); if (cost < pick.cost) pick = { cost, phi, E: E2 }; }
      if (pick.phi !== 0) { const E2 = pick.E, pole = E2.clone().sub(S); pole.sub(n.clone().multiplyScalar(pole.dot(n))).normalize(); const side = pole.clone().cross(n); aimWorld(A.up, E2.clone().sub(S), side); A.up.updateWorldMatrix(true, false); aimWorld(A.el, W.clone().sub(E2), side); A.el.updateWorldMatrix(true, false);
        const pq = new THREE.Quaternion(); A.el.getWorldQuaternion(pq); A.wr.quaternion.copy(pq.invert().multiply(qW)); A.wr.updateWorldMatrix(false, true); mk.swivel += pick.phi; }
      const E3 = V3().setFromMatrixPosition(A.el.matrixWorld), left = worst([...SEG(S, E3, W).slice(6), ...[[A.wr.localToWorld(V3(0, 0, -0.045)), 0.03], [A.wr.localToWorld(V3(0, 0, -0.095)), 0.026]]]); mk.residual = Math.max(0, worst(SEG(S, E3, W)).d, left.d);
      if (left.d <= 0.004 || mk.push >= 0.08) break;
      // 2. the hand or the end of the forearm is itself inside: move the wrist out to the surface (same hand orientation) and try again
      const push = Math.min(0.07, 0.08 - mk.push, left.d + 0.006), palm0 = A.wr.localToWorld(V3(0, 0, -0.05)), W2 = W.clone().addScaledVector(left.n, push), hd = V3(0, 0, -1).applyQuaternion(qW), palm = V3(-s, 0, 0).applyQuaternion(qW);
      solveArm(J, k, W2, E3.clone().addScaledVector(left.n, push), hd, palm); { const pq = new THREE.Quaternion(); A.el.getWorldQuaternion(pq); A.wr.quaternion.copy(pq.invert().multiply(qW)); A.wr.updateWorldMatrix(false, true); } mk.push += push;
      // the phone travels with the hand that holds it (within 15 cm of the palm before the move)
      const ph = getStage().sets.room?.phone; if (ph?.visible) { const pp = V3().setFromMatrixPosition(ph.matrixWorld); if (pp.distanceTo(palm0) < 0.15) { ph.position.add(A.wr.localToWorld(V3(0, 0, -0.05)).sub(palm0)); ph.updateMatrixWorld(true); mk.carried = 'phone'; } } }
    mk.swivel = +mk.swivel.toFixed(3); mk.push = +mk.push.toFixed(4); mk.residual = +mk.residual.toFixed(4); return mk; }
  J.armClear = () => { J.chest.updateWorldMatrix(true, true); cm.copy(J.chest.matrixWorld); cmi.copy(cm).invert(); J.pelvis.updateWorldMatrix(true, true); J.clearMarks = { l: arm('l'), r: arm('r') }; return J.clearMarks; };
  const prev = J.beforeDraw; J.beforeDraw = () => { prev?.(); J.armClear(); }; }
