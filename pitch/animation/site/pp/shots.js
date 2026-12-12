// NARA REUNION EP1: review boards and the SILENT first proof (no voice, no music; the script's lines are not spoken or captioned here).
//   Boards: cast lineup + faces, Nara turnaround + expressions, the room plan with camera marks, the phone screens and the contract as drawn.
//   Proof (≈26 s): e1 the notification beside the dishes, a fly, her hand · e2 over her shoulder: May's invitation, then the photo of Ball and Am ·
//   e3 her face as the smile goes, the room revealed · e4 the lamp flickers, คุณเงา resolves in the spare chair · e5 his fingers slide the offer across the
//   desk, her hand reaches it · e6 standing between the bathroom and the mess, the two equal choices (no votes, no counts).
// Every pose is a function of the shot's own time. Contacts (fingertip on the phone, on the paper) are solved and their misses reported in the marks.
import { show, frame, fitSun, getStage, renderView, V3, addSet } from '/pp/stage.js';
import { THREE, toon, GL } from '/pp/gl.js';
import { R, flyAt } from '/pp/room.js';
import { face, opacity, NAMES, AGES } from '/pp/cast.js';
import { standPose, sitPose, solveArm, softHand, flatHand, aimHead, sm, lerp, clamp } from '/pp/rig.js';
import { pointAt, curlFinger, curlThumb } from '/pp/beam.js';

const text = (...a) => globalThis.__text(...a), chip = (...a) => globalThis.__chip(...a);
const st = () => getStage(), room = () => st().sets.room;
const ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(clamp((t - a) / (b - a))), lerpV = (a, b, k) => a.clone().lerp(b, k);

// ---- a café wall for the photo Ball and Am posted (built far from the room; only drawn for that picture)
addSet('photo', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.set(40, 0, 0); const b = (sx, sy, sz, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), toon(c)); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
  b(6, 0.1, 3.2, 0, 1.2, 1.6, '#c79a6a'); for (let i = 0; i < 10; i++) b(0.03, 0.12, 3.2, -2.7 + i * 0.6, 1.14, 1.6, '#a87a4e'); b(6, 6, 0.05, 0, 0, -0.025, '#8a6a4e'); const sign = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 10, 40), new THREE.MeshBasicMaterial({ color: '#ffd38a' })); sign.position.set(0.55, 1.12, 1.95); sign.rotation.x = Math.PI / 2; g.add(sign);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.35, 20).rotateX(Math.PI / 2), toon('#e2d6bf')); pot.position.set(-0.75, 0.9, 0.17); g.add(pot); for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.07, 0.03, 0.22), toon('#5e8b4f')); l.position.set(-0.75 + Math.sin(i * 2.4) * 0.1, 0.9 + Math.cos(i * 2.4) * 0.06, 0.55 + (i % 3) * 0.08); l.rotation.y = Math.sin(i * 2.4) * 0.7; g.add(l); }
  const lt = new THREE.PointLight('#ffd9a8', 3, 5, 1.4); lt.position.set(0.3, -1.2, 2.2); g.add(lt);
  return { g, show(where) { g.visible = where === 'photo'; } }; });
// ---- flakes for the scratching close-up (a pool of small pale flecks; hidden unless that shot places them)
addSet('fx', (S) => { const g = new THREE.Group(); S.scene.add(g); const m = new THREE.MeshBasicMaterial({ color: '#f3efe4', side: THREE.DoubleSide }), flakes = []; for (let i = 0; i < 56; i++) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.0016 + (i % 5) * 0.0004, 6), m); g.add(f); flakes.push(f); } return { g, flakes, show() { flakes.forEach((f) => (f.visible = false)); } }; });
let PHOTO = null;
/** The picture on Ball's post: rendered once from the café set (same pixels every time, so a frame still depends only on its index). */
function photoCanvas() { if (PHOTO) return PHOTO; const s = show({ where: 'photo', cast: ['ball', 'am'], sky: '#8a6a4e', mood: 'board' }), B = s.people.ball, A = s.people.am, cam = V3(40.0, -2.3, 1.55);
  standPose(B, { x: 40.16, y: 0.25, yaw: 0.12 }); standPose(A, { x: 39.86, y: 0.2, yaw: -0.15, side: 0.06 }); aimHead(B.J, cam, 0.8); aimHead(A.J, cam, 0.8); A.J.head.rotateY(0.18); B.J.head.rotateY(-0.08);
  for (const P of [A, B]) for (const k of ['l', 'r']) softHand(P.J.arm[k].hand, 0.35, 0.25); face(B, { look: cam, lid: 0.18, smile: 0.9, open: 0.15 }); face(A, { look: cam, lid: 0.12, smile: 1.0, open: 0.25 });
  fitSun(V3(40, 0.2, 1.3), 1.4); renderView({ pos: cam.toArray(), look: [40.02, 0.2, 1.5], vfov: 34 });
  const c = document.createElement('canvas'); c.width = 540; c.height = 540; c.getContext('2d').drawImage(GL, 0, (1920 - 1080) / 2, 1080, 1080, 0, 0, 540, 540); return (PHOTO = c); }

