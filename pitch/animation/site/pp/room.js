// NARA REUNION: Nara's rented room, ONE metric plan for all 30 episodes (art model, not a surveyed flat). Every camera and every later cleaning choice reads
// the same layout, so a cleared corner stays cleared from every angle.
//   Interior x 0 … 3.6 (west → east), y 0 … 4.2 (south → north), ceiling z 2.6. Walls sit outside the interior.
//   South wall: the window (x 0.35 … 1.55, z 0.95 … 2.1) with the desk under it (x 0.2 … 1.7, y 0.1 … 0.72, top 0.74); desk chair at (0.95, 1.1) facing the desk.
//   Spare chair: (1.78, 0.97) at the desk's east end, turned towards the desk chair (where คุณเงา appears in EP1; both can reach the desk).
//   East wall: the bed along it (x 2.5 … 3.52, y 0.12 … 2.12, mattress top 0.5, pillow at the south end); the bathroom door (y 2.75 … 3.6) north of the bed,
//   the bathroom beyond it (x 3.72 … 5.2, y 2.6 … 4.2, white tiles).
//   North wall: the entry door (x 0.3 … 1.2); shoes heaped inside it.
//   West wall: the kitchen corner (counter x 0 … 0.6, y 2.5 … 3.9, top 0.9, sink at y 3.0 … 3.4); the bin at (0.25, 1.95).
//   Floor: a low table with takeaway boxes at (1.5, 2.35); the laundry basket at (2.85, 2.5) and a heap at (1.75, 3.15); dust everywhere except the worn path
//   door → chair and chair → bed.
// The mess is a LAYER: EP2 (the cleaning day) groups every dirty thing under the task that removes it (set.layers.trash, .dishes, .laundry, .desk, .sweep, .bed, .shoes);
// state.js says which tasks are done at a shot, and each task's own module (or this file, for the default) shows or hides its layer. The plan never moves.
import { THREE, toon, rng } from '/pp/gl.js';
import { addSet } from '/pp/stage.js';
import { rbox } from '/pp/beam.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const R = { w: 3.6, d: 4.2, h: 2.6, desk: { x: [0.2, 1.7], y: [0.1, 0.72], top: 0.74 }, chair: { x: 0.95, y: 1.1, seat: 0.47 }, spare: { x: 1.78, y: 0.97, seat: 0.45, yaw: -1.756 },
  bed: { x: [2.5, 3.52], y: [0.12, 2.12], top: 0.5 }, bath: { y: [2.75, 3.6] }, door: { x: [0.3, 1.2] }, window: { x: [0.35, 1.55], z: [0.95, 2.1] }, sink: { y: [3.0, 3.4] },
  table: { x: 1.5, y: 2.35, top: 0.34 }, basket: V3(2.85, 2.5, 0), heap: V3(1.75, 3.15, 0), bin: V3(0.25, 1.95, 0), phoneRest: V3(0.78, 0.47, 0.745), contractRest: V3(1.36, 0.47, 0.7456), dishes: V3(0.45, 0.4, 0.76) };
const C = { wall: '#d9d1c4', wallDim: '#c9c0b2', floor: '#a88765', floorDark: '#8e6f52', trim: '#b5a993', desk: '#9a7a5a', deskDark: '#6f5640', chair: '#4a4e5a', wood: '#8a6a4c', bed: '#d7d0c2', sheet: '#a9b1a6', blanket: '#8d9a8c', pillow: '#d8cc9e',
  tile: '#e9eef0', tileLine: '#c4cfd4', counter: '#cfc8bb', cab: '#9fa6a0', plate: '#ece8df', food: '#b0773c', grime: '#8b7a5c', bag: '#2d3036', cloth: ['#6e7f9c', '#b45a5a', '#e2d6bf', '#4f6b58', '#c99b4a', '#7b6a8e', '#3c3f48'], dust: '#a59c8c' };

function box(g, [x0, x1], [y0, y1], [z0, z1], color, o = {}) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), toon(color)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = o.cast ?? true; m.receiveShadow = true; g.add(m); return m; }
function cyl(g, r0, r1, h, x, y, z, color, seg = 24, o = {}) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg).rotateX(Math.PI / 2), toon(color)); m.position.set(x, y, z + h / 2); m.castShadow = o.cast ?? true; m.receiveShadow = true; g.add(m); return m; }
function blob(g, rx, ry, rz, x, y, z, color, rot = 0) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(rx, ry, rz), toon(color)); m.position.set(x, y, z); m.rotation.z = rot; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }
/** A canvas texture drawn on demand (fonts are loaded before the first frame); redraw(key, …) only repaints when the key changes. */
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { c, x, key: null }; t.redraw = (key, ...a) => { if (t.userData.key === key) return; t.userData.key = key; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); draw(x, w, h, key, ...a); t.needsUpdate = true; }; return t; }
/** Walls along x at y with rectangular holes [{x:[a,b], z:[c,d]}]; walls never cast shadows (the key light stands for the room's light, not the sun). */
function wallX(g, { x: [x0, x1], y, t = 0.12, z: [z0, z1], holes = [], color = C.wall }) { const xs = [x0, x1, ...holes.flatMap((h) => h.x)].sort((a, b) => a - b), parts = [];
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1]; if (b - a < 1e-4) continue; const mid = (a + b) / 2, h = holes.find((o) => mid > o.x[0] && mid < o.x[1]);
    if (!h) parts.push(box(g, [a, b], [y - t / 2, y + t / 2], [z0, z1], color, { cast: false })); else { if (h.z[0] > z0) parts.push(box(g, [a, b], [y - t / 2, y + t / 2], [z0, h.z[0]], color, { cast: false })); if (h.z[1] < z1) parts.push(box(g, [a, b], [y - t / 2, y + t / 2], [h.z[1], z1], color, { cast: false })); } } return parts; }
function wallY(g, { y: [y0, y1], x, t = 0.12, z: [z0, z1], holes = [], color = C.wall }) { const ys = [y0, y1, ...holes.flatMap((h) => h.y)].sort((a, b) => a - b), parts = [];
  for (let i = 0; i < ys.length - 1; i++) { const a = ys[i], b = ys[i + 1]; if (b - a < 1e-4) continue; const mid = (a + b) / 2, h = holes.find((o) => mid > o.y[0] && mid < o.y[1]);
    if (!h) parts.push(box(g, [x - t / 2, x + t / 2], [a, b], [z0, z1], color, { cast: false })); else { if (h.z[0] > z0) parts.push(box(g, [x - t / 2, x + t / 2], [a, b], [z0, h.z[0]], color, { cast: false })); if (h.z[1] < z1) parts.push(box(g, [x - t / 2, x + t / 2], [a, b], [h.z[1], z1], color, { cast: false })); } } return parts; }
/** A plain chair: seat at `seat`, the back behind a person sitting on it (people face −y at yaw 0, so the back is at local +y). */
function chair(g, x, y, yaw, seat, color, office = false) { const c = new THREE.Group(); c.position.set(x, y, 0); c.rotation.z = yaw; g.add(c);
  box(c, [-0.21, 0.21], [-0.2, 0.22], [seat - 0.05, seat], color); box(c, [-0.2, 0.2], [0.2, 0.24], [seat, seat + 0.42], color);
  if (office) { cyl(c, 0.025, 0.025, seat - 0.12, 0, 0, 0.07, '#2a2c33', 12); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.03), toon('#2a2c33')); l.position.set(Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0.05); l.rotation.z = -a; c.add(l); } }
  else for (const [a, b] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.19], [0.18, 0.19]]) box(c, [a - 0.02, a + 0.02], [b - 0.02, b + 0.02], [0, seat - 0.05], C.wood);
  return c; }

