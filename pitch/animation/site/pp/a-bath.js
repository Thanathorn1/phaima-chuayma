// NARA REUNION EP2, part A: the bathroom behind the east-wall door, built to the lead's plan (2026-11-14). It replaces EP1's few bathroom props (the shower
// rail/head/shelf/towel near y 3.4 and the door leaf rm.bdoor) with a room someone can actually clean:
//   door: one leaf hinged at the doorway's south jamb; open = flat against the bathroom's south wall, closed = across the doorway (bathDoor(rm, open01)).
//   toilet against the east wall (cistern x 5.0–5.2, bowl to x 4.54, centred y 2.95, facing west) with a hinged seat and lid, a flush button on the cistern,
//   the brush in its holder beside it; basin on the north wall (x 3.85–4.35) with a small mirror; shower head on the north wall over a floor drain (NE);
//   a bucket; a long-handled floor brush in the NE corner; a sponge on the basin.
// Dirt is painted on canvas textures in the surfaces' own coordinates, so a tool's path (the same function of time that poses the tool) can erase exactly
// where it touched: the bowl's inside is a surface S(u, v) (u around, v rim→water), the basin top and the floor are height fields over (x, y).
// Nothing here remembers a frame: every look is drawn from (task, progress) and the set's show() puts every prop back to its rest pose first.
import { THREE, toon, rng } from '/pp/gl.js';
import { addSet } from '/pp/stage.js';
import { canvasTex } from '/pp/room.js';
import { addLayer } from '/pp/state.js';
import { rbox } from '/pp/beam.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---- the plan ------------------------------------------------------------------------------------------------------------------------------------------
export const BATH = {
  x: [3.72, 5.2], y: [2.6, 4.2],
  hinge: V3(3.72, 2.70, 0), leafW: 0.83,
  toilet: { cx: 4.775, cy: 2.95, rimZ: 0.40, ax: 0.225, ay: 0.18, iax: 0.182, iay: 0.142, seatHinge: V3(4.93, 2.95, 0.40), lidHinge: V3(4.95, 2.95, 0.422), seatUp: 1.57, lidUp: 1.62 },
  button: V3(4.996, 3.1, 0.755), holder: V3(5.1, 2.69, 0),
  basin: { x: [3.85, 4.35], y: [3.82, 4.2], top: 0.85, c: V3(4.1, 3.99, 0), ax: 0.19, ay: 0.125, depth: 0.12 },
  // the bucket waits by the shower drain and the floor brush leans on the north wall between the basin and the shower, both clear of e212's scrub fan
  drain: V3(4.9, 3.85, 0), showerHead: V3(4.9, 4.17, 2.05), bucket: V3(5.0, 4.0, 0), floorBrush: V3(4.6, 4.1, 0),
};
const T = BATH.toilet;

// ---- shapes ----------------------------------------------------------------------------------------------------------------------------------------------
/** The bowl's inside at (u, v): u around (0 = towards the cistern, +x), v from the rim (0) down to the water (1). Steep under the rim, flatter at the bottom. */
export function bowlIn(u, v) { const f = 1 - 0.58 * Math.pow(v, 1.4), cx = 4.79 + 0.045 * v, z = T.rimZ - 0.005 - 0.215 * Math.pow(v, 0.9); return V3(cx + T.iax * f * Math.cos(u), T.cy + T.iay * f * Math.sin(u), z); }
/** The inward unit normal of the bowl at (u, v) (towards the bowl's air). */
export function bowlN(u, v) { const e = 1e-3, p = bowlIn(u, v), du = bowlIn(u + e, v).sub(p), dv = bowlIn(u, Math.min(1, v + e)).sub(p); const n = du.cross(dv).normalize(); const radial = V3(Math.cos(u), Math.sin(u), 0); if (n.dot(radial) > 0) n.negate(); return n; }
/** Arc lengths for the dirt canvas (metres per canvas pixel differ in u and v). */
const BOWL_V_LEN = (() => { let L = 0, p = bowlIn(0.6, 0); for (let i = 1; i <= 40; i++) { const q = bowlIn(0.6, i / 40); L += q.distanceTo(p); p = q; } return L; })();
const bowlCirc = (v) => { let L = 0, p = bowlIn(0, v); for (let i = 1; i <= 48; i++) { const q = bowlIn((i / 48) * TAU, v); L += q.distanceTo(p); p = q; } return L; };
const CIRC = Array.from({ length: 11 }, (_, i) => bowlCirc(i / 10)), circAt = (v) => { const x = clamp(v) * 10, i = Math.min(9, Math.floor(x)); return CIRC[i] + (CIRC[i + 1] - CIRC[i]) * (x - i); };

/** The basin's top (a height field): a flat rim at `top` with an oval bowl sunk into it, a smooth cosine dish (level at the drain, rolling over at the rim). */
export function basinZ(x, y) { const B = BATH.basin, dx = (x - B.c.x) / B.ax, dy = (y - B.c.y) / B.ay, r = Math.sqrt(dx * dx + dy * dy); if (r >= 1) return B.top; return B.top - B.depth * 0.5 * (1 + Math.cos(Math.PI * r)); }
export function basinN(x, y) { const e = 1e-3, z0 = basinZ(x, y); return V3(-(basinZ(x + e, y) - z0) / e, -(basinZ(x, y + e) - z0) / e, 1).normalize(); }

