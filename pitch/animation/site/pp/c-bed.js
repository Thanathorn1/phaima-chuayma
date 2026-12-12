// EP2 part C: the bed (e209). Props this part adds to the room: the dirty fitted sheet and a clean one as real cloth meshes (a grid that is re-shaped every
// frame: fitted over the mattress, slid off and gathered into a bundle, tossed open in the air, landed, a corner pulled down round the mattress), a separate
// laundry bag for the dirty sheet and pillowcase, a clean pillow in a fresh case and the duvet folded at the foot.
// The bed's state is registered with addLayer('bed'): before e209 the EP1 bed (stained sheet, yellowed pillow, rumpled duvet); e209 poses its own frames; after
// it the clean sheet, the clean pillow, the folded duvet at the foot and the full laundry bag by the foot of the bed stay for every later shot (e216, e218 sit on it).
import { THREE, toon, V3 } from '/pp/c-kit.js';
import { rbox } from '/pp/beam.js';
import { addLayer } from '/pp/state.js';

/** The mattress the sheets fit (room.js buildBed): centre, half sizes of the top, the sheet's top height, the edge's rounding; F: the fitted sheet's flap. */
export const BEDF = { cx: 3.01, cy: 1.12, hx: 0.5, hy: 0.99, top: 0.509, r: 0.03, F: 0.17 };
/** Where the laundry bag stands: on the floor west of the bed's foot, east of the low table (clear of where she sits later on the bed edge, x 2.26 … 2.7, y ≤ 1.4,
 * and of where part D stands her in e214, (2.02, 1.66), which was placed against this spot). */
export const BAG = { x: 2.17, y: 2.12, h: 0.48, r: 0.19 };
const NU = 34, NV = 60, A0 = -(BEDF.hx + BEDF.F), A1 = BEDF.hx + BEDF.F, B0 = -(BEDF.hy + BEDF.F), B1 = BEDF.hy + BEDF.F;

/** Round an edge: e metres of cloth past the edge of the top become (out, down) along a quarter circle of radius r, then straight down. */
function wrap(e) { const r = BEDF.r, q = r * Math.PI / 2; return e < q ? [r * Math.sin(e / r), r * (1 - Math.cos(e / r))] : [r, r + (e - q)]; }
/** The fitted sheet: cloth point (a across, west −; b along, head −) → world, lying on the mattress top and wrapping down its sides and corners. */
export function fitted(a, b, out = V3()) { const ea = Math.max(0, Math.abs(a) - BEDF.hx), eb = Math.max(0, Math.abs(b) - BEDF.hy), e = Math.hypot(ea, eb);
  const x = BEDF.cx + Math.max(-BEDF.hx, Math.min(BEDF.hx, a)), y = BEDF.cy + Math.max(-BEDF.hy, Math.min(BEDF.hy, b)); if (e < 1e-6) return out.set(x, y, BEDF.top);
  const [o, dn] = wrap(e), dx = Math.sign(a) * ea / e, dy = Math.sign(b) * eb / e; return out.set(x + dx * o, y + dy * o, BEDF.top - dn); }

/** A sheet: a (NU+1) × (NV+1) grid over the cloth's own (a, b), coloured (stains baked into the vertex colours for the dirty one). */
function makeSheet(color, stains = []) { const n = (NU + 1) * (NV + 1), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [], ab = new Float32Array(n * 2), base = new THREE.Color(color), brown = new THREE.Color('#6b4c2c'), hem = base.clone().multiplyScalar(0.9);
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i, a = A0 + (A1 - A0) * i / NU, b = B0 + (B1 - B0) * j / NV; ab[k * 2] = a; ab[k * 2 + 1] = b;
    const c = (i === 0 || i === NU || j === 0 || j === NV) ? hem.clone() : base.clone(); let s = 0;
    for (const [x, y, r, w] of stains) { const d = Math.hypot((a - (x - BEDF.cx)) / r, (b - (y - BEDF.cy)) / (r * 0.75)), ang = Math.atan2(b - (y - BEDF.cy), a - (x - BEDF.cx)), rr = 1 + 0.18 * Math.sin(ang * 3 + x * 7);
      if (d < 1.15 * rr) s = Math.max(s, w * Math.min(1, 0.55 * (1 - Math.min(1, d / rr) ** 2) + 0.45 * Math.exp(-(((d / rr - 0.95) / 0.1) ** 2)))); }
    c.lerp(brown, s); col.set([c.r, c.g, c.b], k * 3); }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.ab = ab; return m; }