function build(S) { const g = new THREE.Group(), r = rng(77); S.scene.add(g); const walls = {}, mess = new THREE.Group(); g.add(mess);
  const L = {}; for (const k of ['trash', 'dishes', 'laundry', 'desk', 'sweep', 'bed', 'shoes', 'window', 'toilet', 'bathroom', 'mop']) { L[k] = new THREE.Group(); L[k].name = 'layer-' + k; mess.add(L[k]); }
  // floor, ceiling, walls
  box(g, [-0.12, 3.72], [-0.12, 4.32], [-0.06, 0], C.floor, { cast: false }); for (let i = 1; i < 12; i++) box(g, [-0.12 + i * 0.32, -0.12 + i * 0.32 + 0.004], [-0.12, 4.32], [0, 0.0015], C.floorDark, { cast: false });
  walls.ceil = [box(g, [-0.12, 3.72], [-0.12, 4.32], [2.6, 2.66], '#e6e0d5', { cast: false })];
  walls.S = wallX(g, { x: [-0.12, 3.72], y: -0.06, z: [0, 2.6], holes: [{ x: R.window.x, z: R.window.z }] });
  walls.N = wallX(g, { x: [-0.12, 3.72], y: 4.26, z: [0, 2.6], holes: [{ x: R.door.x, z: [0, 2.05] }] });
  walls.W = wallY(g, { y: [-0.12, 4.32], x: -0.06, z: [0, 2.6] });
  walls.E = wallY(g, { y: [-0.12, 4.32], x: 3.66, z: [0, 2.6], holes: [{ y: R.bath.y, z: [0, 2.05] }] });
  // skirting and door frames
  box(g, [0, 3.6], [0, 0.015], [0, 0.07], C.trim); box(g, [0, 0.015], [0, 4.2], [0, 0.07], C.trim);
  for (const [a, b] of [[0.27, 0.3], [1.2, 1.23]]) box(g, [a, b], [4.17, 4.2], [0, 2.08], C.trim); box(g, [0.27, 1.23], [4.17, 4.2], [2.05, 2.1], C.trim);
  const entry = box(g, [0.3, 1.2], [4.21, 4.25], [0, 2.05], '#7a5a40'); const knob = cyl(g, 0.02, 0.02, 0.05, 1.08, 4.18, 1.0, '#c9b48a', 12); knob.rotation.x = Math.PI / 2;
  // the window: frame, glass, the night outside, curtains drawn half across
  const W0 = R.window; box(g, [W0.x[0] - 0.04, W0.x[1] + 0.04], [-0.02, 0.02], [W0.z[0] - 0.04, W0.z[0]], '#e8e3da'); box(g, [W0.x[0] - 0.04, W0.x[1] + 0.04], [-0.02, 0.02], [W0.z[1], W0.z[1] + 0.04], '#e8e3da'); box(g, [0.93, 0.97], [-0.04, 0.0], [W0.z[0], W0.z[1]], '#e8e3da');
  const night = canvasTex(512, 512, (x, w, h, key, m) => { if (String(key).startsWith('day:')) return drawDaySky(x, w, h, m); const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d1530'); gr.addColorStop(1, '#2a2f55'); x.fillStyle = gr; x.fillRect(0, 0, w, h); const q = rng(5); x.fillStyle = '#1a1d2c'; for (let i = 0; i < 9; i++) { const bw = 40 + q() * 70, bh = 120 + q() * 260, bx = i * 60 - 20 + q() * 20; x.fillRect(bx, h - bh, bw, bh); for (let k = 0; k < 14; k++) { if (q() < 0.5) continue; x.fillStyle = q() < 0.7 ? '#f3d58a' : '#9fc7f0'; x.fillRect(bx + 6 + q() * (bw - 14), h - bh + 10 + q() * (bh - 20), 6, 8); x.fillStyle = '#1a1d2c'; } } x.fillStyle = '#f4f0dc'; x.beginPath(); x.arc(400, 90, 26, 0, 7); x.fill(); });
  night.redraw('night'); /* EP2: setClock() repaints this with the story day's sky */ const sky = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshBasicMaterial({ map: night, toneMapped: false })); sky.position.set(0.95, -1.4, 1.5); sky.rotation.x = Math.PI / 2; g.add(sky);
  for (const [x0, x1] of [[0.3, 0.72], [1.28, 1.6]]) { const cu = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.04, 1.35, 6, 1, 1), toon('#7e8aa0')); const p = cu.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.018 * Math.sin(p.getX(i) * 40)); cu.geometry.computeVertexNormals(); cu.position.set((x0 + x1) / 2, 0.06, 1.48); g.add(cu); }
  box(g, [0.25, 1.65], [0.04, 0.07], [2.18, 2.2], '#8c8c8c');
  // the desk, its chair, the spare chair
  const D = R.desk; box(g, [D.x[0], D.x[1]], [D.y[0], D.y[1]], [D.top - 0.03, D.top], C.desk); for (const x of [D.x[0] + 0.03, D.x[1] - 0.03]) box(g, [x - 0.025, x + 0.025], [D.y[0], D.y[1]], [0, D.top - 0.03], C.deskDark); box(g, [D.x[1] - 0.45, D.x[1] - 0.05], [D.y[0], D.y[1] - 0.04], [D.top - 0.22, D.top - 0.03], C.deskDark);
  const deskChair = chair(g, R.chair.x, R.chair.y, 0, R.chair.seat, C.chair, true), spare = chair(g, R.spare.x, R.spare.y, R.spare.yaw, R.spare.seat, C.wood);
  // the desk clutter: a dish stack, a bowl with a spoon, a mug, a noodle cup, tissues; the small mirror leaning at the back, half hidden; the school photo; the lamp
  const dz = D.top, dish = new THREE.Group(), plates = new THREE.Group(); L.dishes.add(dish); dish.add(plates); for (let i = 0; i < 5; i++) cyl(plates, 0.1 - i * 0.004, 0.11 - i * 0.004, 0.014, 0.42 + i * 0.006, 0.36 - i * 0.004, dz + i * 0.016, i % 2 ? C.plate : '#e4ddcc', 28);
  blob(plates, 0.06, 0.06, 0.012, 0.43, 0.36, dz + 0.085, C.food); cyl(dish, 0.05, 0.075, 0.06, 0.62, 0.52, dz, '#d9dfe6', 24); blob(dish, 0.06, 0.06, 0.01, 0.62, 0.52, dz + 0.055, C.grime); const sp = box(dish, [0.6, 0.62], [0.47, 0.6], [dz + 0.07, dz + 0.078], '#b8bcc4'); sp.rotation.x = 0.4;
  cyl(dish, 0.035, 0.038, 0.09, 0.28, 0.55, dz, '#c75b4a', 18); const noodle = new THREE.Group(); L.trash.add(noodle); cyl(noodle, 0.04, 0.05, 0.1, 0.62, 0.24, dz, '#f0e6cf', 20); blob(noodle, 0.045, 0.045, 0.006, 0.62, 0.24, dz + 0.1, '#c9a46a');
  const tissues = new THREE.Group(); L.trash.add(tissues); for (const [x, y] of [[0.3, 0.66], [0.86, 0.66], [0.25, 0.2]]) blob(tissues, 0.03, 0.03, 0.022, x, y, dz + 0.02, '#f4f2ee');
  const mirror = new THREE.Group(); g.add(mirror); box(mirror, [0.34, 0.6], [0.15, 0.17], [dz, dz + 0.3], '#5c4a3a'); const glass = box(mirror, [0.36, 0.58], [0.145, 0.15], [dz + 0.02, dz + 0.28], '#9fb3c2'); mirror.rotation.x = 0; mirror.userData.glass = glass;
  const photoTex = canvasTex(256, 320, (x, w, h, key, o = {}) => { if (o.pic) { x.fillStyle = '#e9e1cf'; x.fillRect(0, 0, w, h); x.drawImage(o.pic, 14, 14, w - 28, h - 28); return; } x.fillStyle = '#e9e1cf'; x.fillRect(0, 0, w, h); x.fillStyle = '#9cc0d8'; x.fillRect(16, 16, w - 32, h - 92); x.fillStyle = '#6f9a5a'; x.fillRect(16, h - 150, w - 32, 74); const fig = (cx, hc, skin, hair, h0) => { x.fillStyle = '#f4f4f0'; x.fillRect(cx - 26, h0, 52, 70); x.fillStyle = '#28325a'; x.fillRect(cx - 26, h0 + 70, 52, 44); x.fillStyle = skin; x.beginPath(); x.arc(cx, h0 - 22, 22, 0, 7); x.fill(); x.fillStyle = hair; x.beginPath(); x.arc(cx, h0 - 28, 23, Math.PI, 0); x.fill(); if (hc) x.fillRect(cx - 23, h0 - 28, 10, 44); }; fig(96, true, '#d8a582', '#221a1e', 120); fig(160, false, '#d6a37b', '#2a1d16', 108); x.fillStyle = '#4a3f33'; x.font = '600 26px Kanit'; x.textAlign = 'center'; x.fillText('ม.6', w / 2, h - 30); });
  const photo = new THREE.Group(); g.add(photo); box(photo, [1.17, 1.33], [0.14, 0.16], [dz, dz + 0.2], '#6a4f3a'); const pp = new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.17), new THREE.MeshBasicMaterial({ map: photoTex })); pp.position.set(1.25, 0.165, dz + 0.1); pp.rotation.x = Math.PI / 2; pp.rotation.y = Math.PI; photo.add(pp); photo.userData.tex = photoTex;
  const lamp = new THREE.Group(); g.add(lamp); cyl(lamp, 0.07, 0.065, 0.02, 1.52, 0.28, dz, '#30343c', 20); const arm = box(lamp, [1.505, 1.535], [0.26, 0.3], [dz + 0.02, dz + 0.38], '#30343c'); arm.rotation.x = -0.15; const shade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 20, 1, true), new THREE.MeshToonMaterial({ color: '#30343c', side: THREE.DoubleSide })); shade.position.set(1.47, 0.36, dz + 0.37); shade.rotation.x = -0.5; shade.rotation.z = 0.4; lamp.add(shade); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3cf' })); bulb.position.set(1.46, 0.37, dz + 0.34); lamp.add(bulb);
  const lampLight = new THREE.PointLight('#ffd9a0', 2.6, 4.2, 1.5); lampLight.position.set(1.42, 0.42, dz + 0.3); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024); lampLight.shadow.bias = -0.002; g.add(lampLight);
  // the bed (owner: "make it realistic"): a wooden base and headboard, a rounded mattress, a fitted sheet with old stains, a dented yellowed pillow, a duvet
  // that is one draped cloth (folds, a rumple where she got up, its edges hanging down the sides), and clothes lying flat and creased on it
  const bed = buildBed(g, L);
  // the bathroom: the doorway north of the bed, the door swung in against the bathroom wall, white tiles and a cool light
  const bath = new THREE.Group(); g.add(bath); box(bath, [3.72, 5.2], [2.6, 4.2], [-0.06, 0], C.tile, { cast: false }); box(bath, [5.2, 5.26], [2.6, 4.2], [0, 2.6], C.tile, { cast: false }); box(bath, [3.72, 5.2], [4.2, 4.26], [0, 2.6], C.tile, { cast: false }); box(bath, [3.72, 5.2], [2.54, 2.6], [0, 2.6], C.tile, { cast: false });
  for (let i = 1; i < 10; i++) box(bath, [5.195, 5.2], [2.6, 4.2], [i * 0.25, i * 0.25 + 0.006], C.tileLine, { cast: false }); for (let i = 1; i < 6; i++) box(bath, [5.195, 5.2], [2.6 + i * 0.27, 2.6 + i * 0.27 + 0.006], [0, 2.6], C.tileLine, { cast: false });
  cyl(bath, 0.012, 0.012, 0.9, 5.13, 3.4, 1.2, '#b9c0c6', 10); const head = cyl(bath, 0.05, 0.04, 0.03, 5.08, 3.4, 2.08, '#b9c0c6', 16); head.rotation.y = 0.6; box(bath, [5.12, 5.18], [2.75, 3.15], [1.35, 1.38], '#b9c0c6'); box(bath, [5.08, 5.15], [2.8, 3.1], [0.95, 1.35], '#e2b9a2');
  const bdoor = box(bath, [3.74, 3.78], [3.6, 4.15], [0, 2.03], '#e7e2d8'); for (const [a, b] of [[2.72, 2.75], [3.6, 3.63]]) box(g, [3.58, 3.6], [a, b], [0, 2.08], C.trim); box(g, [3.58, 3.6], [2.72, 3.63], [2.05, 2.1], C.trim);
  const bathLight = new THREE.PointLight('#e6f2ff', 2.2, 4, 1.4); bathLight.position.set(4.5, 3.4, 2.3); bath.add(bathLight);
  // the kitchen corner: counter, sink with dishes, cupboards, a shelf, a kettle
  box(g, [0, 0.6], [2.5, 3.9], [0, 0.86], C.cab); box(g, [0, 0.62], [2.48, 3.92], [0.86, 0.9], C.counter); box(g, [0.1, 0.5], [R.sink.y[0], R.sink.y[1]], [0.86, 0.905], '#7a8088'); box(g, [0, 0.35], [2.5, 3.9], [1.5, 1.53], C.wood); for (let i = 0; i < 4; i++) cyl(g, 0.05, 0.05, 0.14, 0.15, 2.7 + i * 0.3, 1.53, ['#c96a3a', '#e2d6bf', '#5a8a6a', '#d9b84a'][i], 14);
  const sinkDishes = new THREE.Group(); L.dishes.add(sinkDishes); for (let i = 0; i < 4; i++) cyl(sinkDishes, 0.11, 0.12, 0.013, 0.3 + (i % 2) * 0.02, 3.2 + i * 0.01, 0.9 + i * 0.015, C.plate, 24); for (let i = 0; i < 3; i++) cyl(sinkDishes, 0.04, 0.05, 0.07, 0.42, 2.7 + i * 0.12, 0.9, ['#d9dfe6', '#c75b4a', '#f0e6cf'][i], 16); cyl(g, 0.07, 0.08, 0.2, 0.3, 3.7, 0.9, '#3e4450', 18); box(g, [0.04, 0.58], [3.55, 3.9], [0.0, 0.05], '#7e857f');
  // the low table and the takeaway boxes
  const T0 = R.table; box(g, [T0.x - 0.3, T0.x + 0.3], [T0.y - 0.22, T0.y + 0.22], [T0.top - 0.025, T0.top], '#c6b69a'); for (const [a, b] of [[-0.26, -0.18], [0.26, -0.18], [-0.26, 0.18], [0.26, 0.18]]) box(g, [T0.x + a - 0.02, T0.x + a + 0.02], [T0.y + b - 0.02, T0.y + b + 0.02], [0, T0.top - 0.025], '#a3937a');
  for (const [x, y, c] of [[-0.14, -0.06, '#f2efe8'], [0.1, 0.08, '#f2efe8'], [0.16, -0.12, '#c75b4a']]) box(L.trash, [T0.x + x - 0.09, T0.x + x + 0.09], [T0.y + y - 0.07, T0.y + y + 0.07], [T0.top, T0.top + 0.06], c); for (const [x, y] of [[0.22, 0.14], [-0.22, 0.12]]) cyl(L.trash, 0.03, 0.03, 0.2, T0.x + x, T0.y + y, T0.top, '#7fb2c9', 14);
  // laundry: the basket overflowing, a heap on the floor, a hoodie on the wall hook by the door
  cyl(g, 0.2, 0.23, 0.42, R.basket.x, R.basket.y, 0, '#c9c2b5', 28); for (let i = 0; i < 7; i++) blob(L.laundry, 0.11 + r() * 0.06, 0.09 + r() * 0.05, 0.06, R.basket.x + (r() - 0.5) * 0.24, R.basket.y + (r() - 0.5) * 0.24, 0.43 + r() * 0.08, C.cloth[i % 7], r() * 3);
  for (let i = 0; i < 9; i++) blob(L.laundry, 0.14 + r() * 0.1, 0.1 + r() * 0.07, 0.05 + r() * 0.03, R.heap.x + (r() - 0.5) * 0.55, R.heap.y + (r() - 0.5) * 0.4, 0.04 + r() * 0.08, C.cloth[(i + 3) % 7], r() * 3);
  box(g, [1.5, 1.54], [4.17, 4.2], [1.6, 1.64], '#8a8a8a'); blob(mess, 0.2, 0.06, 0.32, 1.52, 4.12, 1.32, '#3f4a66');
  // the bin overflowing and two bags beside it; shoes by the entry
  cyl(g, 0.14, 0.16, 0.38, R.bin.x, R.bin.y, 0, '#56606b', 22); for (let i = 0; i < 4; i++) blob(L.trash, 0.08, 0.07, 0.05, R.bin.x + (r() - 0.5) * 0.12, R.bin.y + (r() - 0.5) * 0.12, 0.4 + r() * 0.05, ['#f2efe8', '#d8d0bf', '#c75b4a', '#eae6dc'][i]); for (const [x, y] of [[0.2, 1.55], [0.45, 2.2]]) blob(L.trash, 0.16, 0.14, 0.17, x, y, 0.15, C.bag);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(rbox(0.1, 0.25, 0.08, 0.5, 4), toon(['#3b3d44', '#c9c2b5', '#7a4a2e', '#e8e4dc', '#5a6a8a', '#3b3d44'][i])); s.position.set(0.45 + r() * 0.75, 3.75 + r() * 0.3, 0.04); s.rotation.z = r() * 3; s.rotation.y = r() < 0.3 ? 1.4 : 0; s.castShadow = true; L.shoes.add(s); }
  // dust: soft grey blots everywhere except the worn path (door → chair, chair → bed)
  const near = (x, y, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, V3(x, y, 0).sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(V3(x, y, 0)); }, P1 = [V3(0.75, 4.1), V3(1.0, 1.6)], P2 = [V3(1.0, 1.6), V3(2.35, 1.2)];
  const dustMat = new THREE.MeshBasicMaterial({ color: C.dust, transparent: true, opacity: 0.22, depthWrite: false }); for (let i = 0; i < 320; i++) { const x = 0.05 + r() * 3.5, y = 0.05 + r() * 4.1; if (near(x, y, ...P1) < 0.34 || near(x, y, ...P2) < 0.3) continue; const d = new THREE.Mesh(new THREE.CircleGeometry(0.015 + r() * 0.05, 9), dustMat); d.position.set(x, y, 0.004 + i * 0.00001); d.scale.y = 0.6 + r() * 0.8; d.rotation.z = r() * 3; d.userData.xy = [x, y]; L.sweep.add(d); }
  for (let i = 0; i < 40; i++) { const x = 0.25 + r() * 1.4, y = 0.15 + r() * 0.5; if (x > 0.7 && x < 1.25 && y > 0.3) continue; const d = new THREE.Mesh(new THREE.CircleGeometry(0.008 + r() * 0.02, 10), dustMat); d.position.set(x, y, dz + 0.0015); d.userData.xy = [x, y]; L.desk.add(d); }
  // the phone and the contract (shots pose them); flies over the dishes
  // a generic modern smartphone (no logo): a satin metal frame, black glass with a thin bezel, a rounded display, a faint glass reflection, a camera block on the back
  const phone = new THREE.Group(); g.add(phone); const body = new THREE.Mesh(rbox(0.0716, 0.1476, 0.0078, 0.3, 6), toon('#8c8a86')); body.castShadow = true; phone.add(body);
  const front = new THREE.Mesh(rrGeom(0.0712, 0.1472, 0.0102), new THREE.MeshBasicMaterial({ color: '#040506' })); front.position.z = 0.00395; phone.add(front);
  const screenTex = canvasTex(1080, 2220, drawPhone); const screen = new THREE.Mesh(rrGeom(0.0678, 0.1438, 0.0088), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })); screen.position.z = 0.0041; phone.add(screen);
  const glossTex = canvasTex(256, 512, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.32, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(255,255,255,0.13)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }); glossTex.redraw('g');
  const gloss = new THREE.Mesh(rrGeom(0.0712, 0.1472, 0.0102), new THREE.MeshBasicMaterial({ map: glossTex, transparent: true, depthWrite: false, toneMapped: false })); gloss.position.z = 0.0043; phone.add(gloss);
  const cam = new THREE.Mesh(rbox(0.03, 0.03, 0.0018, 0.4, 4), toon('#7a7874')); cam.position.set(0.0165, 0.0535, -0.0046); phone.add(cam); for (const [lx, ly] of [[0.0095, 0.0605], [0.0095, 0.0465], [0.0235, 0.0535]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0056, 0.0016, 20).rotateX(Math.PI / 2), toon('#15161a')); l.position.set(lx, ly, -0.0062); phone.add(l); }
  // EP2: every screen key carries the story time after a '|' (set by dayRoom), so the status bar matches the HUD clock and repaints when it changes
  { const raw = screenTex.redraw; screenTex.redraw = (key, ...a) => raw(globalThis.__phoneTime ? `${key}|${globalThis.__phoneTime}` : key, ...a); }
  phone.userData = { tex: screenTex, screen };
  const contractTex = canvasTex(840, 1188, drawContract); contractTex.redraw('front'); const contract = new THREE.Group(); g.add(contract); const paper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.297, 0.0012), [toon('#efe7d2'), toon('#efe7d2'), toon('#efe7d2'), toon('#efe7d2'), new THREE.MeshToonMaterial({ map: contractTex }), toon('#e9e0c8')]); paper.castShadow = true; paper.receiveShadow = true; contract.add(paper);
  const flies = []; for (let i = 0; i < 8; i++) { const f = new THREE.Group(); f.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.0055, 0.009, 0.005), new THREE.MeshBasicMaterial({ color: '#15161a' }))); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10).scale(1, 0.5, 1), new THREE.MeshBasicMaterial({ color: '#cfd8e0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); w.position.set(s * 0.006, 0.002, 0.004); w.rotation.z = s * 0.5; f.add(w); f.userData[s] = w; } g.add(f); flies.push(f); }
  const pen = new THREE.Group(); g.add(pen); { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.13, 12), toon('#2f5fd0')); pen.add(b); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.016, 12), toon('#c9c9c9')); tip.position.y = -0.073; tip.rotation.x = Math.PI; pen.add(tip); const cl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.04, 0.006), toon('#c9c9c9')); cl.position.set(0, 0.04, 0.005); pen.add(cl); }
  // คุณเงา's money bag (owner 2026-11-13): a black briefcase that forms on the desk; its lid opens away from Nara onto stacks of plain, made-up notes
  // (no real banknote design). Its own materials, so it can fade in out of shadow. Front (handle, clasps) faces her (+y); the hinge is at the back (−y).
  const bag = new THREE.Group(); g.add(bag); const bagM = [], bm = (c) => { const m = new THREE.MeshToonMaterial({ color: c }); bagM.push(m); return m; }, BW = 0.5, BD = 0.34, BH = 0.13;
  { const body = new THREE.Mesh(rbox(BW, BD, BH * 0.72, 0.12, 4), bm('#2a2228')); body.position.z = BH * 0.36; bag.add(body); const inner = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.03, BD - 0.03, 0.004), bm('#5a1420')); inner.position.z = BH * 0.72 + 0.001; bag.add(inner);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.05), bm('#8d84ad')); st.position.set(-0.16 + i * 0.16, -0.12 + j * 0.08, BH * 0.72 - 0.02); bag.add(st); const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.072, 0.052), bm('#efe8d6')); band.position.copy(st.position); bag.add(band); }
    const hinge = new THREE.Group(); hinge.position.set(0, -BD / 2, BH * 0.72); bag.add(hinge); const lid = new THREE.Mesh(rbox(BW, BD, BH * 0.28, 0.12, 4), bm('#2a2228')); lid.position.set(0, BD / 2, BH * 0.14); hinge.add(lid);
    for (const x of [-0.14, 0.14]) { const cl = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.03), bm('#c9a24a')); cl.position.set(x, BD / 2 + 0.004, BH * 0.62); bag.add(cl); }
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 8, 20, Math.PI), bm('#1a1418')); hd.position.set(0, BD / 2 + 0.012, BH * 0.55); hd.rotation.x = Math.PI / 2; bag.add(hd);
    bag.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); bag.userData = { hinge, mats: bagM }; }
  const bagPool = new THREE.Mesh(new THREE.CircleGeometry(0.32, 40), new THREE.MeshBasicMaterial({ color: '#0b0910', transparent: true, depthWrite: false })); g.add(bagPool);
  const set = { g, walls, mess, layers: L, bed, night, dish, noodle, tissues, sinkDishes, plates, pen, photoTex, bag, bagPool, deskChair, spare, mirror, photo, lamp, lampLight, bulb, bath, bathLight, bdoor, phone, contract, flies, entry, sky,
    show(where, { cut }) { const on = where === 'room'; g.visible = on; for (const [k, list] of Object.entries(walls)) for (const m of list) m.visible = !cut.includes(k); phone.visible = false; contract.visible = false; pen.visible = false; bag.visible = false; bagPool.visible = false; /* once she has pulled the plates aside (the f06 shot), they stay aside for the rest of the film; before it they stand where they always were */ { const f6 = globalThis.__cues?.scenes?.find((x) => x.shot === 'f06'); if (f6 && (globalThis.__filmT ?? -1) >= f6.start) plates.position.set(0.04, 0.2, 0); else plates.position.set(0, 0, 0); } flies.forEach((f) => (f.visible = false)); if (set.pool) set.pool.visible = false; lampLight.intensity = 2.6; bulb.material.color.set('#fff3cf');
      /* EP2: every layer back to its dirty start; a shot then calls applyState(shotId, k) (state.js) */ mess.visible = true; for (const l of Object.values(L)) { l.visible = true; l.position.set(0, 0, 0); l.traverse((o) => { if (o !== l && o.userData.keep !== true) o.visible = true; }); } dish.position.set(0, 0, 0); for (const h of set.resets ?? []) h(set); } };
  return set; }