// ---- posing helpers
const HEAD = (P) => P.J.head.getWorldPosition(V3()).add(V3(0, -0.02, 0.03));
/** Nara on the desk chair. */
function naraSeat(P, o = {}) { const e = sitPose(P, { x: R.chair.x, y: R.chair.y, seat: R.chair.seat, yaw: 0, lean: o.lean ?? 0.12, twist: o.twist ?? 0, side: o.side ?? 0 }); P.root.updateMatrixWorld(true); return e; }
/** The demon on the spare chair, turned towards her. */
function demonSeat(D, o = {}) { const e = sitPose(D, { x: R.spare.x, y: R.spare.y, seat: R.spare.seat, yaw: R.spare.yaw, lean: o.lean ?? 0.05, twist: o.twist ?? 0 }); D.root.updateMatrixWorld(true); return e; }
/** A hand resting on the top of a thigh (seated). */
function lapHand(P, k, o = {}) { const J = P.J, A = J.arm[k], s = A.s; J.leg[k].kn.updateWorldMatrix(true, false); const knee = V3().setFromMatrixPosition(J.leg[k].kn.matrixWorld), hip = V3().setFromMatrixPosition(J.leg[k].hip.matrixWorld), W = hip.clone().lerp(knee, o.at ?? 0.62).add(V3(0, 0, 0.1));
  const fwd = knee.clone().sub(hip).setZ(0).normalize(), side = V3(-fwd.y, fwd.x, 0).multiplyScalar(s), sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(J, k, W, sh.clone().addScaledVector(side, 0.35).add(V3(0, 0, -0.3)), fwd.clone().add(V3(0, 0, -0.35)).normalize(), V3(0, 0, -1)); softHand(A.hand, 0.4, 0.25, 0.3); }
/** A hand flat on the desk at a world point. */
function deskHand(P, k, Wp, fwd, o = {}) { const J = P.J, A = J.arm[k], s = A.s, sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(J, k, Wp.clone().add(V3(0, 0, 0.035)), sh.clone().add(V3(s * 0.3, 0.2, -0.25)), fwd, V3(0, 0, -1)); softHand(A.hand, o.c ?? 0.3, 0.2, 0.4); }
/** The phone in both hands in front of her (its screen towards her eyes); returns the phone's pose. */
function holdPhone(P, ph, at, o = {}) { const eye = HEAD(P); ph.position.copy(at); ph.up.set(0, 0, 1); ph.lookAt(eye); if (o.tilt) ph.rotateX(o.tilt); ph.updateMatrixWorld(true); const X = V3(1, 0, 0).applyQuaternion(ph.quaternion), Y = V3(0, 1, 0).applyQuaternion(ph.quaternion), Z = V3(0, 0, 1).applyQuaternion(ph.quaternion), J = P.J;
  // owner 2026-11-14 ("the fingers look weird, not realistic"): o.back holds the phone the way people read one, in ONE hand from behind: it lies on her right palm,
  // the fingers run up the back (hidden by the phone), the heel of the hand under its bottom edge, the thumb along the side; the other hand rests in her lap
  if (o.back) { const A = J.arm.r, s = A.s, W = at.clone().addScaledVector(Y, -0.118).addScaledVector(Z, o.backZ ?? -0.046).addScaledVector(X, -0.049), sh = V3().setFromMatrixPosition(A.sh.matrixWorld);
    solveArm(J, 'r', W, sh.clone().add(V3(s * 0.35, 0.1, -0.35)), Y.clone().addScaledVector(Z, -0.06).normalize(), Z.clone()); const H = A.hand; H.fingers.forEach((f, i) => curlFinger(f, 0.14 + i * 0.09, (i - 1.5) * 0.05, s)); const tipOf = (dg) => { const segs = dg.segs, last = segs[segs.length - 1]; let best = null, bd = -1; last.updateWorldMatrix(true, true); const w0 = V3().setFromMatrixPosition(A.wr.matrixWorld); last.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, v = V3(); for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const d = v.distanceTo(w0); if (d > bd) { bd = d; best = v.clone(); } } }); return ph.worldToLocal(best); };
    if (globalThis.__thScan) { const out = []; for (const c of [0.3, 0.5, 0.7, 0.9]) for (const o2 of [0, 0.15, 0.3]) { curlThumb(H.thumb, c, o2, s); const q = tipOf(H.thumb); out.push([c, o2, +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3)]); } globalThis.__thOut = out; globalThis.__fOut = H.fingers.map((f) => tipOf(f).toArray().map((x) => +x.toFixed(3))); }
    curlThumb(H.thumb, ...[0.3, 0.2], s); lapHand(P, 'l'); // how far the hand comes in front of the phone's back (its local z; the back is at −0.0039): must stay below it
    let front = -1; A.wr.updateWorldMatrix(true, true); A.wr.traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position, v = V3(); for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); ph.worldToLocal(v); if (Math.abs(v.x) < 0.036 && Math.abs(v.y) < 0.074) front = Math.max(front, v.z); } });
    return { X, Y, Z, err: V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(W), front }; }
  for (const k of ['l', 'r']) { if (o.only && o.only !== k) continue; const A = J.arm[k], s = A.s, grip = at.clone().addScaledVector(X, -s * 0.0 + (k === 'l' ? 0.042 : -0.042)).addScaledVector(Y, -0.035), dir = Y.clone().multiplyScalar(0.7).addScaledVector(X, k === 'l' ? -0.5 : 0.5).addScaledVector(Z, -0.25).normalize();
    const W = grip.clone().addScaledVector(dir, -0.075).addScaledVector(Z, -0.012), sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(J, k, W, sh.clone().add(V3(s * 0.35, 0.1, -0.35)), dir, X.clone().multiplyScalar(k === 'l' ? -1 : 1).addScaledVector(Z, -0.3).normalize()); const H = A.hand; H.fingers.forEach((f, i) => curlFinger(f, 0.75 + i * 0.08, 0, s)); curlThumb(H.thumb, 0.25, 0.6, s); }
  return { X, Y, Z }; }