/** Shape a sheet: fn(a, b, out) puts each cloth point in the world (out is a scratch vector). */
export function shapeSheet(m, fn) { const p = m.geometry.getAttribute('position'), ab = m.userData.ab, v = V3(); for (let k = 0; k < p.count; k++) { fn(ab[k * 2], ab[k * 2 + 1], v); p.setXYZ(k, v.x, v.y, v.z); }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); }
export const SHEET = { A0, A1, B0, B1 };

/** The laundry bag: a soft cloth sack, open at the top with a rolled rim and a drawstring; its inside is dark. */
function makeBag() { const g = new THREE.Group(), prof = []; for (let i = 0; i <= 16; i++) { const u = i / 16, z = BAG.h * u, r = BAG.r * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.08 * u * u); prof.push(new THREE.Vector2(r, z)); }
  const lg = new THREE.LatheGeometry(prof, 30); lg.rotateX(Math.PI / 2); const p = lg.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), f = 1 + 0.04 * Math.sin(a * 5 + z * 9) * Math.min(1, z * 4); p.setXYZ(i, x * f, y * f, z); } lg.computeVertexNormals();
  const out = new THREE.Mesh(lg, toon('#5f7f86')); g.add(out); const inn = new THREE.Mesh(lg.clone(), new THREE.MeshBasicMaterial({ color: '#2b3336', side: THREE.BackSide })); inn.scale.set(0.97, 0.97, 1); g.add(inn);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(BAG.r * 0.86 * (1 - 0.08) + 0.004, 0.013, 8, 30), toon('#4f6c72')); rim.position.z = BAG.h; g.add(rim);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.004, 6, 14), toon('#e8e2d2')); cord.position.set(BAG.r * 0.78, -0.02, BAG.h - 0.06); cord.rotation.y = Math.PI / 2; g.add(cord);
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.position.set(BAG.x, BAG.y, 0); return g; }
/** The clean pillow: the EP1 pillow's shape (a soft block with a head dent) in a fresh pale case with a piped seam. */
function makePillow() { const g = new THREE.Group(), pg = rbox(0.6, 0.36, 0.13, 0.6, 8), pp = pg.getAttribute('position'); for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i); if (z > 0) pp.setZ(i, z - 0.025 * Math.exp(-((x / 0.17) ** 2 + (y / 0.11) ** 2))); } pg.computeVertexNormals();
  const m = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: '#eef1f5' })); m.castShadow = m.receiveShadow = true; g.add(m);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.006, 6, 40), toon('#9fb6cf')); seam.scale.set(0.29, 0.17, 1); g.add(seam); return g; }
/** The duvet folded in three at the foot: a soft slab with the fold lines showing. */
function makeFolded() { const g = new THREE.Group(), fg = rbox(0.96, 0.44, 0.15, 0.55, 8), p = fg.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setZ(i, z + 0.008 * Math.sin(x * 14 + 1) * (z > 0 ? 1 : 0)); p.setY(i, y + 0.006 * Math.sin(x * 9)); } fg.computeVertexNormals();
  const m = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ color: '#8ea3ba' })); m.castShadow = m.receiveShadow = true; g.add(m);
  for (const z of [-0.025, 0.025]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.003, 0.004), new THREE.MeshBasicMaterial({ color: '#6f8199' })); l.position.set(0, -0.221, z); g.add(l); } return g; }
/** Where the folded duvet lies at the end: across the foot, on the clean sheet. */
export const FOLDED_AT = V3(BEDF.cx, BEDF.cy + BEDF.hy - 0.26, BEDF.top + 0.074);
export const PILLOW_AT = V3(3.0, 0.38, BEDF.top + 0.062);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (t) => t * t * (3 - 2 * t);
const { cx: CX, cy: CY, hx: HX, hy: HY, top: TOPZ, F } = BEDF;

