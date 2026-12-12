// NARA REUNION EP2 part D: the floor tools and the floor's state (sweep e210, shoes e210, mop e213).
//   A Thai soft broom (ไม้กวาดดอกหญ้า: plastic handle, a flat fan of grass-flower bristles that bend on the floor), a long-handled upright dustpan, a string mop and
//   its bucket, the dust pile, and the wet/dry map the mop leaves. Built once with the stage (addSet), hidden by every show(); a shot poses only what it uses.
// The floor's state persists through the day through the layers registered here: dust (rm.layers.sweep) is back at its own spot whenever the sweep is not done
// and gone once it is; the six shoes by the entry are lined up in three pairs along the north wall once e210 is past its cut; after e213 the floor keeps a faint
// clean tint (the wet look has dried by e214).
import { THREE, toon, rng } from '/pp/gl.js';
import { addSet, getStage } from '/pp/stage.js';
import { addLayer } from '/pp/state.js';
import { solveArm, curlFinger, curlThumb, padWorld, rbox } from '/pp/beam.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
const lambert = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
const cylY = (r0, r1, h, seg = 16) => new THREE.CylinderGeometry(r1, r0, h, seg); // along +y, centred

// ---- the broom's bristle fan in its own space: u along the handle axis (0 at the tips … BR.len at the neck), v across (±half width), n through its thickness
export const BR = { len: 0.42, wTip: 0.34, wNeck: 0.07, thick: 0.035, handle: 0.62, r: 0.0125 };
/** Where a hand can close on the broom, measured from the bristle tips: the top hand just under the cap, the other a forearm lower. */
export const BROOM_TOP = BR.len + BR.handle - 0.07, BROOM_LOW = BROOM_TOP - 0.28;
const FAN = { nu: 18, nv: 14 };
function fanBase() { const pts = []; for (let i = 0; i <= FAN.nu; i++) { const u = (i / FAN.nu) * BR.len, w = BR.wTip + (BR.wNeck - BR.wTip) * (u / BR.len) ** 0.8, th = BR.thick * (0.35 + 0.65 * (u / BR.len) ** 0.5);
  for (const side of [-1, 1]) for (let j = 0; j <= FAN.nv; j++) { const v = (j / FAN.nv - 0.5) * w; pts.push([u, v, side * th / 2 * (1 - 0.6 * (2 * j / FAN.nv - 1) ** 2)]); } } return pts; }
function fanGeo() { const base = fanBase(), pos = new Float32Array(base.length * 3), uv = [], idx = [], row = 2 * (FAN.nv + 1);
  base.forEach(([u, v], i) => { const j = i % (FAN.nv + 1); uv.push(j / FAN.nv, u / BR.len); });
  for (let i = 0; i < FAN.nu; i++) for (const sd of [0, 1]) for (let j = 0; j < FAN.nv; j++) { const a = i * row + sd * (FAN.nv + 1) + j, b = a + 1, c = a + row, d = c + 1; if (sd) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  // close the tip edge and the two long edges so the fan reads as a solid tuft
  for (let i = 0; i < FAN.nu; i++) for (const j of [0, FAN.nv]) { const a = i * row + j, b = a + (FAN.nv + 1), c = a + row, d = b + row; idx.push(a, c, b, b, c, d); }
  for (let j = 0; j < FAN.nv; j++) { const a = j, b = j + 1, c = FAN.nv + 1 + j, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.base = base; return g; }
function bristleTex() { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), q = rng(31); x.fillStyle = '#cdb383'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { const px = q() * 256, w = 0.6 + q() * 1.4; x.strokeStyle = q() < 0.5 ? 'rgba(120,92,52,0.55)' : 'rgba(236,222,186,0.6)'; x.lineWidth = w; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (q() - 0.5) * 10, 256); x.stroke(); }
  // the flower heads darken the tips (v = 0 is the tips: canvas bottom)
  const gr = x.createLinearGradient(0, 256, 0, 150); gr.addColorStop(0, 'rgba(110,84,50,0.55)'); gr.addColorStop(1, 'rgba(110,84,50,0)'); x.fillStyle = gr; x.fillRect(0, 150, 256, 106);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ---- the mop: a 1.12 m handle (a short household string mop, so the grip end stays at her chest, under her chin, when she holds it at the top);
// handle points are measured from the hub's top (at(d) in poseMop): the top hand sits on the blue grip, the lower hand a forearm further down
export const MOP = { len: 1.12, top: 1.01, low: 0.76 };
// ---- the mop's strands: a flat ring of soft cords lying out from the hub (hub space: z up, the cords spread in x/y)
function mopStrands() { const g = new THREE.Group(), q = rng(17), m = lambert('#e3dfd3'), m2 = lambert('#cfcabb'), m3 = lambert('#d8d2c0'); const N = 60;
  // the cords fall from the hub in a loose tangle: uneven lengths, each one curling sideways towards its end, some lying across others
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + (q() - 0.5) * 0.5, L = 0.12 + q() * 0.14, r = 0.0062 + q() * 0.0016, bend = (q() - 0.5) * 2.2, lift = q() < 0.3 ? 0.012 + q() * 0.012 : 0;
    const p = (u, z) => { const aa = a + bend * u * u; return V3(Math.cos(aa) * L * u, Math.sin(aa) * L * u, z); };
    const pts = [V3(0, 0, 0.03), V3(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0.014 + lift * 0.5), p(0.45, r + lift), p(0.75, r + lift * 0.4), p(1, r)];
    // (round ends and a smooth cross-section, so each cord reads as soft wet string, not a cut plastic tube)
    const mat = [m, m2, m3][i % 3], tube = shade(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 8, false), mat)); g.add(tube);
    const end = shade(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat)); end.position.copy(pts[pts.length - 1]); g.add(end); }
  return g; }