// ---- boards ------------------------------------------------------------------------------------------------------------------------------------------
const BOARD = '#e4ded3', LIME = 'rgba(209,254,23,0.95)', INK = '#141704';
function lineup(P, x, look) { standPose(P, { x, y: 0, yaw: 0 }); const J = P.J; J.chest.updateWorldMatrix(true, true); for (const k of ['l', 'r']) { const s = J.arm[k].s, sh = V3().setFromMatrixPosition(J.arm[k].sh.matrixWorld); solveArm(J, k, sh.clone().add(V3(s * 0.12, 0.03, -0.5)), sh.clone().add(V3(s * 0.2, 0.3, -0.2)), V3(s * 0.15, 0, -1).normalize(), V3(-s, 0, 0)); softHand(J.arm[k].hand, 0.35, 0.25); } face(P, { look, lid: 0.14 }); }
const ORDER = ['may', 'nara', 'am', 'ball', 'jet', 'demon'];
function castBoard(ctx) { const s = show({ where: 'none', cast: ORDER, sky: BOARD, mood: 'board' }), xs = ORDER.map((_, i) => (i - 2.5) * 0.78), look = V3(0, -14, 1.5); ORDER.forEach((k, i) => lineup(s.people[k], xs[i], look)); fitSun(V3(0, 0, 1.0), 3.0);
  const rect = [0, 270, 1080, 700], C = frame(ctx, { pos: [0, -16, 1.0], look: [0, 0, 1.0], vfov: 30 }, { rect }); const boxes = [], map = (p) => { const [x, y] = C.math.toScreen(C.math.toCam(p.toArray())); return [x, rect[1] + y - (1920 - rect[3]) / 2]; };
  ctx.save(); ctx.strokeStyle = 'rgba(20,23,4,0.35)'; ctx.lineWidth = 2; ctx.font = '500 22px Anuphan'; ctx.fillStyle = '#3a3e45'; for (const hm of [1.5, 1.7, 1.9]) { const [, y] = map(V3(0, 0, hm)); ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(1050, y); ctx.stroke(); ctx.fillText(`${hm.toFixed(1)} ม.`, 30, y - 6); } ctx.restore();
  ORDER.forEach((k, i) => { const P = s.people[k], bb = new THREE.Box3().setFromObject(P.root), [x] = map(V3(xs[i], 0, 0)); const [, yf] = map(V3(xs[i], 0, 0)); boxes.push(chip(NAMES[k], x, yf + 8, { size: 30, align: 'center', role: 'name', fill: k === 'nara' ? LIME : 'rgba(20,18,24,0.8)', color: k === 'nara' ? INK : '#fff6df' })); boxes.push(chip(`สูง ~${bb.max.z.toFixed(2)} ม.`, x, yf + 58, { size: 20, align: 'center', role: 'height' })); });
  // faces: each person's own close camera, same lens and light
  ORDER.forEach((k, i) => { const P = s.people[k], h = HEAD(P), r = [(i % 3) * 360, 1060 + Math.floor(i / 3) * 430, 356, 426]; frame(ctx, { pos: [h.x, h.y - 1.25, h.z + 0.02], look: [h.x, h.y, h.z - 0.01], vfov: 27 }, { rect: r, border: true }); boxes.push(chip(`${NAMES[k]} · ${AGES[k]}`, r[0] + 178, r[1] + 378, { size: 22, align: 'center', role: 'face-label' })); });
  boxes.push(chip('30 วันก่อนงานเลี้ยงรุ่น · นักแสดงชุดแรก (ร่าง)', 540, 218, { size: 30, align: 'center', role: 'board-title', fill: LIME, color: INK })); return { boxes }; }
function naraBoard(ctx) { const s = show({ where: 'none', cast: ['nara'], sky: BOARD, mood: 'board' }), P = s.people.nara; lineup(P, 0, V3(0, -6, 1.45)); fitSun(V3(0, 0, 1.0), 1.4); const boxes = [];
  [[0, -4.4], [4.4, 0], [0, 4.4]].forEach(([x, y], i) => frame(ctx, { pos: [x, y, 0.95], look: [0, 0, 0.86], vfov: 27 }, { rect: [i * 360, 250, 356, 900], border: true }));
  ['หน้า', 'ข้าง', 'หลัง'].forEach((n, i) => boxes.push(chip(n, i * 360 + 178, 1090, { size: 24, align: 'center', role: 'cam' })));
  const ex = [['ปกติ', {}], ['ยิ้ม (เห็นการ์ดเชิญ)', { smile: 0.8, lid: 0.18 }], ['เสียใจ (รูปบอลกับแอม)', { brow: 0.4, browIn: 0.9, lid: 0.42, smile: -0.2 }], ['ตกใจ (คุณเงาโผล่)', { brow: 0.9, lid: -0.1, open: 0.5 }]];
  ex.forEach(([n, e], i) => { const h = HEAD(P), look = V3(0, -3, h.z); aimHead(P.J, look, 0); face(P, { look, lid: 0.14, ...e }); const r = [(i % 2) * 540, 1160 + Math.floor(i / 2) * 380, 536, 376]; frame(ctx, { pos: [h.x + 0.05, h.y - 0.95, h.z + 0.02], look: [h.x, h.y, h.z - 0.02], vfov: 46 }, { rect: r, border: true }); boxes.push(chip(n, r[0] + 268, r[1] + 326, { size: 22, align: 'center', role: 'expr' })); });
  boxes.push(chip('นารา · 22 ปี · ตัวละครหลัก', 540, 218, { size: 30, align: 'center', role: 'board-title', fill: LIME, color: INK })); return { boxes }; }