// ---- the dirty pillowcase: a small stained cloth on its own grid; it lies crumpled on the dirty sheet and rides the sheet into the bundle and the bag
/** Where the case lies on the dirty sheet, in the sheet's cloth coordinates (a, b), and its half size. */
export const PC = { a: 0.02, b: -0.42, w: 0.2, h: 0.13, n: 14, m: 10 };
function makeCase() { const { n, m } = PC, cnt = (n + 1) * (m + 1), pos = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), idx = [], base = new THREE.Color('#e3d8b6'), brown = new THREE.Color('#6b4c2c');
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const k = j * (n + 1) + i, u = -1 + 2 * i / n, v = -1 + 2 * j / m; uv[k * 2] = u; uv[k * 2 + 1] = v; const c = base.clone();
    for (const [x, y, r, w] of [[0.1, 0.05, 0.5, 0.75], [-0.55, 0.3, 0.25, 0.55], [0.6, -0.4, 0.22, 0.5]]) { const d = Math.hypot(u - x, (v - y) * 0.8) / r; if (d < 1.1) c.lerp(brown, w * Math.min(1, 0.6 * (1 - Math.min(1, d) ** 2) + 0.4 * Math.exp(-(((d - 0.95) / 0.12) ** 2)))); }
    col.set([c.r, c.g, c.b], k * 3); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const me = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); me.castShadow = me.receiveShadow = true; me.frustumCulled = false; me.userData.uv = uv; return me; }
/** Lay the case on a sheet shaped by fn: each of its points sits on the sheet point under it, lifted along the sheet's normal by a crumpled height
 * (the case is a separate cloth lying on the sheet; outFrom: a centre the normal must point away from, for the bundle). */
export function poseCase(me, fn, outFrom = null) { const p = me.geometry.getAttribute('position'), uv = me.userData.uv, P = V3(), A = V3(), Bv = V3(), n = V3();
  for (let k = 0; k < p.count; k++) { const u = uv[k * 2], v = uv[k * 2 + 1], a = PC.a + u * PC.w * (1 - 0.1 * v * v), b = PC.b + v * PC.h * (1 - 0.08 * u * u);
    fn(a, b, P); fn(a + 0.01, b, A); fn(a, b + 0.01, Bv); n.copy(A.sub(P)).cross(Bv.sub(P)).normalize(); if (outFrom ? n.dot(P.clone().sub(outFrom)) < 0 : n.z < 0) n.negate();
    const edge = 1 - Math.max(Math.abs(u), Math.abs(v)), h = 0.004 + Math.min(1, edge * 4) * (0.012 + 0.009 * Math.sin(u * 5.3 + 1) * Math.sin(v * 6.1 + 2) + 0.005 * Math.sin(u * 11 - v * 7));
    p.setXYZ(k, P.x + n.x * h, P.y + n.y * h, P.z + n.z * h); }
  p.needsUpdate = true; me.geometry.computeVertexNormals(); }

// ---- the sheet held by its west hem (stripping the dirty one, spreading the clean one)
/**
 * A sheet whose west hem is held up by both hands: G = { HR, HL: the hands' grip points (world), bR < bL: the cloth b they hold }. Between the hands the hem
 * runs straight from one to the other; past them it droops back to the bed's edge within 0.5 m of cloth. From the hem the cloth runs taut to the west edge of
 * the mattress top and lies on `base` from there east: holding the hem further than the flap reaches pulls the whole sheet west (stripping it off the far
 * side); holding it closer leaves the spare hem hanging below the hand.
 */
export function heldFn(G, base = fitted) { const e = V3(), h = V3();
  return (a, b, out) => { base(-HX, b, e); const near = b < G.bR ? 'R' : b > G.bL ? 'L' : null;
    if (!near) h.copy(G.HR).lerp(G.HL, (b - G.bR) / (G.bL - G.bR)); else { const bn = near === 'R' ? G.bR : G.bL; h.copy(G['H' + near]); h.y += b - bn; h.lerp(e, sm(clamp(Math.abs(b - bn) / 0.5))); }
    const D = h.distanceTo(e), Lw = Math.max(F, D), ex = Lw - D, u = a - A0;
    if (u >= Lw) return base(-HX + (u - Lw), b, out);
    if (u >= ex) { const f = (u - ex) / Math.max(D, 1e-6), s = Math.sin(Math.PI * f); out.copy(h).lerp(e, f); out.z += -0.035 * s * clamp(D / 0.3) + 0.01 * Math.sin(b * 7 + 1) * s; out.x -= 0.008 * Math.sin(b * 5) * s; return out; }
    base(-HX - (ex - u), b, out); return out.sub(e).add(h); }; }