// ---- the wet map: two alpha maps over the room floor (x 0…3.6, y 0…4.2, 5 mm a pixel): how wet (darkens the wood) and the sheen of fresh water
const WM = { w: 720, h: 840, sx: 720 / 3.6, sy: 840 / 4.2 };
function alphaCanvas() { const c = document.createElement('canvas'); c.width = WM.w; c.height = WM.h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.userData = { c, x: c.getContext('2d'), key: null }; return t; }

addSet('d', (S) => { const g = new THREE.Group(); S.scene.add(g);
  // broom: a green plastic handle with a red binding cuff over the fan's neck; the fan is posed in world space every frame (it bends on the floor)
  const broom = new THREE.Group(); g.add(broom); const handle = shade(new THREE.Mesh(cylY(BR.r, BR.r * 0.92, BR.handle, 14), toon('#3f8a5f'))); handle.position.y = BR.len + BR.handle / 2 - 0.02; broom.add(handle);
  const capTop = shade(new THREE.Mesh(new THREE.SphereGeometry(BR.r * 1.05, 12, 8), toon('#2f6a49'))); capTop.position.y = BR.len + BR.handle - 0.02; broom.add(capTop);
  const cuff = shade(new THREE.Mesh(cylY(0.03, 0.022, 0.09, 16), toon('#b8433a'))); cuff.position.y = BR.len - 0.01; cuff.scale.z = 0.62; broom.add(cuff); for (const dy of [-0.03, 0.0, 0.03]) { const band = new THREE.Mesh(cylY(0.0305, 0.0285, 0.008, 16), toon('#e8d27a')); band.position.y = BR.len - 0.01 + dy; band.scale.z = 0.62; broom.add(band); }
  const fan = shade(new THREE.Mesh(fanGeo(), new THREE.MeshLambertMaterial({ map: bristleTex(), side: THREE.DoubleSide }))); g.add(fan); fan.frustumCulled = false;
  // dustpan: a shallow tray (floor, back, two sides) with a thin front lip, a long handle rising from the back; pan space: x across, y from the lip (0) back, z up
  const pan = new THREE.Group(); g.add(pan); const pm = toon('#2f6fb3'), pd = toon('#285f9a'), PW = 0.27, PD = 0.2;
  { const floor = shade(new THREE.Mesh(new THREE.BoxGeometry(PW, PD, 0.004), pm)); floor.position.set(0, PD / 2, 0.006); floor.rotation.x = 0.06; pan.add(floor);
    const lip = shade(new THREE.Mesh(new THREE.BoxGeometry(PW, 0.03, 0.0015), pd)); lip.position.set(0, 0.012, 0.0012); pan.add(lip);
    const back = shade(new THREE.Mesh(new THREE.BoxGeometry(PW, 0.006, 0.1), pm)); back.position.set(0, PD, 0.055); pan.add(back);
    // the side walls: a profile in (back, up), extruded across; the permutation maps (shape x, shape y, depth) to (pan y, pan z, pan x)
    const perm = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    for (const sx of [-1, 1]) { const sg = new THREE.Shape([new THREE.Vector2(0.004, 0), new THREE.Vector2(PD, 0), new THREE.Vector2(PD, 0.1), new THREE.Vector2(0.03, 0.014)]), side = shade(new THREE.Mesh(new THREE.ExtrudeGeometry(sg, { depth: 0.005, bevelEnabled: false }).applyMatrix4(perm), pd)); side.position.set(sx * PW / 2 - 0.0025, 0, 0.003); pan.add(side); }
    // the long handle rises from the back, leaning back towards whoever holds it (about 25° off vertical)
    const HL = 0.84, ph = shade(new THREE.Mesh(cylY(0.012, 0.011, HL, 12), toon('#2a2c33'))); const hg = new THREE.Group(); hg.position.set(0, PD + 0.004, 0.09); hg.rotation.x = 1.13; ph.position.y = HL / 2; hg.add(ph); pan.add(hg); pan.userData = { hg, PW, PD, hlen: HL };
    const grip = shade(new THREE.Mesh(cylY(0.0155, 0.0155, 0.13, 12), toon('#2f6fb3'))); grip.position.y = HL - 0.07; hg.add(grip); }
  // what is in the pan: a soft grey mound (scaled by how much has gone in)
  const panDust = shade(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), lambert('#8d8478'))); pan.add(panDust);
  // the pile on the floor: a few soft grey heaps with lint and hair, scaled as dust is gathered
  const pile = new THREE.Group(); g.add(pile); { const q = rng(9); for (let i = 0; i < 6; i++) { const b = shade(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9), lambert(i % 2 ? '#6f685e' : '#857d70'))); b.position.set((q() - 0.5) * 0.7, (q() - 0.5) * 0.6, 0); b.scale.set(0.35 + q() * 0.3, 0.3 + q() * 0.3, 0.22); pile.add(b); }
    for (let i = 0; i < 10; i++) { const a = q() * 6.3, L = 0.25 + q() * 0.35, pts = [V3(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.05), V3(Math.cos(a + 0.6) * L * 0.6, Math.sin(a + 0.6) * L * 0.6, 0.12), V3(Math.cos(a + 1.1) * L, Math.sin(a + 1.1) * L, 0.04)]; pile.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.006, 4), lambert(i % 3 ? '#2a2326' : '#d8d2c4'))); } }
  // fine grit on the open floor north-east of the low table where she ate for weeks (crumbs, lint, a few hairs), part of the floor's dust: it goes with the sweep like the dust blots
  const grit = new THREE.Group(); g.add(grit); { const q = rng(23), crumbM = ['#b48a5a', '#d8c7a0', '#8a6a48'].map((c) => lambert(c)), lintM = lambert('#aaa397'), hairM = lambert('#231b1e');
    for (let i = 0; i < 150; i++) { const dense = i < 110, x = dense ? 1.75 + q() * 0.95 : 1.85 + q() * 1.35, y = dense ? 2.62 + q() * 0.75 : 2.75 + q() * 1.2, kind = q(); let m;
      if (kind < 0.6) { const r = 0.003 + q() * 0.004; m = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), crumbM[i % 3]); m.scale.set(r * (1 + q()), r, r * 0.7); m.position.z = r * 0.6; }
      else if (kind < 0.85) { const r = 0.006 + q() * 0.007; m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), lintM); m.scale.set(r, r * (0.6 + q() * 0.6), r * 0.35); m.position.z = r * 0.3; }
      else { const L = 0.03 + q() * 0.035, a = q() * 6.3, pts = [V3(0, 0, 0.001), V3(Math.cos(a) * L * 0.5 + 0.006 * (q() - 0.5), Math.sin(a) * L * 0.5 + 0.006 * (q() - 0.5), 0.0012), V3(Math.cos(a + 0.4 * (q() - 0.5)) * L, Math.sin(a + 0.4 * (q() - 0.5)) * L, 0.001)]; m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.0007, 3), hairM); }
      m.position.x = x; m.position.y = y; m.rotation.z = q() * 6.3; m.userData.xy = [x, y]; m.userData.z = m.position.z; grit.add(m); }
    // and soft grey dust blots like the room's own, thicker here where nobody walks
    const dm = new THREE.MeshBasicMaterial({ color: '#a59c8c', transparent: true, opacity: 0.32, depthWrite: false }); for (let i = 0; i < 70; i++) { const x = 1.72 + q() * 1.05, y = 2.62 + q() * 0.85, m = new THREE.Mesh(new THREE.CircleGeometry(0.015 + q() * 0.04, 9), dm); m.position.set(x, y, 0.0042 + i * 0.00001); m.scale.y = 0.6 + q() * 0.8; m.rotation.z = q() * 3; m.userData.xy = [x, y]; grit.add(m); } }
  // mop: aluminium handle with a blue grip end, a white hub and the cords (hub space z up)
  const mop = new THREE.Group(); g.add(mop); const mh = shade(new THREE.Mesh(cylY(0.0125, 0.0125, MOP.len, 14), toon('#b8bec6'))); mh.position.y = MOP.len / 2 + 0.05; mop.add(mh); const mg = shade(new THREE.Mesh(cylY(0.016, 0.016, 0.16, 14), toon('#3d6fb0'))); mg.position.y = MOP.len - 0.06; mop.add(mg);
  const mopHead = new THREE.Group(); g.add(mopHead); const hub = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.06, 18).rotateX(Math.PI / 2), toon('#e9e6dd'))); hub.position.z = 0.045; mopHead.add(hub); const strands = mopStrands(); mopHead.add(strands); mopHead.userData = { strands };
  // bucket: blue pail with grey water and a wire handle
  const bucket = new THREE.Group(); g.add(bucket); { const body = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 28, 1, true).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ color: '#3f78b8', side: THREE.DoubleSide }))); body.position.z = 0.15; bucket.add(body);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), toon('#356aa3')); bot.position.z = 0.004; bucket.add(bot); const rim = shade(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 8, 32), toon('#356aa3'))); rim.position.z = 0.3; bucket.add(rim);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.162, 28), new THREE.MeshLambertMaterial({ color: '#8fa3a8', emissive: '#2a3a40', emissiveIntensity: 0.3 })); water.position.z = 0.23; bucket.add(water);
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.003, 6, 24, Math.PI), toon('#9aa0a8')); wire.rotation.set(Math.PI / 2, 0.5, 0); wire.position.z = 0.3; bucket.add(wire); }
  // the wet map and the clean tint (just above the floor's plank lines at 1.5 mm)
  const wetT = alphaCanvas(), sheenT = alphaCanvas(), fl = (z) => new THREE.PlaneGeometry(3.6, 4.2).translate(1.8, 2.1, z);
  const wet = new THREE.Mesh(fl(0.0022), new THREE.MeshBasicMaterial({ color: '#2a1a0d', alphaMap: wetT, transparent: true, opacity: 0.55, depthWrite: false })); g.add(wet);
  const sheen = new THREE.Mesh(fl(0.0026), new THREE.MeshBasicMaterial({ color: '#fff6e4', alphaMap: sheenT, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })); g.add(sheen);
  const tint = new THREE.Mesh(fl(0.0019), new THREE.MeshBasicMaterial({ color: '#fff1da', transparent: true, opacity: 0.07, depthWrite: false })); g.add(tint);
  const all = [broom, fan, pan, pile, mop, mopHead, bucket, wet, sheen, tint, grit];
  return { g, grit, broom, fan, pan, panDust, pile, mop, mopHead, bucket, wet, sheen, tint, wetT, sheenT, show(where) { g.visible = where === 'room'; for (const o of all) o.visible = false; } }; });

