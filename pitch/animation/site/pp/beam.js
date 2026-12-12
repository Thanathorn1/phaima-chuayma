// PIMPLE DOUBLE 3D: Beam (บีม), a new fully volumetric 3D character built in code. Every part is real geometry: a sculpted head (one deformable
// mesh with jaw, cheeks, eye sockets and brow ridge), eyeballs that turn, upper and lower lids that close, brows, a nose, ears, lips that
// shape, hair masses on a hairline cap, a shirt, shorts, clogs, and two hands with five jointed digits each (three phalanges per finger, a
// thumb on an opposing base, nails on the dorsal side). The rig is a hierarchy of joints; arms solve by two-bone IK, fingers by a small
// numeric solve so pads land on exact surface points. Units metres, z up; Beam faces −y, so his right is −x and his left +x.
import { THREE } from '/pp/gl.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const COL = { skin: '#c88761', skinShade: '#a86a4a', cheek: '#d48a6a', lip: '#a65a50', hair: '#24232b', shirt: '#ed705d', shorts: '#f5e6c8', clog: '#3f7186', sole: '#2a4654', sclera: '#f4efe6', iris: '#4a2e1c', pupil: '#120c08', nail: '#cf9472', mouth: '#4a1c1c', teeth: '#f2ece2' };

// ---------------------------------------------------------------------------------------------------------------
// materials: three-band toon light, a soft rim, and an outline drawn as a screen-constant hull
// ---------------------------------------------------------------------------------------------------------------
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([96, 170, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const mats = new Map();
export function mat(color, o = {}) { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o })); return mats.get(k); }
const OUT_V = `uniform float uPx; uniform vec2 uRes; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vec4 cn = projectionMatrix * vec4(n, 0.0); vec2 d = normalize(cn.xy + 1e-6); c.xy += d * uPx * 2.0 / uRes * c.w; gl_Position = c; }`;
export const outlineMat = new THREE.ShaderMaterial({ vertexShader: OUT_V, fragmentShader: 'uniform vec3 uC; void main() { gl_FragColor = vec4(uC, 1.0); }', side: THREE.BackSide, uniforms: { uPx: { value: 2.2 }, uRes: { value: new THREE.Vector2(1080, 1920) }, uC: { value: new THREE.Color('#1c1620') } } });
/** A mesh with its outline: both cast/receive shadow except the outline. */
export function part(geo, color, o = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, o.mat) : color); m.castShadow = o.cast ?? true; m.receiveShadow = true;
  if (o.outline !== false) { const h = new THREE.Mesh(geo, outlineMat); h.castShadow = false; h.renderOrder = -1; m.add(h); m.userData.outline = h; }
  return m;
}
/** Smooth ellipsoid. */
export const ell = (rx, ry, rz, seg = 24) => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(rx, ry, rz);
/** A capsule from its base along −z, length L (centre to centre), radius r0 at the base and r1 at the end. */
export function cap(L, r0, r1 = r0, seg = 16) {
  const pts = [], n = 8;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r1, Math.sin(a) * r1 - L)); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
  const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p.x, 0.0001), p.y)), seg); g.rotateX(Math.PI / 2); return g; // lathe y → our −z... after rotateX, y becomes z
}
/** A lathe profile [[r, z], …] around z, scaled in depth (y) by ky. */
export function lathe(prof, ky = 1, seg = 32) { const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.0001), z)), seg); g.rotateX(Math.PI / 2); g.scale(1, ky, 1); g.computeVertexNormals(); return g; }
/** Rounded box: a box whose corners are pulled towards a superellipsoid. */
export function rbox(sx, sy, sz, round = 0.35, seg = 6) {
  const g = new THREE.BoxGeometry(sx, sy, sz, seg, seg, seg), p = g.getAttribute('position'), v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = V3(v.x / (sx / 2), v.y / (sy / 2), v.z / (sz / 2)), q = V3(Math.sign(n.x) * Math.pow(Math.abs(n.x), 1), Math.sign(n.y) * Math.abs(n.y), Math.sign(n.z) * Math.abs(n.z)), s = q.clone().normalize().multiplyScalar(Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z))); q.lerp(s, round); p.setXYZ(i, q.x * sx / 2, q.y * sy / 2, q.z * sz / 2); }
  g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------------------------------------------------------
