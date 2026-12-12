// NARA REUNION EP1 (full, Thai voices): the beats the proof did not have. A school-memory yard, Am's internship card and Ball's breakup chat on the phone,
// the plates pulled aside to find the mirror, the bed, the mirror's view of her, the old school photo, คุณเงา close, the signature, the story wallet
// (a fictional app, labelled), and his reflection in the dark window looking at the paper. Every pose is a function of the shot's own time; mouths follow the
// voice envelopes through cast.face (globalThis.__talk).
import { show, frame, fitSun, renderView, V3, addSet } from '/pp/stage.js';
import { THREE, toon, GL } from '/pp/gl.js';
import { R, flyAt, sigPoint, setBag, BAG_AT } from '/pp/room.js';
import { face, opacity } from '/pp/cast.js';
import { standPose, solveArm, softHand, flatHand, aimHead, clamp } from '/pp/rig.js';
import { curlFinger, curlThumb } from '/pp/beam.js';
import { pathOf, walk } from '/pp/gait.js';
import { naraSeat, demonSeat, lapHand, holdPhone, HEAD, photoCanvas, e1, e2, e3, e3s, e4, e5, e6, st, room, seg, lerpV } from '/pp/shots.js';

// ---- the school yard for the memory (far from the room; only drawn for it)
addSet('school', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.set(-40, 0, 0); const b = (sx, sy, sz, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), toon(c)); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = true; g.add(m); return m; };
  b(14, 14, 0.05, 0, 3, -0.025, '#b9b3a3'); b(12, 0.3, 4.2, 0, 3.2, 2.1, '#efe4c8'); for (let i = 0; i < 6; i++) { b(1.2, 0.05, 0.9, -5 + i * 2, 3.04, 2.6, '#8fb3cf'); b(1.3, 0.06, 0.08, -5 + i * 2, 3.02, 2.12, '#d8cfb6'); } b(12, 0.32, 0.25, 0, 3.2, 4.2, '#c25b3e');
  for (const [x, y] of [[-2.2, 1.6], [2.6, 2.2]]) { b(0.18, 0.18, 1.6, x, y, 0.8, '#7a5a3e'); const c = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 14), toon('#6f9a5a')); c.position.set(x, y, 2.1); c.castShadow = true; g.add(c); }
  b(1.4, 0.4, 0.05, -1.1, 1.0, 0.45, '#8a6a4c'); for (const x of [-1.7, -0.5]) b(0.06, 0.35, 0.45, x, 1.0, 0.22, '#5e4430');
  // the Valentine gift (owner 2026-11-13): a red heart-shaped chocolate box with a gold ribbon and a small card that says รักนะ; posed by the gift shot in world space
  const choc = new THREE.Group(), hs = new THREE.Shape(); hs.moveTo(0, -0.07); hs.bezierCurveTo(-0.02, -0.05, -0.085, -0.01, -0.085, 0.03); hs.bezierCurveTo(-0.085, 0.07, -0.035, 0.085, 0, 0.05); hs.bezierCurveTo(0.035, 0.085, 0.085, 0.07, 0.085, 0.03); hs.bezierCurveTo(0.085, -0.01, 0.02, -0.05, 0, -0.07);
  const boxG = new THREE.ExtrudeGeometry(hs, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3, curveSegments: 24 }); boxG.translate(0, 0, -0.015); const heart = new THREE.Mesh(boxG, toon('#c4223a')); heart.castShadow = true; choc.add(heart);
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.044), toon('#e2b84a')); choc.add(rib); const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.044), toon('#e2b84a')); rib2.position.y = 0.012; choc.add(rib2);
  for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10).scale(0.018, 0.011, 0.007), toon('#e2b84a')); b.position.set(sx * 0.016, 0.03, 0.024); b.rotation.z = sx * 0.5; choc.add(b); }
  const cc = document.createElement('canvas'); cc.width = 320; cc.height = 200; { const x = cc.getContext('2d'); x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 320, 200); x.strokeStyle = '#e8a0aa'; x.lineWidth = 8; x.strokeRect(8, 8, 304, 184); x.fillStyle = '#c4223a'; x.font = '600 92px Kanit'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('รักนะ', 160, 104); }
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; const card = new THREE.Mesh(new THREE.PlaneGeometry(0.086, 0.054), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); card.position.set(0, -0.018, 0.0236); card.rotation.z = -0.06; choc.add(card);
  choc.visible = false; S.scene.add(choc);
  return { g, choc, show(where) { g.visible = where === 'school'; choc.visible = false; } }; });