export const kit = () => getStage().sets.d;

// ---- posing the tools ------------------------------------------------------------------------------------------------------------------------------------
/**
 * The broom from where its bristle tips touch the floor: T (centre of the tip edge, world), the handle's axis a (unit, from the tips up to the top), and `face`
 * (horizontal, the way the fan's flat face pushes). Every bristle point that would go under the floor is laid on it and bent back along the drag (−drag), so the
 * tips splay on the boards. Returns { top (handle end), at(d) (a point on the handle axis d metres from the tips), minZ, wTip (the splayed tip edge, world) }.
 */
export function poseBroom(T, a, face, drag = face) { const K = kit(), B = K.broom; K.broom.visible = K.fan.visible = true;
  // fan plane: contains a and the across direction (horizontal, perpendicular to `face`); n = its normal
  const across = V3(0, 0, 1).cross(face).normalize(), y = a.clone().normalize(), n = across.clone().cross(y).normalize(), x = y.clone().cross(n).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, n).setPosition(T); B.matrixAutoUpdate = false; B.matrix.copy(m); B.matrixWorldNeedsUpdate = true;
  const geo = K.fan.geometry, base = geo.userData.base, pos = geo.getAttribute('position'), p = V3(), dr = drag.clone().setZ(0).normalize(); let minZ = 9; const tipL = V3(9, 9, 9), tipR = V3(-9, -9, -9); let tl = 9, tr = -9;
  for (let i = 0; i < base.length; i++) { const [u, v, w] = base[i]; p.set(v, u, w).applyMatrix4(m); const floor = 0.003 + 0.0015 * Math.abs(w) / BR.thick;
    if (p.z < floor) { const dz = floor - p.z; p.z = floor + 0.004 * Math.min(1, dz / 0.05); p.addScaledVector(dr, -0.75 * dz); }
    pos.setXYZ(i, p.x, p.y, p.z); minZ = Math.min(minZ, p.z); if (u === 0) { const s = p.clone().sub(T).dot(across); if (s < tl) { tl = s; tipL.copy(p); } if (s > tr) { tr = s; tipR.copy(p); } } }
  pos.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  return { top: T.clone().addScaledVector(y, BR.len + BR.handle - 0.02), at: (d) => T.clone().addScaledVector(y, d), minZ, tip: [tipL, tipR], across }; }
