// NARA REUNION EP2 part B: the props of the trash, dishes and laundry tasks, built once (addSet) and posed per frame.
//   - the entry door on a hinge at x 0.3 that opens OUTWARD into a dim building corridor (entryDoor, exported for the other parts)
//   - a black rubbish sack whose shape is a pure function of its pose (open and held, filling, tied, hanging from a fist), and tied old bags
//   - a fresh liner for the bin, a real sink basin with a strainer and a faucet with a thin stream, a drying rack, a washable plate and a sponge
//   - an open laundry basket (the room's drum stood in for it) and garments as soft cloth that drapes from a grip
// The room's own meshes are never edited in room.js; the few this part replaces (the basket drum, the counter over the sink) are hidden once, which is the
// same in every frame. Anything a shot moves is put back by a reset hook that the room runs at the start of every frame (set.resets).
import { THREE, toon, rng } from '/pp/gl.js';
import { addSet, getStage } from '/pp/stage.js';
import { R, canvasTex } from '/pp/room.js';
import { rbox } from '/pp/beam.js';
import { legSpec, plantFoot, restPose, V3, clamp } from '/pp/rig.js';

export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (g, geo, mat, x = 0, y = 0, z = 0, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = true; g.add(m); return m; };
const boxG = (g, [x0, x1], [y0, y1], [z0, z1], mat, o) => add(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o);
const cylZ = (r0, r1, h, seg = 20, open = false) => new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).rotateX(Math.PI / 2);

// ---- black plastic: shiny enough to read as a bin bag, not a black blob
const PLASTIC = new THREE.MeshPhongMaterial({ color: '#24272d', specular: '#7d8596', shininess: 38, side: THREE.DoubleSide });

/**
 * A sack: a grid around an axis whose radius profile is posed per frame (the vertex count never changes). Bottom at v = 0, mouth (or neck) at v = 1.
 * poseSack(s, { base, top, R, rimR, fill, tie, floor, side }): base = bottom centre, top = mouth centre (open) or neck (tied), R = belly radius,
 * rimR = mouth radius, fill 0 … 1 (the belly bulges), tie 0 open … 1 gathered and knotted, floor 0 … 1 (the bottom spreads on the floor).
 */
export function makeSack(seed = 1, col = PLASTIC) { const nu = 30, nv = 20, q = rng(seed), g = new THREE.Group(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx = [], jit = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) jit.push((q() - 0.5) * 2);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); const body = add(g, geo, col); body.frustumCulled = false;
  // the knot: two short ears and a twisted neck, shown once the sack is tied
  const ears = new THREE.Group(); g.add(ears); for (const s of [-1, 1]) { const e = add(ears, new THREE.SphereGeometry(1, 12, 8).scale(0.022, 0.009, 0.05), col); e.position.set(s * 0.02, 0, 0.035); e.rotation.y = s * 0.7; } add(ears, new THREE.SphereGeometry(1, 10, 8).scale(0.02, 0.02, 0.022), col);
  // what is inside shows at the mouth while it is open (the bin's overflow, boxes she drops in)
  const inside = new THREE.Group(); g.add(inside); const IC = ['#f2efe8', '#c75b4a', '#d8d0bf', '#f2efe8', '#7fb2c9']; for (let i = 0; i < 5; i++) { const b = add(inside, new THREE.SphereGeometry(1, 12, 9).scale(0.06, 0.05, 0.035), toon(IC[i])); b.userData.a = i * 1.3 + q(); }
  return { g, body, geo, nu, nv, jit, ears, inside, seed }; }