// the head: one sculpted surface, in head space (origin at head centre, face towards −y)
// ---------------------------------------------------------------------------------------------------------------
const gauss = (d, c, w) => Math.exp(-d.distanceToSquared(c) / (w * w));
const EYE = { l: V3(0.037, -0.101, 0.018), r: V3(-0.037, -0.101, 0.018), R: 0.0142 };
/** Head radius along a unit direction d. */
export function headRadius(d) {
  const x = d.x, y = d.y, z = d.z;
  let rx = 0.112, ry = y < 0 ? 0.118 : 0.128, rz = z > 0 ? 0.133 : 0.148;
  // a square adult jaw: narrower below the cheekbones, a firm corner, a chin
  const low = sm(0.0, -0.75, z); rx *= 1 - 0.16 * low; ry *= 1 - 0.1 * low * (y > 0 ? 1 : 0.3);
  let r = 1 / Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
  const D = V3(x, y, z);
  r += 0.012 * gauss(D, V3(0.55, -0.6, -0.25).normalize(), 0.42) + 0.012 * gauss(D, V3(-0.55, -0.6, -0.25).normalize(), 0.42); // cheeks
  r += 0.008 * gauss(D, V3(0.62, -0.25, -0.75).normalize(), 0.3) + 0.008 * gauss(D, V3(-0.62, -0.25, -0.75).normalize(), 0.3); // jaw corners
  r += 0.01 * gauss(D, V3(0, -0.55, -0.83).normalize(), 0.28); // chin
  r += 0.006 * gauss(D, V3(0, -0.85, 0.35).normalize(), 0.5); // brow ridge
  r -= 0.006 * gauss(D, EYE.l.clone().normalize(), 0.16) + 0.006 * gauss(D, EYE.r.clone().normalize(), 0.16); // eye sockets
  r -= 0.006 * gauss(D, V3(0.7, -0.45, -0.2).normalize(), 0.18) * 0 ;
  return r;
}
function headGeometry() {
  const g = new THREE.SphereGeometry(1, 360, 270).rotateZ(Math.PI / 2), p = g.getAttribute('position'), v = V3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); v.multiplyScalar(headRadius(v)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); g.userData.rest = Float32Array.from(p.array); g.userData.restN = Float32Array.from(g.getAttribute('normal').array); return g;
}
/** The surface point and outward normal of the rest head in a head-space direction. */
export function headSurface(d) { const n = d.clone().normalize(), r = headRadius(n), e = 1e-3, t1 = V3(1, 0, 0).cross(n); if (t1.lengthSq() < 1e-4) t1.set(0, 1, 0).cross(n); t1.normalize(); const t2 = n.clone().cross(t1);
  const P = (u) => u.clone().normalize().multiplyScalar(headRadius(u.clone().normalize())), p0 = P(n), a = P(n.clone().addScaledVector(t1, e)).sub(p0), b = P(n.clone().addScaledVector(t2, e)).sub(p0); return { p: p0, n: a.cross(b).normalize() }; }

/** Keep the part of a sphere-mapped shell where f > 0, cutting each edge triangle along f = 0, so a hairline is a smooth edge instead of a stair of whole triangles. */
export function clipShell(g, val) {
  g.computeVertexNormals(); const P = g.getAttribute('position'), Nn = g.getAttribute('normal'), idx = g.getIndex().array, pos = [], nor = [];
  const vert = (i) => ({ f: val[i], p: [P.getX(i), P.getY(i), P.getZ(i)], n: [Nn.getX(i), Nn.getY(i), Nn.getZ(i)] }), mixV = (a, b) => { const u = a.f / (a.f - b.f), l = (x, y) => x.map((c, k) => c + (y[k] - c) * u); return { f: 0, p: l(a.p, b.p), n: l(a.n, b.n) }; }, emit = (v) => { pos.push(...v.p); nor.push(...v.n); };
  for (let t = 0; t < idx.length; t += 3) { const T = [vert(idx[t]), vert(idx[t + 1]), vert(idx[t + 2])], ins = T.filter((v) => v.f > 0).length; if (!ins) continue; if (ins === 3) { T.forEach(emit); continue; }
    const poly = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3]; if (a.f > 0) poly.push(a); if ((a.f > 0) !== (b.f > 0)) poly.push(mixV(a, b)); } for (let k = 1; k < poly.length - 1; k++) { emit(poly[0]); emit(poly[k]); emit(poly[k + 1]); } }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}
function hairGeometry() {
  // the cap follows the head 6 mm out, and stops at a real hairline: high at the forehead, down to the ears at the sides, low at the nape
  const g = new THREE.SphereGeometry(1, 192, 144).rotateZ(Math.PI / 2), p = g.getAttribute('position'), v = V3(), val = [];
  const line = (d) => { const front = sm(-0.2, -0.9, d.y), side = 1 - front; return d.z - (0.42 * front - 0.12 * side - 0.35 * sm(0.3, 0.9, d.y) * 1 + (Math.abs(d.x) > 0.75 && d.y < 0.1 ? 0.25 : 0)); };
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); val[i] = line(v); v.multiplyScalar(headRadius(v) + 0.007 + 0.006 * sm(-0.2, 0.8, v.z)); p.setXYZ(i, v.x, v.y, v.z); }
  return clipShell(g, val);
}
/** One swept hair mass: an ellipsoid bent along a curve, thick at the root, tapering. */
export function lock(points, r0, r1) {
  const c = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(c, 24, 1, 12, false), p = g.getAttribute('position'), n = 24, seg = 12, fr = c.computeFrenetFrames(n, false);
  for (let i = 0; i <= n; i++) { const t = i / n, R = (r0 * (1 - Math.pow(t, 1.4)) + r1 * Math.pow(t, 1.4)) * Math.max(0.01, sm(0, 0.16, t)) * Math.max(0.01, sm(1, 0.9, t)), flat = 0.55; const c0 = c.getPointAt(t); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; const ang = (j / seg) * Math.PI * 2, N = fr.normals[i], B = fr.binormals[i]; const q = c0.clone().addScaledVector(N, Math.cos(ang) * R).addScaledVector(B, Math.sin(ang) * R * flat); p.setXYZ(k, q.x, q.y, q.z); } }
  { const ix = g.getIndex().array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } } g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------------------------------------------------------