function amBoard(ctx) { const s = show({ where: 'none', cast: ['am'], sky: BOARD, mood: 'board' }), P = s.people.am; lineup(P, 0, V3(0, -6, 1.5)); fitSun(V3(0, 0, 1.0), 1.4); const boxes = [];
  [[0, -4.4], [3.1, -3.1], [0, 4.4]].forEach(([x, y], i) => frame(ctx, { pos: [x, y, 0.95], look: [0, 0, 0.86], vfov: 27 }, { rect: [i * 360, 250, 356, 900], border: true }));
  ['หน้า', 'เฉียง', 'หลัง'].forEach((n, i) => boxes.push(chip(n, i * 360 + 178, 1090, { size: 24, align: 'center', role: 'cam' })));
  const ex = [['ปกติ', {}], ['ยิ้ม', { smile: 0.9, lid: 0.2 }], ['มั่นใจ', { smile: 0.45, lid: 0.3, brow: -0.1 }], ['ตกใจ', { brow: 0.8, lid: -0.05, open: 0.4 }]];
  ex.forEach(([n, e], i) => { const h = HEAD(P), look = V3(0, -3, h.z); aimHead(P.J, look, 0); face(P, { look, lid: 0.14, ...e }); const r = [(i % 2) * 540, 1160 + Math.floor(i / 2) * 380, 536, 376]; frame(ctx, { pos: [h.x + 0.05, h.y - 0.95, h.z + 0.02], look: [h.x, h.y, h.z - 0.02], vfov: 40 }, { rect: r, border: true }); boxes.push(chip(n, r[0] + 268, r[1] + 326, { size: 22, align: 'center', role: 'expr' })); });
  boxes.push(chip('แอม · 21 ปี · หน้าของแอมเอง + แต่งหน้า', 540, 218, { size: 28, align: 'center', role: 'board-title', fill: LIME, color: INK })); return { boxes }; }
const toRect = (C, p, rect) => { const [x, y] = C.math.toScreen(C.math.toCam(p.toArray())), [rx, ry, w, h] = rect, ar = w / h; let sw = 1080, sh = 1080 / ar; if (sh > 1920) { sh = 1920; sw = 1920 * ar; } return [rx + (x - (1080 - sw) / 2) * (w / sw), ry + (y - (1920 - sh) / 2) * (h / sh)]; };
export const CAMS = { e1: { pos: [1.32, 0.8, 1.08], look: [0.62, 0.42, 0.78] }, e2: { pos: [1.6, 1.1, 1.4], look: [0.95, 0.74, 0.98] }, e3: { pos: [0.95, 0.26, 1.02], look: [0.95, 1.0, 1.2] }, e4: { pos: [2.95, 3.0, 1.7], look: [1.35, 0.95, 0.85] }, e5: { pos: [1.3, 1.25, 1.55], look: [1.3, 0.5, 0.75] }, e6: { pos: [1.6, 0.55, 1.5], look: [2.75, 3.1, 1.05] } };
function roomBoard(ctx) { const s = show({ where: 'room', cast: [], sky: '#20222a', cut: ['ceil'], mood: 'board' }); fitSun(V3(1.8, 2.1, 0.5), 3.4); const boxes = [];
  const r1 = [0, 250, 1080, 1060], C = frame(ctx, { pos: [2.1, 2.1, 10.5], look: [2.1, 2.1, 0], vfov: 46, up: [0, 1, 0] }, { rect: r1 });
  const lab = [['โต๊ะ+หน้าต่าง', [0.95, 0.42, 0.8]], ['เก้าอี้นารา', [0.95, 1.1, 0.5]], ['เก้าอี้ว่าง', [1.78, 0.97, 0.5]], ['เตียง', [3.0, 1.2, 0.5]], ['ห้องน้ำ', [4.45, 3.4, 0]], ['ประตูห้อง', [0.75, 4.05, 0]], ['มุมครัว/ซิงก์', [0.3, 3.2, 0.9]], ['โต๊ะเตี้ย+กล่องอาหาร', [1.5, 2.35, 0.4]], ['ตะกร้าผ้า', [2.85, 2.5, 0.4]], ['กองผ้า', [1.75, 3.15, 0.1]], ['ถังขยะ', [0.25, 1.95, 0.4]]];
  for (const [n, p] of lab) { const [x, y] = toRect(C, V3(...p), r1); boxes.push(chip(n, x, y - 16, { size: 20, align: 'center', role: 'plan-label', fill: 'rgba(20,18,24,0.78)' })); }
  ctx.save(); ctx.lineWidth = 4; for (const [id, c] of Object.entries(CAMS)) { const [x, y] = toRect(C, V3(...c.pos), r1), [lx, ly] = toRect(C, V3(...c.look), r1), a = Math.atan2(ly - y, lx - x); ctx.strokeStyle = '#d1fe17'; ctx.fillStyle = '#d1fe17'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 70, y + Math.sin(a) * 70); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.font = '600 18px Kanit'; ctx.textAlign = 'center'; ctx.fillText(id.toUpperCase(), x, y + 6); } ctx.restore();
  // the path through the dust (worn: door → chair → bed)
  ctx.save(); ctx.setLineDash([10, 10]); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); for (const [i, p] of [[0.75, 4.1], [1.0, 1.6], [2.35, 1.2]].entries()) { const [x, y] = toRect(C, V3(...p, 0.01), r1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.restore();
  show({ where: 'room', cast: [], sky: '#20222a', cut: ['N', 'ceil'], mood: 'board' }); fitSun(V3(1.8, 2.1, 0.5), 3.4); frame(ctx, { pos: [1.9, 6.2, 3.6], look: [1.75, 1.6, 0.4], vfov: 50 }, { rect: [0, 1320, 1080, 600] });
  boxes.push(chip('ห้องนารา · ผังเดียวทุกตอน (ดูจากด้านบน, ทิศเหนืออยู่บน)', 540, 218, { size: 26, align: 'center', role: 'board-title', fill: LIME, color: INK })); boxes.push(chip('มุมเดียวกันจากประตู', 110, 1336, { size: 22, role: 'cam' })); return { boxes }; }
function screensBoard(ctx) { const s = show({ where: 'room', cast: [] }), rm = room(), T = rm.phone.userData.tex; ctx.fillStyle = BOARD; ctx.fillRect(0, 0, 1080, 1920); const boxes = [];
  [['lock', 'แจ้งเตือน'], ['invite', 'แชตเมย์ + การ์ดเชิญ'], ['photo', 'โพสต์ของบอล']].forEach(([k, n], i) => { T.redraw(k, { photo: photoCanvas() }); const x = 40 + i * 345, y = 300; ctx.drawImage(T.userData.c, x, y, 320, 658); ctx.strokeStyle = '#1d2027'; ctx.lineWidth = 8; ctx.strokeRect(x, y, 320, 658); boxes.push(chip(n, x + 160, y + 676, { size: 22, align: 'center', role: 'screen' })); });
  const paper = rm.contract.children[0].material[4].map.userData.c; ctx.drawImage(paper, 290, 1040, 500, 707); boxes.push(chip('สัญญา: เห็นแค่หัวเรื่อง (เงื่อนไขยังไม่เขียน)', 540, 1770, { size: 22, align: 'center', role: 'screen' }));
  boxes.push(chip('จอโทรศัพท์และสัญญาในเรื่อง (แอปสมมติ)', 540, 218, { size: 28, align: 'center', role: 'board-title', fill: LIME, color: INK })); return { boxes }; }

// ---- the proof -------------------------------------------------------------------------------------------------------------------------------------
/** e1: the phone lights beside the dishes; a fly circles; her right hand waves it off, then taps the screen. */
function e1(ctx, t) { const s = show({ where: 'room', cast: ['nara'], cut: [] }), rm = room(), P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.32 }); fitSun(V3(0.8, 0.6, 0.8), 1.5);
  const ph = rm.phone; ph.visible = true; ph.position.copy(R.phoneRest).add(V3(0, 0, 0.0045)); ph.rotation.set(0, 0, Math.PI - 0.15); ph.userData.tex.redraw(t < 0.5 ? 'off' : 'lock');
  const dish = R.dishes.clone().add(V3(0.0, 0.0, 0.08)), wave = seg(t, 1.0, 1.5) * (1 - seg(t, 1.9, 2.3)); flyAt(rm, t, dish, { scatter: seg(t, 1.25, 1.7), n: 2 });
  lapHand(P, 'l'); const A = J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld); let err = null;
  if (t < 2.3) { const rest = V3(0.82, 0.86, 0.6), W = lerpV(rest, V3(0.55, 0.5, 0.92 + 0.04 * Math.sin(t * 18)), wave); solveArm(J, 'r', W, sh.clone().add(V3(-0.3, 0.2, -0.3)), V3(-0.4, -0.8, 0.1 - 0.4 * Math.sin(t * 18) * wave).normalize(), V3(0.3, 0, -1).normalize()); flatHand(A.hand); if (wave < 0.05) lapHand(P, 'r'); }
  else { const k = seg(t, 2.3, 2.9), tip = ph.localToWorld(V3(0.0, -0.01, 0.0055)), hover = tip.clone().add(V3(0.04, 0.14, 0.12)); err = pointAt(J, 'r', lerpV(hover, tip, k), V3(-0.1, -0.6, -0.8).normalize(), V3(0, 0.2, -1).normalize(), sh.clone().add(V3(-0.35, 0.2, -0.35))); }
  aimHead(J, R.phoneRest, 0.9); face(P, { look: t < 1.2 ? dish : R.phoneRest, lid: 0.3 });
  frame(ctx, { pos: CAMS.e1.pos, look: CAMS.e1.look, vfov: 40 }); return { contact: err == null ? null : +err.toFixed(4) }; }
