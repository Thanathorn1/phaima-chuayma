// NARA REUNION EP2, part G props: the bug-spray can (a plain, made-up can: no brand), its mist, the cartoon cockroaches, the falling dead lice, and the
// one-hand can grip. Everything sits in its own set ('gprops'), hidden by every shot's show(); only part G's shots turn pieces on. Every pose is a function
// of the shot's own time, so a frame depends only on its index.
import { THREE } from '/pp/gl.js';
import { addSet, show, getStage } from '/pp/stage.js';
import { mat, ell, lathe, padWorld, curlFinger, curlThumb, solveArm } from '/pp/beam.js';
import { room } from '/pp/shots.js';
import { setClock } from '/pp/room.js';
import { applyState, clockAt, dayK } from '/pp/state.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, k) => a + (b - a) * k;
export const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** The room by day (the same as shots-ep2.js dayRoom; repeated here so this part never imports the registry that imports it). */
export function dayRoomG(id, t, d, { cast = ['nara'], cut = [], k = 0 } = {}) { const min = clockAt(id, d > 0 ? t / d : 0), s = show({ where: 'room', cast, cut, mood: 'day', dayK: dayK(min) }), rm = room(); setClock(rm, min); const st = applyState(rm, id, k); return { s, rm, min, st }; }

// ---- the can (local: +z up its axis, base at z 0; the nozzle faces +x) ---------------------------------------------------------------------------------
export const CAN = { r: 0.031, body: 0.15, top: 0.184, nozzle: V3(0.0135, 0, 0.1775), pad: V3(-0.002, 0, 0.184) };
function labelTex() { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#2e7a4c'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#f4f1e6'; x.fillRect(0, 70, 512, 120); x.fillStyle = '#e8c640'; x.fillRect(0, 60, 512, 10); x.fillRect(0, 190, 512, 10);
  // a made-up pictogram, twice round the can: a bug under a red no-sign
  for (const cx of [128, 384]) { x.fillStyle = '#3a2414'; x.beginPath(); x.ellipse(cx, 130, 16, 26, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, 98, 9, 0, 7); x.fill(); x.strokeStyle = '#3a2414'; x.lineWidth = 4;
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(cx + s * 12, 130 + k * 12); x.lineTo(cx + s * 30, 122 + k * 16); x.stroke(); }
    x.strokeStyle = '#d23a2e'; x.lineWidth = 9; x.beginPath(); x.arc(cx, 130, 44, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx - 31, 99); x.lineTo(cx + 31, 161); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function buildCan() { const g = new THREE.Group(), add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const body = new THREE.Mesh(new THREE.CylinderGeometry(CAN.r, CAN.r, CAN.body, 32, 1, true).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ map: labelTex() })); add(body, 0, 0, CAN.body / 2);
  add(new THREE.Mesh(new THREE.CircleGeometry(CAN.r, 32), mat('#8c9096')), 0, 0, 0.0005).rotation.x = Math.PI;
  add(new THREE.Mesh(lathe([[CAN.r, 0], [CAN.r - 0.001, 0.007], [0.024, 0.015], [0.013, 0.02], [0.012, 0.021]]), mat('#c9ccd2')), 0, 0, CAN.body);
  add(new THREE.Mesh(new THREE.TorusGeometry(CAN.r - 0.0005, 0.0018, 8, 32), mat('#aeb2b8')), 0, 0, CAN.body);
  const act = new THREE.Group(); g.add(act); act.position.z = CAN.body + 0.016; // the actuator (presses down 2 mm when sprayed)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0128, 0.017, 24).rotateX(Math.PI / 2), mat('#f2f2ee')); cap.position.z = 0.0085; cap.castShadow = true; act.add(cap);
  const dip = new THREE.Mesh(new THREE.CircleGeometry(0.008, 20), mat('#dcdcd6')); dip.position.set(-0.002, 0, 0.0172); act.add(dip);
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 12).rotateZ(Math.PI / 2), mat('#2a2c30')); noz.position.set(0.0122, 0, 0.0115); act.add(noz);
  g.userData = { act }; return g; }