const SX = -40;
/** Young Nara and Ball in the yard: he waves, she laughs and waves back (t: seconds into the moment). */
function schoolPose(t) { const s = show({ where: 'school', cast: ['naraYoung', 'ballYoung'], sky: '#bcd6ea', mood: 'board' }), N = s.people.naraYoung, B = s.people.ballYoung; fitSun(V3(SX, 0.3, 1.0), 2.5);
  standPose(N, { x: SX - 0.35, y: 0.2, yaw: -0.5 }); standPose(B, { x: SX + 0.4, y: 0.35, yaw: 0.55 }); const nh = HEAD(N), bh = HEAD(B);
  for (const [P, k, w] of [[B, 'r', 1], [N, 'l', seg(t, 0.8, 1.2)]]) { const J = P.J, A = J.arm[k], sh = V3().setFromMatrixPosition(A.sh.matrixWorld), s2 = A.s, fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), side = V3(-fw.y, fw.x, 0).multiplyScalar(s2), wv = Math.sin(t * 9) * 0.06 * w;
    const W = lerpV(sh.clone().addScaledVector(side, 0.12).add(V3(0, 0, -0.5)), sh.clone().addScaledVector(side, 0.22).addScaledVector(fw, 0.12).add(V3(0, 0, 0.32)).addScaledVector(side, wv), w); solveArm(J, k, W, sh.clone().addScaledVector(side, 0.4).add(V3(0, 0, -0.2)), lerpV(V3(0, 0, -1), V3(0, 0, 1), w).addScaledVector(side, 0.2).normalize(), fw.clone()); flatHand(A.hand); }
  for (const P of [N, B]) { const J = P.J, k = P === B ? 'l' : 'r', A = J.arm[k], sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(J, k, sh.clone().add(V3(0, 0, -0.52)), sh.clone().add(V3(0, 0.3, -0.2)), V3(0, 0, -1), V3(-A.s, 0, 0)); softHand(A.hand, 0.35, 0.25); }
  aimHead(N.J, bh, 0.8); aimHead(B.J, nh, 0.8); face(N, { look: bh, lid: 0.18, smile: 0.9, open: 0.2 }); face(B, { look: nh, lid: 0.15, smile: 0.8 }); return { N, B }; }
let SCHOOL = null, IDPIC = null;
/** The old school photo (for the frame on her desk): the two of them in the yard, rendered once. */
function schoolCanvas() { if (SCHOOL) return SCHOOL; schoolPose(1.6); renderView({ pos: [SX, -3.0, 1.4], look: [SX, 0.25, 1.3], vfov: 34 }); const c = document.createElement('canvas'); c.width = 400; c.height = 500; c.getContext('2d').drawImage(GL, 1080 * 0.06, 1920 * 0.2, 1080 * 0.88, 1080 * 1.1, 0, 0, 400, 500); return (SCHOOL = c); }
/** Am's internship-card portrait, rendered once in the café light. */
function idCanvas() { if (IDPIC) return IDPIC; const s = show({ where: 'photo', cast: ['am'], sky: '#e8e4dc', mood: 'board' }), A = s.people.am; standPose(A, { x: 40, y: 0.2, yaw: 0 }); const cam = V3(40, -1.2, 1.52); aimHead(A.J, cam, 0.6); face(A, { look: cam, lid: 0.12, smile: 0.5 }); fitSun(V3(40, 0.2, 1.3), 1.2);
  renderView({ pos: cam.toArray(), look: [40, 0.2, 1.5], vfov: 18 }); const c = document.createElement('canvas'); c.width = 420; c.height = 420; c.getContext('2d').drawImage(GL, 0, 420, 1080, 1080, 0, 0, 420, 420); return (IDPIC = c); }