export function poseSack(s, { base, top, R: RR = 0.17, rimR = 0.15, fill = 0.5, tie = 0, floor = 0, side = null, inside = 0 }) {
  const ax = top.clone().sub(base), L = ax.length(), z = ax.clone().normalize(), x = (side ?? V3(1, 0, 0)).clone().sub(z.clone().multiplyScalar((side ?? V3(1, 0, 0)).dot(z))); if (x.lengthSq() < 1e-6) x.set(0, 1, 0).sub(z.clone().multiplyScalar(z.y)); x.normalize(); const y = z.clone().cross(x);
  const p = s.geo.getAttribute('position'), { nu, nv, jit } = s;
  for (let j = 0; j <= nv; j++) { const v = j / nv; for (let i = 0; i <= nu; i++) { const u = (i / nu) * Math.PI * 2, n = jit[j * (nu + 1) + i];
    const bottom = Math.sin(Math.min(1, v / 0.2) * Math.PI / 2), belly = RR * (1 + 0.22 * fill * Math.sin(Math.PI * Math.min(1, v * 1.15))) * (1 + floor * 0.18 * (1 - v) ** 3);
    // the mouth: open → the rim radius; tied → a gathered neck that twists to the knot
    const neckR = 0.014, openTop = belly + (rimR - belly) * sm(0.72, 1.0, v), tiedTop = belly + (neckR - belly) * sm(0.62, 0.9, v); let r = bottom * (openTop + (tiedTop - openTop) * tie);
    // plastic creases: folds that run along the sack, stronger at a gathered neck, and a fixed crumple
    r *= 1 + (0.045 + 0.08 * tie * sm(0.5, 0.9, v)) * Math.sin(u * 7 + v * 5 + s.seed) + 0.03 * n * (0.5 + 0.5 * v);
    const c = Math.cos(u), sn = Math.sin(u); p.setXYZ(j * (nu + 1) + i, base.x + (x.x * c + y.x * sn) * r + z.x * v * L, base.y + (x.y * c + y.y * sn) * r + z.y * v * L, base.z + (x.z * c + y.z * sn) * r + z.z * v * L); } }
  p.needsUpdate = true; s.geo.computeVertexNormals(); s.geo.computeBoundingSphere();
  s.ears.visible = tie > 0.85; s.ears.position.copy(top); s.ears.quaternion.setFromUnitVectors(V3(0, 0, 1), z);
  s.inside.visible = inside > 0 && tie < 0.5; s.inside.children.forEach((b, i) => { const a = b.userData.a, k = clamp(inside * 5 - i); b.visible = k > 0; b.position.copy(top).addScaledVector(z, -0.05 - 0.02 * (i % 2)).addScaledVector(x, Math.cos(a) * rimR * 0.45).addScaledVector(y, Math.sin(a) * rimR * 0.45); b.rotation.set(a, a * 0.7, a * 1.3); });
  s.g.visible = true; return { x, y, z, L, rim: (ang) => top.clone().addScaledVector(x, Math.cos(ang) * rimR).addScaledVector(y, Math.sin(ang) * rimR) }; }

// ---- garments: a cloth panel that lies flat (where it was left) and drapes from one grip point when lifted
/** A garment mesh (w × h metres, grid), coloured. poseCloth(c, { flat: fn(u, v) → V3 world, grip: V3, lift 0 … 1, hang: length, sway }). */
export function makeCloth(w, h, color, seed = 3) { const n = 16, pos = new Float32Array((n + 1) * (n + 1) * 3), idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return { m, geo, n, w, h, seed }; }
/**
 * flat(u, v): the garment's rest surface (u, v in 0 … 1); grip(u0, v0) is where the hand holds it. The hanging shape: every point falls below the grip by its
 * cloth distance from the grip, gathered towards the grip line (so it narrows into the fist) with soft folds; crump 0 … 1 squashes it into a heap at `heap`.
 */
export function poseCloth(c, { flat, grip, gu = 0.5, gv = 1, lift = 0, sway = 0, heap = null, crump = 0, t = 0, across = null }) { const ax = (across ?? V3(1, 0, 0)).clone().setZ(0).normalize(), ay = V3(-ax.y, ax.x, 0); const p = c.geo.getAttribute('position'), n = c.n, w = c.w, h = c.h, ph = c.seed;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, F = flat(u, v); let P = F;
    if (lift > 0 || crump > 0) { const du = (u - gu) * w, dv = (v - gv) * h, dist = Math.hypot(du, dv), along = Math.abs(dv) + Math.abs(du) * 0.3, gather = 1 - 0.55 * Math.exp(-along / 0.07);
      const fold = 0.025 * Math.sin(du * 38 + ph) * sm(0, 0.15, dist), hx = du * 0.8 * gather + Math.sin(along * 9 + t * 3 + ph) * 0.012 + sway * along * 0.25, hy = fold + 0.02 * Math.cos(du * 25), H = grip.clone().addScaledVector(ax, hx).addScaledVector(ay, hy).add(V3(0, 0, -dist * 0.92));
      P = F.clone().lerp(H, sm(0, 1, lift));
      if (crump > 0 && heap) { const a = (u * 7.1 + v * 3.3 + ph) % (Math.PI * 2), rr = 0.05 + 0.1 * Math.abs(Math.sin(u * 5 + v * 4 + ph)), Hp = heap.clone().add(V3(Math.cos(a) * rr, Math.sin(a) * rr * 0.8, 0.02 + 0.06 * Math.abs(Math.sin(u * 9 - v * 7 + ph)))); P = P.clone().lerp(Hp, sm(0, 1, crump)); } }
    p.setXYZ(j * (n + 1) + i, P.x, P.y, P.z); }
  p.needsUpdate = true; c.geo.computeVertexNormals(); c.m.visible = true; }