// ---- the mist: soft droplets streaming out of the nozzle in a cone; a droplet that would reach a surface stops there and fades --------------------------
function dotTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; }
const MIST_N = 1100;
function buildMist() { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MIST_N * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MIST_N * 3), 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.028, map: dotTex(), vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true, toneMapped: false })); m.frustumCulled = false; return m; }

// ---- a cartoon cockroach (local: head along +y, back up +z, origin at the body's centre 7 mm above the floor) --------------------------------------------
export const ROACH_H = 0.0075, ROACH_K = 1.45; // a cartoon roach, drawn 1.45× life size (about 6.5 cm) so it reads on a phone
function tube(pts, r, color) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 5, false), mat(color)); }
function buildRoach() { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; body.add(m); return m; };
  add(new THREE.Mesh(ell(0.0115, 0.019, 0.0052, 20), mat('#5e3018')), 0, -0.006, 0.0005);
  for (const s of [-1, 1]) { const w = add(new THREE.Mesh(ell(0.0068, 0.0185, 0.0022, 14), mat('#8a4b22')), s * 0.0052, -0.0055, 0.0042); w.rotation.z = s * 0.06; }
  add(new THREE.Mesh(ell(0.0035, 0.016, 0.0008, 8), mat('#c9895a')), 0.0042, -0.004, 0.0062); // a sheen on the wing
  add(new THREE.Mesh(ell(0.0108, 0.0072, 0.0042, 18), mat('#7a4220')), 0, 0.0128, 0.0018);
  add(new THREE.Mesh(ell(0.0046, 0.0042, 0.0036, 12), mat('#2e1a0e')), 0, 0.0205, 0.0);
  const ants = []; for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.0022, 0.0235, 0.0012); body.add(a); a.add(tube([V3(0, 0, 0), V3(s * 0.006, 0.014, 0.003), V3(s * 0.016, 0.03, 0.002), V3(s * 0.026, 0.042, -0.002)], 0.00042, '#2e1a0e')); ants.push(a); }
  for (const s of [-1, 1]) { const c = tube([V3(s * 0.003, -0.024, 0), V3(s * 0.006, -0.031, 0.0005)], 0.0006, '#3a2212'); body.add(c); }
  // legs: three a side, each a femur up and out then a tibia down to the floor (the tip at local z = −ROACH_H when the body stands)
  const legs = []; [[0.011, 0.006, 0.012], [0.002, 0.0, 0.0], [-0.008, -0.012, -0.016]].forEach(([y0, y1, y2], i) => { for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 0.0065, y0, -0.001); body.add(p);
    const knee = V3(s * 0.011, y1 - y0, 0.0045), tip = V3(s * (0.019 + 0.002 * i), y2 - y0, -ROACH_H + 0.001); p.add(tube([V3(0, 0, 0), knee.clone().multiplyScalar(0.5).add(V3(0, 0, 0.0015)), knee], 0.0009, '#3a2212')); p.add(tube([knee, knee.clone().lerp(tip, 0.5).add(V3(s * 0.001, 0, 0.001)), tip], 0.00065, '#3a2212'));
    legs.push({ p, s, i, tip }); } });
  g.userData = { body, legs, ants }; return g; }
/**
 * Pose a roach. o: { p (floor point), yaw (heading), run (walk phase, radians), flip (0 on its feet … 1 on its back), kick (leg twitch 0…1), t }.
 * Returns the lowest leg tip's height above the floor (contact check while it walks).
 */