/** Height of the duvet's top surface over the mattress (world x, y): folds, a rumple where she got up, the top edge folded back. */
const BED = { x: [2.51, 3.51], y: [0.13, 2.11], top: 0.505 };
function duvetZ(x, y) { const fold = 0.016 * Math.sin(9 * x + 5 * y) + 0.011 * Math.sin(-6.5 * x + 13 * y + 1) + 0.008 * Math.sin(21 * x - 4 * y + 2);
  const lump = 0.1 * Math.exp(-(((x - 3.18) / 0.2) ** 2 + ((y - 1.12) / 0.32) ** 2)) + 0.05 * Math.exp(-(((x - 2.8) / 0.16) ** 2 + ((y - 1.5) / 0.22) ** 2)), lip = y < 0.82 ? 0.028 * Math.min(1, (0.82 - y) / 0.05) : 0;
  return BED.top + 0.035 + fold + lump + lip; }
/** The cloth over the bed as a mesh: inside the mattress it follows duvetZ; past an edge it turns down and hangs, with folds along the hang. */
/** Old brown body-oil and sweat stains (owner 2026-11-13: "brown on the pillow and the middle of the bed, so we see she never washes it"): blobs with ragged,
 * darker rims, 0 (clean) … 1 (darkest). spots: [x, y, r, strength] in the same plane as (x, y). */