function grid(nu, nv, at, uv) { const pos = [], uvs = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); const q = uv(i / nu, j / nv); uvs.push(q[0], q[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const porcelain = (o = {}) => new THREE.MeshPhongMaterial({ color: '#f4f5f1', specular: '#5a5a5a', shininess: 70, side: THREE.DoubleSide, ...o });
function mesh(g, geo, m, o = {}) { const x = new THREE.Mesh(geo, m); x.castShadow = o.cast ?? true; x.receiveShadow = true; g.add(x); return x; }
function boxM(g, [x0, x1], [y0, y1], [z0, z1], color, o = {}) { return Object.assign(mesh(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), typeof color === 'string' ? toon(color) : color, o), {}).translateX((x0 + x1) / 2).translateY((y0 + y1) / 2).translateZ((z0 + z1) / 2); }
function cylM(g, r0, r1, h, color, seg = 24) { return mesh(g, new THREE.CylinderGeometry(r1, r0, h, seg).rotateX(Math.PI / 2).translate(0, 0, h / 2), typeof color === 'string' ? toon(color) : color); }

// ---- dirt pictures (drawn once) ---------------------------------------------------------------------------------------------------------------------
const TW = 1024, TH = 256;
/** Inside the bowl: stylised limescale and old urine-yellow stains: a band under the rim, drips down the sides, a ring at the water line, speckles. No waste. */
function bowlDirt() { const c = document.createElement('canvas'); c.width = TW; c.height = TH; const x = c.getContext('2d'), r = rng(211);
  const yel = (a) => `rgba(${150 + r() * 25 | 0},${105 + r() * 25 | 0},${35 + r() * 15 | 0},${a})`;
  for (let u = 0; u < TW; u += 6) { const h = 14 + 10 * Math.sin(u * 0.031) + 7 * Math.sin(u * 0.11 + 1) + r() * 5, g = x.createLinearGradient(0, 0, 0, h + 8); g.addColorStop(0, 'rgba(120,82,30,0.9)'); g.addColorStop(0.6, 'rgba(160,118,45,0.7)'); g.addColorStop(1, 'rgba(170,130,50,0)'); x.fillStyle = g; x.fillRect(u, 0, 7, h + 8); }
  for (let i = 0; i < 26; i++) { const u = r() * TW, len = 70 + r() * 120, w = 5 + r() * 9; x.fillStyle = yel(0.45 + r() * 0.25); x.beginPath(); x.moveTo(u - w / 2, 10); x.quadraticCurveTo(u + (r() - 0.5) * 12, 10 + len * 0.6, u, 10 + len); x.quadraticCurveTo(u + (r() - 0.5) * 12, 10 + len * 0.6, u + w / 2, 10); x.fill(); x.beginPath(); x.arc(u, 10 + len, w * 0.55, 0, TAU); x.fill(); }
  for (let u = 0; u < TW; u += 4) { const y0 = 214 + 5 * Math.sin(u * 0.05) + r() * 3, h = 9 + 5 * Math.sin(u * 0.023 + 2) + r() * 4; x.fillStyle = `rgba(125,85,30,${0.75 + r() * 0.15})`; x.fillRect(u, y0, 5, h); x.fillStyle = 'rgba(95,62,22,0.8)'; x.fillRect(u, y0 + h - 2, 5, 2); }
  for (let i = 0; i < 90; i++) { x.fillStyle = yel(0.3 + r() * 0.3); x.beginPath(); x.ellipse(r() * TW, 50 + r() * 150, 2 + r() * 6, 2 + r() * 5, 0, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(150,150,130,0.25)'; for (let i = 0; i < 30; i++) { x.beginPath(); x.ellipse(r() * TW, 170 + r() * 40, 10 + r() * 20, 4 + r() * 6, 0, 0, TAU); x.fill(); }
  return c; }
/** The basin top over its rectangle (x → canvas x, y → canvas y, north at the top): grey soap scum, a toothpaste smear, a brown ring round the drain. */
const BW = 320, BH = 240;
function basinDirt() { const c = document.createElement('canvas'); c.width = BW; c.height = BH; const x = c.getContext('2d'), r = rng(212), B = BATH.basin, px = (X) => ((X - B.x[0]) / (B.x[1] - B.x[0])) * BW, py = (Y) => ((B.y[1] - Y) / (B.y[1] - B.y[0])) * BH;
  for (let i = 0; i < 70; i++) { const a = r() * TAU, rr = 0.55 + r() * 0.5; x.fillStyle = `rgba(${120 + r() * 30 | 0},${112 + r() * 25 | 0},${95 + r() * 20 | 0},${0.25 + r() * 0.3})`; x.beginPath(); x.ellipse(px(B.c.x + Math.cos(a) * B.ax * rr), py(B.c.y + Math.sin(a) * B.ay * rr), 8 + r() * 18, 6 + r() * 12, r() * 3, 0, TAU); x.fill(); }
  const g = x.createRadialGradient(px(B.c.x), py(B.c.y), 4, px(B.c.x), py(B.c.y), 34); g.addColorStop(0, 'rgba(90,60,25,0.85)'); g.addColorStop(0.6, 'rgba(120,85,35,0.6)'); g.addColorStop(1, 'rgba(120,85,35,0)'); x.fillStyle = g; x.beginPath(); x.arc(px(B.c.x), py(B.c.y), 34, 0, TAU); x.fill();
  for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(225,235,240,0.85)'; x.beginPath(); x.ellipse(px(B.c.x - 0.08 + r() * 0.16), py(B.c.y + 0.02 + r() * 0.06), 7 + r() * 6, 3 + r() * 3, r(), 0, TAU); x.fill(); }
  for (let i = 0; i < 26; i++) { x.strokeStyle = 'rgba(40,30,28,0.7)'; x.lineWidth = 1.2; x.beginPath(); const sx = px(B.c.x + (r() - 0.5) * 0.24), sy = py(B.c.y + (r() - 0.5) * 0.16); x.moveTo(sx, sy); x.quadraticCurveTo(sx + (r() - 0.5) * 20, sy + (r() - 0.5) * 20, sx + (r() - 0.5) * 26, sy + (r() - 0.5) * 26); x.stroke(); }
  return c; }
/** The floor: 0.2 m tiles; a grey-brown film, darker along the walls, round the toilet's foot and the drain. */
const FW = 740, FH = 800, FX = BATH.x, FY = BATH.y, fpx = (X) => ((X - FX[0]) / (FX[1] - FX[0])) * FW, fpy = (Y) => ((FY[1] - Y) / (FY[1] - FY[0])) * FH, FPM = FW / (FX[1] - FX[0]);
function floorTiles(x) { x.fillStyle = '#dfe6e8'; x.fillRect(0, 0, FW, FH); x.strokeStyle = '#b8c4c9'; x.lineWidth = 3; for (let X = FX[0]; X < FX[1] + 0.01; X += 0.2) { x.beginPath(); x.moveTo(fpx(X), 0); x.lineTo(fpx(X), FH); x.stroke(); } for (let Y = FY[0]; Y < FY[1] + 0.01; Y += 0.2) { x.beginPath(); x.moveTo(0, fpy(Y)); x.lineTo(FW, fpy(Y)); x.stroke(); }
  const D = BATH.drain; x.fillStyle = '#9aa4aa'; x.beginPath(); x.arc(fpx(D.x), fpy(D.y), 0.065 * FPM, 0, TAU); x.fill(); x.fillStyle = '#5f686e'; for (let i = -3; i <= 3; i++) x.fillRect(fpx(D.x) - 0.045 * FPM, fpy(D.y) + i * 0.014 * FPM - 2, 0.09 * FPM, 4); }
function floorDirt() { const c = document.createElement('canvas'); c.width = FW; c.height = FH; const x = c.getContext('2d'), r = rng(213);
  // a dull film over everything, blotchier in places (blurred so it reads as grime, not spots)
  x.fillStyle = 'rgba(112,98,74,0.22)'; x.fillRect(0, 0, FW, FH); x.filter = 'blur(9px)';
  for (let i = 0; i < 160; i++) { const X = FX[0] + r() * (FX[1] - FX[0]), Y = FY[0] + r() * (FY[1] - FY[0]); x.fillStyle = `rgba(${105 + r() * 30 | 0},${92 + r() * 25 | 0},${70 + r() * 20 | 0},${0.12 + r() * 0.16})`; x.beginPath(); x.ellipse(fpx(X), fpy(Y), 20 + r() * 50, 14 + r() * 40, r() * 3, 0, TAU); x.fill(); }
  x.filter = 'none'; const edge = (X0, Y0, X1, Y1, w) => { x.strokeStyle = 'rgba(85,70,48,0.45)'; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(fpx(X0), fpy(Y0)); x.lineTo(fpx(X1), fpy(Y1)); x.stroke(); };
  edge(FX[0] + 0.02, FY[0] + 0.02, FX[1] - 0.02, FY[0] + 0.02, 26); edge(FX[1] - 0.02, FY[0], FX[1] - 0.02, FY[1], 26); edge(FX[0], FY[1] - 0.02, FX[1], FY[1] - 0.02, 26);
  x.fillStyle = 'rgba(95,72,40,0.5)'; x.beginPath(); x.ellipse(fpx(4.86), fpy(T.cy), 0.2 * FPM, 0.16 * FPM, 0, 0, TAU); x.fill();
  const D = BATH.drain, g = x.createRadialGradient(fpx(D.x), fpy(D.y), 10, fpx(D.x), fpy(D.y), 0.22 * FPM); g.addColorStop(0, 'rgba(70,55,35,0.75)'); g.addColorStop(1, 'rgba(70,55,35,0)'); x.fillStyle = g; x.beginPath(); x.arc(fpx(D.x), fpy(D.y), 0.22 * FPM, 0, TAU); x.fill();
  for (let i = 0; i < 16; i++) { x.strokeStyle = 'rgba(30,24,22,0.55)'; x.lineWidth = 1.4; const sx = fpx(D.x + (r() - 0.5) * 0.4), sy = fpy(D.y + (r() - 0.5) * 0.4); x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + (r() - 0.5) * 30, sy + (r() - 0.5) * 30, sx + (r() - 0.5) * 40, sy + (r() - 0.5) * 40); x.stroke(); }
  // the grime is the shower area's: keep it only inside the floor brush's full swath (slightly narrower than the brush), so e212's scrub really
  // reaches all of it and nothing turns clean that the brush did not touch
  // (the mask is drawn on its own canvas first: 'destination-in' applied per rectangle would keep only the last one)
  const mk = document.createElement('canvas'); mk.width = FW; mk.height = FH; const mx = mk.getContext('2d'); mx.fillStyle = '#000'; floorSwath(mx, 1, 0.9);
  x.globalCompositeOperation = 'destination-in'; x.filter = 'blur(6px)'; x.drawImage(mk, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'source-over';
  return c; }

// ---- tool paths (shared by the shot that poses the tool and the layer that erases the dirt) ---------------------------------------------------------
/** The toilet brush's contact on the bowl at progress s (0 … 1): one lap round the bowl in 12 down-and-up strokes from under the rim to the water line. */
export function brushUV(s) { const n = 12, p = clamp(s) * n, tri = 1 - Math.abs(((p % 2) + 2) % 2 - 1); return { u: Math.PI * 0.62 + TAU * clamp(s) + 0.12 * Math.sin(p * Math.PI), v: 0.03 + 0.9 * tri }; }
/** The sponge's contact on the basin at progress s: a spiral inwards over the rim and the bowl, then round the drain. */
export function spongeXY(s) { const B = BATH.basin, k = clamp(s), turns = 3.2, a = -Math.PI * 0.5 + TAU * turns * k, rr = 1.12 - 1.0 * k; return V3(B.c.x + Math.cos(a) * B.ax * rr, B.c.y + Math.sin(a) * B.ay * rr * 1.05, 0); }
/** e212's scrub: she stands at SCRUB.at and works a fan of four push strokes towards the drain; the head always points away from her (so the handle comes
 * back to her hands). Each stroke pushes out from r0 to r1 (first 55 %), pulls back while swinging to the next stroke's angle. */
export const SCRUB = { at: V3(4.12, 3.1, 0), ang: [-0.42, -0.16, 0.08, 0.3], r: [0.5, 1.08] };
const SCRUB_A0 = Math.atan2(BATH.drain.y - SCRUB.at.y, BATH.drain.x - SCRUB.at.x);
export function floorBrushAt(s) { const k = clamp(s), A = SCRUB.ang, n = A.length, p = k * n, i = Math.min(n - 1, Math.floor(p)), f = p - i, out = f < 0.55 ? sm(0, 0.55, f) : 1 - sm(0.55, 1, f);
  const ang = SCRUB_A0 + A[i] + (i < n - 1 ? (A[i + 1] - A[i]) * sm(0.55, 1, f) : 0), dir = V3(Math.cos(ang), Math.sin(ang), 0), r = SCRUB.r[0] + (SCRUB.r[1] - SCRUB.r[0]) * out;
  return { p: SCRUB.at.clone().addScaledVector(dir, r), dir, push: f < 0.55, out }; }
export const FLOOR_BRUSH = { w: 0.26, d: 0.08 };

// ---- the set ---------------------------------------------------------------------------------------------------------------------------------------------
let B = null; // the built set (module scope so the layers and the shots can pose it)
export const bath = () => B;

function build(S) { const g = new THREE.Group(); g.name = 'bath-a'; S.scene.add(g); const room = S.sets.room;
  // EP1's bathroom bits that this plan replaces: its door leaf and the shower rail/head/shelf/towel on the east wall
  const ep1 = []; room.bath.traverse((m) => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, sz = bb.getSize(V3()); if (m.position.x > 5.0 && m.position.x < 5.19 && Math.max(sz.x, sz.y, sz.z) < 0.95) ep1.push(m); }); ep1.push(room.bdoor);
  // ---- walls: tiles on the three bathroom walls and on the bathroom side of the bedroom wall (round the doorway)
  const tileTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#e9eef0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c4cfd4'; x.lineWidth = 4; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * w / 2, 0); x.lineTo(i * w / 2, h); x.stroke(); x.beginPath(); x.moveTo(0, i * h / 2); x.lineTo(w, i * h / 2); x.stroke(); } }); tileTex.redraw('t'); tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  // a tiled wall panel facing (sin rotZ, −cos rotZ): 0 faces south, π north, −π/2 west, π/2 east
  const tilePlane = (w, h, pos, rotZ) => { const t = tileTex.clone(); t.needsUpdate = true; t.repeat.set(w / 0.5, h / 0.5); const m = mesh(g, new THREE.PlaneGeometry(w, h).rotateX(Math.PI / 2).rotateZ(rotZ), new THREE.MeshLambertMaterial({ map: t }), { cast: false }); m.position.copy(pos); return m; };
  tilePlane(1.48, 2.6, V3(4.46, 4.197, 1.3), 0); tilePlane(1.48, 2.6, V3(4.46, 2.603, 1.3), Math.PI); tilePlane(1.6, 2.6, V3(5.197, 3.4, 1.3), -Math.PI / 2);
  tilePlane(0.15, 2.6, V3(3.723, 2.675, 1.3), Math.PI / 2); tilePlane(0.6, 2.6, V3(3.723, 3.9, 1.3), Math.PI / 2); tilePlane(0.85, 0.55, V3(3.723, 3.175, 2.325), Math.PI / 2);
  // ---- floor: tiles + film (canvas), the drain
  const fDirt = floorDirt(), floorTex = canvasTex(FW, FH, (x, w, h, key, o) => drawFloor(x, o)); floorTex.redraw('dirty', { clean: 0 });
  const floor = mesh(g, new THREE.PlaneGeometry(FX[1] - FX[0], FY[1] - FY[0]), new THREE.MeshLambertMaterial({ map: floorTex }), { cast: false }); floor.position.set((FX[0] + FX[1]) / 2, (FY[0] + FY[1]) / 2, 0.0012);
  function drawFloor(x, o) { floorTiles(x); const k = o.clean ?? 0; if (k < 1) { const tmp = scratch(FW, FH); tmp.x.drawImage(fDirt, 0, 0); if (o.erase) { tmp.x.globalCompositeOperation = 'destination-out'; o.erase(tmp.x); tmp.x.globalCompositeOperation = 'source-over'; } x.globalAlpha = 1 - k; x.drawImage(tmp.c, 0, 0); x.globalAlpha = 1; } o.over?.(x); }
  { const D = BATH.drain; const ring = cylM(g, 0.068, 0.068, 0.003, '#8d979d', 28); ring.position.set(D.x, D.y, 0.0); }
  // ---- toilet
  const tg = new THREE.Group(); g.add(tg); const white = porcelain();
  const bDirt = bowlDirt(), bowlTex = canvasTex(TW, TH, (x, w, h, key, o) => { x.fillStyle = '#f6f6f2'; x.fillRect(0, 0, w, h); const sh = x.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(200,205,205,0.0)'); sh.addColorStop(1, 'rgba(170,190,195,0.35)'); x.fillStyle = sh; x.fillRect(0, 0, w, h);
    const k = o.clean ?? 0; if (k >= 1) return; const tmp = scratch(TW, TH); tmp.x.drawImage(bDirt, 0, 0); if (o.erase) { tmp.x.globalCompositeOperation = 'destination-out'; o.erase(tmp.x); tmp.x.globalCompositeOperation = 'source-over'; } x.globalAlpha = 1 - k; x.drawImage(tmp.c, 0, 0); x.globalAlpha = 1; });
  bowlTex.redraw('dirty', { clean: 0 }); bowlTex.wrapS = THREE.RepeatWrapping;
  const inner = mesh(tg, grid(96, 28, (a, b) => bowlIn(a * TAU, b), (a, b) => [a, 1 - b]), new THREE.MeshPhongMaterial({ map: bowlTex, specular: '#606060', shininess: 70, side: THREE.DoubleSide }), { cast: false });
  // the rim's flat top between the inner opening and the outer edge, then the outer wall down to a narrower foot
  const outerAt = (a, w) => { const u = a * TAU, lip = 0.012 * Math.sin(Math.min(1, w / 0.08) * Math.PI / 2), z = T.rimZ - 0.4 * w, k = 1 - 0.36 * sm(0.05, 0.7, w) + 0.05 * sm(0.9, 1, w), cx = T.cx + 0.06 * sm(0.05, 0.7, w); return V3(cx + (T.ax + lip) * k * Math.cos(u), T.cy + (T.ay + lip) * k * Math.sin(u), z); };
  mesh(tg, grid(96, 20, outerAt, (a, b) => [a, b]), white);
  mesh(tg, grid(96, 2, (a, b) => { const u = a * TAU, p = bowlIn(u, 0); return V3(p.x + (T.cx + T.ax * Math.cos(u) - p.x) * b, p.y + (T.cy + T.ay * Math.sin(u) - p.y) * b, T.rimZ + 0.004 * Math.sin(b * Math.PI)); }, (a, b) => [a, b]), white);
  const water = mesh(tg, new THREE.CircleGeometry(1, 40), new THREE.MeshPhongMaterial({ color: '#cfe6ea', transparent: true, opacity: 0.55, shininess: 120, specular: '#ffffff', depthWrite: false }), { cast: false }); { const p = bowlIn(0, 0.95), c = V3(4.79 + 0.045 * 0.95, T.cy, p.z + 0.001); water.position.copy(c); water.scale.set(p.x - c.x, T.iay * (1 - 0.58 * Math.pow(0.95, 1.4)), 1); }
  // cistern, its lid and the flush button
  const cis = mesh(tg, rbox(0.2, 0.36, 0.4, 0.25, 4), white); cis.position.set(5.1, T.cy, 0.6); const cisLid = mesh(tg, rbox(0.22, 0.38, 0.03, 0.4, 4), white); cisLid.position.set(5.1, T.cy, 0.815);
  // the flush button sits on the cistern's front face, top left (reachable from a kneel once the lid is down); it presses in towards +x
  const button = mesh(tg, new THREE.CylinderGeometry(0.021, 0.021, 0.012, 24).rotateZ(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#cfd6db', specular: '#ffffff', shininess: 90 })); button.position.copy(BATH.button); { const ring = mesh(tg, new THREE.TorusGeometry(0.024, 0.003, 8, 24).rotateY(Math.PI / 2), toon('#aab3b9')); ring.position.set(5.0, BATH.button.y, BATH.button.z); }
  // hinges, the seat (a ring) and the lid (a plate), each on its own hinge at the back of the rim; rotation.y lifts the front
  for (const s of [-1, 1]) { const h = cylM(tg, 0.012, 0.012, 0.03, '#cfd6db', 12); h.position.set(4.955, T.cy + s * 0.08, 0.395); }
  const ell = (cx, rx, ry) => { const sh = new THREE.Shape(); sh.absellipse(cx, 0, rx, ry, 0, TAU, false, 0); return sh; };
  const seatShape = ell(-0.2, 0.198, 0.168); seatShape.holes.push(ell(-0.215, 0.145, 0.112)); const seat = new THREE.Group(); seat.position.copy(T.seatHinge); tg.add(seat); mesh(seat, new THREE.ExtrudeGeometry(seatShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 2, curveSegments: 40 }).translate(0, 0, 0.002), white);
  const lid = new THREE.Group(); lid.position.copy(T.lidHinge); tg.add(lid); mesh(lid, new THREE.ExtrudeGeometry(ell(-0.205, 0.205, 0.172), { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 2, curveSegments: 40 }).translate(0, 0, 0.002), white);
  // the brush holder (an open cup) and the brush (origin = the head's centre, handle along +z)
  const holder = new THREE.Group(); holder.position.copy(BATH.holder); g.add(holder); mesh(holder, new THREE.LatheGeometry([[0.001, 0], [0.05, 0], [0.055, 0.14], [0.05, 0.14], [0.045, 0.01], [0.001, 0.01]].map(([r, z]) => new THREE.Vector2(r, z)), 28).rotateX(Math.PI / 2), toon('#9aa6ae'));
  const brush = new THREE.Group(); g.add(brush); { const h = cylM(brush, 0.011, 0.012, 0.4, toon('#e8ecee'), 14); h.position.z = 0.03; const cap = mesh(brush, new THREE.SphereGeometry(0.014, 12, 8), toon('#e8ecee')); cap.position.z = 0.43; const head = mesh(brush, new THREE.SphereGeometry(1, 20, 14).scale(0.04, 0.04, 0.05), toon('#5d7f92')); head.position.z = 0.0; const core = cylM(brush, 0.006, 0.006, 0.07, toon('#d8dcdf'), 8); core.position.z = -0.035; }
  // ---- basin, mirror, tap
  const bg = new THREE.Group(); g.add(bg); const Bs = BATH.basin, bnx = 40, bny = 32, bDirtC = basinDirt();
  const basinTex = canvasTex(BW, BH, (x, w, h, key, o) => { x.fillStyle = '#f6f6f2'; x.fillRect(0, 0, w, h); const k = o.clean ?? 0; if (k >= 1) return; const tmp = scratch(BW, BH); tmp.x.drawImage(bDirtC, 0, 0); if (o.erase) { tmp.x.globalCompositeOperation = 'destination-out'; o.erase(tmp.x); tmp.x.globalCompositeOperation = 'source-over'; } x.globalAlpha = 1 - k; x.drawImage(tmp.c, 0, 0); x.globalAlpha = 1; }); basinTex.redraw('dirty', { clean: 0 });
  // the basin top in two pieces so the bowl's steep lip stays smooth: a polar grid for the bowl (rings follow the oval) and the flat rim round its hole;
  // both map the dirt canvas by plan position, so the sponge's erase lands where the sponge is
  const bMat = new THREE.MeshPhongMaterial({ map: basinTex, specular: '#606060', shininess: 70, side: THREE.DoubleSide }), uvOf = (X, Y) => [(X - Bs.x[0]) / (Bs.x[1] - Bs.x[0]), (Y - Bs.y[0]) / (Bs.y[1] - Bs.y[0])];
  const polar = (a, b) => { const r = 1 - (1 - b) ** 1.6 * 0 - 0, rr = Math.min(0.9999, Math.pow(b, 0.8)), X = Bs.c.x + Bs.ax * rr * Math.cos(a * TAU), Y = Bs.c.y + Bs.ay * rr * Math.sin(a * TAU); void r; return V3(X, Y, basinZ(X, Y)); };
  mesh(bg, grid(64, 24, (a, b) => polar(a, b).setZ(b >= 1 ? Bs.top : basinZ(polar(a, b).x, polar(a, b).y)), (a, b) => { const p = polar(a, b); return uvOf(p.x, p.y); }), bMat);
  { const sh = new THREE.Shape(); sh.moveTo(Bs.x[0], Bs.y[0]); sh.lineTo(Bs.x[1], Bs.y[0]); sh.lineTo(Bs.x[1], Bs.y[1]); sh.lineTo(Bs.x[0], Bs.y[1]); sh.closePath(); const hole = new THREE.Path(); hole.absellipse(Bs.c.x, Bs.c.y, Bs.ax * 0.9999, Bs.ay * 0.9999, 0, TAU, true, 0); sh.holes.push(hole);
    const rg = new THREE.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: false, curveSegments: 64 }), pa = rg.getAttribute('position'), ua = rg.getAttribute('uv'); for (let i = 0; i < pa.count; i++) { const [u, v] = uvOf(pa.getX(i), pa.getY(i)); ua.setXY(i, u, v); } rg.translate(0, 0, Bs.top - 0.13); mesh(bg, rg, bMat); }
  void bnx; void bny;
  { const body = mesh(bg, rbox(0.5, 0.38, 0.1, 0.2, 4), porcelain()); body.position.set(4.1, 4.01, Bs.top - 0.13 - 0.045); const ped = mesh(bg, rbox(0.16, 0.14, 0.7, 0.3, 4), porcelain()); ped.position.set(4.1, 4.11, 0.35); }
  { const chrome = new THREE.MeshPhongMaterial({ color: '#cfd6db', specular: '#ffffff', shininess: 90 }); const base = cylM(bg, 0.022, 0.02, 0.09, chrome, 16); base.position.set(4.1, 4.15, Bs.top); const spout = mesh(bg, new THREE.CylinderGeometry(0.011, 0.011, 0.1, 12).rotateX(Math.PI / 2), chrome); spout.rotation.x = Math.PI / 2; spout.position.set(4.1, 4.11, Bs.top + 0.085); const drn = cylM(bg, 0.018, 0.018, 0.003, '#8d979d', 16); drn.position.set(Bs.c.x, Bs.c.y, Bs.top - Bs.depth + 0.001); }
  { const fr = boxM(bg, [3.88, 4.32], [4.175, 4.195], [1.13, 1.62], '#c9c2b5'); const gl = mesh(bg, new THREE.PlaneGeometry(0.4, 0.45).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#b9cbd6', specular: '#ffffff', shininess: 100 }), { cast: false }); gl.position.set(4.1, 4.172, 1.375); void fr; }
  // ---- shower: head and arm on the north wall, a mixer below
  { const chrome = new THREE.MeshPhongMaterial({ color: '#cfd6db', specular: '#ffffff', shininess: 90 }), H = BATH.showerHead; const pipe = cylM(g, 0.012, 0.012, 0.95, chrome, 10); pipe.position.set(H.x, 4.185, 1.15); const arm = mesh(g, new THREE.CylinderGeometry(0.01, 0.01, 0.12, 10), chrome); arm.position.set(H.x, 4.13, 2.1); const head = cylM(g, 0.06, 0.05, 0.025, chrome, 24); head.rotation.x = -0.5; head.position.set(H.x, 4.07, 2.06);
    const mix = mesh(g, rbox(0.14, 0.04, 0.08, 0.4, 4), chrome); mix.position.set(H.x, 4.18, 1.1); const lev = mesh(g, new THREE.BoxGeometry(0.012, 0.06, 0.012), chrome); lev.position.set(H.x, 4.15, 1.14); }
  // ---- bucket (origin = the bottom's centre) with its bail handle (pivot on the rim's two lugs) and the water in it
  const bucket = new THREE.Group(); g.add(bucket); const bl = new THREE.Group(); bucket.add(bl); { const bm = new THREE.MeshLambertMaterial({ color: '#3f86c8', side: THREE.DoubleSide }); mesh(bl, new THREE.LatheGeometry([[0.001, 0], [0.125, 0], [0.13, 0.01], [0.158, 0.29], [0.168, 0.3], [0.16, 0.302], [0.15, 0.29], [0.122, 0.012], [0.001, 0.012]].map(([r, z]) => new THREE.Vector2(r, z)), 32).rotateX(Math.PI / 2), bm);
    for (const s of [-1, 1]) { const l = mesh(bl, new THREE.SphereGeometry(0.014, 10, 8), toon('#2f6aa3')); l.position.set(0, s * 0.165, 0.275); } }
  const bail = new THREE.Group(); bail.position.set(0, 0, 0.275); bl.add(bail); mesh(bail, new THREE.TorusGeometry(0.166, 0.0045, 8, 32, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), toon('#d9dde0')); { const grip = mesh(bail, new THREE.CylinderGeometry(0.011, 0.011, 0.1, 12), toon('#2a2c33')); grip.position.set(0, 0, 0.166); }
  const bWater = mesh(bl, new THREE.CircleGeometry(0.15, 32), new THREE.MeshPhongMaterial({ color: '#9cc8dc', transparent: true, opacity: 0.75, shininess: 100, specular: '#ffffff', depthWrite: false }), { cast: false }); bWater.position.z = 0.22;
  // the rinse pour: a chain of stretched water drops along the stream's arc (posed by pourStream)
  const dropM = new THREE.MeshPhongMaterial({ color: '#a9d4e6', transparent: true, opacity: 0.8, shininess: 120, specular: '#ffffff', depthWrite: false }), drops = Array.from({ length: 18 }, () => mesh(g, new THREE.SphereGeometry(1, 12, 8), dropM, { cast: false }));
  // ---- the long-handled floor brush (origin = the bristles' centre on the floor; local +y = push direction, handle leaning back over −y)
  const fb = new THREE.Group(); g.add(fb); { mesh(fb, rbox(FLOOR_BRUSH.w, FLOOR_BRUSH.d, 0.035, 0.3, 4), toon('#2f9a6a')).position.z = 0.045; const br = mesh(fb, new THREE.BoxGeometry(FLOOR_BRUSH.w - 0.02, FLOOR_BRUSH.d - 0.015, 0.028), toon('#e9d9a2')); br.position.z = 0.014;
    const st = new THREE.Group(); st.position.z = 0.06; st.rotation.x = 0.72; fb.add(st); const h = cylM(st, 0.0125, 0.0125, 1.2, toon('#d7dcdf'), 12); h.position.z = 0; st.name = 'stick'; fb.userData.stick = st; }
  // ---- sponge (origin = its bottom's centre; yellow foam under a green scourer)
  const sponge = new THREE.Group(); g.add(sponge); { const a = mesh(sponge, rbox(0.1, 0.065, 0.026, 0.35, 3), toon('#f0c93a')); a.position.z = 0.013; const b2 = mesh(sponge, rbox(0.1, 0.065, 0.008, 0.3, 3), toon('#3f8f4a')); b2.position.z = 0.03; }
  // ---- the door: one leaf on a pivot at the jamb; lever handles on both faces near the free edge
  const door = new THREE.Group(); door.position.copy(BATH.hinge); g.add(door); const leafM = toon('#e7e2d8'); mesh(door, new THREE.BoxGeometry(0.04, BATH.leafW, 2.0), leafM).position.set(0.02, 0.05 + BATH.leafW / 2, 0.012 + 1.0);
  { const chrome = new THREE.MeshPhongMaterial({ color: '#cfd6db', specular: '#ffffff', shininess: 90 }); for (const [x0, s] of [[0, -1], [0.04, 1]]) { const rose = mesh(door, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 16).rotateZ(Math.PI / 2), chrome); rose.position.set(x0 + s * 0.005, 0.8, 1.0); const neck = mesh(door, new THREE.CylinderGeometry(0.008, 0.008, 0.045, 10).rotateZ(Math.PI / 2), chrome); neck.position.set(x0 + s * 0.026, 0.8, 1.0); const lever = mesh(door, new THREE.CylinderGeometry(0.0095, 0.0095, 0.12, 12), chrome); lever.position.set(x0 + s * 0.048, 0.75, 1.0); } }
  // light under the closed door: a warm strip on the bedroom floor and the bright gap itself
  const stripTex = canvasTex(128, 16, (x, w, h) => { const gr = x.createLinearGradient(w, 0, 0, 0); gr.addColorStop(0, 'rgba(255,246,222,1)'); gr.addColorStop(0.25, 'rgba(255,240,205,0.5)'); gr.addColorStop(1, 'rgba(255,240,205,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }); stripTex.redraw('s');
  const strip = mesh(g, new THREE.PlaneGeometry(0.42, 0.86), new THREE.MeshBasicMaterial({ map: stripTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), { cast: false }); strip.position.set(3.6 - 0.21, 3.175, 0.0022);
  const gap = mesh(g, new THREE.PlaneGeometry(0.85, 0.012).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff4dc', transparent: true, toneMapped: false, side: THREE.DoubleSide }), { cast: false }); gap.position.set(3.719, 3.175, 0.006);
  // steam wisps (soft discs that always face the camera)
  const puffTex = canvasTex(128, 128, (x, w, h) => { const gr = x.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }); puffTex.redraw('p');
  const puffs = Array.from({ length: 14 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); g.add(sp); return sp; });
  // a folded change of clothes with a towel on top (carried in e215): pink tee, blue pants, white towel (origin = the stack's bottom centre)
  const stack = new THREE.Group(); g.add(stack); { const add = (w, d, h, z, c) => { const m = mesh(stack, rbox(w, d, h, 0.5, 3), new THREE.MeshLambertMaterial({ color: c })); m.position.z = z + h / 2; return m; }; add(0.3, 0.22, 0.04, 0, '#5d76a8'); add(0.29, 0.21, 0.035, 0.04, '#e6cdd6'); add(0.31, 0.23, 0.06, 0.075, '#f1ece2'); }
  // yellow rubber gloves for nara (e211–e212): her hands' meshes swap to this material, with a cuff over each wrist
  const gloveM = new THREE.MeshLambertMaterial({ color: '#f1c232', emissive: '#4a3a08', emissiveIntensity: 0.25 }), N = S.people.nara, saved = new Map(), cuffs = [];
  for (const k of ['l', 'r']) { const A = N.J.arm[k]; A.hand.root.traverse((m) => { if (m.isMesh && !m.material.isShaderMaterial && !m.material.isMeshBasicMaterial) saved.set(m, m.material); }); // the cuff is sized from her own forearm (her arms are thicker than the default) and runs past the wrist; a short glove sleeve on the hand side covers
    // the wrist joint, so no skin shows between the cuff and the glove when the hand bends
    const fa = A.el.children.find((m) => m.isMesh); fa.geometry.computeBoundingBox(); const bb = fa.geometry.boundingBox, rr = Math.min(0.046, Math.max(0.038, (bb.max.x - bb.min.x) / 2)), cm = new THREE.MeshLambertMaterial({ color: '#f1c232', emissive: '#4a3a08', emissiveIntensity: 0.25, side: THREE.DoubleSide });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.14, rr * 1.02, 0.1, 18, 1, true).rotateX(Math.PI / 2), cm); c.position.z = -0.215; c.visible = false; A.el.add(c); cuffs.push(c);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.9, rr * 0.82, 0.045, 18, 1, false).rotateX(Math.PI / 2), cm); w.position.z = -0.012; w.visible = false; A.wr.add(w); cuffs.push(w); }
  const gloves = (on) => { for (const [m, mat0] of saved) m.material = on ? gloveM : mat0; for (const c of cuffs) c.visible = on; };

  B = { g, floor, floorTex, inner, bowlTex, basinTex, seat, lid, button, brush, holder, bucket, bl, bail, bWater, drops, fb, sponge, door, strip, gap, puffs, stack, gloves, room, ep1, water,
    show(where) { const on = where === 'room'; g.visible = on; for (const m of ep1) m.visible = false; gloves(false); if (!on) return; rest(); } };
  return B; }
const scratchC = new Map(); function scratch(w, h) { const k = w + 'x' + h; if (!scratchC.has(k)) { const c = document.createElement('canvas'); c.width = w; c.height = h; scratchC.set(k, { c, x: c.getContext('2d') }); } const s = scratchC.get(k); s.x.setTransform(1, 0, 0, 1, 0, 0); s.x.globalCompositeOperation = 'source-over'; s.x.clearRect(0, 0, w, h); return s; }

/** Every movable prop at rest: door open, seat and lid down, brush in its holder, bucket by the shower, floor brush in the corner, sponge on the basin rim. */
function rest() { const b = B; bathDoor(null, 1); setLid(0, 0); b.button.position.copy(BATH.button);
  b.brush.position.set(BATH.holder.x, BATH.holder.y, 0.055); b.brush.rotation.set(0.06, 0.04, 0); b.brush.visible = true;
  b.bucket.position.copy(BATH.bucket); b.bucket.rotation.set(0, 0, 0.4); b.bl.position.set(0, 0, 0); b.bl.rotation.set(0, 0, 0); b.bail.rotation.set(0, 0, 0); b.bail.rotation.y = -1.35; b.bWater.visible = true;
  b.fb.position.copy(BATH.floorBrush); b.fb.rotation.set(0, 0, Math.PI); b.fb.userData.stick.rotation.x = Math.asin((BATH.y[1] - 0.0125 - BATH.floorBrush.y) / 1.2); b.fb.visible = true; for (const d of b.drops) d.visible = false;
  b.sponge.position.set(4.32, 3.86, BATH.basin.top); b.sponge.rotation.set(0, 0, 0.3); b.sponge.visible = true; b.stack.visible = false; for (const p of b.puffs) p.visible = false; }

/** Seat and lid angles (radians from closed; the front lifts). */
export function setLid(seatA, lidA) { B.seat.rotation.set(0, seatA, 0); B.lid.rotation.set(0, lidA, 0); B.seat.updateMatrixWorld(true); B.lid.updateMatrixWorld(true); }
/** The lid's front edge (world) at angle a, and its outer-face normal; `inset` moves the point back from the edge towards the hinge. */
export function lidEdge(a, inset = 0, side = 0) { const H = T.lidHinge, c = Math.cos(a), s = Math.sin(a), L = 0.41 - inset; return { p: V3(H.x - L * c + 0.02 * s, H.y + side, H.z + L * s + 0.02 * c), n: V3(s, 0, c), out: V3(-c, 0, s) }; }

/** The door: open01 1 = flat against the south wall, 0 = shut across the doorway. Returns the leaf's angle. The light strip shows while it is shut. */
export function bathDoor(rm, open01, { light = 1 } = {}) { void rm; const a = -Math.PI / 2 * clamp(open01); B.door.rotation.set(0, 0, a); B.door.updateMatrixWorld(true); const shut = clamp(1 - open01 / 0.06) * light; B.strip.visible = B.gap.visible = shut > 0.01; B.strip.material.opacity = 0.55 * shut; B.gap.material.opacity = shut; return a; }
/** A point on the door in its own frame (x 0 = bedroom face, 0.04 = bathroom face; y along the leaf from the hinge; z up) → world. */
export const doorPoint = (x, y, z) => B.door.localToWorld(V3(x, y, z));
/** The lever handles' grip points (world): 'in' on the bathroom face, 'out' on the bedroom face. */
export const doorHandle = (side) => doorPoint(side === 'in' ? 0.088 : -0.048, 0.735, 1.0);
/** The door leaf as a segment in plan (for clearance checks). */
export const doorSeg = () => [doorPoint(0.02, 0.05, 0).setZ(0), doorPoint(0.02, 0.05 + BATH.leafW, 0).setZ(0)];

// ---- posing the tools (e212, e215) ------------------------------------------------------------------------------------------------------------------
/** The floor brush with its bristles' centre at p (on the floor), pushing along dir (horizontal), its handle leaning back up to the point `toward`.
 * Returns the handle's pivot, its unit direction (pivot → top) and a function giving the point d metres up the handle. */
export function poseFloorBrush(p, toward) { const b = B, pivot = p.clone().setZ(0.06), h = toward.clone().sub(pivot).normalize(), back = h.clone().setZ(0), hl = back.length();
  // local +y is the push direction (away from the hands), the stick tilts about local x towards −y by the handle's angle from vertical
  const push = hl > 1e-4 ? back.clone().multiplyScalar(-1 / hl) : V3(0, 1, 0); b.fb.position.copy(p); b.fb.rotation.set(0, 0, Math.atan2(-push.x, push.y)); b.fb.userData.stick.rotation.x = Math.atan2(hl, h.z); b.fb.updateMatrixWorld(true);
  return { pivot, h, at: (d) => pivot.clone().addScaledVector(h, d) }; }
/** The bucket hanging from its bail grip G (world), its pour side (local +x) turned to yaw, tipped forward by `tilt` about its own y axis; the bail stays
 * hanging straight up to the hand. Returns the pour lip (world), the back of its base (for the other hand) and the base's up axis. */
export function bucketHang(G, yaw, tilt) { const b = B, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tilt, yaw, 'ZYX')), up = V3(0, 0, 1).applyQuaternion(q);
  const O = G.clone().add(V3(0, 0, -0.166)).addScaledVector(up, -0.275); b.bucket.position.copy(O); b.bucket.quaternion.copy(q); b.bl.position.set(0, 0, 0); b.bl.rotation.set(0, 0, 0); b.bail.rotation.set(0, -tilt, 0);
  // the water inside stays level and drops as it pours; once tipped far it would show through the side, so it is hidden there
  b.bWater.visible = tilt < 0.75; b.bWater.rotation.set(0, -tilt, 0); b.bWater.position.z = 0.22 - 0.1 * clamp(tilt / 0.75); b.bucket.updateMatrixWorld(true);
  const W = (x, y, z) => V3(x, y, z).applyQuaternion(q).add(O); return { O, q, up, lip: W(0.165, 0, 0.3), base: W(-0.118, 0, 0.004), side: W(0, -0.16, 0.12) }; }