/** The dustpan with its lip centre at L (world, on the floor), opening towards `open` (horizontal), tilted back by `tilt` (rad, lifting the lip). Returns its grip point. */
export function posePan(L, open, tilt = 0) { const K = kit(), P = K.pan; P.visible = true; const yaw = Math.atan2(open.x, -open.y); P.position.copy(L); P.rotation.set(0, 0, 0); P.rotateZ(yaw); P.rotateX(-tilt); P.updateMatrixWorld(true);
  const { hg, hlen } = P.userData; hg.updateMatrixWorld(true); return { grip: hg.localToWorld(V3(0, hlen - 0.06, 0)), axis: V3(0, 1, 0).transformDirection(hg.matrixWorld).normalize(), lip: L.clone() }; }
/** The mop's hub on the floor at H, its handle along a (unit, up from the hub); the cords trail behind the motion `vel` (world, per second). */
export function poseMop(H, a, vel = V3()) { const K = kit(); K.mop.visible = K.mopHead.visible = true; const y = a.clone().normalize(), x = V3(0, 0, 1).cross(y).normalize(); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); const n = x.clone().cross(y);
  K.mop.matrixAutoUpdate = false; K.mop.matrix.makeBasis(x, y, n).setPosition(H.clone().setZ(0.04)); K.mop.matrixWorldNeedsUpdate = true;
  const sp = vel.length(), dir = sp > 1e-4 ? vel.clone().setZ(0).normalize() : V3(1, 0, 0), M = K.mopHead; M.position.set(H.x, H.y, 0); M.rotation.set(0, 0, Math.atan2(dir.y, dir.x)); const st = M.userData.strands; st.scale.set(1 + Math.min(0.35, sp * 0.35), 1 - Math.min(0.15, sp * 0.12), 1); st.position.set(-Math.min(0.05, sp * 0.05), 0, 0);
  return { at: (d) => H.clone().setZ(0.04).addScaledVector(y, d + 0.05) }; }