/** Points move from shape fa to shape fb, rising first and travelling after (so nothing cuts through the mattress on the way). */
export function morphFn(fa, fb, g) { const p = V3(), q = V3(), kz = sm(clamp(g / 0.55)), kxy = sm(clamp((g - 0.25) / 0.75));
  return (a, b, out) => { fa(a, b, p); fb(a, b, q); return out.set(p.x + (q.x - p.x) * kxy, p.y + (q.y - p.y) * kxy, p.z + (q.z - p.z) * kz); }; }
/** Plain blend of two shapes (both outside the mattress where they are off its top, so the blend is too). */
export function blendFn(fa, fb, k) { const p = V3(), q = V3(); return (a, b, out) => { fa(a, b, p); fb(a, b, q); const w = typeof k === 'function' ? k(a, b) : k; return out.copy(p).lerp(q, w); }; }

// ---- the gathered bundle and the bag
/** The bundle a sheet makes in her arms: cloth wound round C (radius R), long along lf (between her palms) and squeezed flat where the palms hold it. */
export function ballFn(C, R, lf) { const up = V3(0, 0, 1), L = lf.clone().setZ(0).normalize(), fw = up.clone().cross(L);
  return (a, b, out) => { const u = (a - A0) / (A1 - A0), v = (b - B0) / (B1 - B0), th = u * Math.PI * 2 * 1.6 + v * 5.3, ph = 0.25 + v * (Math.PI - 0.5), dx = Math.sin(ph) * Math.cos(th), dy = Math.sin(ph) * Math.sin(th), dz = Math.cos(ph);
    let n = 1 + 0.12 * Math.sin(u * 23 + v * 17) * Math.sin(v * 31 - u * 9) + 0.05 * Math.sin(th * 3); n += (Math.min(n, 0.95) - n) * sm(clamp((Math.abs(dx) - 0.55) / 0.3));
    return out.copy(C).addScaledVector(L, R * 1.15 * n * dx).addScaledVector(fw, R * n * dy).addScaledVector(up, R * 0.85 * n * dz); }; }
/** Where a palm holds the bundle (side s = +1 along lf, −1 against): the squeezed surface point. */
export const ballGrip = (C, R, lf, s) => C.clone().addScaledVector(lf.clone().setZ(0).normalize(), s * R * 1.15 * 0.95);
/** The bag's inside radius at height z (its lathe profile, the inner wall). */
const bagR = (z) => { const u = clamp(z / BAG.h); return BAG.r * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.08 * u * u); };
/** A shape squeezed into the bag: below the rim nothing goes past the inner wall or the floor. */
export function inBagFn(fn) { return (a, b, out) => { fn(a, b, out); if (out.z < BAG.h + 0.02) { const dx = out.x - BAG.x, dy = out.y - BAG.y, r = Math.hypot(dx, dy), lim = 0.93 * bagR(out.z) - 0.012; if (r > lim) { out.x = BAG.x + (dx * lim) / r; out.y = BAG.y + (dy * lim) / r; } out.z = Math.max(0.03, out.z); } return out; }; }
/** The bundle at rest in the bag (its top over the rim), long axis as it was dropped. */
export const BAG_C = V3(BAG.x, BAG.y, BAG.h - 0.07), BAG_R = 0.15, BAG_LF = V3(-0.97, 0.24, 0).normalize();
export const bagged = () => inBagFn(ballFn(BAG_C, BAG_R, BAG_LF));