/** e2: over her left shoulder, the phone in both hands: the chat and the invitation, then a swipe to the photo Ball posted with Am. */
function e2(ctx, t, o = {}) { const photo = photoCanvas(), s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.18 }); fitSun(V3(0.9, 0.9, 1.0), 1.3); aimHead(J, V3(0.95, 0.74, 0.98), 0.85);
  const ph = rm.phone; ph.visible = true; const at = HEAD(P).add(V3(0.04, -0.25, -0.2)); holdPhone(P, ph, at, { tilt: -0.05, back: true }); const sw0 = o.swipe ?? 2.6, swipe = seg(t, sw0, sw0 + 0.4), [sA, sB] = o.screens ?? ['invite', 'photo']; ph.userData.tex.redraw(swipe < 0.5 ? sA : sB, { photo: o.pic?.(swipe < 0.5 ? sA : sB) ?? photo });
  face(P, { look: at, lid: 0.32, smile: (o.smile ?? 0.6) * seg(t, 0.6, 1.4) * (1 - seg(t, sw0 + 0.3, sw0 + 0.9)), brow: 0.2 * seg(t, sw0 + 0.6, sw0 + 1.2) + (o.brow ?? 0), browIn: o.browIn ?? 0 }); flyAt(rm, t, R.dishes.clone().add(V3(0, 0, 0.08)), { n: 1 });
  frame(ctx, { pos: o.pos ?? at.clone().add(V3(0.65, 0.36, 0.42)).toArray(), look: o.look ?? at.toArray(), vfov: o.vfov ?? 19 }); return {}; }