// the build
// ---------------------------------------------------------------------------------------------------------------
export function buildBeam() {
  const root = new THREE.Group(), J = {}, add = (parent, obj, pos = [0, 0, 0]) => { obj.position.set(...pos); parent.add(obj); return obj; }, grp = (parent, pos) => add(parent, new THREE.Group(), pos);
  J.pelvis = grp(root, [0, 0, 0.84]);
  // the shorts: a hip block and two short leg tubes, ivory, a waistband
  J.pelvis.add(part(lathe([[0.001, -0.13], [0.15, -0.12], [0.165, -0.04], [0.16, 0.05], [0.155, 0.08], [0.001, 0.08]], 0.64), COL.shorts));
  J.spine = grp(J.pelvis, [0, 0, 0.06]); J.chest = grp(J.spine, [0, 0, 0.22]);
  // the shirt: oversized, a relaxed drape from shoulders to a hem over the waistband
  const shirt = part(lathe([[0.001, -0.31], [0.178, -0.30], [0.182, -0.22], [0.172, -0.1], [0.19, 0.02], [0.205, 0.12], [0.2, 0.17], [0.12, 0.21], [0.075, 0.225], [0.07, 0.235], [0.001, 0.235]], 0.7, 40), COL.shirt); J.chest.add(shirt);
  J.chest.add(part(new THREE.TorusGeometry(0.068, 0.009, 10, 30).scale(1, 0.85, 1).translate(0, 0, 0.228), COL.shirt)); // collar band
  J.neck = grp(J.chest, [0, 0, 0.21]); J.neck.add(part(cap(0.1, 0.05, 0.048).rotateX(Math.PI).translate(0, 0.006, 0), COL.skin));
  J.head = grp(J.neck, [0, 0.008, 0.17]); J.head.scale.setScalar(1.2); // a chunky toon head: about 5.8 heads tall overall
  const HG = headGeometry(); J.headMesh = part(HG, COL.skin); J.head.add(J.headMesh); J.headGeo = HG;
  // ears
  for (const s of [-1, 1]) { const e = part(ell(0.012, 0.024, 0.033), COL.skin); e.position.set(s * 0.112, 0.006, 0.0); e.rotation.z = s * 0.15; J.head.add(e); const ei = part(ell(0.006, 0.014, 0.02), COL.skinShade, { outline: false }); ei.position.set(s * 0.12, 0.0, 0.0); J.head.add(ei); }
  // nose: bridge and tip, nostrils understated
  const at = (dx, dy, dz, out = 0) => { const S = headSurface(V3(dx, dy, dz)); return S.p.clone().addScaledVector(S.n, out); };
  // nose: a bridge running down into a rounded tip, with soft nostril wings; only the tip carries an outline, so the pieces read as one nose
  const nose = new THREE.Group(); nose.position.copy(at(0, -1, -0.12, -0.006)); J.head.add(nose);
  const bridge = part(ell(0.011, 0.014, 0.03, 18), COL.skin, { outline: false }); bridge.position.set(0, -0.004, 0.012); bridge.rotation.x = -0.25; nose.add(bridge);
  const tip = part(ell(0.016, 0.016, 0.014, 20), COL.skin); tip.position.set(0, -0.014, -0.012); nose.add(tip);
  for (const s of [-1, 1]) { const wing = part(ell(0.009, 0.01, 0.009, 14), COL.skin, { outline: false }); wing.position.set(s * 0.013, -0.006, -0.016); nose.add(wing); }
  // eyes: an eyeball that turns, iris and pupil on it, upper and lower lids as shells that close
  J.eyes = {}; for (const k of ['l', 'r']) {
    const sp = headSurface(EYE[k]), e = grp(J.head, sp.p.clone().addScaledVector(sp.n, -EYE.R * 0.5).toArray()); const ball = new THREE.Group(); e.add(ball);
    ball.add(part(new THREE.SphereGeometry(EYE.R, 24, 18), COL.sclera, { outline: false }));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(EYE.R * 1.004, 24, 8, 0, Math.PI * 2, 0, 0.5), mat(COL.iris)); iris.rotation.x = Math.PI; ball.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(EYE.R * 1.008, 18, 6, 0, Math.PI * 2, 0, 0.24), mat(COL.pupil)); pupil.rotation.x = Math.PI; ball.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' })); glint.position.set(0.004, -EYE.R * 1.0, 0.004); ball.add(glint);
    const lid = (lo) => { const g = new THREE.SphereGeometry(EYE.R * 1.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); const m = part(g, COL.skin, { outline: false }); const pv = new THREE.Group(); pv.add(m); m.rotation.x = lo ? -Math.PI / 2 : Math.PI / 2; e.add(pv); return pv; };
    J.eyes[k] = { e, ball, up: lid(false), lo: lid(true) };
  }
  // brows: thick strokes over the sockets; his left brow (+x) carries a small notch, two pieces with a gap
  J.brows = {}; for (const k of ['l', 'r']) { const s = k === 'l' ? 1 : -1, g = new THREE.Group(); const bs = headSurface(V3(s * 0.037, -0.11, 0.05)); g.position.copy(bs.p.clone().addScaledVector(bs.n, 0.003)); g.userData.z0 = g.position.z; J.head.add(g);
    const seg = (a, b) => { const c = new THREE.LineCurve3(V3(a * s, 0, 0.002 * Math.sin(a * 60)), V3(b * s, 0, 0.004)); return part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(a * s, 0, 0), V3((a + b) / 2 * s, -0.002, 0.004), V3(b * s, 0, 0.001)]), 8, 0.0035, 8, false).scale(1, 0.6, 1), COL.hair, { outline: false }); };
    if (k === 'l') { g.add(seg(-0.02, 0.004)); g.add(seg(0.009, 0.024)); } else g.add(seg(-0.02, 0.024));
    J.brows[k] = g; }
  // mouth: lips as a shaped tube rebuilt from the expression; an interior and teeth for an open jaw
  J.mouth = new THREE.Group(); J.mouth.position.copy(at(0, -0.85, -0.5, 0.003)); J.head.add(J.mouth);
  J.mouthIn = new THREE.Mesh(ell(0.022, 0.006, 0.008), mat(COL.mouth)); J.mouth.add(J.mouthIn);
  J.teeth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.006), mat(COL.teeth)); J.teeth.position.set(0, 0.002, 0.004); J.mouth.add(J.teeth);
  J.lips = { up: null, lo: null };
  // hair: the cap, then swept masses: a big forelock to his left, a crown, sides tapered
  const HC = hairGeometry(); J.head.add(part(HC, COL.hair));
  const locks = [
    [[V3(-0.06, -0.02, 0.135), V3(0.0, -0.09, 0.128), V3(0.06, -0.118, 0.085), V3(0.085, -0.112, 0.06)], 0.034, 0.008],
    [[V3(-0.09, 0.02, 0.12), V3(-0.04, -0.07, 0.138), V3(0.03, -0.112, 0.112)], 0.03, 0.01],
    [[V3(0.0, 0.06, 0.135), V3(0.03, -0.03, 0.15), V3(0.075, -0.09, 0.115)], 0.032, 0.012],
    [[V3(-0.05, 0.1, 0.11), V3(0.04, 0.06, 0.14), V3(0.1, -0.02, 0.105)], 0.03, 0.012],
  ];
  for (const [pts, a, b] of locks) J.head.add(part(lock(pts, a, b), COL.hair));
  for (const s of [-1, 1]) { const sb = part(rbox(0.008, 0.018, 0.04, 0.5, 3), COL.hair, { outline: false }); sb.position.set(s * 0.108, -0.02, 0.0); J.head.add(sb); }
  // arms and hands
  J.arm = {}; for (const k of ['l', 'r']) {
    const s = k === 'l' ? 1 : -1, sh = grp(J.chest, [s * 0.2, 0, 0.14]), up = new THREE.Group(); sh.add(up);
    up.add(part(cap(0.27, 0.043, 0.039), COL.skin)); const sleeve = part(lathe([[0.044, -0.15], [0.052, -0.148], [0.06, -0.13], [0.066, -0.02], [0.062, 0.03], [0.03, 0.06], [0.001, 0.066]], 1, 24), COL.shirt); up.add(sleeve); // closed at the shoulder, so a raised arm never shows the hollow
    const el = grp(up, [0, 0, -0.27]); el.add(part(cap(0.245, 0.037, 0.03), COL.skin));
    const wr = grp(el, [0, 0, -0.245]); const hand = buildHand(s); wr.add(hand.root);
    J.arm[k] = { sh, up, el, wr, hand, s };
  }
  // legs: thighs mostly under the shorts, a knee, a shin, an ankle, a clog with a real sole and toe volume
  J.leg = {}; for (const k of ['l', 'r']) {
    const s = k === 'l' ? 1 : -1, hip = grp(J.pelvis, [s * 0.088, 0, -0.04]); hip.add(part(cap(0.37, 0.07, 0.056), COL.skin));
    hip.add(part(lathe([[0.07, -0.2], [0.077, -0.198], [0.082, -0.18], [0.087, -0.08], [0.085, 0.02]], 1, 24), COL.shorts));
    const kn = grp(hip, [0, 0, -0.38]); kn.add(part(cap(0.36, 0.054, 0.043), COL.skin)); const an = grp(kn, [0, 0, -0.355]);
    const clog = part(rbox(0.11, 0.25, 0.085, 0.55, 6), COL.clog); clog.position.set(0, -0.055, -0.02); an.add(clog); const sole = part(rbox(0.112, 0.255, 0.022, 0.4, 4), COL.sole, { outline: false }); sole.position.set(0, -0.055, -0.054); an.add(sole);
    J.leg[k] = { hip, kn, an };
  }
  root.userData.J = J; return { root, J };
}