/** A memory: warm, faded, vignetted (drawn over the frame already on the canvas). */
function memoryGrade(ctx, a = 1) { ctx.save(); ctx.globalAlpha = a; ctx.filter = 'sepia(0.55) saturate(0.8) brightness(1.06) contrast(0.92)'; ctx.drawImage(ctx.canvas, 0, 0); ctx.filter = 'none'; const g = ctx.createRadialGradient(540, 960, 500, 540, 960, 1150); g.addColorStop(0, 'rgba(40,24,10,0)'); g.addColorStop(1, 'rgba(40,24,10,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); ctx.restore(); }

// ---- the new beats
/** The inner hand of a person toward a point (the hand on that side), and the person's own left/forward in world space. */
function sideOf(P, p) { const left = V3(1, 0, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z); return { k: p.clone().sub(P.root.position).dot(left) > 0 ? 'l' : 'r', left, fw }; }
/** m1 (memory): they walk across the yard hand in hand, smiling at each other; the lens tracks with them. */
function m1Walk(ctx, t) { const s = show({ where: 'school', cast: ['naraYoung', 'ballYoung'], sky: '#bcd6ea', mood: 'board' }), N = s.people.naraYoung, B = s.people.ballYoung, v = 0.62, y0 = 2.6;
  const pN = pathOf([[SX - 0.21, y0, 0], [SX - 0.21, y0 - 6, 0]]), pB = pathOf([[SX + 0.21, y0, 0], [SX + 0.21, y0 - 6, 0]]), d = v * t + 0.3; walk(N, pN, d, { stride: 0.46 }); walk(B, pB, d, { stride: 0.46 });
  const cy = y0 - d; fitSun(V3(SX, cy, 1.0), 2.5); const nh = HEAD(N), bh = HEAD(B), a = sideOf(N, bh), b = sideOf(B, nh);
  const shN = V3().setFromMatrixPosition(N.J.arm[a.k].sh.matrixWorld), shB = V3().setFromMatrixPosition(B.J.arm[b.k].sh.matrixWorld), M = shN.clone().lerp(shB, 0.5).setZ(0.8 + 0.01 * Math.sin(t * 7)).add(V3(0, -0.06 - 0.04 * Math.sin(Math.PI * d / 0.46), 0)), toB = shB.clone().sub(shN).setZ(0).normalize();
  for (const [P, k, sg] of [[N, a.k, -1], [B, b.k, 1]]) { const G = M.clone().addScaledVector(toB, sg * 0.014).add(V3(0, 0, sg > 0 ? 0.012 : 0)), dir = V3(0, -0.3, -1).normalize(), sh = P === N ? shN : shB; solveArm(P.J, k, G.clone().addScaledVector(dir, -0.07), sh.clone().addScaledVector(toB, -sg * 0.3).add(V3(0, 0.2, -0.3)), dir, toB.clone().multiplyScalar(-sg)); softHand(P.J.arm[k].hand, 0.7, 0.5); }
  const look = seg(t, 0.4, 1.0) * (1 - seg(t, 2.0, 2.5)) + seg(t, 2.8, 3.2); aimHead(N.J, lerpV(nh.clone().add(V3(0, -1, 0)), bh, look), 0.8); aimHead(B.J, lerpV(bh.clone().add(V3(0, -1, 0)), nh, 0.4 + 0.5 * look), 0.8);
  face(N, { look: lerpV(nh.clone().add(V3(0, -1, 0)), bh, look), lid: 0.18, smile: 0.7 + 0.25 * look, open: 0.12 * look }); face(B, { look: nh, lid: 0.15, smile: 0.75 });
  frame(ctx, { pos: [SX + 0.35, cy - 2.4, 1.2], look: [SX, cy, 0.98], vfov: 40 }); memoryGrade(ctx); return { boxes: [globalThis.__chip('ม.6 · ความทรงจำ', 110, 230, { size: 26, role: 'memory', fill: 'rgba(40,24,10,0.6)' })] }; }
/** Hold a box with both hands at its sides (box frame X across, Z its face). */
function holdBox(P, C, X, Z, w = 0.092) { for (const k of ['l', 'r']) { const A = P.J.arm[k], sh = V3().setFromMatrixPosition(A.sh.matrixWorld), left = V3(1, 0, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), sg = (k === 'l' ? 1 : -1) * Math.sign(X.dot(left) || 1);
    const G = C.clone().addScaledVector(X, sg * w).addScaledVector(Z, -0.012), inward = X.clone().multiplyScalar(-sg), dir = inward.clone().multiplyScalar(0.55).add(V3(0, 0, 0.35)).addScaledVector(Z, -0.4).normalize();
    solveArm(P.J, k, G.clone().addScaledVector(dir, -0.07), sh.clone().addScaledVector(inward, -0.35).add(V3(0, 0, -0.35)), dir, inward); softHand(A.hand, 0.85, 0.45); } }
/** m1b (memory): Valentine's: under the tree Ball holds out the heart box with its card (รักนะ); she takes it with both hands and hugs it to her chest, shy and smiling. */
function m1Gift(ctx, t) { const s = show({ where: 'school', cast: ['naraYoung', 'ballYoung'], sky: '#bcd6ea', mood: 'board' }), N = s.people.naraYoung, B = s.people.ballYoung, choc = s.sets.school.choc; fitSun(V3(SX, 0.3, 1.0), 2.5);
  const yN = Math.atan2(1, 0.75), yB = Math.atan2(-1, 0.75); standPose(N, { x: SX - 0.27, y: 0.25, yaw: yN }); standPose(B, { x: SX + 0.3, y: 0.32, yaw: yB }); N.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
  const nh = HEAD(N), bh = HEAD(B), give = seg(t, 1.3, 2.3), hug = seg(t, 2.3, 3.0), mid = V3(SX + 0.02, 0.18, 1.0), atN = nh.clone().add(V3(0.12, -0.2, -0.36)), C = give < 1 ? mid.clone().add(V3(0, 0, 0.03 * Math.sin(t * 2))) : mid.clone().lerp(atN, hug);
  choc.visible = true; choc.position.copy(C); choc.up.set(0, 0, 1); choc.lookAt(C.clone().add(V3(-0.25 * hug, -1, 0.35 + 0.3 * hug))); choc.updateMatrixWorld(true); const X = V3(1, 0, 0).applyQuaternion(choc.quaternion), Z = V3(0, 0, 1).applyQuaternion(choc.quaternion);
  if (hug < 1) holdBox(B, C, X, Z); else for (const k of ['l', 'r']) { const A = B.J.arm[k], sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(B.J, k, sh.clone().add(V3(0, 0, -0.52)), sh.clone().add(V3(0, 0.3, -0.2)), V3(0, 0, -1), V3(-A.s, 0, 0)); softHand(A.hand, 0.35, 0.25); }
  if (give > 0) holdBox(N, C, X, Z); else for (const k of ['l', 'r']) { const A = N.J.arm[k], sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(N.J, k, sh.clone().add(V3(0, 0, -0.52)), sh.clone().add(V3(0, 0.3, -0.2)), V3(0, 0, -1), V3(-A.s, 0, 0)); softHand(A.hand, 0.35, 0.25); }
  const nLook = t < 0.9 ? bh : t < 2.6 ? C : lerpV(C, bh, seg(t, 2.6, 3.2)); aimHead(N.J, nLook, 0.75); aimHead(B.J, nh, 0.8); face(N, { look: nLook, lid: 0.08 + 0.15 * seg(t, 3.0, 3.6), smile: 0.6 + 0.4 * seg(t, 0.6, 1.2), open: 0.25 * seg(t, 0.5, 0.9) * (1 - seg(t, 1.4, 1.8)), brow: 0.3 * seg(t, 0.5, 0.9) });
  face(B, { look: nh, lid: 0.12, smile: 0.85 }); const k = seg(t, 1.8, 3.2), fwN = V3(Math.sin(yN), -Math.cos(yN), 0), close = nh.clone().addScaledVector(fwN, 1.05).add(V3(0.15, -0.25, -0.22));
  frame(ctx, { pos: lerpV(V3(SX + 0.05, -2.0, 1.3), close, k).toArray(), look: lerpV(V3(SX, 0.25, 1.05), nh.clone().add(V3(0.03, 0, -0.24)), k).toArray(), vfov: 38 - 6 * k }); memoryGrade(ctx); return {}; }
/** She pulls the plate stack aside with her RIGHT hand (the stack is on her right): she leans over, her fingers hook the near rim of the top plate, and the
 * stack moves only while her hand is on it; the small mirror behind it is uncovered. (Owner 2026-11-13: "why do the plates move by themselves".) */
function f06Plates(ctx, t) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J, reach = seg(t, 0.2, 0.9) * (1 - seg(t, 2.6, 3.2)); naraSeat(P, { lean: 0.32 + 0.2 * reach, twist: 0.25 * reach }); fitSun(V3(0.7, 0.6, 0.8), 1.4);
  rm.phone.visible = true; rm.phone.position.copy(R.phoneRest).add(V3(0, 0, 0.0045)); rm.phone.rotation.set(0, 0, Math.PI - 0.15); rm.phone.userData.tex.redraw('off');
  const pull = seg(t, 1.0, 2.2), off = V3(0.04 * pull, 0.2 * pull, 0); rm.plates.position.copy(off); const rim = V3(0.48, 0.445, R.desk.top + 0.05).add(off), wrist = rim.clone().add(V3(0.035, 0.055, 0.045)), fing = rim.clone().sub(wrist).normalize();
  const A = J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), rest = sh.clone().add(V3(-0.05, -0.2, -0.45)), W = lerpV(rest, wrist, reach); solveArm(J, 'r', W, sh.clone().add(V3(-0.35, 0.15, -0.3)), lerpV(V3(0, -0.3, -1).normalize(), fing, reach).normalize(), V3(0.1, 1, 0.2).normalize()); softHand(A.hand, 0.5 + 0.35 * reach, 0.4, 0.4); lapHand(P, 'l');
  const mir = V3(0.47, 0.16, R.desk.top + 0.15); aimHead(J, lerpV(R.dishes, mir, seg(t, 1.6, 2.4)), 0.8); face(P, { look: lerpV(R.dishes, mir, seg(t, 1.6, 2.4)), lid: 0.3, brow: 0.2 }); flyAt(rm, t, R.dishes.clone().add(V3(0, 0, 0.1)), { n: 2, scatter: seg(t, 0.6, 1.1) });
  frame(ctx, { pos: [0.08, 0.95, 1.3], look: [0.55, 0.4, 0.85], vfov: 46 }); const got = V3().setFromMatrixPosition(A.wr.matrixWorld); return { contact: reach > 0.99 ? +got.distanceTo(wrist).toFixed(4) : null }; }