/** e3: her face as the smile goes; then the lens widens and rises to show the room behind her. */
function e3(ctx, t, o = {}) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.1 - 0.08 * seg(t, 1.0, 2.0) }); fitSun(V3(1.4, 1.8, 0.9), 2.6);
  const ph = rm.phone; ph.visible = true; const at = HEAD(P).add(V3(0.04, -0.25, -0.24 - 0.06 * seg(t, 1.0, 2.2))); holdPhone(P, ph, at, { tilt: -0.1, back: true }); ph.userData.tex.redraw('photo', { photo: photoCanvas() });
  const sad = o.sadAt != null ? seg(t, o.sadAt, o.sadAt + 0.9) : seg(t, 0.7, 1.6), h = HEAD(P); aimHead(J, at, 0.55 - 0.2 * sad); face(P, { look: lerpV(at, at.clone().add(V3(0.2, 0.3, -0.3)), seg(t, 1.6, 2.4)), lid: 0.25 + 0.2 * sad, smile: 0.45 * (1 - sad) - 0.25 * sad, brow: 0.3 * sad, browIn: 0.9 * sad });
  flyAt(rm, t + 3, R.dishes.clone().add(V3(0, 0, 0.08)), { n: 2 }); flyAt(rm, t, h.clone().add(V3(0, 0, 0.12)), { from: 3, n: 2, r: 0.22 }); const pull = seg(t, o.pull ?? 2.0, (o.pull ?? 2.0) + 1.4), cam = { pos: lerpV(V3(...CAMS.e3.pos), V3(0.95, 0.12, 1.75), pull).toArray(), look: lerpV(h, V3(1.6, 2.6, 0.9), pull).toArray(), vfov: lerp(48, 64, pull) };
  frame(ctx, cam); return {}; }
/** e3s (owner 2026-11-13): a close cutaway: she scratches the top of her head; a few tiny bugs move in the hair and pale flakes spring off under her nails; flies
 * circle her head. Short and cartoon-scaled (no medical macro), then back to the story. */
function e3s(ctx, t) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), fx = st().sets.fx, P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.14, side: 0.08 }); fitSun(V3(0.95, 1.0, 1.2), 1.0); lapHand(P, 'l');
  aimHead(J, V3(0.55, 0.5, 0.75), 0.55); J.head.updateWorldMatrix(true, true); const Hc = J.head.getWorldPosition(V3()), on = seg(t, 0.15, 0.45) * (1 - seg(t, 2.05, 2.35)), wig = Math.sin(t * Math.PI * 2 * 5.5) * on;
  const d0 = [-0.3, -0.05, 0.95], spot = (dx = 0, dy = 0, out = 0.022) => J.head.localToWorld(J.hairAt([d0[0] + dx, d0[1] + dy, d0[2]], out)), W = spot(0.1 * wig, 0.05 * wig), Wc = spot(), n = W.clone().sub(Hc).normalize();
  const A = J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), front = V3(0, -1, 0.2).normalize(), handDir = n.clone().negate().addScaledVector(front, 0.9).normalize(), rest = sh.clone().add(V3(-0.1, -0.25, -0.45));
  const wrist = lerpV(rest, W.clone().addScaledVector(n, 0.045).addScaledVector(handDir, -0.075), on); solveArm(J, 'r', wrist, sh.clone().add(V3(-0.4, 0.1, 0.1)), handDir, n.clone().negate()); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.75 + 0.25 * Math.abs(wig) + i * 0.04, 0, A.s)); curlThumb(A.hand.thumb, 0.4, 0.4, A.s);
  face(P, { look: V3(0.55, 0.5, 0.75), lid: 0.35, squint: 0.4 * on, brow: 0.2, browIn: 0.6 * on, smile: -0.25 * on, open: 0.08 });
  // the bugs: four tiny crawlers near the scratch, each on its own slow loop over the hair
  J.lice.visible = t > 0.3 && t < 2.3; J.lice.children.forEach((b, i) => { const a = i * 1.7 + t * (0.5 + 0.15 * i), p = J.hairAt([d0[0] + 0.1 * Math.cos(a) + 0.05 * i - 0.08, d0[1] + 0.12 * Math.sin(a), d0[2] - 0.05 * i], 0.021), nl = p.clone().normalize(); b.position.copy(p); b.quaternion.setFromUnitVectors(V3(0, 0, 1), nl); b.rotateZ(a + Math.PI / 2); b.scale.setScalar(1.9); });
  // the flakes: born under the fingers while she scratches, they spring out and drift down
  const R = (k) => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); }; fx.flakes.forEach((f, i) => { const tb = 0.4 + i * 0.03, u = t - tb; f.visible = u > 0 && u < 1.5 && tb < 2.1; if (!f.visible) return; const v = n.clone().multiplyScalar(0.22 + 0.2 * R(i)).add(V3((R(i + 1) - 0.5) * 0.5, (R(i + 2) - 0.5) * 0.5, 0.25 + 0.3 * R(i + 3)));
    f.position.copy(Wc).add(V3((R(i + 4) - 0.5) * 0.03, (R(i + 5) - 0.5) * 0.03, 0)).addScaledVector(v, u).add(V3(0.01 * Math.sin(u * 9 + i), 0.01 * Math.cos(u * 7 + i), -0.6 * u * u)); f.rotation.set(u * 6 + i, u * 4, i); f.scale.setScalar(1.8); });
  flyAt(rm, t, Hc.clone().add(V3(0, 0, 0.14)), { from: 3, n: 3, r: 0.2 });
  const k = seg(t, 0, 2.4), cam = Hc.clone().add(V3(0.6, -0.88, 0.2)).lerp(Hc.clone().add(V3(0.5, -0.74, 0.18)), k); frame(ctx, { pos: cam.toArray(), look: lerpV(Hc, Wc, 0.35).add(V3(0, 0, -0.03)).toArray(), vfov: 34 }); return {}; }