// ---- the clean sheet before its corners are pulled: loose on the mattress, flaps flaring out, the corners as loose ears
/** An air pocket under a sheet that has just been flicked out: height A, centred at x = xc, across the bed's width. */
export const dome = (A, xc) => (x, y) => A * Math.exp(-(((x - xc) / 0.38) ** 2)) * Math.max(0, 1 - ((y - CY) / (HY + 0.08)) ** 2) ** 0.7;
/** The loose sheet: lies flat on the top (lifted over `lift`, with soft wrinkles `wr`), its flaps hang out from the edges, flaring more where air lifts it. */
export function looseFn(lift = null, wr = 1) { return (a, b, out) => { const ea = Math.max(0, Math.abs(a) - HX), eb = Math.max(0, Math.abs(b) - HY), sa = a < 0 ? -1 : 1, sb = b < 0 ? -1 : 1;
  const x0 = CX + clamp(a, -HX, HX), y0 = CY + clamp(b, -HY, HY), L = lift ? lift(x0, y0) : 0, zs = TOPZ + 0.003 + L + wr * 0.005 * (0.5 + 0.5 * Math.sin(a * 13 + b * 4.2) * Math.sin(b * 9 - a * 3));
  if (ea === 0 && eb === 0) return out.set(x0, y0, zs);
  const fl = Math.min(1.2, 0.22 + 2.4 * L), sp = Math.sin(fl), cp = Math.cos(fl), wav = wr * 0.014 * Math.sin((ea > 0 && eb === 0 ? b : a) * 9 + 1), e = Math.max(ea, eb), ear = Math.min(ea, eb), o = (d) => 0.016 * Math.min(1, d / 0.02);
  let x = x0, y = y0; if (ea > 0) x += sa * (o(ea) + ea * sp + (wav * ea) / F + 0.45 * ear); if (eb > 0) y += sb * (o(eb) + eb * sp + (wav * eb) / F + 0.45 * ear);
  return out.set(x, y, zs - e * cp * (1 - 0.12 * (ear / F))); }; }
/** The corner she pulls (cloth coordinates): the west foot corner (by the bed's open side and foot). */
export const CORNER = { a: A0, b: B1 };
/** The fit spreading from the pulled corner: p 0 … 1 (the corner's pull), g 0 … 1 (the whole sheet settling after it). */
export const fitField = (p, g) => (a, b) => Math.max(sm(clamp(p * 2.4 - Math.hypot(a - CORNER.a, b - CORNER.b) / 0.9)), sm(clamp(g)));

let PROPS = null;
/** Build the bed props once (first frame that shows the room). */
export function bedProps(rm) { if (PROPS?.rm === rm) return PROPS; const g = new THREE.Group(); g.name = 'c-bed'; rm.g.add(g);
  // the dirty sheet carries the EP1 stains (the brown decals of layers.bed) and the body mark in the middle where she sleeps
  const dirty = makeSheet('#b9bfb2', [[2.8, 0.62, 0.07, 0.6], [2.95, 0.7, 0.04, 0.55], [3.32, 0.5, 0.05, 0.55], [3.12, 0.6, 0.06, 0.6], [2.62, 0.55, 0.035, 0.5], [3.0, 1.15, 0.2, 0.42], [2.84, 1.45, 0.1, 0.35]]);
  const clean = makeSheet('#e3ebf1'), bag = makeBag(), pillow = makePillow(), folded = makeFolded(), pcase = makeCase(); g.add(dirty, clean, bag, pillow, folded, pcase);
  g.traverse((m) => (m.userData.keep = true));
  PROPS = { rm, g, dirty, clean, bag, pillow, folded, pcase }; return PROPS; }
/** The dirty sheet (and the pillowcase on it) gathered and stuffed into the bag, its top showing over the rim. */
export function sheetInBag(B) { const f = bagged(); shapeSheet(B.dirty, f); poseCase(B.pcase, f, BAG_C); }
/** The clean bed: fitted sheet, pillow at the head, duvet folded at the foot. */
export function cleanBed(B) { shapeSheet(B.clean, fitted); B.pillow.position.copy(PILLOW_AT); B.pillow.rotation.set(0, 0, 0.03); B.folded.position.copy(FOLDED_AT); B.folded.rotation.set(0, 0, 0.01); }
/** Which bed things show: the EP1 bed (old), or this part's sheets/bag/pillow/duvet (each by name). */
export function bedShow(rm, B, on = {}) { const old = rm.bed, o = !!on.old; old.sheet.visible = o; old.pillow.visible = o; old.duvet.visible = o; rm.layers.bed.visible = o;
  for (const k of ['dirty', 'clean', 'bag', 'pillow', 'folded', 'pcase']) B[k].visible = !!on[k]; }

// ---- the bed's state through the day: EP1's bed before e209, the clean bed and the full laundry bag after it (e209 poses its own frames)
addLayer('bed', (rm, k, { id }) => { const B = bedProps(rm), done = k >= 1;
  if (id === 'e209' && k > 0 && k < 1) return;
  if (!done) { bedShow(rm, B, { old: true }); return; }
  bedShow(rm, B, { dirty: true, pcase: true, bag: true, clean: true, pillow: true, folded: true }); sheetInBag(B); cleanBed(B); });