export function poseRoach(r, { p, yaw, run = 0, flip = 0, kick = 0, t = 0, seed = 0 }) { const { body, legs, ants } = r.userData; r.visible = true; r.position.copy(p); r.rotation.set(0, 0, yaw);
  // flipping: rolls about its long axis with a small hop; on its back the body rests on the wings (centre ROACH_H − 1.5 mm above the floor)
  const hop = 0.012 * Math.sin(Math.PI * clamp(flip)), roll = Math.PI * sm(0, 1, flip); body.rotation.set(0, roll, 0); body.position.set(0, 0, ROACH_H + hop - 0.0015 * sm(0.7, 1, flip));
  legs.forEach((L) => { const ph = run + (L.i % 2 === (L.s > 0 ? 0 : 1) ? 0 : Math.PI), sw = flip < 0.5 ? 0.38 * Math.sin(ph) : 0, lift = flip < 0.5 ? Math.max(0, Math.cos(ph)) * 0.25 : 0;
    // on its back the legs fold up over the belly and twitch
    const tw = kick * (0.5 * Math.sin(t * 38 + L.i * 2.1 + seed) + 0.3 * Math.sin(t * 23 + L.s + seed)), fold = sm(0.4, 1, flip) * 0.9;
    L.p.rotation.set(0, -L.s * (lift + fold + tw * 0.6), sw + tw * 0.3); });
  ants.forEach((a, k) => a.rotation.set(0.15 * Math.sin(t * 7 + k * 2 + seed) * (1 - sm(0.8, 1, flip)) + kick * 0.2 * Math.sin(t * 31 + k), 0, 0.2 * Math.sin(t * 5.3 + k + seed)));
  r.updateMatrixWorld(true); if (flip > 0.01) return null; let lo = 9; legs.forEach((L) => { const w = L.tip.clone(); L.p.localToWorld(w); lo = Math.min(lo, w.z); }); return lo; }

// ---- a dead louse (world space, for the ones the spray knocks out of her hair) --------------------------------------------------------------------------
function buildLouse() { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.0022, 0.0034, 0.0014), mat('#6b4a2c'))); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.00035, 0.00035, 0.003, 4), mat('#4a3020')); l.position.set(s * 0.0026, k * 0.0013, 0.0004); l.rotation.z = s * (1.2 + k * 0.25); l.rotation.y = s * 0.5; g.add(l); } return g; }

addSet('gprops', (S) => { const g = new THREE.Group(); S.scene.add(g);
  const can = buildCan(); g.add(can); const mist = buildMist(); g.add(mist); const roaches = []; for (let i = 0; i < 4; i++) { const r = buildRoach(); r.scale.setScalar(ROACH_K); g.add(r); roaches.push(r); }
  const lice = []; for (let i = 0; i < 6; i++) { const l = buildLouse(); l.scale.setScalar(2.2); g.add(l); lice.push(l); }
  // a dark shadow line at the foot of the kitchen cupboards (the gap the roaches come out of)
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.018), new THREE.MeshBasicMaterial({ color: '#2a2018', transparent: true, opacity: 0.75, depthWrite: false })); gap.rotation.set(Math.PI / 2, Math.PI / 2, 0); gap.position.set(0.6015, 3.2, 0.009); g.add(gap);
  // her own tear drops for r203 (the head's J.tears are not reset between shots, so part G never touches them)
  const tears = [0, 1].map(() => { const m = new THREE.Mesh(ell(0.0065, 0.004, 0.0105, 12), new THREE.MeshToonMaterial({ color: '#9fdcf5', emissive: '#3f8fb5', emissiveIntensity: 0.4 })); g.add(m); return m; });
  const all = [can, mist, gap, ...roaches, ...lice, ...tears];
  return { g, can, mist, roaches, lice, gap, tears, show() { all.forEach((m) => (m.visible = false)); } }; });
export const gp = () => getStage().sets.gprops;