// ---- hands on sticks -------------------------------------------------------------------------------------------------------------------------------------
/**
 * A power grip: hand k closes round a stick (axis point G, unit axis a, radius r). `toShoulder` (world) says where the forearm comes from, so the fingers point
 * away from it round the stick; thumbSign (±1) which way along a the thumb lies. Each finger's curl is solved so its pad rests on the stick's surface.
 * Returns { wrist (reach miss), palm (palm-to-surface miss), pads (worst finger pad off the surface) } in metres.
 */
export function gripStick(J, k, G, a, r, toShoulder, thumbSign = 1, pole = null) { const A = J.arm[k], s = A.s, ax = a.clone().normalize();
  const back = toShoulder.clone().sub(G); back.sub(ax.clone().multiplyScalar(back.dot(ax))).normalize(); const f = back.clone().negate();
  const z = f.clone().negate(), y = ax.clone().multiplyScalar(-thumbSign), x = y.clone().cross(z).normalize();
  // the stick sits across the palm at the finger roots, one half palm (0.013) plus its radius off the palm's centre plane
  const loc = V3(-s * (0.013 + r), -0.004, -0.074), W = G.clone().sub(x.clone().multiplyScalar(loc.x).addScaledVector(y, loc.y).addScaledVector(z, loc.z));
  const sh = V3().setFromMatrixPosition(A.sh.matrixWorld), P = pole ?? sh.clone().addScaledVector(x, s * 0.0).add(V3(0, 0, -0.45)).addScaledVector(back, 0.2);
  solveArm(J, k, W, P, f, x.clone().multiplyScalar(-s)); const H = A.hand; A.wr.updateWorldMatrix(true, true);
  const dAxis = (p) => { const v = p.clone().sub(G); return v.sub(ax.clone().multiplyScalar(v.dot(ax))).length(); }; let worst = 0;
  H.fingers.forEach((F, i) => { let best = 1, be = 9; for (let c = 0.5; c <= 1.6; c += 0.05) { curlFinger(F, c, 0, s); F.base.updateWorldMatrix(true, true); const e = Math.abs(dAxis(padWorld(F, s)) - r - F.r * 0.2); if (e < be) { be = e; best = c; } } curlFinger(F, best, 0, s); F.base.updateWorldMatrix(true, true); worst = Math.max(worst, be); });
  { let best = 0.5, be = 9; for (let c = 0.2; c <= 1.2; c += 0.05) { curlThumb(H.thumb, c, 0.35, s); H.thumb.base.updateWorldMatrix(true, true); const e = Math.abs(dAxis(padWorld(H.thumb, s)) - r - 0.006); if (e < be) { be = e; best = c; } } curlThumb(H.thumb, best, 0.35, s); }
  A.wr.updateWorldMatrix(true, true); const wr = V3().setFromMatrixPosition(A.wr.matrixWorld), palmC = V3(-s * 0.013, -0.004, -0.074).applyMatrix4(A.wr.matrixWorld);
  return { wrist: +wr.distanceTo(W).toFixed(4), palm: +Math.abs(dAxis(palmC) - r).toFixed(4), pads: +worst.toFixed(4) }; }