/** The bed: a slow pan over the rumpled duvet, the stains, the clothes, flies. */
function f07Bed(ctx, t) { const s = show({ where: 'room', cast: [] }), rm = room(); fitSun(V3(3.0, 1.1, 0.5), 1.4); flyAt(rm, t, V3(2.95, 0.5, 0.6), { n: 3, r: 0.16 }); const k = seg(t, 0, 2.2);
  frame(ctx, { pos: lerpV(V3(2.05, 0.25, 2.25), V3(2.1, 0.6, 2.2), k).toArray(), look: lerpV(V3(3.0, 1.0, 0.4), V3(3.0, 1.45, 0.4), k).toArray(), vfov: 56 }); return {}; }
/** The mirror's view: her face, seen from the small mirror on the desk (flipped, a dusty glass and its frame). */
function f09Mirror(ctx, t) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.34 }); fitSun(V3(0.7, 0.8, 1.2), 1.0); rm.plates.position.set(0.04, 0.2, 0); lapHand(P, 'l'); lapHand(P, 'r'); rm.mirror.visible = false;
  const m = V3(0.47, 0.16, R.desk.top + 0.15); aimHead(J, m, 0.9); face(P, { look: m, lid: 0.3 + 0.1 * seg(t, 0.8, 1.6), brow: 0.35, browIn: 0.7 * seg(t, 0.5, 1.4), smile: -0.2 }); const h = HEAD(P);
  frame(ctx, { pos: m.toArray(), look: h.toArray(), vfov: 30 }); rm.mirror.visible = true; ctx.save(); ctx.translate(1080, 0); ctx.scale(-1, 1); ctx.drawImage(ctx.canvas, 0, 0); ctx.restore();
  ctx.save(); ctx.fillStyle = 'rgba(160,180,195,0.10)'; ctx.fillRect(0, 0, 1080, 1920); ctx.fillStyle = 'rgba(230,226,215,0.22)'; for (let i = 0; i < 260; i++) { const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 1080, y = (Math.sin(i * 37.3) * 0.5 + 0.5) * 1920, r = 1 + (i % 4); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } ctx.lineWidth = 46; ctx.strokeStyle = '#5c4a3a'; ctx.strokeRect(0, 0, 1080, 1920); ctx.restore(); return {}; }