/** A hand: palm, four fingers of three phalanges, a thumb of three; −z is along the fingers, the palm faces +x·s·(−1) (medially). */
export function buildHand(s) {
  const root = new THREE.Group(), palm = part(rbox(0.026, 0.078, 0.088, 0.62, 6), COL.skin); palm.position.set(0, 0, -0.046); root.add(palm);
  const fingers = [], F = [[-0.028, 0.044, 0.026, 0.021, 0.0092], [-0.0095, 0.048, 0.029, 0.022, 0.0096], [0.0095, 0.045, 0.027, 0.021, 0.0092], [0.027, 0.036, 0.022, 0.018, 0.0082]];
  for (const [y, a, b, c, r] of F) {
    const base = new THREE.Group(); base.position.set(0, y, -0.088); root.add(base); const segs = []; let par = base;
    for (const [L, rr] of [[a, r], [b, r * 0.93], [c, r * 0.86]]) { const j = new THREE.Group(); par.add(j); j.add(part(cap(L, rr, rr * 0.96, 20), COL.skin, { outline: true })); const nx = new THREE.Group(); nx.position.set(0, 0, -L); j.add(nx); segs.push(j); par = nx; }
    const nail = new THREE.Mesh(ell(r * 0.3, r * 0.68, r * 0.9, 10), mat(COL.nail)); nail.position.set(s * r * 0.8, 0, -c * 0.6); segs[2].add(nail); // the nail on the back of the finger; the pad (padWorld) is on −s·x
    fingers.push({ base, segs, tip: par, r, L: [a, b, c] });
  }
  // the thumb: from the heel of the palm on the forward side, angled to oppose the fingers
  const tb = new THREE.Group(); tb.position.set(s * 0.004, -0.036, -0.022); root.add(tb); const tsegs = []; let par = tb;
  for (const [L, rr] of [[0.04, 0.0135], [0.03, 0.0112], [0.026, 0.0104]]) { const j = new THREE.Group(); par.add(j); j.add(part(cap(L, rr, rr * 0.95, 20), COL.skin)); const nx = new THREE.Group(); nx.position.set(0, 0, -L); j.add(nx); tsegs.push(j); par = nx; }
  const tn = new THREE.Mesh(ell(0.0075, 0.009, 0.012, 10), mat(COL.nail)); tn.position.set(s * 0.0068, 0, -0.016); tsegs[2].add(tn);
  const thumb = { base: tb, segs: tsegs, tip: par, r: 0.0104, L: [0.04, 0.03, 0.026] };
  return { root, fingers, thumb, s };
}