// ---- dust: every blot of the floor dust (rm.layers.sweep) at its own spot; the shots move the ones a bristle edge has passed over ----------------------------
export const dustOf = (rm) => rm.layers.sweep.children.filter((o) => o.userData.xy);
/** Every loose bit the broom moves: the room's dust blots and the grit, each with its own resting spot (userData.xy). */
export const sweepables = (rm) => [...dustOf(rm), ...kit().grit.children];
addLayer('sweep', (rm, k) => { const L = rm.layers.sweep, K = kit(); for (const d of sweepables(rm)) { d.position.x = d.userData.xy[0]; d.position.y = d.userData.xy[1]; d.visible = true; } L.visible = K.grit.visible = k < 1; });

// ---- the shoes: EP1's six shoes (heaped inside the door) become three pairs side by side along the north wall, east of the door, toes to the wall.
// The pair partners share one colour (the heap mixed two near-whites and a brown with a blue; tidy, each pair is one colour).
export const SHOES_AT = { x: [1.43, 1.67, 1.91], y: 4.06 };
const PAIRS = [[0, 5, '#3b3d44'], [1, 3, '#d9d3c6'], [2, 4, '#7a4a2e']];
/** The step's cut point: e210 lines the shoes up off screen between its sweep and its dustpan (k jumps across this at the cut). */
export const SHOES_K = 0.6;
addLayer('shoes', (rm, k) => { const S = rm.layers.shoes.children; for (const s of S) { s.userData.p0 ??= s.position.clone(); s.userData.r0 ??= s.rotation.clone(); s.userData.m0 ??= s.material; }
  if (k < SHOES_K) { for (const s of S) { s.position.copy(s.userData.p0); s.rotation.copy(s.userData.r0); s.material = s.userData.m0; } rm.layers.shoes.visible = true; return; }
  rm.layers.shoes.visible = true; PAIRS.forEach(([a, b, col], i) => [a, b].forEach((n, j) => { const s = S[n]; if (!s) return; s.position.set(SHOES_AT.x[i] + (j ? 0.058 : -0.058), SHOES_AT.y, 0.04); s.rotation.set(0, 0, j ? -0.03 : 0.03); s.material = toon(col); })); });