// ---- kneeling on the floor (a low table): knees down in front of the hips, shins flat behind, the insteps on the floor
export function kneelPose(P, { x, y, yaw = 0, hipZ = 0.42, lean = 0.3, side = 0, twist = 0, spread = 0 }) { const { root, J } = P; legSpec(J); restPose(J); root.position.set(x, y, 0); root.rotation.z = yaw;
  J.pelvis.position.set(0, 0, hipZ); J.pelvis.rotation.set(0, 0, 0); J.spine.rotation.set(lean, side, twist * 0.5); J.chest.rotation.set(lean * 0.6, side * 0.6, twist * 0.5); root.updateMatrixWorld(true);
  const fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), yaw), lf = V3(-fw.y, fw.x, 0), errs = {};
  for (const k of ['l', 'r']) { const L = J.leg[k], [a, b] = L.L; L.hip.updateWorldMatrix(true, false); const H = V3().setFromMatrixPosition(L.hip.matrixWorld), kz = 0.06, dz = H.z - kz, f = Math.sqrt(Math.max(0, a * a - dz * dz)) * 0.999;
    const K = H.clone().addScaledVector(fw, f).addScaledVector(lf, (k === 'l' ? 1 : -1) * spread).setZ(kz), A = K.clone().addScaledVector(fw, -b * 0.995).setZ(0.07), pole = K.clone().sub(H.clone().add(A).multiplyScalar(0.5));
    errs[k] = +plantFoot(J, k, A.clone().setZ(A.z - L.ankleH), pole, fw.clone().negate(), -1.35).toFixed(4); }
  return errs; }