/** The old school photo in its frame on the desk. */
function f10Photo(ctx, t) { const s = show({ where: 'room', cast: [] }), rm = room(); rm.photoTex.redraw('school', { pic: schoolCanvas() }); show({ where: 'room', cast: ['nara'] }); naraSeat(s.people.nara, { lean: 0.3 }); fitSun(V3(1.25, 0.3, 0.9), 0.8);
  const k = seg(t, 0, 1.8); frame(ctx, { pos: lerpV(V3(1.25, 0.62, 1.02), V3(1.25, 0.5, 0.96), k).toArray(), look: [1.25, 0.15, 0.85], vfov: 30 }); return {}; }
/** คุณเงา close, from her side of the desk; fade 0…1 dissolves him away at the end. */
function demonClose(ctx, t, o = {}) { const s = show({ where: 'room', cast: ['nara', 'demon'] }), rm = room(), P = s.people.nara, D = s.people.demon; fitSun(V3(1.5, 0.95, 1.1), 1.2); rm.lampLight.intensity = 2.0;
  if (o.contract) { rm.contract.visible = true; rm.contract.position.copy(R.contractRest); rm.contract.rotation.set(0, 0, Math.PI + 0.1); rm.contract.children[0].material[4].map.redraw(o.signed ? 'sig:1.00' : 'front'); }
  naraSeat(P, { lean: 0.05, twist: 0.7 }); lapHand(P, 'l'); lapHand(P, 'r'); demonSeat(D, { lean: 0.12 }); lapHand(D, 'l'); lapHand(D, 'r'); const nh = HEAD(P), dh = HEAD(D); aimHead(D.J, nh, 0.8); face(D, { look: nh, lid: 0.32, smile: o.smile ?? 0.5, brow: -0.1 });
  if (o.bag) setBag(rm, { a: 1, open: 1 }); aimHead(P.J, dh, 1); face(P, o.fear ? { look: dh, lid: -0.1, brow: 0.9, browIn: 0.6, open: 0.25 } : { look: dh, lid: 0.2, brow: 0.5 }); const fade = o.fadeAt != null ? 1 - seg(t, o.fadeAt, o.fadeAt + 0.9) : 1; opacity(D, fade);
  const [A, B] = o.reverse ? [dh, nh] : [nh, dh], dir = B.clone().sub(A).setZ(0).normalize(), side = V3(-dir.y, dir.x, 0); frame(ctx, { pos: A.clone().addScaledVector(dir, -0.3).addScaledVector(side, o.reverse ? 0.2 : -0.2).add(V3(0, 0, 0.06)).toArray(), look: B.clone().add(V3(0, 0, -0.05)).toArray(), vfov: 30 }); return {}; }