/** The stream from the lip: drops along a falling arc (speed v along dir, gravity) down to the floor; `flow` 0 … 1 thins it. Returns where it lands. */
export function pourStream(lip, dir, v, flow) { const g = 9.8, d = dir.clone().setZ(0).normalize(), z0 = lip.z, T = (v * 0 + Math.sqrt(2 * z0 / g)), n = B.drops.length; let land = null;
  B.drops.forEach((m, i) => { const f = (i + 0.5) / n, tt = T * f, p = lip.clone().addScaledVector(d, v * tt).add(V3(0, 0, -0.5 * g * tt * tt)); m.visible = flow > 0.02; m.position.copy(p);
    const r = 0.012 + 0.014 * flow, vel = d.clone().multiplyScalar(v).add(V3(0, 0, -g * tt)); m.quaternion.setFromUnitVectors(V3(0, 0, 1), vel.normalize()); m.scale.set(r, r, r * (1.6 + 2.2 * f)); });
  land = lip.clone().addScaledVector(d, v * T).setZ(0); return land; }
/** Steam escaping round the shut door (e215): soft puffs rising from the top gap and curling out of the gap underneath, k 0 … 1 strength, t the shot's time. */
export function steamAt(t, k) { const n = B.puffs.length; B.puffs.forEach((sp, i) => { const top = i < n * 0.65, ph = (i * 0.61803) % 1, life = 1.9, a = ((t / life + ph) % 1), y = 2.82 + ((i * 0.37) % 1) * 0.72;
  const p = top ? V3(3.6 - 0.05 - 0.25 * a, y, 2.04 + 0.32 * a) : V3(3.58 - 0.2 * a, y, 0.03 + 0.12 * a), s = (top ? 0.12 : 0.08) + 0.22 * a;
  sp.visible = k > 0.01; sp.position.copy(p); sp.scale.set(s, s, s); sp.material.opacity = k * (top ? 0.42 : 0.38) * Math.sin(Math.PI * a); }); }