function grime(x, y, spots) { let k = 0; for (const [cx, cy, r, a] of spots) { const dx = x - cx, dy = y - cy, ang = Math.atan2(dy, dx), rr = r * (1 + 0.18 * Math.sin(ang * 3 + cx * 7) + 0.1 * Math.sin(ang * 7 + cy * 11)), d = Math.hypot(dx, dy) / rr;
    if (d < 1.15) { const body = 0.55 * (1 - Math.min(1, d) ** 2), rim = 0.45 * Math.exp(-(((d - 0.95) / 0.09) ** 2)); k = Math.max(k, a * Math.min(1, body + rim)); } } return k; }
const BROWN = new THREE.Color('#6b4c2c');
function duvetGeo(x0, x1, y0, y1, nx = 80, ny = 110) { const pos = [], col = [], idx = [], base = new THREE.Color('#8394a8'), dark = new THREE.Color('#5d6b7d');
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny; const dx = x < BED.x[0] ? BED.x[0] - x : x > BED.x[1] ? x - BED.x[1] : 0, dy = y > BED.y[1] ? y - BED.y[1] : 0, d = Math.hypot(dx, dy);
    const ex = Math.min(Math.max(x, BED.x[0]), BED.x[1]), ey = Math.min(y, BED.y[1]); let z = duvetZ(ex, ey);
    if (d > 0) { const hang = Math.min(d, z - 0.08), w = 0.018 * Math.sin((dx ? y : x) * 26) * Math.min(1, d / 0.1); z -= hang; const out = 0.012 + w; x = dx ? (x < BED.x[0] ? BED.x[0] - out : BED.x[1] + out) : x; y = dy ? BED.y[1] + out : y; }
    pos.push(x, y, z); const k = Math.min(1, Math.max(0, 0.5 - (duvetZ(ex, ey) - BED.top - 0.035) * 14)) * (d > 0 ? 0.6 : 1); const c = base.clone().lerp(dark, k * 0.7); if (d === 0) c.lerp(BROWN, 0.75 * grime(x, y, [[3.02, 1.22, 0.2, 0.85], [2.82, 1.5, 0.11, 0.7], [3.24, 1.02, 0.09, 0.6], [2.95, 0.86, 0.07, 0.55]])); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
/** A piece of clothing lying on the duvet: a flat creased patch following the surface under it. */
function clothPatch(cx, cy, w, h, rot, color, seed) { const pos = [], idx = [], n = 22, q = rng(seed), ph = [q() * 6, q() * 6, q() * 6], c = Math.cos(rot), sn = Math.sin(rot);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * w, v = (j / n - 0.5) * h, edge = Math.min(i, j, n - i, n - j) / n, x = cx + u * c - v * sn, y = cy + u * sn + v * c;
    pos.push(x, y, duvetZ(Math.min(Math.max(x, BED.x[0]), BED.x[1]), Math.min(y, BED.y[1])) + 0.008 + 0.012 * Math.sin(u * 30 + ph[0]) * Math.sin(v * 22 + ph[1]) + 0.01 * Math.min(1, edge * 6) + 0.006 * Math.sin(u * 55 + v * 40 + ph[2])); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, cc = a + n + 1, e = cc + 1; idx.push(a, b, cc, b, e, cc); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m; }
function buildBed(g, L) { const soft = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o }), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const cx = 3.01, cy = 1.12; add(new THREE.BoxGeometry(1.02, 2.0, 0.2), toon('#7a5a40'), cx, cy, 0.18); for (const [dx, dy] of [[-0.46, -0.95], [0.46, -0.95], [-0.46, 0.95], [0.46, 0.95]]) add(new THREE.BoxGeometry(0.06, 0.06, 0.08), toon('#5e4430'), cx + dx, cy + dy, 0.04);
  add(rbox(1.06, 0.05, 0.86, 0.3, 4), toon('#7a5a40'), cx, 0.1, 0.52); add(rbox(0.98, 1.96, 0.22, 0.25, 6), soft('#ece6da'), cx, cy, 0.39);
  const sheet = add(rbox(0.995, 1.975, 0.11, 0.2, 6), soft('#b9bfb2'), cx, cy, 0.452); sheet.receiveShadow = true;
  const stain = new THREE.MeshBasicMaterial({ color: '#6b4c2c', transparent: true, opacity: 0.5, depthWrite: false }); for (const [x, y, r] of [[2.8, 0.62, 0.07], [2.95, 0.7, 0.04], [3.32, 0.5, 0.05], [3.12, 0.6, 0.06], [2.62, 0.55, 0.035]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 20), stain); d.position.set(x, y, 0.5085); d.scale.y = 0.7; L.bed.add(d); }
  // the pillow: a soft rounded block with a head dent, yellowed, with a faint sweat mark
  const pg = rbox(0.6, 0.36, 0.13, 0.6, 8), pp = pg.getAttribute('position'); for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i); if (z > 0) pp.setZ(i, z - 0.04 * Math.exp(-((x / 0.17) ** 2 + (y / 0.11) ** 2))); } pg.computeVertexNormals();
  { const pc = [], base = new THREE.Color('#e3d8b6'); for (let i = 0; i < pp.count; i++) { const c = base.clone(); if (pp.getZ(i) > -0.02) c.lerp(BROWN, 0.8 * grime(pp.getX(i), pp.getY(i), [[0.0, 0.0, 0.17, 0.85], [-0.2, 0.07, 0.07, 0.6], [0.17, -0.08, 0.06, 0.5], [0.03, -0.12, 0.05, 0.7]])); pc.push(c.r, c.g, c.b); } pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); }
  const pillow = add(pg, soft('#ffffff', { vertexColors: true }), 3.0, 0.36, 0.565); pillow.rotation.z = 0.06;
  // the duvet: pushed down from the pillow, rumpled, hanging over the open side and the foot
  const dv = new THREE.Mesh(duvetGeo(2.32, 3.53, 0.62, 2.35), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); dv.castShadow = dv.receiveShadow = true; g.add(dv); dv.name = 'duvet';
  // clothes left on it, lying flat and creased (a hoodie, jeans, a tee)
  L.laundry.add(clothPatch(2.78, 0.95, 0.42, 0.34, 0.5, '#3f4a66', 4), clothPatch(3.28, 1.75, 0.26, 0.6, -0.3, '#5f7aa0', 7), clothPatch(2.82, 1.92, 0.3, 0.28, 1.1, '#e2d6bf', 9));
  return { sheet, pillow, duvet: dv }; }