// ---------------------------------------------------------------------------------------------------------------
// posing
// ---------------------------------------------------------------------------------------------------------------
const Q = () => new THREE.Quaternion(), e2q = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
/** A finger's curl c (0 straight … 1 fist), spread a: the three joints flex together with a natural ratio; the curl closes towards the palm side. */
export function curlFinger(f, c, a = 0, s = 1) {
  const k = s; // the palm faces −s·x: rotating about y by s·θ bends the tip that way
  f.segs[0].quaternion.copy(e2q(0, k * c * 1.2, 0)).multiply(Q().setFromAxisAngle(V3(1, 0, 0), a));
  f.segs[1].quaternion.copy(e2q(0, k * c * 1.5, 0)); f.segs[2].quaternion.copy(e2q(0, k * c * 1.0, 0));
}
/** The thumb: c folds it across the palm, o swings it out to oppose. */
export function curlThumb(t, c, o, s = 1) {
  t.segs[0].quaternion.copy(e2q(-0.75 + 0.25 * o, s * (0.25 + 0.55 * o + 0.3 * c), 0)); t.segs[1].quaternion.copy(e2q(0, s * 0.45 * c, 0)); t.segs[2].quaternion.copy(e2q(0, s * 0.55 * c, 0));
}
/** World point at a digit's pad: the end of its last segment, one radius towards the palm side. */
export function padWorld(d, s) { d.tip.updateWorldMatrix(true, false); const p = V3(-s * d.r * 0.9, 0, d.r * 0.6).applyMatrix4(d.tip.matrixWorld); return p; }
/** Set a joint's WORLD orientation (its −z along dir, its +x as close as possible to side). */
function aimWorld(obj, dir, side) {
  const z = dir.clone().normalize().negate(), x = side.clone().sub(z.clone().multiplyScalar(side.dot(z))).normalize(), y = z.clone().cross(x);
  const qw = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); obj.parent.updateWorldMatrix(true, false);
  const pq = Q(); obj.parent.matrixWorld.decompose(V3(), pq, V3()); obj.quaternion.copy(pq.invert().multiply(qw));
}
/** Two-bone IK: put the wrist at W (world), elbow bending towards pole P (world), the hand along handDir with its palm normal palmN. */
export function solveArm(J, k, W, P, handDir, palmN) {
  // the arm's own scale (the elastic, oversized-arm gag scales the upper arm, and with it everything below) scales both bone lengths
  const A = J.arm[k]; A.sh.updateWorldMatrix(true, false); const S = V3().setFromMatrixPosition(A.sh.matrixWorld), sc = A.up.scale.x, a = 0.27 * sc, b = 0.245 * sc;
  const D = W.clone().sub(S), d = clamp(D.length(), 0.05, a + b - 1e-4), n = D.clone().normalize(), along = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - along * along));
  const pole = P.clone().sub(S); pole.sub(n.clone().multiplyScalar(pole.dot(n))).normalize(); const E = S.clone().addScaledVector(n, along).addScaledVector(pole, h);
  const side = pole.clone().cross(n);
  aimWorld(A.up, E.clone().sub(S), side); A.up.updateWorldMatrix(true, false); aimWorld(A.el, W.clone().sub(E), side); A.el.updateWorldMatrix(true, false);
  // the hand: −z along handDir, its palm (−s·x) towards palmN
  const s = A.s; aimWorld(A.wr, handDir, palmN.clone().multiplyScalar(-s)); A.wr.updateWorldMatrix(true, true);
}
/**
 * A pointing hand (index straight, the other fingers in a fist, the thumb over them) placed so the index pad lands on `tip` (world), the finger
 * running along `dir` towards it and its pad facing `padN`; the arm reaches the wrist by two-bone IK, elbow towards `pole`. Returns the pad error (m).
 */