/** e4: the lamp stutters, the air goes still; a dark pool on the spare chair; คุณเงา resolves, seated, smiling; she turns and pulls back. */
function e4(ctx, t, o = {}) { const s = show({ where: 'room', cast: ['nara', 'demon'] }), rm = room(), P = s.people.nara, D = s.people.demon, J = P.J; fitSun(V3(1.3, 1.0, 0.9), 1.8);
  const fl = t > 0.2 && t < 1.4 ? [1, 0.2, 0.9, 0.05, 0.7, 0.0, 1, 0.1, 0.3, 1][Math.floor((t - 0.2) * 9) % 10] : t < 1.4 ? 1 : 0.55; rm.lampLight.intensity = 2.6 * fl; rm.bulb.material.color.set(fl > 0.5 ? '#fff3cf' : '#5a5040');
  const turn = seg(t, 2.1, 2.7), recoil = seg(t, 2.4, 2.9); naraSeat(P, { lean: 0.12 - 0.28 * recoil, twist: 0.7 * turn }); const ph = rm.phone; ph.visible = true; const at = V3(0.95, 0.74, 0.9); holdPhone(P, ph, at, { tilt: -0.1 }); ph.userData.tex.redraw('photo', { photo: photoCanvas() });
  demonSeat(D, { lean: 0.08 }); lapHand(D, 'l'); lapHand(D, 'r'); const dh = HEAD(D), nh = HEAD(P); aimHead(D.J, nh, 0.8); face(D, { look: nh, lid: 0.32, smile: 0.55, brow: -0.1 }); const a = seg(t, 0.9, 2.0); opacity(D, a);
  aimHead(J, lerpV(at, dh, turn), 1); face(P, { look: lerpV(at, dh, turn), lid: 0.4 * (1 - turn) - 0.1 * turn, brow: 0.9 * turn, open: 0.35 * recoil, browIn: 0.2 });
  // the pool of shadow on the chair, gathering then gone into him
  const pool = rm.pool ??= (() => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: '#0b0910', transparent: true, depthWrite: false })); rm.g.add(m); return m; })(); pool.visible = t > 0.6 && t < 2.6; pool.position.set(R.spare.x, R.spare.y, 0.006); pool.scale.setScalar(0.3 + 0.9 * seg(t, 0.6, 1.4)); pool.material.opacity = 0.75 * seg(t, 0.6, 1.0) * (1 - seg(t, 2.0, 2.6));
  if (o.contract) { const c = rm.contract; c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('front'); }
  const k = seg(t, 0, o.push ?? 3.8); frame(ctx, { pos: lerpV(V3(...CAMS.e4.pos), V3(...(o.camEnd ?? [2.6, 2.6, 1.55])), k).toArray(), look: o.look ?? CAMS.e4.look, vfov: o.vfov ?? 46 }); return {}; }
/** e5: his fingertips slide the offer across the desk to her side and stop; his hand lifts away; her left hand reaches and her fingertips land on the paper. */
function e5(ctx, t) { const s = show({ where: 'room', cast: ['nara', 'demon'] }), rm = room(), P = s.people.nara, D = s.people.demon, J = P.J; fitSun(V3(1.3, 0.7, 0.8), 1.2); rm.lampLight.intensity = 2.0;
  const c = rm.contract; c.visible = true; c.children[0].material[4].map.redraw('front'); const slide = seg(t, 0.2, 1.6), p0 = V3(1.6, 0.4, R.contractRest.z), p1 = R.contractRest; c.position.copy(lerpV(p0, p1, slide)); c.rotation.set(0, 0, Math.PI + 0.5 - 0.4 * slide);
  demonSeat(D, { lean: 0.32 - 0.12 * seg(t, 1.9, 2.5) }); lapHand(D, 'r'); let eD = null, eN = null; const dsh = V3().setFromMatrixPosition(D.J.arm.l.sh.matrixWorld);
  if (t < 2.4) { const lift = seg(t, 1.8, 2.4), tip = c.localToWorld(V3(-0.07, 0.03, 0.0012)).add(V3(0, 0, 0.12 * lift)); eD = pointAt(D.J, 'l', tip, V3(-0.6, -0.2, -0.6).normalize(), V3(0, 0, -1), dsh.clone().add(V3(0.1, -0.35, -0.3)), 0.12, { fold: 0.6, thumb: 0.3, oppose: 0.4 }); if (lift > 0) eD = null; }
  else lapHand(D, 'l');
  naraSeat(P, { lean: 0.2 + 0.18 * seg(t, 2.2, 3.2), twist: -0.2 * seg(t, 2.2, 3.2) }); lapHand(P, 'r'); const nsh = V3().setFromMatrixPosition(J.arm.l.sh.matrixWorld), reach = seg(t, 2.3, 3.4), ntip = c.localToWorld(V3(-0.03, -0.125, 0.0012)), nhov = ntip.clone().add(V3(-0.1, 0.18, 0.16));
  if (reach > 0) { eN = pointAt(J, 'l', lerpV(nhov, ntip, reach), V3(0.2, -0.7, -0.6).normalize(), V3(0, 0, -1), nsh.clone().add(V3(0.35, 0.15, -0.3)), 0.15, { fold: 0.5, thumb: 0.3, oppose: 0.4 }); if (reach < 1) eN = null; } else lapHand(P, 'l');
  const nh = HEAD(P), dh = HEAD(D); aimHead(J, c.position, 0.9); face(P, { look: c.position, lid: 0.3, brow: 0.4, browIn: 0.5 }); aimHead(D.J, nh, 0.7); face(D, { look: nh, lid: 0.35, smile: 0.6 });
  flyAt(rm, t, R.dishes.clone().add(V3(0, 0, 0.08)), { n: 2 }); frame(ctx, { pos: CAMS.e5.pos, look: CAMS.e5.look, vfov: 42 }); return { contactDemon: eD == null ? null : +eD.toFixed(4), contactNara: eN == null ? null : +eN.toFixed(4) }; }