// ---- the set
function build(S) { const g = new THREE.Group(); S.scene.add(g); const q = rng(203);
  // the building corridor behind the entry door: tiled floor, dim walls, neighbours' doors, one ceiling panel (dim: it is lit by the room's light only)
  const cor = new THREE.Group(); g.add(cor); const cw = toon('#8f8c86'), cf = toon('#6b675f'); boxG(cor, [-1.6, 4.2], [4.33, 5.95], [-0.06, -0.001], cf, { cast: false }); for (let i = 0; i < 18; i++) boxG(cor, [-1.6 + i * 0.32, -1.6 + i * 0.32 + 0.006], [4.33, 5.95], [-0.001, 0.0005], toon('#5c5850'), { cast: false });
  boxG(cor, [-1.6, 4.2], [5.95, 6.05], [0, 2.5], cw, { cast: false }); boxG(cor, [-1.7, -1.6], [4.33, 5.95], [0, 2.5], cw, { cast: false }); boxG(cor, [4.2, 4.3], [4.33, 5.95], [0, 2.5], cw, { cast: false }); boxG(cor, [-1.6, 4.2], [4.33, 5.95], [2.5, 2.56], toon('#9a968e'), { cast: false });
  boxG(cor, [-1.6, 4.2], [5.93, 5.95], [0, 0.1], toon('#5a564f'), { cast: false });
  for (const [x0, num] of [[-1.1, '201'], [1.6, '203']]) { boxG(cor, [x0, x0 + 0.9], [5.9, 5.93], [0, 2.05], toon('#6a4e38'), { cast: false }); const kb = add(cor, cylZ(0.02, 0.02, 0.05, 12), toon('#c9b48a')); kb.rotation.x = 0; kb.position.set(x0 + 0.78, 5.88, 1.0); kb.rotation.set(Math.PI / 2, 0, 0);
    const tex = canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#e8e2d4'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a3630'; x.font = '600 40px Kanit'; x.textAlign = 'center'; x.fillText(num, w / 2, 46); }); tex.redraw('n');
    const pl = add(cor, new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ map: tex })); pl.rotation.x = Math.PI / 2; pl.rotation.y = Math.PI; pl.position.set(x0 + 0.45, 5.895, 1.65); }
  { const tex = canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#e8e2d4'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a3630'; x.font = '600 40px Kanit'; x.textAlign = 'center'; x.fillText('202', w / 2, 46); }); tex.redraw('n'); const pl = add(cor, new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ map: tex })); pl.rotation.x = Math.PI / 2; pl.position.set(0.75, 4.325, 2.2); }
  const lampP = add(cor, new THREE.BoxGeometry(0.5, 0.18, 0.02), new THREE.MeshBasicMaterial({ color: '#efe6cf' })); lampP.position.set(1.4, 5.1, 2.49); const lampP2 = lampP.clone(); lampP2.position.x = -1.0; cor.add(lampP2);
  // the door's outer handle (the room has only the inner knob); it rides on the door
  const outerKnob = new THREE.Mesh(cylZ(0.02, 0.02, 0.05, 12), toon('#c9b48a')); outerKnob.castShadow = true;
  // the bin's fresh liner: the bag's edge folded over the rim and the dark inside
  const liner = new THREE.Group(); g.add(liner); add(liner, cylZ(0.165, 0.168, 0.06, 28, true), PLASTIC, R.bin.x, R.bin.y, 0.33); add(liner, new THREE.CircleGeometry(0.152, 28), new THREE.MeshBasicMaterial({ color: '#15171b' }), R.bin.x, R.bin.y, 0.3815, { cast: false });
  // the old tied bags by the bin (standing in for the room's plain blobs, same places and size)
  const oldBags = [makeSack(11), makeSack(12)]; for (const b of oldBags) g.add(b.g);
  const newBag = makeSack(5); g.add(newBag.g);
  // ---- the kitchen: a real sink basin cut into the counter, a strainer at the drain, a faucet and its stream
  const kit = new THREE.Group(); g.add(kit); const ctr = toon('#cfc8bb'), cab = toon('#9fa6a0'), steel = toon('#aab3bb'), steelD = toon('#8b949c'), SX = [0.1, 0.5], SY = R.sink.y;
  boxG(kit, [0, 0.62], [2.48, SY[0]], [0.86, 0.9], ctr); boxG(kit, [0, 0.62], [SY[1], 3.92], [0.86, 0.9], ctr); boxG(kit, [0, SX[0]], [SY[0], SY[1]], [0.86, 0.9], ctr); boxG(kit, [SX[1], 0.62], [SY[0], SY[1]], [0.86, 0.9], ctr);
  boxG(kit, [0.001, 0.599], [2.501, 3.899], [0.001, 0.69], cab); boxG(kit, [0.001, 0.599], [2.501, SY[0] - 0.001], [0.69, 0.859], cab); boxG(kit, [0.001, 0.599], [SY[1] + 0.001, 3.899], [0.69, 0.859], cab); boxG(kit, [0.001, SX[0] - 0.001], [SY[0], SY[1]], [0.69, 0.859], cab); boxG(kit, [SX[1] + 0.001, 0.599], [SY[0], SY[1]], [0.69, 0.859], cab);
  for (const y of [2.98, 3.42]) boxG(kit, [0.598, 0.6005], [y - 0.004, y + 0.004], [0.06, 0.84], toon('#8a918b'), { cast: false });
  const BI = { x: [0.115, 0.485], y: [SY[0] + 0.015, SY[1] - 0.015], z: [0.705, 0.9] };
  boxG(kit, [SX[0], BI.x[0]], [SY[0], SY[1]], [BI.z[0], 0.903], steel); boxG(kit, [BI.x[1], SX[1]], [SY[0], SY[1]], [BI.z[0], 0.903], steel); boxG(kit, [BI.x[0], BI.x[1]], [SY[0], BI.y[0]], [BI.z[0], 0.903], steel); boxG(kit, [BI.x[0], BI.x[1]], [BI.y[1], SY[1]], [BI.z[0], 0.903], steel);
  boxG(kit, [BI.x[0], BI.x[1]], [BI.y[0], BI.y[1]], [BI.z[0] - 0.01, BI.z[0]], steelD, { cast: false }); const drain = add(kit, new THREE.CircleGeometry(0.045, 24), toon('#3d4248'), 0.3, 3.2, BI.z[0] + 0.0012, { cast: false });
  const strainer = new THREE.Group(); kit.add(strainer); strainer.position.set(0.3, 3.2, BI.z[0]); { const sg = new THREE.LatheGeometry([[0.001, 0.0], [0.03, 0.0], [0.042, 0.03], [0.05, 0.034], [0.052, 0.036]].map(([r, z]) => new THREE.Vector2(r, z)), 28).rotateX(Math.PI / 2);
    const tex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#9aa3ab'; x.fillRect(0, 0, w, h); x.fillStyle = '#4b5258'; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { x.beginPath(); x.arc(5 + i * 10.5, 5 + j * 10.5, 2.2, 0, 7); x.fill(); } }); tex.redraw('m'); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    add(strainer, sg, new THREE.MeshToonMaterial({ map: tex, side: THREE.DoubleSide })); }
  const scraps = new THREE.Group(); strainer.add(scraps); for (let i = 0; i < 5; i++) add(scraps, new THREE.SphereGeometry(1, 10, 8).scale(0.016, 0.013, 0.008), toon(i % 2 ? '#b0773c' : '#8f6a3a'), Math.cos(i * 1.7) * 0.018, Math.sin(i * 1.7) * 0.018, 0.012 + i * 0.002);
  const tap = new THREE.Group(); kit.add(tap); add(tap, cylZ(0.026, 0.024, 0.03, 18), steel, 0.05, 3.2, 0.9); add(tap, cylZ(0.013, 0.013, 0.24, 14), steel, 0.05, 3.2, 0.93); const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 10, 24, Math.PI), steel); arc.rotation.x = Math.PI / 2; arc.position.set(0.15, 3.2, 1.17); arc.castShadow = true; tap.add(arc);
  // a long swan neck: the spout reaches over the middle of the basin, where a held plate can go under it
  add(tap, cylZ(0.012, 0.013, 0.035, 14), steel, 0.25, 3.2, 1.135); const lever = add(tap, new THREE.BoxGeometry(0.07, 0.014, 0.01), steelD, 0.07, 3.2, 1.03);
  const stream = add(kit, new THREE.CylinderGeometry(0.0055, 0.0045, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshPhongMaterial({ color: '#cfe8f7', specular: '#ffffff', shininess: 80, transparent: true, opacity: 0.72, depthWrite: false }), 0.25, 3.2, 1.117, { cast: false });
  const splash = new THREE.Group(); kit.add(splash); for (let i = 0; i < 6; i++) add(splash, new THREE.SphereGeometry(0.005, 6, 5), new THREE.MeshBasicMaterial({ color: '#e4f3fb', transparent: true, opacity: 0.8 }), 0, 0, 0, { cast: false });
  // the drying rack on the counter south of the sink (against the wall, clear of the cups): a tray, a comb of wire slots, and the clean dishes it holds after e204
  const rack = new THREE.Group(); g.add(rack); const wire = toon('#d9dde0'), RK = { x: [0.06, 0.36], y: [2.53, 2.95], z: 0.9 }; boxG(rack, RK.x, RK.y, [RK.z, RK.z + 0.012], toon('#bfc8cc')); boxG(rack, [RK.x[0], RK.x[1]], [RK.y[0], RK.y[0] + 0.008], [RK.z + 0.012, RK.z + 0.03], toon('#bfc8cc')); boxG(rack, [RK.x[0], RK.x[1]], [RK.y[1] - 0.008, RK.y[1]], [RK.z + 0.012, RK.z + 0.03], toon('#bfc8cc'));
  const slots = []; for (let i = 0; i < 9; i++) { const y = 2.57 + i * 0.044; slots.push(y); for (const x of [0.1, 0.32]) add(rack, cylZ(0.0025, 0.0025, x === 0.1 ? 0.13 : 0.075, 6), wire, x, y + 0.012, RK.z + 0.012); }
  for (const [x, z] of [[0.1, RK.z + 0.14], [0.32, RK.z + 0.085]]) { const b = add(rack, new THREE.CylinderGeometry(0.003, 0.003, RK.y[1] - RK.y[0] - 0.02, 6), wire, x, (RK.y[0] + RK.y[1]) / 2, z); b.rotation.set(0, 0, 0); }
  const cleanDishes = new THREE.Group(); rack.add(cleanDishes); const PL = ['#f4f1ea', '#ece6d8']; for (let i = 0; i < 9; i++) { const p = add(cleanDishes, new THREE.CylinderGeometry(0.105, 0.09, 0.012, 28), toon(PL[i % 2]), 0.21, slots[i], RK.z + 0.012 + 0.104); p.rotation.x = 0.1 * ((i % 3) - 1); }
  // the bowl and the mug upside down beside the rack, the three cups stacked upside down (each a little higher than the one under it)
  add(cleanDishes, cylZ(0.075, 0.05, 0.06, 24, false), toon('#d9dfe6'), 0.49, 2.6, RK.z); add(cleanDishes, cylZ(0.038, 0.035, 0.09, 18), toon('#c75b4a'), 0.5, 2.74, RK.z); for (let i = 0; i < 3; i++) add(cleanDishes, cylZ(0.05, 0.04, 0.07, 16), toon(['#d9dfe6', '#c75b4a', '#f0e6cf'][i]), 0.5, 2.88, RK.z + i * 0.032);
  // ---- the plate she washes (e204): a real plate shape with a grime texture on its face, the leftover food on it, the sponge
  const plate = new THREE.Group(); g.add(plate); const plateTex = canvasTex(256, 256, drawPlate); plate.userData.tex = plateTex;
  add(plate, new THREE.LatheGeometry([[0.0, -0.006], [0.07, -0.006], [0.074, -0.004], [0.08, 0.0], [0.105, 0.008], [0.11, 0.012], [0.112, 0.016], [0.106, 0.014], [0.08, 0.004], [0.0, 0.004]].map(([r, z]) => new THREE.Vector2(r, z)), 36).rotateX(Math.PI / 2), toon('#ece8df'));
  const face = add(plate, new THREE.CircleGeometry(0.1, 40), new THREE.MeshToonMaterial({ map: plateTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }), 0, 0, 0.0052, { cast: false }); face.renderOrder = 2;
  const food = add(plate, new THREE.SphereGeometry(1, 16, 10).scale(0.045, 0.035, 0.012), toon('#b0773c'), 0.02, 0.01, 0.01); plate.userData.food = food;
  const sponge = new THREE.Group(); g.add(sponge); add(sponge, rbox(0.1, 0.065, 0.028, 0.35, 4), toon('#f2d14a'), 0, 0, 0.014); add(sponge, rbox(0.1, 0.065, 0.01, 0.3, 4), toon('#3f8a4f'), 0, 0, -0.005);
  const suds = new THREE.Group(); g.add(suds); for (let i = 0; i < 14; i++) add(suds, new THREE.SphereGeometry(1, 8, 6).scale(1, 1, 0.55), new THREE.MeshToonMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), 0, 0, 0, { cast: false });
  // the dirty pile she brought to the sink (the desk's stack, bowl and mug with the sink's own plates and cups), placed by the dishes layer in e204
  // ---- the open laundry basket (the room's drum is hidden: the clothes sit IN this one), and the garments
  const basket = new THREE.Group(); g.add(basket); { const prof = [[0.2, 0.0], [0.205, 0.004], [0.23, 0.42], [0.238, 0.425], [0.238, 0.44], [0.222, 0.44], [0.215, 0.425], [0.19, 0.02], [0.001, 0.02]]; const bt = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#d8d0c2'; x.fillRect(0, 0, w, h); x.fillStyle = '#b9b0a0'; for (let i = 0; i < 16; i++) for (let j = 0; j < 7; j++) { x.beginPath(); x.ellipse(8 + i * 16 + (j % 2) * 8, 10 + j * 17, 5, 3.4, 0, 0, 7); x.fill(); } }); bt.redraw('w'); bt.wrapS = THREE.RepeatWrapping; bt.repeat.set(3, 1);
    add(basket, new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 36).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ map: bt, side: THREE.DoubleSide })); for (const s of [-1, 1]) { const hd = add(basket, new THREE.TorusGeometry(0.045, 0.01, 8, 16, Math.PI), toon('#b9b0a0'), s * 0.232, 0, 0.39); hd.rotation.set(Math.PI / 2, s * Math.PI / 2, 0); } }
  const inBasket = new THREE.Group(); basket.add(inBasket); const CL = ['#6e7f9c', '#b45a5a', '#e2d6bf', '#4f6b58', '#c99b4a', '#7b6a8e', '#3c3f48', '#3f4a66', '#5f7aa0', '#e2d6bf']; for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 0.03 + 0.05 * ((i * 7) % 3) / 2; /* kept inside the wall (radius ~0.2) */ const b = add(inBasket, softBlob(0.1, 0.075, 0.045, 30 + i), new THREE.MeshLambertMaterial({ color: CL[i] }), Math.cos(a) * r, Math.sin(a) * r, 0.05 + i * 0.038); b.rotation.z = a; b.userData.i = i; }
  const cloths = [makeCloth(0.42, 0.5, '#3f4a66', 4), makeCloth(0.3, 0.62, '#5f7aa0', 7), makeCloth(0.36, 0.4, '#e2d6bf', 9), makeCloth(0.4, 0.5, '#b45a5a', 13)]; for (const c of cloths) g.add(c.m);
  const bundle = new THREE.Group(); g.add(bundle); for (let i = 0; i < 7; i++) { const b = add(bundle, softBlob(0.12, 0.09, 0.06, 60 + i), new THREE.MeshLambertMaterial({ color: CL[(i + 3) % 10] })); b.position.set(Math.cos(i * 2.2) * 0.09, Math.sin(i * 2.2) * 0.07, (i % 3) * 0.05); b.rotation.set(i, i * 0.5, i * 1.3); }
  void q;
  const set = { g, cor, outerKnob, liner, oldBags, newBag, kit, strainer, scraps, tap, lever, stream, splash, rack, cleanDishes, slots, plate, sponge, suds, basket, inBasket, cloths, bundle, door: null,
    show(where) { const on = where === 'room'; g.visible = on; liner.visible = false; newBag.g.visible = false; for (const b of oldBags) b.g.visible = false; cleanDishes.visible = false; plate.visible = false; sponge.visible = false; suds.visible = false; stream.visible = false; splash.visible = false; scraps.visible = false; lever.rotation.y = 0;
      inBasket.visible = true; inBasket.children.forEach((b) => (b.visible = true)); basket.position.copy(R.basket); basket.rotation.set(0, 0, 0); for (const c of cloths) c.m.visible = false; bundle.visible = false; plate.userData.food.visible = true; } };
  // link with the room now (room.js registered its set first: this module imports it), so every frame from the first one sees the same room
  if (S.sets.room) link(S.sets.room, set);
  return set; }