export function pointAt(J, k, tip, dir, padN, pole, curl = 0.08, relaxed = null) {
  const A = J.arm[k], H = A.hand, s = A.s;
  // relaxed: the other three fingers fold as a group, each a little further than the last, and the thumb lies along the palm
  curlFinger(H.fingers[0], curl, 0, s); H.fingers.forEach((f, i) => { if (i) curlFinger(f, relaxed ? relaxed.fold + i * 0.09 : 1.35 + i * 0.04, 0, s); }); if (relaxed) curlThumb(H.thumb, relaxed.thumb, relaxed.oppose, s); else curlThumb(H.thumb, 0.85, 0.4, s);
  const sc = A.up.scale.x; solveArm(J, k, tip.clone().addScaledVector(dir, -0.17 * sc), pole, dir, padN); A.wr.updateWorldMatrix(true, true);
  const local = (o) => A.wr.worldToLocal(o), F = H.fingers[0]; F.base.updateWorldMatrix(true, false);
  const pP = local(padWorld(F, s)), pB = local(V3().setFromMatrixPosition(F.base.matrixWorld));
  const frame = (e, n) => { const e1 = e.clone().normalize(), e2 = n.clone().sub(e1.clone().multiplyScalar(e1.dot(n))).normalize(); return new THREE.Matrix4().makeBasis(e1, e2, e1.clone().cross(e2)); };
  const R = frame(dir, padN).multiply(frame(pP.clone().sub(pB), V3(-s, 0, 0)).transpose()), q = Q().setFromRotationMatrix(R), Wp = tip.clone().sub(pP.clone().multiplyScalar(sc).applyQuaternion(q));
  solveArm(J, k, Wp, pole, V3(0, 0, -1).applyQuaternion(q), V3(-s, 0, 0).applyQuaternion(q));
  A.el.updateWorldMatrix(true, false); const pq = Q(); A.el.matrixWorld.decompose(V3(), pq, V3()); A.wr.quaternion.copy(pq.invert().multiply(q)); A.wr.updateWorldMatrix(true, true);
  if (globalThis.PD_DEBUG) { A.sh.updateWorldMatrix(true, false); const S = V3().setFromMatrixPosition(A.sh.matrixWorld); console.log('REACH ' + k + ' ' + JSON.stringify({ need: +Wp.distanceTo(S).toFixed(3), max: +(0.515 * sc).toFixed(3), wristErr: +V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(Wp).toFixed(4), padErr: +padWorld(F, s).distanceTo(tip).toFixed(4) })); }
  return padWorld(F, s).distanceTo(tip);
}
/** Move a digit so its pad lands on target T (world): numeric solve over curl and spread from the current pose. */
export function reachDigit(hand, d, T, isThumb, opp = 1) {
  const s = hand.s; let c = d._c ?? 0.2, a = d._a ?? 0, best = Infinity;
  const set = (cc, aa) => (isThumb ? curlThumb(d, cc, opp, s) : curlFinger(d, cc, aa, s)), err = (cc, aa) => { set(cc, aa); return padWorld(d, s).distanceTo(T); };
  for (let it = 0; it < 40; it++) { const e0 = err(c, a), h = 0.01, gc = (err(c + h, a) - e0) / h, ga = (err(c, a + h) - e0) / h, g2 = gc * gc + ga * ga; if (g2 < 1e-12) break; const step = Math.min(0.2, e0 / Math.sqrt(g2)); c = clamp(c - step * gc / Math.sqrt(g2), -0.3, 1.4); a = clamp(a - step * ga / Math.sqrt(g2), -0.5, 0.5); best = e0; }
  set(c, a); d._c = c; d._a = a; return padWorld(d, s).distanceTo(T);
}
/** Face: eyes look at a world point; lids, brows and mouth from an expression. */
export function setFace(J, { look = null, lid = 0.15, lidLo = 0.05, squint = 0, brow = 0, browIn = 0, notch = 0, smile = 0, open = 0, purse = 0 } = {}) {
  for (const k of ['l', 'r']) {
    const E = J.eyes[k]; if (look) { E.e.updateWorldMatrix(true, false); const local = E.e.worldToLocal(look.clone()).normalize(); E.ball.quaternion.setFromUnitVectors(V3(0, -1, 0), local); }
    // the upper lid rotates down over the ball (0 open … 1 closed); the lower comes up a little with a squint. A squint stops at a slit that keeps
    // the iris and pupil in view (only an explicit lid near 1 closes the eye)
    const L = clamp(lid + squint * 0.3, 0, lid > 0.62 ? 1 : 0.6); E.up.rotation.x = -0.85 + L * (0.85 + Math.PI / 2); E.lo.rotation.x = 1.0 - clamp(lidLo + squint * 0.3, 0, 0.4) * 1.0;
    const B = J.brows[k], sgn = k === 'l' ? 1 : -1; B.position.z = B.userData.z0 + brow * 0.012 - squint * 0.004; B.rotation.y = sgn * (browIn * 0.25 - brow * 0.1);
  }
  // lips: an upper and a lower curve through the corners; smile lifts the corners, open drops the lower lip and shows the interior
  for (const key of ['up', 'lo']) { if (J.lips[key]) { J.mouth.remove(J.lips[key]); J.lips[key].geometry.dispose(); } }
  const w = 0.024 * (1 - 0.35 * purse) + 0.003 * smile, cz = 0.006 * smile, o = 0.016 * open;
  const curve = (dy, lift) => new THREE.CatmullRomCurve3([V3(-w, 0.003, cz), V3(-w * 0.45, -0.0015, lift), V3(0, -0.002, lift + 0.0005), V3(w * 0.45, -0.0015, lift), V3(w, 0.003, cz)]);
  J.lips.up = part(new THREE.TubeGeometry(curve(0, 0.002 - 0.001 * smile), 16, 0.0034, 8, false), COL.lip, { outline: false });
  J.lips.lo = part(new THREE.TubeGeometry(curve(0, -0.0025 - o + 0.002 * smile), 16, 0.0042, 8, false), COL.lip, { outline: false }); J.mouth.add(J.lips.up, J.lips.lo);
  J.mouthIn.scale.set(Math.max(0.6, w / 0.024), 1, Math.max(0.15, open * 1.5)); J.mouthIn.position.z = -o / 2; J.mouthIn.visible = open > 0.05; J.teeth.visible = open > 0.15;
}
/** A relaxed standing pose: arms hanging, fingers softly curled, clogs flat. */
export function restPose(J) {
  for (const k of ['l', 'r']) { const A = J.arm[k], s = A.s; A.sh.quaternion.identity(); A.up.quaternion.copy(e2q(0.05, -s * 0.1, 0)); A.el.quaternion.copy(e2q(0.25, 0, 0)); A.wr.quaternion.copy(e2q(0, 0, 0));
    A.hand.fingers.forEach((f, i) => curlFinger(f, 0.35 + i * 0.05, 0, s)); curlThumb(A.hand.thumb, 0.3, 0.3, s);
    const L = J.leg[k]; L.hip.quaternion.identity(); L.kn.quaternion.identity(); L.an.quaternion.identity(); }
  J.spine.quaternion.identity(); J.chest.quaternion.identity(); J.neck.quaternion.identity(); J.head.quaternion.identity();
}