/** The phone on the desk, close: the posted photo of Ball and Am (her glance), or the story wallet lighting up. */
function phoneOnDesk(ctx, t, screen) { const s = show({ where: 'room', cast: [] }), rm = room(); fitSun(V3(0.8, 0.5, 0.8), 0.6); const ph = rm.phone; ph.visible = true; ph.position.copy(R.phoneRest).add(V3(0, 0, 0.0045)); ph.rotation.set(0, 0, Math.PI - 0.15);
  ph.userData.tex.redraw(screen === 'wallet' && t < 0.5 ? 'off' : screen, { photo: photoCanvas() }); rm.contract.visible = true; rm.contract.position.copy(R.contractRest); rm.contract.rotation.set(0, 0, Math.PI + 0.1); rm.contract.children[0].material[4].map.redraw(screen === 'wallet' ? 'sig:1.00' : 'front');
  flyAt(rm, t, R.dishes.clone().add(V3(0.1, 0.05, 0.08)), { n: 1 }); const k = seg(t, 0, 2.5); frame(ctx, { pos: lerpV(V3(0.86, 0.72, 1.12), V3(0.82, 0.64, 1.02), k).toArray(), look: R.phoneRest.toArray(), vfov: 34 }); return {}; }
/** She signs: the pen in her left hand, its tip running along the signature line; the ink follows the tip. */
function f12Sign(ctx, t) { const s = show({ where: 'room', cast: ['nara', 'demon'] }), rm = room(), P = s.people.nara, D = s.people.demon, J = P.J; fitSun(V3(1.3, 0.6, 0.8), 1.0); rm.lampLight.intensity = 2.0;
  const c = rm.contract; c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.updateMatrixWorld(true); const k = seg(t, 1.3, 3.0); c.children[0].material[4].map.redraw(`sig:${k.toFixed(2)}`);
  naraSeat(P, { lean: 0.36, twist: -0.25 }); lapHand(P, 'r'); demonSeat(D, { lean: 0.1 }); lapHand(D, 'l'); lapHand(D, 'r'); face(D, { look: c.position, lid: 0.35, smile: 0.6 });
  const pick = seg(t, 0.2, 1.1), tipOn = c.localToWorld(sigPoint(k)).add(V3(0, 0, 0.0006 + 0.012 * Math.max(0, Math.sin(k * 60)) * (k > 0 && k < 1 ? 0.25 : 0))), penRest = V3(1.12, 0.62, R.desk.top + 0.005), tip = lerpV(penRest, tipOn, pick).add(V3(0, 0, 0.03 * Math.sin(Math.PI * pick)));
  const axis = V3(0.25, 0.55, 0.8).normalize(), pen = rm.pen; pen.visible = true; pen.position.copy(tip).addScaledVector(axis, 0.073); pen.quaternion.setFromUnitVectors(V3(0, 1, 0), lerpV(V3(1, 0.2, 0.02).normalize(), axis, pick).normalize());
  const A = J.arm.l, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), grip = tip.clone().addScaledVector(axis, 0.035); solveArm(J, 'l', grip.clone().addScaledVector(axis, 0.07).add(V3(0.02, 0, 0)), sh.clone().add(V3(0.35, 0.1, -0.3)), axis.clone().negate(), V3(-1, 0.2, 0).normalize()); A.hand.fingers.forEach((f, i) => curlFinger(f, i ? 1.1 : 0.7, 0, A.s)); curlThumb(A.hand.thumb, 0.6, 0.8, A.s);
  aimHead(J, tipOn, 0.9); face(P, { look: tipOn, lid: 0.38, brow: 0.3, browIn: 0.8, smile: -0.1 }); frame(ctx, { pos: [1.78, 0.5, 1.18], look: [1.3, 0.52, 0.77], vfov: 36 }); return {}; }