/** e6: standing in the middle of the room: she looks to the lit bathroom door, then back over the mess; the two equal choices appear (no votes). */
function e6(ctx, t, { clean = false, noCard = false } = {}) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J; fitSun(V3(2.2, 2.3, 0.9), 2.4);
  standPose(P, { x: 2.55, y: 3.2, yaw: 0.05, lean: 0.03, twist: 0.25 * (seg(t, 0.4, 1.2) - seg(t, 2.0, 2.8)) - 0.12 * seg(t, 2.0, 2.8) }); lapless(P); const L = V3(3.66, 3.2, 1.25), Rr = V3(1.5, 2.35, 0.45), w = 0.5 + 0.5 * seg(t, 0.4, 1.2) - 0.75 * seg(t, 2.0, 2.8), look = lerpV(Rr, L, w);
  aimHead(J, look, 0.95); face(P, { look, lid: 0.28, brow: 0.35, browIn: 0.3, smile: -0.05 }); flyAt(rm, t, V3(1.5, 2.35, 0.4), { n: 2, r: 0.14 }); flyAt(rm, t + 1, HEAD(P).add(V3(0, 0, 0.05)), { from: 3, n: 3, r: 0.26 });
  frame(ctx, { pos: CAMS.e6.pos, look: CAMS.e6.look, vfov: 58 }); return noCard ? {} : endCard(ctx, t, clean); }
function lapless(P) { const J = P.J; J.chest.updateWorldMatrix(true, true); for (const k of ['l', 'r']) { const s = J.arm[k].s, sh = V3().setFromMatrixPosition(J.arm[k].sh.matrixWorld), fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), side = V3(-fw.y, fw.x, 0).multiplyScalar(s); solveArm(J, k, sh.clone().addScaledVector(side, 0.14).addScaledVector(fw, 0.05).add(V3(0, 0, -0.5)), sh.clone().addScaledVector(side, 0.3).addScaledVector(fw, -0.2).add(V3(0, 0, -0.2)), side.clone().multiplyScalar(0.25).add(V3(0, 0, -1)).normalize(), side.clone().negate()); softHand(J.arm[k].hand, 0.4, 0.25); } }
/** The end card: badge, the question, two equal choice cards (A / B) in the safe area; clean = the badge and question only (room for a real poll sticker). */
function endCard(ctx, t, clean) { const a = clean ? 1 : seg(t, 1.6, 2.2), boxes = []; if (a <= 0) return { boxes };
  ctx.save(); ctx.globalAlpha = 0.55 * a; const gr = ctx.createLinearGradient(0, 1050, 0, 1920); gr.addColorStop(0, 'rgba(10,11,14,0)'); gr.addColorStop(0.35, 'rgba(10,11,14,0.85)'); gr.addColorStop(1, 'rgba(10,11,14,0.95)'); ctx.fillStyle = gr; ctx.fillRect(0, 1050, 1080, 870); ctx.restore();
  boxes.push(chip('30 วันก่อนงานเลี้ยงรุ่น · EP1/30 · เรื่องแต่ง', 540, 222, { size: 28, align: 'center', role: 'badge', alpha: a }));
  boxes.push(text('นาราควรเริ่มจากอะไรก่อน?', 540, 1240, { size: 62, role: 'question', alpha: a, color: '#ffffff' }));
  if (!clean) for (const [i, [L, label]] of [['A', 'ทำความสะอาดห้องก่อน'], ['B', 'อาบน้ำก่อน']].entries()) { const x = 100 + i * 450, y = 1300, w = 430, h = 190; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(24,26,31,0.92)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 28); ctx.fill(); ctx.strokeStyle = '#d1fe17'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#d1fe17'; ctx.beginPath(); ctx.arc(x + 62, y + 95, 40, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.font = '600 50px Kanit'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L, x + 62, y + 98); ctx.restore();
    const lines = label === 'ทำความสะอาดห้องก่อน' ? ['ทำความสะอาด', 'ห้องก่อน'] : ['อาบน้ำก่อน']; lines.forEach((ln, j) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#ffffff'; ctx.font = '600 44px Kanit'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; const yy = y + (lines.length === 1 ? 112 : 84 + j * 56); ctx.fillText(ln, x + 124, yy); ctx.restore(); boxes.push({ role: `choice-${L}`, text: ln, left: x + 124, right: x + 124 + 290, top: yy - 44, bottom: yy + 12 }); });
    boxes.push({ role: `card-${L}`, text: label, left: x, right: x + w, top: y, bottom: y + h }); }
  return { boxes }; }

export const SHOTS = {
  bCast: { f: (ctx) => castBoard(ctx) }, bNara: { f: (ctx) => naraBoard(ctx) }, bAm: { f: (ctx) => amBoard(ctx) }, bRoom: { f: (ctx) => roomBoard(ctx) }, bScreens: { f: (ctx) => screensBoard(ctx) },
  e1: { f: e1 }, e2: { f: e2 }, e3: { f: e3 }, e3s: { f: e3s }, e4: { f: e4 }, e5: { f: e5 }, e6: { f: e6 }, e6clean: { f: (ctx, t) => e6(ctx, t + 3, { clean: true }) },
};

export { naraSeat, demonSeat, lapHand, deskHand, holdPhone, HEAD, photoCanvas, lapless, endCard, e1, e2, e3, e3s, e4, e5, e6, st, room, seg, lerpV };