/** A pinch: q 0 wide … 1 closed sets the index and thumb together (the other fingers tuck in). */
export function pinchPose(hand, q) { const s = hand.s; curlFinger(hand.fingers[0], 0.12 + 0.55 * q, 0.05, s); curlThumb(hand.thumb, 0.1 + 0.75 * q, 1, s); hand.fingers.forEach((f, i) => { if (i) curlFinger(f, 1.0 + i * 0.05, 0, s); }); }
/**
 * Put Beam's hand k so its index pad is at tI and its thumb pad at tT (world), the palm facing as close as possible to palmN. The pinch aperture is
 * solved to the gap, the wrist placed from the two pads, then the arm reaches it by two-bone IK and the wrist takes the exact orientation.
 * Returns the remaining pad errors (m).
 */
export function pinchAt(J, k, tI, tT, palmN, pole, opts = {}) {
  const A = J.arm[k], H = A.hand, s = A.s, want = tI.distanceTo(tT), local = (d) => A.wr.worldToLocal(padWorld(d, s));
  // opts.fingerDir: aim the fingers this way (world) instead of facing the palm along palmN; opts.toward: where the thumb pad sits from the index pad
  const fd = opts.fingerDir ?? null;
  solveArm(J, k, tI.clone().add(tT).multiplyScalar(0.5).addScaledVector(fd ?? palmN, -0.08), pole, V3(0, 0, 1), palmN);
  // the index takes a light curl; the thumb is then solved (three angles) to put its pad `want` from the index pad, across towards the palm side
  curlFinger(H.fingers[0], 0.35, 0.04, s); H.fingers.forEach((f, i) => { if (i) curlFinger(f, 1.0 + i * 0.05, 0, s); }); A.wr.updateWorldMatrix(true, true);
  const pI = local(H.fingers[0]), toward = (opts.toward ? V3(s * opts.toward[0], opts.toward[1], opts.toward[2]) : V3(-s * 0.55, -0.15, 0.82)).normalize();
  // four unknowns together: the thumb's two base angles and bend, and the index's curl; the pads end `want` apart, the thumb's across the palm side
  let x = [-0.2, s * 0.7, 0.3, 0.35]; const T = H.thumb;
  const setAll = (v) => { T.segs[0].quaternion.setFromEuler(new THREE.Euler(v[0], v[1], 0, 'XYZ')); T.segs[1].quaternion.setFromEuler(new THREE.Euler(0, s * 0.45 * v[2], 0)); T.segs[2].quaternion.setFromEuler(new THREE.Euler(0, s * 0.55 * v[2], 0)); curlFinger(H.fingers[0], v[3], 0.04, s); A.wr.updateWorldMatrix(true, true);
    const a = local(H.fingers[0]), b = local(T), d = b.clone().sub(a), along = d.dot(toward); return Math.abs(d.length() - want) * 2 + d.clone().sub(toward.clone().multiplyScalar(along)).length() * 0.5 + (along < 0 ? -along * 4 : 0); };
  for (let it = 0; it < 120; it++) { const e0 = setAll(x), h = 0.004, g = x.map((_, i) => { const y = x.slice(); y[i] += h; return (setAll(y) - e0) / h; }), n = Math.hypot(...g); if (n < 1e-9 || e0 < 2e-5) break; const st = Math.min(0.12, e0 / n); x = x.map((v, i) => v - st * g[i] / n); x[2] = clamp(x[2], -0.2, 1.3); x[3] = clamp(x[3], 0, 1.3); }
  setAll(x);
  const pI2 = local(H.fingers[0]), pT = local(T), palmL = V3(-s, 0, 0); pI.copy(pI2);
  const frame = (a, b, n) => { const e1 = a.clone().sub(b).normalize(), e2 = n.clone().sub(e1.clone().multiplyScalar(e1.dot(n))).normalize(), e3 = e1.clone().cross(e2); return new THREE.Matrix4().makeBasis(e1, e2, e3); };
  const R = (fd ? frame(tI, tT, fd).multiply(frame(pI, pT, V3(0, 0, -1)).transpose()) : frame(tI, tT, palmN).multiply(frame(pI, pT, palmL).transpose())), q = new THREE.Quaternion().setFromRotationMatrix(R), Wp = tT.clone().sub(pT.clone().applyQuaternion(q));
  solveArm(J, k, Wp, pole, V3(0, 0, -1).applyQuaternion(q), fd ? palmL.clone().applyQuaternion(q) : palmN);
  A.el.updateWorldMatrix(true, false); const pq = new THREE.Quaternion(); A.el.matrixWorld.decompose(V3(), pq, V3()); A.wr.quaternion.copy(pq.invert().multiply(q)); A.wr.updateWorldMatrix(true, true);
  const wNow = V3().setFromMatrixPosition(A.wr.matrixWorld);
  return { index: padWorld(H.fingers[0], s).distanceTo(tI), thumb: padWorld(T, s).distanceTo(tT), wrist: wNow.distanceTo(Wp), gapLocal: pI.distanceTo(pT) };
}