/** A soft lump of cloth: a squashed sphere with fold dents (fixed per seed), so a pile reads as fabric, not as boxes. */
function softBlob(rx, ry, rz, seed) { const geo = new THREE.SphereGeometry(1, 18, 12), p = geo.getAttribute('position'), q = rng(seed), a = q() * 6, b = q() * 6; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.13 * Math.sin(x * 5 + y * 3 + a) * Math.sin(z * 4 + b) + 0.07 * Math.sin(x * 11 - z * 9 + b); p.setXYZ(i, x * rx * f, y * ry * f, z * rz * (z < 0 ? 0.6 : f)); } geo.computeVertexNormals(); return geo; }
/** The plate's face: key 'g:<grime 0…1>:<path…>' — the grime ring and smears, cleared along the sponge's path so far (a pure function of the key). */
function drawPlate(x, w, h, key, o = {}) { x.clearRect(0, 0, w, h); const q = rng(41); x.fillStyle = '#f1ede4'; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill();
  // grime: brown smears and a dried sauce ring
  x.save(); x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.clip(); for (let i = 0; i < 26; i++) { const a = q() * 7, r = q() * w * 0.36; x.fillStyle = `rgba(${104 + q() * 30 | 0},${70 + q() * 20 | 0},${34 + q() * 16 | 0},${0.6 + q() * 0.35})`; x.beginPath(); x.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 10 + q() * 24, 6 + q() * 12, q() * 3, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(110,70,30,0.85)'; x.lineWidth = 12; x.beginPath(); x.arc(w / 2, h / 2, w * 0.36, 0.3, 5.6); x.stroke();
  // the sponge's path so far erases the grime (destination-out), then the clean glaze shows with a wet sheen
  const path = o.path ?? []; if (path.length) { x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; /* opaque: an 0.85 stroke left 15 % of the grime */ x.lineCap = x.lineJoin = 'round'; x.lineWidth = o.width ?? 70; x.beginPath(); path.forEach(([u, v], i) => (i ? x.lineTo(u * w, v * h) : x.moveTo(u * w, v * h))); x.stroke(); x.globalCompositeOperation = 'source-over'; }
  x.restore(); if (o.clean) { x.clearRect(0, 0, w, h); } }

addSet('bprops', build);

// ---- linking with the room (once, the first time a part-B shot or layer runs; the same every frame after)
let LINK = null;
/** Hide the room meshes this part stands in for, put the entry door on a hinge, register the reset hook. Returns { pivot, knob, … }. */
export function link(rm, bp) { if (LINK) return LINK; const find = (root, test) => { let hit = null; root.traverse((o) => { if (!hit && o.isMesh && test(o)) hit = o; }); return hit; }, at = (o, x, y, z, e = 0.012) => Math.abs(o.position.x - x) < e && Math.abs(o.position.y - y) < e && (z == null || Math.abs(o.position.z - z) < e);
  const knob = find(rm.g, (o) => at(o, 1.08, 4.18) && o.geometry.type === 'CylinderGeometry'), drum = find(rm.g, (o) => at(o, R.basket.x, R.basket.y) && o.geometry.type === 'CylinderGeometry');
  const ctop = find(rm.g, (o) => o.geometry.type === 'BoxGeometry' && at(o, 0.31, 3.2, 0.88)), slab = find(rm.g, (o) => o.geometry.type === 'BoxGeometry' && at(o, 0.3, 3.2, 0.8825)), cab = find(rm.g, (o) => o.geometry.type === 'BoxGeometry' && at(o, 0.3, 3.2, 0.43));
  for (const m of [drum, ctop, slab, cab]) if (m) { m.visible = false; m.userData.keep = true; }
  // the old bags in the trash layer: replaced by tied sacks at the same spots; the room's blobs stay hidden (keep: the room's reset leaves them alone)
  const T = rm.layers.trash, oldBlobs = [], table = [], bottles = [], overflow = []; T.children.forEach((o) => { if (!o.isMesh) return; const p = o.position;
    if (o.geometry.type === 'SphereGeometry' && p.z < 0.2) oldBlobs.push(o); else if (o.geometry.type === 'SphereGeometry' && p.z >= 0.39) overflow.push(o); else if (o.geometry.type === 'BoxGeometry') table.push(o); else if (o.geometry.type === 'CylinderGeometry') bottles.push(o); });
  for (const o of oldBlobs) { o.visible = false; o.userData.keep = true; }
  // the door: a pivot on the hinge line (x 0.3, outer face y 4.25); the door slab, the inner knob and a new outer knob ride on it
  const pivot = new THREE.Group(); pivot.position.set(0.3, 4.25, 0); rm.g.add(pivot); for (const o of [rm.entry, knob]) if (o) { pivot.attach(o); } bp.outerKnob.position.set(1.08 - 0.3, 4.28 - 4.25, 1.0); bp.outerKnob.rotation.set(Math.PI / 2, 0, 0); pivot.add(bp.outerKnob);
  const home = new Map(); for (const o of [...table, ...bottles, ...overflow, rm.noodle, rm.tissues, ...rm.tissues.children, ...rm.noodle.children, ...rm.layers.laundry.children, rm.deskChair]) home.set(o, { p: o.position.clone(), r: o.rotation.clone() });
  // the room's per-frame reset: the door shut, everything this part may move back home
  (rm.resets ??= []).push(() => { pivot.rotation.z = 0; for (const [o, h] of home) { o.position.copy(h.p); o.rotation.copy(h.r); } });
  LINK = { pivot, knob, drum, table, bottles, overflow, oldBlobs, home };
  return LINK; }
/** The entry door: open01 0 shut … 1 swung out ~100° into the corridor (hinge at x 0.3). Other parts may call it; the room shuts it again every frame. */
export function entryDoor(rm, open01) { const L = link(rm, getStage().sets.bprops); L.pivot.rotation.z = 1.75 * clamp(open01); L.pivot.updateMatrixWorld(true); return L.pivot; }
/** World point of the inner knob for the door's current swing (the hand that pushes it open holds this). */
export function knobWorld(rm, inner = true) { const L = link(rm, getStage().sets.bprops); L.pivot.updateMatrixWorld(true); return L.pivot.localToWorld(V3(1.08 - 0.3, inner ? -0.07 : 0.06, 1.0)); }