// ---- the mop: the floor keeps a faint clean tint once mopped (the wet trail itself is drawn only in e213; it has dried by e214)
addLayer('mop', (rm, k) => { const K = kit(); K.tint.visible = k >= 1; });

/**
 * Paint the wet map: stamps = [{ x, y, ang (motion direction, rad), age (story minutes since the mop passed) }]; wetness fades as the boards dry (dry ≈ 16 min).
 * key: a string that changes when the picture would (the texture only repaints then).
 */
export function paintWet(stamps, key, { dry = 16 } = {}) { const K = kit(); K.wet.visible = K.sheen.visible = true; if (K.wetT.userData.key === key) return; K.wetT.userData.key = key; K.sheenT.userData.key = key;
  const a = K.wetT.userData.x, b = K.sheenT.userData.x; for (const c of [a, b]) { c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, WM.w, WM.h); c.globalCompositeOperation = 'lighten'; }
  b.filter = 'blur(2px)';
  for (const s of stamps) { const w = clamp(1 - s.age / dry); if (w <= 0.01) continue; const px = s.x * WM.sx, py = (4.2 - s.y) * WM.sy, g = Math.round(255 * (0.3 + 0.7 * w));
    // a soft-edged damp patch under the cords (overlapping patches merge: the composite keeps the wettest)
    const ga = a.createRadialGradient(px, py, 0, px, py, 0.21 * WM.sx); ga.addColorStop(0, `rgb(${g},${g},${g})`); ga.addColorStop(0.7, `rgb(${g},${g},${g})`); ga.addColorStop(1, 'rgb(0,0,0)');
    a.fillStyle = ga; a.beginPath(); a.arc(px, py, 0.21 * WM.sx, 0, Math.PI * 2); a.fill();
    // the sheen: faint soft streaks along the drag where the water is still fresh (the cords leave lines of water)
    const gs = Math.round(150 * w * w); if (gs < 8) continue; b.strokeStyle = `rgb(${gs},${gs},${gs})`; b.lineWidth = 4; b.lineCap = 'round'; const cx = Math.cos(-s.ang), sy = Math.sin(-s.ang);
    for (const o of [-0.07, 0.08]) { const ox = -sy * o * WM.sx, oy = cx * o * WM.sy; b.beginPath(); b.moveTo(px + ox - cx * 5, py + oy - sy * 5); b.lineTo(px + ox + cx * 5, py + oy + sy * 5); b.stroke(); } }
  b.filter = 'none'; K.wetT.needsUpdate = true; K.sheenT.needsUpdate = true; }
export { V3, clamp, rbox };