/** The mist at time t: rate of new droplets while `on` (0…1), from nozzle n along d; floor (z 0) and an optional sphere ({c, r}) stop droplets. Returns how many show. */
export function poseMist(t, emit, { spread = 0.2, speed = 1.6, life = 0.7, floorZ = 0.002, stop = null, clip = null, tint = [0.93, 0.97, 1.0] } = {}) { const m = gp().mist, P = m.geometry.attributes.position, C = m.geometry.attributes.color; let shown = 0;
  for (let i = 0; i < MIST_N; i++) { const born = (i + hash(i) * 0.9) / MIST_N * 4.5, age = t - born; // droplets are born on a fixed schedule; each lives `life` s
    let ok = age >= 0 && age < life; const src = ok ? emit(born) : null; ok = ok && src && src.on > hash(i + 7);
    if (!ok) { P.setXYZ(i, 0, 0, -50); continue; }
    const { n, d } = src, a = hash(i + 1) * Math.PI * 2, rr = spread * Math.sqrt(hash(i + 2)), u = V3(-d.y, d.x, 0); if (u.lengthSq() < 1e-6) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u).normalize();
    const dir = d.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(v, Math.sin(a) * rr).normalize(), sp = speed * (0.75 + 0.5 * hash(i + 3)), drag = 2.2, s = sp * (1 - Math.exp(-drag * age)) / drag;
    const p = n.clone().addScaledVector(dir, s).add(V3(0, 0, -0.08 * age * age)); let k = 1;
    if (p.z < floorZ) { p.z = floorZ + 0.001 * hash(i + 4); k = 0.7; } if (clip) clip(p); if (stop) { const q = p.clone().sub(stop.c), L = q.length(); if (L < stop.r) p.copy(stop.c).addScaledVector(q.normalize(), stop.r); }
    P.setXYZ(i, p.x, p.y, p.z); const fade = Math.min(1, age * 8) * (1 - age / life) * k; C.setXYZ(i, tint[0] * fade, tint[1] * fade, tint[2] * fade); shown++; }
  P.needsUpdate = true; C.needsUpdate = true; m.visible = shown > 0; m.material.blending = THREE.AdditiveBlending; return shown; }

// ---- the grip: the can sits in the right hand (palm on its back, three fingers round its front, the thumb round the far side, the index pad on the actuator)
// The can's place in the hand is fixed (wrist-local), so the hand is solved once for where the nozzle must point, and the can then follows the wrist.
const GRIP = { off: 0.0445, yT: -0.052, zc: -0.074 };
/** The can's pose in the wrist's frame for hand side s. */
function canLocal(s) { const X = V3(-s, 0, 0), Z = V3(0, -1, 0), Y = Z.clone().cross(X), O = V3(-s * GRIP.off, GRIP.yT + CAN.top, GRIP.zc); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(O); }
/**
 * Put the can's nozzle at Pn spraying along D, the can's axis tilted towards `up`; hand k grips it. press: 0…1 (the index presses the actuator 2 mm).
 * Returns contact errors: wrist reach, index pad → actuator top, each wrapping digit → can surface.
 */