/** The money bag at its desk spot: a = how solid it is (0…1), open = lid angle (0…1), pool = the shadow it forms from (0…1). */
export const BAG_AT = V3(0.98, 0.44, 0.746);
export function setBag(set, { a = 1, open = 0, pool = 0 } = {}) { const b = set.bag; b.visible = a > 0.003; b.position.copy(BAG_AT); b.rotation.set(0, 0, 0); b.userData.hinge.rotation.x = 1.9 * open;
  for (const m of b.userData.mats) { const t = a < 0.999; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = a; m.depthWrite = !t || a > 0.6; }
  const p = set.bagPool; p.visible = pool > 0.01; p.position.copy(BAG_AT).add(V3(0, 0, 0.0012)); p.scale.setScalar(0.3 + 0.9 * pool); p.material.opacity = 0.8 * pool; }

/** EP2 (one story day): the window's sky and the room's own light at a story-clock time (minutes after midnight). Morning blue → bright noon → warm afternoon →
 * orange dusk → blue hour; the desk lamp is off by day and comes on at dusk. Repaints only when the 5-minute step changes. */
export function setClock(set, min) { const m = Math.round(min / 5) * 5; set.night.redraw(`day:${m}`, m); set.sky.material.color.set('#ffffff');
  const dusk = Math.min(1, Math.max(0, (m - 1050) / 60)); set.lampLight.intensity = 2.6 * Math.min(1, Math.max(0, (m - 1085) / 20)); set.bulb.material.color.set(m >= 1090 ? '#fff3cf' : '#8a8478'); return dusk; }