// ---- tool–body clearance (for the marks): how deep a ball of radius r at world point p sits inside her body (> 0 is inside). The same body shapes armclear.js
// uses (the tee's radial table in chest space, seat/hip spheres, thigh capsules) plus her head as a ball, so a handle that runs into her chin, belly or thigh shows up.
const BZ0 = -0.42, BDZ = 0.02, BNB = 34, BNA = 72;
function torsoOf(J) { const g = J.chest.children[0].geometry; if (g.userData.dTable) return g.userData.dTable; const p = g.userData.base ? { count: g.userData.base.length / 3, arr: g.userData.base } : null, a = g.getAttribute('position'), T = new Float32Array(BNB * BNA);
  const n = a.count; for (let i = 0; i < n; i++) { const x = p ? p.arr[3 * i] : a.getX(i), y = p ? p.arr[3 * i + 1] : a.getY(i), z = p ? p.arr[3 * i + 2] : a.getZ(i), b = Math.floor((z - BZ0) / BDZ), k = Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * BNA); if (b < 0 || b >= BNB) continue; const r = Math.hypot(x, y); if (r > T[b * BNA + k]) T[b * BNA + k] = r; }
  for (let b = 0; b < BNB; b++) for (let k = 0; k < BNA; k++) if (!T[b * BNA + k]) T[b * BNA + k] = Math.max(T[b * BNA + (k + 1) % BNA], T[b * BNA + (k + BNA - 1) % BNA]); g.userData.dTable = T; return T; }
const SEAT = [[0.08, 0.085, -0.035, 0.13], [-0.08, 0.085, -0.035, 0.13], [0.15, 0, -0.05, 0.105], [-0.15, 0, -0.05, 0.105], [0, 0.11, -0.02, 0.112]];
export function bodyDepth(J, p, r = 0) { const T = torsoOf(J); J.chest.updateWorldMatrix(true, false); const q = p.clone().applyMatrix4(J.chest.matrixWorld.clone().invert()); let d = -1, where = '';
  const b = Math.floor((q.z - BZ0) / BDZ); if (b >= 0 && b < BNB) { const k = Math.floor(((Math.atan2(q.y, q.x) / (Math.PI * 2) + 1) % 1) * BNA), R = Math.max(T[b * BNA + k], T[b * BNA + (k + 1) % BNA], T[b * BNA + (k + BNA - 1) % BNA]), e = R + r - Math.hypot(q.x, q.y); if (e > d) { d = e; where = 'torso'; } }
  for (const [x, y, z, rr] of SEAT) { const e = rr + r - J.pelvis.localToWorld(V3(x, y, z)).distanceTo(p); if (e > d) { d = e; where = 'hips'; } }
  for (const k of ['l', 'r']) { const H = J.leg[k].hip, A = H.localToWorld(V3(0, 0, -0.03)), B = H.localToWorld(V3(0, 0, -0.29)), ab = B.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / ab.lengthSq()), e = 0.12 + r - A.addScaledVector(ab, t).distanceTo(p); if (e > d) { d = e; where = 'thigh'; } }
  { const h = J.head.getWorldPosition(V3()), e = 0.12 + r - h.distanceTo(p); if (e > d) { d = e; where = 'head'; } }
  return { d: +d.toFixed(4), where }; }
/** The deepest point of a straight stick from A to B (radius r) inside her body. */
export function stickDepth(J, A, B, r, n = 12) { let w = { d: -1, where: '' }; for (let i = 0; i <= n; i++) { const x = bodyDepth(J, A.clone().lerp(B, i / n), r); if (x.d > w.d) w = { ...x, at: +(i / n).toFixed(2) }; } return w; }
/** A hand that may slide along a stick to where the arm actually reaches: tries d from lo to hi (metres along the stick, `at(d)` gives the axis point) and
 * keeps the one with the smallest wrist miss, with a small preference for d0 (pure: the same pose always picks the same place). Returns gripStick's marks + d. */
export function gripSlide(J, k, at, a, r, toShoulder, thumbSign, pole, d0, lo, hi, step = 0.02) { let best = null;
  for (let d = lo; d <= hi + 1e-6; d += step) { const g = gripStick(J, k, at(d), a, r, toShoulder, thumbSign, pole), cost = g.wrist + 0.02 * Math.abs(d - d0); if (!best || cost < best.cost - 1e-6) best = { cost, d }; }
  return { ...gripStick(J, k, at(best.d), a, r, toShoulder, thumbSign, pole), d: +best.d.toFixed(3) }; }