/** The hook: the dark window holds a faint reflection of คุณเงา looking down at the signed paper; a fly lands on it. */
function f15Window(ctx, t) { const s = show({ where: 'room', cast: ['demon'] }), rm = room(), D = s.people.demon; fitSun(V3(1.2, 0.4, 1.2), 1.4); rm.lampLight.intensity = 1.6;
  const c = rm.contract; c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('sig:1.00'); setBag(rm, { a: 1, open: 1 });
  standPose(D, { x: 1.2, y: -0.75, yaw: Math.PI }); const look = V3(1.25, -0.4, 0.75); aimHead(D.J, look, 0.6 * seg(t, 0.6, 1.4)); face(D, { look: lerpV(V3(1.2, 2, 1.6), look, seg(t, 0.6, 1.4)), lid: 0.3, smile: 0.35 }); opacity(D, 0.28);
  const land = seg(t, 0.8, 1.6), fly = rm.flies[0]; flyAt(rm, t, c.position.clone().add(V3(0, 0, 0.06)), { n: 1, r: 0.08 * (1 - land) }); fly.position.lerp(c.position.clone().add(V3(0.03, -0.04, 0.004)), land); if (land >= 1) fly.userData[-1].rotation.y = fly.userData[1].rotation.y = 0;
  frame(ctx, { pos: [1.15, 0.95, 1.18], look: [1.05, -0.06, 1.25], vfov: 52 }); return {}; }

/** f13a: he lifts a palm; a shadow pools on the desk in front of her; the briefcase forms out of it and its lid opens on the money. She pulls back. */
function bagForms(ctx, t) { const s = show({ where: 'room', cast: ['nara', 'demon'] }), rm = room(), P = s.people.nara, D = s.people.demon; fitSun(V3(1.3, 0.8, 1.0), 1.6); rm.lampLight.intensity = 2.0 + 0.6 * Math.sin(t * 23) * seg(t, 0.4, 1.0) * (1 - seg(t, 1.4, 1.8));
  const c = rm.contract; c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('sig:1.00');
  const pool = seg(t, 0.2, 0.8) * (1 - seg(t, 1.5, 2.0)), a = seg(t, 0.7, 1.6), open = seg(t, 1.9, 2.7); setBag(rm, { a, open, pool });
  demonSeat(D, { lean: 0.08 }); lapHand(D, 'r'); { const A = D.J.arm.l, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), up = seg(t, 0.0, 0.5) * (1 - seg(t, 2.6, 3.2)); solveArm(D.J, 'l', lerpV(sh.clone().add(V3(-0.1, -0.2, -0.42)), sh.clone().add(V3(-0.32, -0.12, -0.08)), up), sh.clone().add(V3(0.1, -0.35, -0.3)), V3(-1, -0.2, 0.2).normalize(), V3(0, 0, 1)); flatHand(A.hand); if (up < 0.05) lapHand(D, 'l'); }
  const recoil = seg(t, 0.9, 1.5); naraSeat(P, { lean: 0.12 - 0.22 * recoil, twist: 0.2 }); lapHand(P, 'l'); lapHand(P, 'r'); const nh = HEAD(P), dh = HEAD(D), look = lerpV(dh, BAG_AT, seg(t, 0.6, 1.2)); aimHead(P.J, look, 1); face(P, { look, lid: -0.05, brow: 0.8, open: 0.3 * recoil });
  aimHead(D.J, nh, 0.8); face(D, { look: nh, lid: 0.3, smile: 0.6 }); frame(ctx, { pos: [2.55, 2.45, 1.6], look: [1.25, 0.65, 0.85], vfov: 42 }); return {}; }
/** f13d: the open bag, close, from her side; his chair is empty now. */
function bagInsert(ctx, t) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara; fitSun(V3(1.0, 0.5, 0.9), 0.8); setBag(rm, { a: 1, open: 1 }); naraSeat(P, { lean: 0.3 }); lapHand(P, 'l'); lapHand(P, 'r');
  const c = rm.contract; c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('sig:1.00'); flyAt(rm, t, BAG_AT.clone().add(V3(0, 0, 0.18)), { n: 1, r: 0.1 });
  const k = seg(t, 0, 1.4); frame(ctx, { pos: lerpV(V3(1.3, 0.9, 1.25), V3(1.24, 0.82, 1.18), k).toArray(), look: BAG_AT.clone().add(V3(0, 0, 0.05)).toArray(), vfov: 38 }); return {}; }

/** The phone in her hand, seen square-on from just beside her eyes (the camera rolls with the phone so the chat reads upright). h1, the cold open: Ball's
 * message arrives (the screen draws itself from the shot's time). m3, later: the SAME chat, the same view, now with her reply under it, read and unanswered. */
function phoneClose(ctx, t, key) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara; naraSeat(P, { lean: 0.18 }); fitSun(V3(0.9, 0.9, 1.0), 1.3); const at0 = V3(0.95, 0.74, 0.98); aimHead(P.J, at0, 0.85); const at = HEAD(P).add(V3(0.04, -0.25, -0.2));
  const ph = rm.phone; ph.visible = true; const { X, Y, Z, err, front } = holdPhone(P, ph, at, { tilt: -0.05, back: true }); ph.userData.tex.redraw(key); face(P, { look: at, lid: 0.3 }); flyAt(rm, t, R.dishes.clone().add(V3(0, 0, 0.08)), { n: 1 });
  const k = seg(t, 0, 2.6), C = at.clone().addScaledVector(Y, 0.004), pos = C.clone().addScaledVector(Z, 0.2 - 0.02 * k).addScaledVector(X, -0.015).addScaledVector(Y, 0.03);
  frame(ctx, { pos: pos.toArray(), look: C.toArray(), up: Y.toArray(), vfov: 46 }); return { contact: +err.toFixed(4), front: +front.toFixed(4) }; }