function drawDaySky(x, w, h, m) { const H = m / 60, k = (a, b) => Math.min(1, Math.max(0, (H - a) / (b - a))), mix = (c0, c1, t) => { const A = new THREE.Color(c0), B = new THREE.Color(c1); return '#' + A.lerp(B, t).getHexString(); };
  const dusk = k(17.3, 18.3), blue = k(18.3, 18.9), top = mix(mix(mix('#6fa6dc', '#4f8fd6', k(9, 12)), '#e9a35a', dusk), '#2d3c72', blue), bot = mix(mix(mix('#cfe3f2', '#d9ecf7', k(9, 12)), '#ffcf8a', dusk), '#9a6a8a', blue);
  const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); x.fillStyle = gr; x.fillRect(0, 0, w, h);
  // the sun's disc low over the roofs at dusk; a few soft clouds by day
  if (dusk > 0 && blue < 1) { x.fillStyle = `rgba(255,214,140,${0.85 * (1 - blue)})`; x.beginPath(); x.arc(150, 300 + 120 * dusk, 34, 0, 7); x.fill(); }
  const q = rng(11); x.fillStyle = `rgba(255,255,255,${0.55 * (1 - blue)})`; for (let i = 0; i < 5; i++) { const cx = q() * w, cy = 40 + q() * 160; for (let j = 0; j < 4; j++) { x.beginPath(); x.ellipse(cx + j * 22 - 30, cy + (j % 2) * 6, 34, 16, 0, 0, 7); x.fill(); } }
  // the same skyline as the EP1 night: building blocks, windows lit only from dusk
  const qb = rng(5), bc = mix(mix('#8d97a6', '#7a8496', k(9, 12)), '#4a3f52', Math.max(dusk * 0.6, blue)); for (let i = 0; i < 9; i++) { const bw = 40 + qb() * 70, bh = 120 + qb() * 260, bx = i * 60 - 20 + qb() * 20; x.fillStyle = bc; x.fillRect(bx, h - bh, bw, bh);
    for (let j = 0; j < 14; j++) { if (qb() < 0.5) continue; const lit = qb() < 0.7, wx = bx + 6 + qb() * (bw - 14), wy = h - bh + 10 + qb() * (bh - 20); x.fillStyle = blue > 0.3 && lit ? '#f3d58a' : 'rgba(40,48,60,0.35)'; x.fillRect(wx, wy, 6, 8); } } }

/** The flies over a point: each on its own looping path (a function of time only); scatter (0…1) throws them outwards. */
export function flyAt(set, t, c, { scatter = 0, n = 3, r = 0.11, from = 0 } = {}) { set.flies.forEach((f, i) => { if (i < from || i >= from + n) return; f.visible = true; const a = t * (2.1 + i * 0.7) + i * 2.1, rr = r * (0.7 + 0.3 * Math.sin(t * 1.3 + i)) + scatter * (0.5 + 0.3 * i);
  f.position.set(c.x + Math.cos(a) * rr, c.y + Math.sin(a * 1.13) * rr * 0.8, c.z + 0.05 + 0.04 * Math.sin(t * 3.1 + i) + scatter * 0.25); f.rotation.z = a + Math.PI / 2; const flap = Math.sin(t * 90 + i) * 0.6; f.userData[-1].rotation.y = flap; f.userData[1].rotation.y = -flap; }); }

// ---- the phone's screen: every state is drawn from the story's words (fictional apps; no real brand, bank or social network)
const ROUND = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
/** A flat rounded rectangle (metres, centred) with 0–1 UVs across its bounds: the phone's glass and display. */
function rrGeom(w, h, r) { const S = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2; S.moveTo(x0 + r, y0); S.lineTo(x0 + w - r, y0); S.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); S.lineTo(x0 + w, y0 + h - r); S.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); S.lineTo(x0 + r, y0 + h); S.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); S.lineTo(x0, y0 + r); S.quadraticCurveTo(x0, y0, x0 + r, y0);
  const g = new THREE.ShapeGeometry(S, 12), p = g.getAttribute('position'), uv = g.getAttribute('uv'); for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / w, (p.getY(i) - y0) / h); uv.needsUpdate = true; return g; }
/** The display at 2× (1080×2220 drawn in 540×1110 units): the app or lock screen, then the system chrome every real phone shows (status bar, camera pill, home bar). */
function drawPhone(x, W, H, key0, o = {}) { const [key, hhmm = '21:47'] = String(key0).split('|'), [state] = key.split(':'), w = 540, h = 1110, dark = state === 'lock' || state === 'off'; x.setTransform(2, 0, 0, 2, 0, 0); x.save(); x.beginPath(); x.roundRect(0, 0, w, h, 70); x.clip();
  if (dark) drawScreen(x, w, h, key, { ...o, hhmm }); else { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.save(); x.translate(13.5, 58); x.scale(0.95, 0.95); drawScreen(x, w, h, key, { ...o, hhmm }); x.restore(); }
  if (state !== 'off') { const ink = dark ? '#ffffff' : '#111318'; x.fillStyle = ink; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '600 25px Anuphan'; if (!dark) x.fillText(hhmm, 44, 36); /* EP2: the story clock (EP1 shots pass no time: 21:47) */
    for (let i = 0; i < 4; i++) x.fillRect(388 + i * 9, 44 - 6 - i * 4, 6, 8 + i * 4); x.lineWidth = 3.4; x.strokeStyle = ink; for (const r of [6, 12, 18]) { x.beginPath(); x.arc(442, 48, r, -2.4, -0.74); x.stroke(); }
    x.lineWidth = 2; ROUND(x, 466, 26, 42, 20, 6); x.stroke(); x.fillRect(470, 30, 28, 12); x.fillRect(509, 32, 3, 8);
    x.fillStyle = dark ? 'rgba(255,255,255,0.8)' : 'rgba(17,19,24,0.85)'; ROUND(x, 180, 1088, 180, 7, 4); x.fill(); }
  x.fillStyle = '#000000'; ROUND(x, 196, 14, 148, 42, 21); x.fill(); x.fillStyle = '#16181f'; x.beginPath(); x.arc(320, 35, 9, 0, 7); x.fill(); x.restore(); }