// ---- the room state: the toilet (e211) and the bathroom (e212) -----------------------------------------------------------------------------------------
/** Erase the bowl's dirt along the brush path up to progress s (canvas ellipses sized to the brush head in both directions). */
const BRUSH_R = 0.05;
function eraseBowl(s) { return (x) => { const n = Math.ceil(clamp(s) * 520); x.fillStyle = '#000'; for (let i = 0; i <= n; i++) { const q = brushUV((i / 520)), cu = (((q.u / TAU) % 1) + 1) % 1 * TW, cv = q.v * TH, ru = (BRUSH_R / circAt(q.v)) * TW, rv = (BRUSH_R / BOWL_V_LEN) * TH;
  for (const off of [-TW, 0, TW]) { x.beginPath(); x.ellipse(cu + off, cv, ru, rv, 0, 0, TAU); x.fill(); } } }; }
export function toiletLook(k) { if (k >= 1) return B.bowlTex.redraw('clean', { clean: 1 }); if (k <= 0) return B.bowlTex.redraw('dirty', { clean: 0 }); B.bowlTex.redraw('s' + k.toFixed(4), { erase: eraseBowl(k) }); }
const SPONGE_R = 0.045;
function eraseBasin(s) { return (x) => { const Bs = BATH.basin, n = Math.ceil(clamp(s) * 300); x.fillStyle = '#000'; for (let i = 0; i <= n; i++) { const p = spongeXY(i / 300); x.beginPath(); x.ellipse(((p.x - Bs.x[0]) / (Bs.x[1] - Bs.x[0])) * BW, ((Bs.y[1] - p.y) / (Bs.y[1] - Bs.y[0])) * BH, (SPONGE_R / (Bs.x[1] - Bs.x[0])) * BW * 1.2, (SPONGE_R / (Bs.y[1] - Bs.y[0])) * BH * 0.9, 0, 0, TAU); x.fill(); } }; }
export function basinLook(k) { if (k >= 1) return B.basinTex.redraw('clean', { clean: 1 }); if (k <= 0) return B.basinTex.redraw('dirty', { clean: 0 }); B.basinTex.redraw('s' + k.toFixed(4), { erase: eraseBasin(k) }); }
/** The floor brush's swath (rotated rectangles along its path) as canvas strokes. */
function floorSwath(x, s, grow = 1) { const n = Math.ceil(clamp(s) * 260); for (let i = 0; i <= n; i++) { const q = floorBrushAt(i / 260); x.save(); x.translate(fpx(q.p.x), fpy(q.p.y)); x.rotate(-Math.atan2(q.dir.y, q.dir.x) + Math.PI / 2); x.fillRect(-FLOOR_BRUSH.w * FPM * 0.5 * grow, -FLOOR_BRUSH.d * FPM * 0.5, FLOOR_BRUSH.w * FPM * grow, FLOOR_BRUSH.d * FPM); x.restore(); } }
/** Soap suds where the brush has scrubbed (deterministic dots), optionally only outside the rinse water. */
function suds(x, inSwath, alpha = 1, keep = null) { const r = rng(215); for (let i = 0; i < 900; i++) { const X = FX[0] + r() * (FX[1] - FX[0]), Y = FY[0] + r() * (FY[1] - FY[0]), rr = 2 + r() * 6, a = r(); if (!inSwath(X, Y)) continue; if (keep && !keep(X, Y)) continue; x.fillStyle = `rgba(250,250,245,${(0.35 + 0.4 * a) * alpha})`; x.beginPath(); x.arc(fpx(X), fpy(Y), rr, 0, TAU); x.fill(); } }
const swathHas = (s) => (X, Y) => { const n = Math.ceil(clamp(s) * 60); for (let i = 0; i <= n; i++) { const q = floorBrushAt(i / 60), d = V3(X, Y, 0).sub(q.p), a = d.dot(q.dir), b = d.dot(V3(-q.dir.y, q.dir.x, 0)); if (Math.abs(a) < 0.07 && Math.abs(b) < FLOOR_BRUSH.w * 0.5) return true; } return false; };
/** The rinse water spreading from where the bucket pours towards the drain (a chain of discs growing along the flow), w 0 … 1. */
export const POUR_AT = V3(4.62, 3.58, 0);
function waterDiscs(w) { const D = BATH.drain, out = []; for (let i = 0; i <= 14; i++) { const f = i / 14, reach = clamp(w * 1.6 - f * 0.9); if (reach <= 0) continue; const p = POUR_AT.clone().lerp(D, f), r = (0.1 + 0.32 * Math.sin(Math.PI * Math.min(1, f + 0.15))) * Math.sqrt(reach); out.push([p.x + 0.06 * Math.sin(i * 1.7), p.y + 0.05 * Math.cos(i * 2.3), r]); } return out; }
/** The floor at e212: phase 'scrub' (dirt erased under the swath to s, suds there) or 'rinse' (all scrubbed, suds washed away where the water has run, w 0 … 1). */
export function floorLook(k, o = {}) { if (o.phase === 'scrub') return B.floorTex.redraw('scrub' + o.s.toFixed(4), { erase: (x) => floorSwath(x, o.s), over: (x) => suds(x, swathHas(o.s)) });
  if (o.phase === 'rinse') { const W = waterDiscs(o.w), inW = (X, Y) => W.some(([a, b, r]) => (X - a) ** 2 + (Y - b) ** 2 < r * r); return B.floorTex.redraw('rinse' + o.w.toFixed(4), { clean: 1, over: (x) => { suds(x, swathHas(1), 1, (X, Y) => !inW(X, Y)); x.fillStyle = 'rgba(150,195,215,0.35)'; for (const [a, b, r] of W) { x.beginPath(); x.arc(fpx(a), fpy(b), r * FPM, 0, TAU); x.fill(); } x.fillStyle = 'rgba(255,255,255,0.5)'; for (const [a, b, r] of W) { x.beginPath(); x.ellipse(fpx(a - r * 0.3), fpy(b + r * 0.3), r * FPM * 0.25, r * FPM * 0.06, -0.6, 0, TAU); x.fill(); } } }); }
  if (k >= 1) return B.floorTex.redraw('clean', { clean: 1, over: (x) => { x.fillStyle = 'rgba(160,200,215,0.12)'; x.fillRect(fpx(4.3), fpy(4.05), fpx(5.15) - fpx(4.3), fpy(3.3) - fpy(4.05)); } }); return B.floorTex.redraw('dirty', { clean: 0 }); }

// the layers: later shots see a clean bowl / basin / floor; before the task, the dirty pictures. The shot itself passes its own partial look.
addLayer('toilet', (rm, k, { id }) => { if (!B) return; if (rm.layers.toilet) rm.layers.toilet.visible = k < 1; if (id === 'e211' && k > 0 && k < 1) return; toiletLook(k >= 1 ? 1 : 0); });
addLayer('bathroom', (rm, k, { id }) => { if (!B) return; if (rm.layers.bathroom) rm.layers.bathroom.visible = k < 1; if (id === 'e212' && k > 0 && k < 1) return; basinLook(k >= 1 ? 1 : 0); floorLook(k >= 1 ? 1 : 0); });

addSet('bathA', build);