const h1Phone = (ctx, t) => phoneClose(ctx, t, `hook:${t.toFixed(2)}`), m3Chat = (ctx, t) => phoneClose(ctx, t + 1.5, t < 0.9 ? 'hook:9.00' : 'hook:9.00:reply');
/** h2: her face as the message lands: eyes open, the brows pull together, the mouth parts; the lens creeps in. */
function h2Face(ctx, t) { const s = show({ where: 'room', cast: ['nara'] }), rm = room(), P = s.people.nara, J = P.J; naraSeat(P, { lean: 0.12 }); fitSun(V3(1.4, 1.8, 0.9), 2.6);
  const ph = rm.phone; ph.visible = true; const at = HEAD(P).add(V3(0.04, -0.25, -0.26)); holdPhone(P, ph, at, { tilt: -0.1, back: true }); ph.userData.tex.redraw('hook:9.00'); const h = HEAD(P), hit = seg(t, 0.05, 0.45);
  aimHead(J, at, 0.55); face(P, { look: at, lid: 0.22 - 0.32 * hit + 0.3 * seg(t, 0.9, 1.4), brow: 0.65 * hit, browIn: 0.95 * hit, open: 0.16 * hit, smile: 0.2 - 0.45 * hit }); flyAt(rm, t, h.clone().add(V3(0, 0, 0.12)), { from: 3, n: 1, r: 0.22 });
  const k = seg(t, 0, 1.4); frame(ctx, { pos: lerpV(V3(0.95, 0.24, 1.02), V3(0.95, 0.3, 1.04), k).toArray(), look: h.clone().add(V3(0, 0, -0.04)).toArray(), vfov: 52 - 6 * k }); return {}; }

const RAW = {
  h1: { f: h1Phone }, h2: { f: h2Face },
  f01: { f: (c, t) => e1(c, t) }, f02: { f: (c, t) => e3(c, t, { sadAt: -1, pull: 3.4 }) }, f03: { f: (c, t) => e2(c, t, { swipe: 5.0 }) }, f03b: { f: (c, t) => e3(c, t, { sadAt: 0.4, pull: 99 }) },
  m1: { f: m1Walk }, m1b: { f: m1Gift }, m2: { f: (c, t) => e2(c, t, { screens: ['idcard', 'idcard'], pic: () => idCanvas(), smile: 0, brow: 0.2, browIn: 0.4 }) }, m3: { f: m3Chat },
  f05: { f: (c, t) => e3(c, t, { sadAt: -1, pull: 99 }) }, f06: { f: f06Plates }, f07: { f: f07Bed }, f08: { f: (c, t) => e3s(c, t) }, f09: { f: f09Mirror }, f10: { f: f10Photo }, f10b: { f: (c, t) => e3(c, t, { sadAt: -1, pull: 99 }) },
  f11: { f: (c, t) => e4(c, t, { push: 9.5 }) }, f12a: { f: (c, t) => e5(c, t) }, f12b: { f: (c, t) => e4(c, t + 4, { push: 1, contract: true }) }, f12c: { f: (c, t) => demonClose(c, t, { contract: true }) }, f12d: { f: (c, t) => phoneOnDesk(c, t, 'photo') },
  f12e: { f: f12Sign }, f13a: { f: bagForms }, f13b: { f: (c, t) => demonClose(c, t, { contract: true, signed: true, bag: true, smile: 0.7 }) }, f13c: { f: (c, t) => demonClose(c, t, { contract: true, signed: true, bag: true, smile: 0.8, reverse: true, fear: true, fadeAt: 2.0 }) }, f13d: { f: bagInsert },
  f14: { f: (c, t) => e6(c, t, { noCard: true }) }, f15: { f: f15Window }, f16: { f: (c, t) => e6(c, t + 2.2) },
};
// every EP1 shot first fixes the desk photo to the rendered school picture (made once), so no frame depends on which shot came before
// the cached pictures (desk school photo, Ball's post, Am's ID portrait) each render their own set: make them all BEFORE any shot draws, or the first frame that
// needs one would be drawn with the wrong set showing
let ready = false; export const ensureSchool = () => { if (ready) return; const pic = schoolCanvas(); photoCanvas(); idCanvas(); room().photoTex.redraw('school', { pic }); ready = true; };
export const SHOTS_EP1 = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k, { f: (c, t) => { ensureSchool(); return v.f(c, t); } }]));