function drawScreen(x, w, h, key, o = {}) { const [state] = key.split(':');
  x.fillStyle = '#050607'; x.fillRect(0, 0, w, h);
  if (state === 'off') return;
  // EP2: part modules register their own screen states (feed posts, …): globalThis.__screens[state](x, w, h, key, o), drawn in the same 540×1110 units
  if (globalThis.__screens?.[state]) return globalThis.__screens[state](x, w, h, key, o);
  // EP2: May's voice notes in her chat. key 'voicenote:<M01|M02|both>:<played 0…1>' — the newest note plays, its bar fills as it plays
  if (state === 'voicenote') { const [, which = 'M01', pr = '0'] = key.split(':'), play = +pr; x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 150);
    x.fillStyle = '#e2a93a'; x.beginPath(); x.arc(80, 92, 40, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.font = '600 44px Kanit'; x.textAlign = 'center'; x.fillText('ม', 80, 108); x.textAlign = 'left'; x.fillStyle = '#16181f'; x.fillText('เมย์', 140, 108);
    x.fillStyle = '#9aa0aa'; x.font = '500 24px Anuphan'; x.textAlign = 'center'; x.fillText('วันนี้', w / 2, 200);
    const notes = which === 'M02' || which === 'both' ? [['M01', '0:02', 0.75, 1], ['M02', '0:02', 0.6, play]] : [['M01', '0:02', 0.75, play]];
    notes.forEach(([id, len, wd, pl], i) => { const y = 240 + i * 130, bw = 380 * wd + 80; ROUND(x, 30, y, bw, 100, 50); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#e2a93a'; x.beginPath(); x.moveTo(72, y + 26); x.lineTo(72, y + 74); x.lineTo(110, y + 50); x.fill();
      const n = Math.round(wd * 22); for (let k = 0; k < n; k++) { const bh = 10 + 30 * Math.abs(Math.sin(k * 1.9 + i)); x.fillStyle = k / n < pl ? '#e2a93a' : '#b9bdc6'; x.fillRect(130 + k * 13, y + 50 - bh / 2, 7, bh); }
      x.fillStyle = '#8b8f99'; x.font = '500 24px Anuphan'; x.textAlign = 'left'; x.fillText(len, 30 + bw + 14, y + 60); });
    return; }
  if (state === 'lock') { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a4a7a'); gr.addColorStop(1, '#1b2038'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = '600 150px Kanit'; x.fillText(o.hhmm ?? '21:47', w / 2, 290);
    ROUND(x, 26, 420, w - 52, 230, 34); x.fillStyle = 'rgba(245,245,250,0.94)'; x.fill(); x.fillStyle = '#e2a93a'; ROUND(x, 50, 450, 70, 70, 18); x.fill(); x.fillStyle = '#ffffff'; x.font = '600 46px Kanit'; x.fillText('ม', 85, 502);
    x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 40px Kanit'; x.fillText('เมย์', 140, 498); x.fillStyle = '#6a6f7a'; x.font = '500 30px Anuphan'; x.textAlign = 'right'; x.fillText('ตอนนี้', w - 54, 494); x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 52px Anuphan'; x.fillText('อีก30วัน งานเลี้ยงรุ่น!', 52, 600); return; }
  if (state === 'wallet') { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b1530'); gr.addColorStop(1, '#3a1626'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.textAlign = 'center';
    x.fillStyle = '#c9a24a'; x.font = '600 40px Kanit'; x.fillText('กระเป๋าเงินในเรื่อง', w / 2, 200); x.fillStyle = 'rgba(255,255,255,0.6)'; x.font = '500 26px Anuphan'; x.fillText('แอปสมมติ · เรื่องแต่ง', w / 2, 246);
    ROUND(x, 40, 330, w - 80, 330, 40); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fill(); x.fillStyle = '#ffffff'; x.font = '500 32px Anuphan'; x.fillText('ยอดเงิน', w / 2, 410); x.fillStyle = '#ffd66b'; x.font = '600 78px Kanit'; x.fillText('10,000,000', w / 2, 520); x.fillStyle = '#ffffff'; x.font = '600 44px Kanit'; x.fillText('บาท', w / 2, 590);
    x.fillStyle = '#7a1e2c'; x.beginPath(); x.arc(w / 2, 790, 54, 0, 7); x.fill(); x.fillStyle = '#c9a24a'; x.font = '600 52px Kanit'; x.fillText('ง', w / 2, 808); x.fillStyle = 'rgba(255,255,255,0.7)'; x.font = '500 28px Anuphan'; x.fillText('รับจาก: คุณเงา', w / 2, 900); return; }
  // the cold open (owner 2026-11-13: "the first scene shows Ball saying we need a break, to pull people in"). key 'hook:<seconds>': her two messages, read and
  // unanswered; his typing dots; at 0.6 s his message pops in, large enough to read on a phone feed
  if (state === 'hook') { const reply = key.split(':')[2] === 'reply', t = +(key.split(':')[1] ?? 9), pop = Math.min(1, Math.max(0, (t - 0.6) / 0.25)), typing = pop <= 0;
    x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 150); x.fillStyle = '#d6a37b'; x.beginPath(); x.arc(80, 92, 40, 0, 7); x.fill();
    x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 44px Kanit'; x.fillText('บอล', 140, 96); x.fillStyle = typing ? '#3a9a62' : '#9aa0aa'; x.font = '500 24px Anuphan'; x.fillText(typing ? 'กำลังพิมพ์…' : 'ออนไลน์', 142, 132);
    x.fillStyle = '#9aa0aa'; x.textAlign = 'center'; x.fillText('สามเดือนก่อน', w / 2, 206);
    x.textAlign = 'left'; x.font = '500 34px Anuphan'; for (const [y, txt, bw] of [[226, 'ถึงบ้านยัง', 210], [312, 'คิดถึงนะ', 190]]) { ROUND(x, w - 30 - bw, y, bw, 78, 30); x.fillStyle = '#d1fe17'; x.fill(); x.fillStyle = '#141704'; x.fillText(txt, w - 30 - bw + 28, y + 51); }
    x.fillStyle = '#9aa0aa'; x.font = '500 22px Anuphan'; x.textAlign = 'right'; x.fillText('อ่านแล้ว', w - 34, 414);
    if (typing) { ROUND(x, 30, 436, 150, 76, 38); x.fillStyle = '#ffffff'; x.fill(); for (let i = 0; i < 3; i++) { const b = 0.5 + 0.5 * Math.sin(t * 11 - i * 1.1); x.fillStyle = `rgba(110,116,128,${0.35 + 0.6 * b})`; x.beginPath(); x.arc(70 + i * 35, 476 - 5 * b, 10, 0, 7); x.fill(); } return; }
    const e = 1 - (1 - pop) ** 3, sc = 0.55 + 0.45 * e + 0.07 * Math.sin(Math.PI * pop); x.save(); x.translate(30, 436); x.scale(sc, sc); x.globalAlpha = Math.min(1, pop * 2);
    ROUND(x, 0, 0, 450, 190, 38); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#16181f'; x.font = '600 54px Anuphan'; x.textAlign = 'left'; x.fillText('เราห่างกัน', 32, 80); x.fillText('สักพักเถอะ', 32, 152); x.restore();
    // later in the episode the same chat, one line further: her reply, read and never answered
    if (reply) { x.font = '500 34px Anuphan'; x.textAlign = 'left'; ROUND(x, w - 30 - 200, 660, 200, 78, 30); x.fillStyle = '#d1fe17'; x.fill(); x.fillStyle = '#141704'; x.fillText('ทำไมล่ะ…', w - 30 - 200 + 30, 711); x.fillStyle = '#9aa0aa'; x.font = '500 22px Anuphan'; x.textAlign = 'right'; x.fillText('อ่านแล้ว', w - 34, 768); }
    return; }
  if (state === 'idcard' || state === 'chatball') { x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 150); x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 44px Kanit';
    if (state === 'idcard') { x.fillText('รูปจากที่ฝึกงาน', 40, 108); ROUND(x, 50, 220, w - 100, 700, 36); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#2f6db5'; ROUND(x, 50, 220, w - 100, 110, 36); x.fill(); x.fillRect(50, 290, w - 100, 40); x.fillStyle = '#ffffff'; x.font = '600 34px Kanit'; x.textAlign = 'center'; x.fillText('บัตรนักศึกษาฝึกงาน', w / 2, 292);
      if (o.photo) { x.save(); x.beginPath(); x.roundRect(w / 2 - 130, 370, 260, 300, 24); x.clip(); x.drawImage(o.photo, w / 2 - 150, 360, 300, 300 * o.photo.height / o.photo.width); x.restore(); } x.fillStyle = '#16181f'; x.font = '600 52px Kanit'; x.fillText('แอม', w / 2, 750); x.fillStyle = '#6a6f7a'; x.font = '500 30px Anuphan'; x.fillText('ฝึกงานรุ่นเดียวกับนารา', w / 2, 800); x.fillText('รุ่นน้องโรงเรียนเดิม', w / 2, 846); return; }
    x.fillStyle = '#d6a37b'; x.beginPath(); x.arc(80, 92, 40, 0, 7); x.fill(); x.fillStyle = '#16181f'; x.fillText('บอล', 140, 108); x.fillStyle = '#9aa0aa'; x.font = '500 24px Anuphan'; x.textAlign = 'center'; x.fillText('สามเดือนก่อน', w / 2, 210);
    ROUND(x, 30, 250, 330, 96, 48); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#4a7fd0'; x.beginPath(); x.moveTo(70, 274); x.lineTo(70, 322); x.lineTo(108, 298); x.fill(); x.fillStyle = '#8b8f99'; for (let i = 0; i < 16; i++) { const bh = 8 + 24 * Math.abs(Math.sin(i * 2.3)); x.fillRect(128 + i * 12, 298 - bh / 2, 6, bh); }
    ROUND(x, 30, 370, 400, 90, 30); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#16181f'; x.font = '500 34px Anuphan'; x.textAlign = 'left'; x.fillText('เราห่างกันสักพักเถอะ', 56, 426); ROUND(x, w - 290, 490, 260, 80, 30); x.fillStyle = '#d1fe17'; x.fill(); x.fillStyle = '#141704'; x.fillText('ทำไมล่ะ…', w - 262, 542); x.fillStyle = '#9aa0aa'; x.font = '500 24px Anuphan'; x.fillText('อ่านแล้ว', w - 150, 600); return; }
  if (state === 'invite' || state === 'photo') { x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 150); x.fillStyle = '#e2a93a'; x.beginPath(); x.arc(80, 92, 40, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.font = '600 44px Kanit'; x.textAlign = 'center'; x.fillText('ม', 80, 108); x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 44px Kanit'; x.fillText(state === 'invite' ? 'เมย์' : 'ฟีดเพื่อน', 140, 108);
    if (state === 'invite') { // May's voice note (planned, not generated yet) and the invitation card, a story prop
      ROUND(x, 30, 190, 330, 96, 48); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#e2a93a'; x.beginPath(); x.moveTo(70, 214); x.lineTo(70, 262); x.lineTo(108, 238); x.fill(); x.fillStyle = '#8b8f99'; for (let i = 0; i < 16; i++) { const bh = 10 + 30 * Math.abs(Math.sin(i * 1.7)); x.fillRect(128 + i * 12, 238 - bh / 2, 6, bh); } x.font = '500 28px Anuphan'; x.fillText('0:06', 322 - 6, 300 + 24);
      ROUND(x, 30, 350, w - 60, 610, 34); x.fillStyle = '#1d2a4a'; x.fill(); x.fillStyle = '#d1fe17'; ROUND(x, 60, 380, 190, 50, 25); x.fill(); x.fillStyle = '#141704'; x.font = '600 30px Kanit'; x.fillText('การ์ดเชิญ', 82, 416);
      x.fillStyle = '#ffffff'; x.font = '600 78px Kanit'; x.fillText('งานเลี้ยงรุ่น', 60, 530); x.fillStyle = '#ffd66b'; x.font = '600 64px Kanit'; x.fillText('อีก 30 วัน', 60, 620); x.fillStyle = '#d7deea'; x.font = '500 38px Anuphan'; x.fillText('ที่โรงเรียนเดิม', 60, 690);
      x.fillStyle = 'rgba(255,255,255,0.14)'; ROUND(x, 60, 730, w - 120, 110, 22); x.fill(); x.fillStyle = '#ffffff'; x.font = '500 30px Anuphan'; x.fillText('ช่วงดนตรี', 84, 774); x.font = '600 44px Kanit'; x.fillText('ModernDog', 84, 824); x.fillStyle = '#9aa6bd'; x.font = '500 26px Anuphan'; x.fillText('ไปกันนะ นารา!', 60, 912);
      ROUND(x, 30, 1000, 300, 70, 35); x.fillStyle = '#ffffff'; x.fill(); x.fillStyle = '#16181f'; x.font = '500 34px Anuphan'; x.fillText('ไปด้วยกันนะ', 56, 1046); return; }
    // the photo Ball and Am posted (a picture made in this piece; a fictional feed)
    const ph = o.photo; x.fillStyle = '#d6a37b'; x.beginPath(); x.arc(70, 230, 34, 0, 7); x.fill(); x.fillStyle = '#16181f'; x.font = '600 36px Kanit'; x.fillText('บอล', 120, 226); x.fillStyle = '#6a6f7a'; x.font = '500 26px Anuphan'; x.fillText('อยู่กับ แอม', 120, 262);
    if (ph) { const ph2 = w * ph.height / ph.width; x.save(); x.beginPath(); x.rect(0, 290, w, ph2); x.clip(); x.filter = 'contrast(0.9) saturate(1.08) brightness(1.04) blur(0.6px)'; x.drawImage(ph, 0, 290, w, ph2); x.filter = 'none'; x.fillStyle = 'rgba(255,190,140,0.07)'; x.fillRect(0, 290, w, ph2);
      const vg = x.createRadialGradient(w / 2, 290 + ph2 / 2, ph2 * 0.35, w / 2, 290 + ph2 / 2, ph2 * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,5,0.32)'); x.fillStyle = vg; x.fillRect(0, 290, w, ph2); const q = rng(3); for (let i = 0; i < 2600; i++) { x.fillStyle = q() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; x.fillRect(q() * w, 290 + q() * ph2, 1.2, 1.2); } x.restore(); } else { x.fillStyle = '#c9c2b5'; x.fillRect(0, 290, w, w); }
    const yy = 290 + w + 70; x.fillStyle = '#e0465e'; x.beginPath(); const hx = 60, hy = yy - 20; x.moveTo(hx, hy + 12); x.bezierCurveTo(hx, hy - 8, hx - 26, hy - 8, hx - 26, hy + 8); x.bezierCurveTo(hx - 26, hy + 24, hx, hy + 34, hx, hy + 44); x.bezierCurveTo(hx, hy + 34, hx + 26, hy + 24, hx + 26, hy + 8); x.bezierCurveTo(hx + 26, hy - 8, hx, hy - 8, hx, hy + 12); x.fill();
    x.fillStyle = '#16181f'; x.font = '500 34px Anuphan'; x.fillText('คนนี้แหละ ที่ใช่', 110, yy + 14); return; }
}
/** Where the signature stroke is at progress k, in the paper's local space (metres). */
export function sigPoint(k) { const u = Math.min(1, Math.max(0, k)), X = 200 + 250 * u + 18 * Math.sin(u * 40), Y = 1040 - 22 * Math.sin(u * 26) * (1 - 0.5 * u) - 10 * Math.cos(u * 61); return V3((X / 840 - 0.5) * 0.21, (0.5 - Y / 1188) * 0.297, 0.0008); }
function drawContract(x, w, h, key = 'front') { x.fillStyle = '#efe7d2'; x.fillRect(0, 0, w, h); x.strokeStyle = '#7a1e2c'; x.lineWidth = 6; x.strokeRect(30, 30, w - 60, h - 60); x.lineWidth = 2; x.strokeRect(44, 44, w - 88, h - 88);
  x.fillStyle = '#2a2232'; x.textAlign = 'center'; x.font = '600 96px Kanit'; x.fillText('ข้อเสนอ', w / 2, 210); x.fillStyle = '#7a1e2c'; x.font = '600 108px Kanit'; x.fillText('10,000,000', w / 2, 350); x.fillStyle = '#2a2232'; x.font = '600 80px Kanit'; x.fillText('บาท', w / 2, 450);
  // the terms are NOT written yet (the cost is a mystery for later episodes): only illegible ruled lines, no words
  x.fillStyle = 'rgba(42,34,50,0.28)'; const q = rng(9); for (let i = 0; i < 11; i++) { const y = 540 + i * 42, len = (w - 200) * (0.6 + 0.4 * q()); x.fillRect(100, y, len, 12); }
  x.strokeStyle = '#2a2232'; x.lineWidth = 3; x.beginPath(); x.moveTo(110, 1060); x.lineTo(470, 1060); x.stroke(); x.textAlign = 'left'; x.font = '500 36px Anuphan'; x.fillStyle = '#2a2232'; x.fillText('ลงชื่อ', 110, 1040);
  x.fillStyle = '#7a1e2c'; x.beginPath(); x.arc(660, 1030, 70, 0, 7); x.fill(); x.fillStyle = '#5a1420'; x.beginPath(); x.arc(660, 1030, 48, 0, 7); x.fill(); x.fillStyle = '#c9a24a'; x.font = '600 56px Kanit'; x.textAlign = 'center'; x.fillText('ง', 660, 1050);
  const k = key.startsWith('sig:') ? +key.slice(4) : 0; if (k > 0) { x.strokeStyle = '#1f3a7a'; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.beginPath(); const n = Math.floor(160 * k); for (let i = 0; i <= n; i++) { const u = i / 160, X = 200 + 250 * u + 18 * Math.sin(u * 40), Y = 1040 - 22 * Math.sin(u * 26) * (1 - 0.5 * u) - 10 * Math.cos(u * 61); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); } }

addSet('room', build);