export function gripCan(J, k, Pn, D, up, pole, { press = 0 } = {}) { const A = J.arm[k], H = A.hand, s = A.s, can = gp().can; can.visible = true;
  const d = D.clone().normalize(), U = up.clone().sub(d.clone().multiplyScalar(up.dot(d))).normalize(), xw = d.clone().multiplyScalar(-s), yw = U.clone().negate(), zw = xw.clone().cross(yw), Rw = new THREE.Matrix4().makeBasis(xw, yw, zw);
  const L = canLocal(s), nozL = CAN.nozzle.clone().applyMatrix4(L), W = Pn.clone().sub(nozL.applyMatrix4(Rw));
  solveArm(J, k, W, pole, zw.clone().negate(), d); A.wr.updateWorldMatrix(true, true);
  // the body check (armclear.js) runs again before the picture; running it now first means the can is placed on the arm as it will be drawn
  const clear = J.armClear?.()?.[k]; A.wr.updateWorldMatrix(true, true); const wErr = V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(W);
  const M = A.wr.matrixWorld.clone().multiply(L), pos = V3(), q = new THREE.Quaternion(), sc = V3(); M.decompose(pos, q, sc); can.position.copy(pos); can.quaternion.copy(q); can.scale.set(1, 1, 1); can.userData.act.position.z = CAN.body + 0.016 - 0.002 * press; can.updateMatrixWorld(true);
  const world = (p) => p.clone().applyMatrix4(can.matrixWorld), axis = V3(0, 0, 1).applyQuaternion(q), out = (ang, z) => world(V3(Math.cos(ang) * CAN.r, Math.sin(ang) * CAN.r, z));
  // digits: each solved to its own target (index on the actuator top, three fingers round the front-side, thumb round the far side); a fresh start every frame
  const padT = world(CAN.pad.clone().add(V3(0, 0, -0.002 * press))), errs = { wrist: +wErr.toFixed(4), ...(clear ? { push: clear.push, residual: clear.residual } : {}) };
  const solve = (dg, T, thumb) => { let best = [0.5, 0], be = 9; for (const c of [0.2, 0.5, 0.8, 1.1]) for (const a of thumb ? [0, 0.4, 0.8, 1.2] : [-0.45, -0.2, 0, 0.2, 0.45]) { thumb ? curlThumb(dg, c, a, s) : curlFinger(dg, c, a, s); const e = padWorld(dg, s).distanceTo(T); if (e < be) { be = e; best = [c, a]; } }
    let [c, a] = best, st = 0.08; for (let it = 0; it < 60; it++) { let moved = false; for (const [dc, da] of [[st, 0], [-st, 0], [0, st], [0, -st]]) { const cc = clamp(c + dc, -0.2, 1.5), aa = clamp(a + da, thumb ? -0.2 : -0.6, thumb ? 1.4 : 0.6); thumb ? curlThumb(dg, cc, aa, s) : curlFinger(dg, cc, aa, s); const e = padWorld(dg, s).distanceTo(T); if (e < be - 1e-6) { be = e; c = cc; a = aa; moved = true; } } if (!moved) st *= 0.5; if (st < 0.002) break; }
    thumb ? curlThumb(dg, c, a, s) : curlFinger(dg, c, a, s); return be; };
  errs.index = +solve(H.fingers[0], padT).toFixed(4);
  // round the can: the pads land on the label at the finger's own height, on the far front quarter
  const zOf = (dg) => { dg.base.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(dg.base.matrixWorld).sub(world(V3())).dot(axis); };
  H.fingers.forEach((f, i) => { if (!i) return; const z = clamp(zOf(f), 0.01, CAN.body - 0.004); errs['f' + i] = +solve(f, out(s * 0.75, z)).toFixed(4); });
  errs.thumb = +solve(H.thumb, out(-s * 1.3, clamp(zOf(H.fingers[1]) + 0.012, 0.01, CAN.body - 0.004)), true).toFixed(4);
  // nothing of the hand inside the can: the deepest any finger/thumb vertex goes inside the can's body radius
  let pen = 0; const inv = can.matrixWorld.clone().invert(); A.hand.root.updateWorldMatrix(true, true); A.hand.root.traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position, v = V3(); for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.z > 0.004 && v.z < CAN.body + 0.012) pen = Math.max(pen, CAN.r - Math.hypot(v.x, v.y)); } });
  errs.inside = +pen.toFixed(4);
  return { errs, nozzle: world(CAN.nozzle), dir: d, can }; }

/**
 * The right thumb onto the phone's glass (after the EP1 back grip): solves the thumb's fold and swing so its pad lands on the glass plane at the screen
 * height ly (phone local y, metres), lifted by `lift`. Same start every frame (no memory). Copied from part E's e-common.js so part G stays independent.
 */
export function thumbOn(P, ph, ly, lift = 0) { const A = P.J.arm.r, T = A.hand.thumb, s = A.s, GLASS = 0.0043;
  const at = (c, o) => { curlThumb(T, c, o, s); return ph.worldToLocal(padWorld(T, s)); }, f = (c, o) => { const q = at(c, o); return [q.z - GLASS - lift, q.y - ly]; };
  let c = 0.55, o = 0.6; for (let it = 0; it < 30; it++) { const [a, b] = f(c, o), h = 0.004, [a1, b1] = f(c + h, o), [a2, b2] = f(c, o + h), j11 = (a1 - a) / h, j12 = (a2 - a) / h, j21 = (b1 - b) / h, j22 = (b2 - b) / h, det = j11 * j22 - j12 * j21;
    if (Math.abs(a) + Math.abs(b) < 2e-5 || Math.abs(det) < 1e-9) break; let dc = (j22 * a - j12 * b) / det, dO = (-j21 * a + j11 * b) / det; const n = Math.hypot(dc, dO); if (n > 0.15) { dc *= 0.15 / n; dO *= 0.15 / n; } c = clamp(c - dc, -0.3, 1.4); o = clamp(o - dO, -0.4, 1.4); }
  const q = at(c, o); return { gap: +(q.z - GLASS).toFixed(4), at: q }; }
