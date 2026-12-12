// NARA REUNION EP2, part E · e217 (19:25): on the clean bed she scrolls a FICTIONAL feed. Two original posts, pictures rendered once in small sets far from the
// room (like photoCanvas in shots.js), 4:5 and framed close so the faces read at phone size: an adult woman (ฝน, 27, her own face; e-feedcast.js) doing a
// light dumbbell curl in a plain gym while the series trainer Jet spots her elbow, and a separate adult consultation (มุก, 29, her own face) listening to a
// generic clinician (about 32, her own face, white coat) who explains from a clipboard: no real clinic, doctor or brand, no procedure, no results, no needles
// or pens. Captions are short and neutral. OWNER 2026-11-14 (screenshot: the phone half hidden behind her head, the post cut off): the camera now looks over
// the phone from just in front of her eyes, rolled to it (EP1 phoneClose), so the WHOLE screen is upright, unblocked and large; her thumb scrolls it.
import { addSet, show, renderView, frame, fitSun } from '/pp/stage.js';
import { THREE, toon, GL } from '/pp/gl.js';
import { rbox, curlFinger } from '/pp/beam.js';
import { standPose, sitPose, solveArm, aimHead, softHand, fistHand, clamp } from '/pp/rig.js';
import { face } from '/pp/cast.js';
import { lapHand } from '/pp/shots.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, HEAD, axes, gripBack, thumbOn, palmAt } from '/pp/e-common.js';
import { bedSit, leftOnBed, readAt } from '/pp/e-bed.js';

// the three women's own faces, hair, makeup and outfits (SPECS pushed into CAST at module load, before the first frame builds the stage)
import '/pp/e-feedcast.js';

// ---- the two little sets (far from the room, never seen except in these pictures)
const GYM = V3(60, 0, 0), CLINIC = V3(80, 0, 0);
addSet('eGym', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.copy(GYM); const b = (sx, sy, sz, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), toon(c)); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
  b(7, 7, 0.04, 0, 0, -0.02, '#3d4046'); for (let i = 0; i < 7; i++) b(7, 0.012, 0.002, 0, -3 + i, 0.001, '#33363b'); // rubber floor tiles
  b(7, 0.1, 3.2, 0, 1.6, 1.6, '#e3e6e6'); b(3.2, 0.02, 1.9, -0.3, 1.54, 1.15, '#b9c9d2'); b(3.3, 0.03, 0.04, -0.3, 1.53, 2.12, '#8f9aa0'); // the wall, a mirror panel and its frame
  b(7, 0.02, 0.16, 0, 1.54, 2.55, '#d1fe17'); // a lime stripe along the top of the wall (the gym's own colour, no logo)
  // a dumbbell rack on the right, two mats rolled on the left
  b(1.1, 0.35, 0.05, 1.55, 1.25, 0.45, '#2b2e33'); b(1.1, 0.35, 0.05, 1.55, 1.25, 0.75, '#2b2e33'); for (const z of [0.47, 0.77]) for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 14).rotateZ(Math.PI / 2), toon(['#c9452f', '#3f6fb5', '#e0b23a', '#4a9a62', '#7b5ab8'][i])); w.position.set(1.12 + i * 0.21, 1.22, z + 0.08); g.add(w); }
  for (let i = 0; i < 4; i++) b(0.06, 0.06, 0.75, 1.02 + (i % 2) * 1.06, 1.1 + Math.floor(i / 2) * 0.28, 0.375, '#1e2024');
  for (const [x, c] of [[-1.55, '#5aa36b'], [-1.3, '#4f8fc0']]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 18).rotateZ(Math.PI / 2), toon(c)); m.position.set(x, 1.3, 0.1); m.rotation.z = Math.PI / 2; g.add(m); }
  const mat = b(0.7, 1.6, 0.012, 0, 0.15, 0.006, '#4a7f9a'); mat.castShadow = false;
  // a small pink dumbbell (handle along its local x): posed in Fon's fist, so it is a child of the set but placed in world terms
  BELL = new THREE.Group(); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.13, 16).rotateZ(Math.PI / 2), toon('#9a9ca2')); BELL.add(hd);
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 6).rotateZ(Math.PI / 2), toon('#e86f95')); w.position.x = sx * 0.09; BELL.add(w); } g.add(BELL);
  const lt = new THREE.PointLight('#fff4e6', 3.2, 7, 1.3); lt.position.set(0.4, -1.6, 2.6); g.add(lt);
  return { g, show(where) { g.visible = where === 'eGym'; } }; });
let BOARD = null, BELL = null; // the clinician's clipboard (posed on her lap in the picture), Fon's small dumbbell (posed in her fist)
// the two sitters, angled towards each other AND the camera so both faces read three-quarter (set-local metres; yaw as the sitter's)
const MUK = { x: -0.36, y: 0.3, yaw: 0.62 }, DOC = { x: 0.36, y: 0.3, yaw: -0.62 };
addSet('eClinic', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.copy(CLINIC); const b = (sx, sy, sz, x, y, z, c, s = toon) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), s(c)); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
  b(7, 7, 0.04, 0, 0, -0.02, '#d8d2c6'); b(7, 0.1, 3.2, 0, 1.5, 1.6, '#e9eeec'); b(0.1, 7, 3.2, 1.6, 0, 1.6, '#dde4e2'); // floor, back and side walls in calm off-whites
  b(7, 0.02, 0.9, 0, 1.44, 0.45, '#cfdad6'); // a wainscot band
  // a framed blank certificate and a window with daylight; a plant; a low cabinet with folders (no names, no logo)
  b(0.42, 0.03, 0.32, 0.25, 1.43, 1.55, '#7a6a55'); b(0.36, 0.035, 0.26, 0.25, 1.425, 1.55, '#f5f1e6');
  b(1.0, 0.03, 0.8, -0.85, 1.44, 1.5, '#ffffff', (c) => new THREE.MeshBasicMaterial({ color: '#cfe6f2' })); b(1.06, 0.04, 0.05, -0.85, 1.42, 1.1, '#bfc6c4'); b(1.06, 0.04, 0.05, -0.85, 1.42, 1.9, '#bfc6c4');
  b(1.0, 0.4, 0.62, 1.05, 1.2, 0.31, '#b89a74'); for (let i = 0; i < 6; i++) b(0.05, 0.24, 0.28, 0.7 + i * 0.07, 1.2, 0.76, ['#5e8fb8', '#e2e2dc', '#8fb87a', '#5e8fb8', '#e2e2dc', '#d9b26a'][i]);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.32, 18).rotateX(Math.PI / 2), toon('#e8e2d6')); pot.position.set(-1.45, 1.1, 0.16); g.add(pot); for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.06, 0.03, 0.24), toon('#5e8b4f')); l.position.set(-1.45 + Math.sin(i * 2.4) * 0.1, 1.1 + Math.cos(i * 2.4) * 0.07, 0.52 + (i % 3) * 0.09); l.rotation.y = Math.sin(i * 2.4) * 0.6; g.add(l); }
  // two plain chairs, angled towards each other
  const chair = (x, y, yaw) => { const c = new THREE.Group(); c.position.set(x, y, 0); c.rotation.z = yaw; g.add(c); const seat = new THREE.Mesh(rbox(0.46, 0.44, 0.05, 0.3, 3), toon('#6f7d8a')); seat.position.z = 0.435; c.add(seat); const back = new THREE.Mesh(rbox(0.44, 0.05, 0.42, 0.3, 3), toon('#6f7d8a')); back.position.set(0, 0.2, 0.68); c.add(back);
    for (const [dx, dy] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8).rotateX(Math.PI / 2), toon('#3a3e44')); l.position.set(dx, dy, 0.21); c.add(l); } };
  chair(MUK.x, MUK.y, MUK.yaw); chair(DOC.x, DOC.y, DOC.yaw); // yaw as the sitter's: the back (+y local) behind her
  // the clipboard: a board with a clip and a printed sheet of plain lines (no words)
  BOARD = new THREE.Group(); const brd = new THREE.Mesh(rbox(0.23, 0.31, 0.008, 0.2, 2), toon('#9a7350')); BOARD.add(brd); const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27), toon('#f8f6f0')); sh.position.set(0, -0.01, 0.0045); BOARD.add(sh);
  for (let i = 0; i < 8; i++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.15 - (i % 3) * 0.025, 0.006), new THREE.MeshBasicMaterial({ color: '#9aa3ad' })); ln.position.set(-0.01, 0.08 - i * 0.028, 0.0048); BOARD.add(ln); }
  const clip = new THREE.Mesh(rbox(0.08, 0.03, 0.014, 0.3, 2), toon('#b8bcc2')); clip.position.set(0, 0.145, 0.008); BOARD.add(clip); g.add(BOARD);
  const lt = new THREE.PointLight('#fff8ee', 3.0, 7, 1.3); lt.position.set(-0.6, -1.4, 2.4); g.add(lt);
  return { g, show(where) { g.visible = where === 'eClinic'; } }; });

/** Render a set once into a 4:5 canvas (the centre of the 9:16 frame; the same pixels every time, so a frame still depends only on its index). */
const PIC_W = 540, PIC_H = 675;
function snap(cam) { renderView(cam); const c = document.createElement('canvas'); c.width = PIC_W; c.height = PIC_H; c.getContext('2d').drawImage(GL, 0, (1920 - 1350) / 2, 1080, 1350, 0, 0, PIC_W, PIC_H); return c; }
const PIX = {}; // contact checks measured while the pictures were posed (reported in e217's marks)
let PICS = null;
/** Both post pictures, made on first use. */
export function feedPics() { if (PICS) return PICS;
  // the gym: Fon stands three-quarter to the camera, a light dumbbell at the top of a curl in her LEFT hand (the elbow at her side), her right arm loose; Jet
  // just behind her left shoulder, his open hand under her elbow (spotting, a hand's breadth clear), both smiling. Framed thighs-up so both faces are large
  { const s = show({ where: 'eGym', cast: ['feedFon', 'jet'], sky: '#3d4046', mood: 'board' }), F = s.people.feedFon, Jt = s.people.jet, o = GYM, cam = V3(60.12, -2.75, 1.32), yaw = 0.32;
    standPose(F, { x: o.x - 0.16, y: o.y + 0.2, yaw, lean: 0.02, side: -0.03, twist: 0.06 }); F.root.updateMatrixWorld(true); const fw = V3(Math.sin(yaw), -Math.cos(yaw), 0), lf = V3(Math.cos(yaw), Math.sin(yaw), 0);
    { const A = F.J.arm.l, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), W = sh.clone().addScaledVector(fw, 0.21).addScaledVector(lf, 0.03).add(V3(0, 0, -0.12));
      solveArm(F.J, 'l', W, sh.clone().addScaledVector(fw, -0.25).addScaledVector(lf, 0.12).add(V3(0, 0, -0.35)), fw.clone().multiplyScalar(0.35).add(V3(0, 0, 1)).normalize(), fw.clone().negate().add(V3(0, 0, 0.25)).normalize()); fistHand(A.hand);
      // the handle runs along the knuckle line (the hand's local y) inside the curled fingers, in front of the palm (local −s·x), at the finger roots' depth
      A.wr.updateWorldMatrix(true, true); const q = new THREE.Quaternion(); A.wr.getWorldQuaternion(q); BELL.position.copy(A.wr.localToWorld(V3(-A.s * 0.024, 0, -0.08))).sub(GYM); BELL.quaternion.copy(q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.PI / 2))); BELL.updateMatrixWorld(true);
      // contact: the nearest point of each finger's middle segment to the handle's axis, minus the handle radius (≈ 0 when the fingers wrap it)
      const ax = V3(1, 0, 0).applyQuaternion(BELL.quaternion), c0 = BELL.position.clone().add(GYM); PIX.fingersToHandle = A.hand.fingers.map((f) => { const p = V3().setFromMatrixPosition(f.segs[1].matrixWorld), r = p.clone().sub(c0); r.addScaledVector(ax, -r.dot(ax)); return +(r.length() - 0.0145 - f.r).toFixed(4); }); }
    { const A = F.J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(F.J, 'r', sh.clone().addScaledVector(lf, -0.13).addScaledVector(fw, 0.06).add(V3(0, 0, -0.5)), sh.clone().addScaledVector(lf, -0.3).addScaledVector(fw, -0.3).add(V3(0, 0, -0.25)), lf.clone().multiplyScalar(0.1).addScaledVector(fw, 0.12).add(V3(0, 0, -1)).normalize(), lf.clone().addScaledVector(fw, -0.3).normalize()); softHand(A.hand, 0.42, 0.28); }
    aimHead(F.J, cam, 0.55); face(F, { look: cam, lid: 0.08, smile: 0.9, open: 0.08, brow: 0.16 });
    standPose(Jt, { x: o.x + 0.42, y: o.y + 0.62, yaw: -0.42 }); Jt.root.updateMatrixWorld(true); const elbow = V3().setFromMatrixPosition(F.J.arm.l.el.matrixWorld);
    { const A = Jt.J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), W = elbow.clone().add(V3(0.02, 0.03, -0.1)); solveArm(Jt.J, 'r', W, sh.clone().add(V3(0.25, 0.25, -0.35)), elbow.clone().sub(sh).setZ(0).normalize().add(V3(0, 0, 0.1)).normalize(), V3(0, 0, 1)); softHand(A.hand, 0.2, 0.2, 0.6);
      A.wr.updateWorldMatrix(true, true); PIX.spotGap = +(palmAt(Jt, 'r').distanceTo(elbow)).toFixed(3); }
    { const A = Jt.J.arm.l, sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(Jt.J, 'l', sh.clone().add(V3(0.12, 0.04, -0.5)), sh.clone().add(V3(0.35, 0.2, -0.2)), V3(0, 0, -1), V3(-1, 0, 0)); softHand(A.hand, 0.4, 0.25); }
    // he looks at her face, not down at the elbow (a pitched-down head read as a frown from this low lens)
    aimHead(Jt.J, HEAD(F).lerp(cam, 0.45), 0.8); face(Jt, { look: HEAD(F), lid: 0.12, smile: 0.9, brow: 0.22 });
    fitSun(V3(60.1, 0.3, 1.0), 1.8); var gym = snap({ pos: cam.toArray(), look: [60.14, 0.4, 1.2], vfov: 38 }); }
  // the consultation: Muk on the left, listening with a soft smile, hands in her lap; the clinician on the right, the clipboard on her lap under her left hand,
  // her right hand open, explaining; each turned to the other and three-quarter to the camera
  { const s = show({ where: 'eClinic', cast: ['feedMuk', 'feedDoc'], sky: '#e9eeec', mood: 'board' }), M = s.people.feedMuk, D = s.people.feedDoc, cam = V3(80.0, -2.45, 1.12), o = CLINIC;
    sitPose(M, { x: o.x + MUK.x, y: o.y + MUK.y, seat: 0.46, yaw: MUK.yaw, lean: 0.08 }); M.root.updateMatrixWorld(true); lapHand(M, 'l'); lapHand(M, 'r', { at: 0.5 });
    sitPose(D, { x: o.x + DOC.x, y: o.y + DOC.y, seat: 0.46, yaw: DOC.yaw, lean: 0.06 }); D.root.updateMatrixWorld(true);
    const kl = V3().setFromMatrixPosition(D.J.leg.l.kn.matrixWorld), kr = V3().setFromMatrixPosition(D.J.leg.r.kn.matrixWorld), hl = V3().setFromMatrixPosition(D.J.leg.l.hip.matrixWorld), hr = V3().setFromMatrixPosition(D.J.leg.r.hip.matrixWorld);
    const mid = hl.clone().add(hr).multiplyScalar(0.5).lerp(kl.clone().add(kr).multiplyScalar(0.5), 0.62).add(V3(0, 0, 0.085)), along = kl.clone().add(kr).sub(hl).sub(hr).setZ(0).normalize();
    BOARD.position.copy(mid).sub(CLINIC); BOARD.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 1).cross(along).normalize(), along.clone().applyAxisAngle(V3(0, 0, 1).cross(along).normalize(), 0.35), V3(0, 0, 1).applyAxisAngle(V3(0, 0, 1).cross(along).normalize(), 0.35))); BOARD.updateMatrixWorld(true);
    { const A = D.J.arm.l, edge = BOARD.localToWorld(V3(0.115, -0.02, 0.01)), sh = V3().setFromMatrixPosition(A.sh.matrixWorld); solveArm(D.J, 'l', edge.clone().add(V3(0, 0, 0.03)), sh.clone().add(V3(0.3, 0.2, -0.3)), along.clone(), V3(0, 0, -1)); softHand(A.hand, 0.35, 0.2); }
    { const A = D.J.arm.r, sh = V3().setFromMatrixPosition(A.sh.matrixWorld), fw = V3(Math.sin(D.root.rotation.z), -Math.cos(D.root.rotation.z), 0), W = sh.clone().addScaledVector(fw, 0.24).add(V3(0, 0, -0.16)); solveArm(D.J, 'r', W, sh.clone().add(V3(-0.3, 0.2, -0.35)), fw.clone().add(V3(0, 0, 0.3)).normalize(), V3(0.3, 0, 1).normalize()); softHand(A.hand, 0.2, 0.2, 0.5); }
    aimHead(M.J, HEAD(D).lerp(cam, 0.4), 0.8); aimHead(D.J, HEAD(M).lerp(cam, 0.35), 0.8); face(M, { look: HEAD(D).lerp(cam, 0.7), lid: 0.1, smile: 0.6, brow: 0.18 }); face(D, { look: HEAD(M).lerp(cam, 0.45), lid: 0.12, smile: 0.55, open: 0.1, brow: 0.1 });
    fitSun(V3(80, 0.3, 0.9), 1.8); var clinic = snap({ pos: cam.toArray(), look: [80.0, 0.3, 0.98], vfov: 36 }); }
  return (PICS = { gym, clinic }); }

// ---- the feed screen: a fictional app ("ฟีด"), two posts, scrolled by `scroll` units (540×1110 units, white app area)
const POST = 990, HEAD_H = 104; // a post's height (header 104 + 4:5 picture 675 + icons and two caption lines) and the app's top bar
const POSTS = [
  { pic: 'gym', name: 'ฝนเริ่มฟิต', sub: 'กับเทรนเนอร์เจต · ยิมใกล้บ้าน', av: '#d9466f', cap: ['เริ่มจากท่าง่าย ๆ', 'กับเทรนเนอร์'] },
  { pic: 'clinic', name: 'บันทึกของมุก', sub: 'ห้องปรึกษา · โรงพยาบาลในเรื่อง', av: '#8fa486', cap: ['ปรึกษาแพทย์ก่อน', 'ค่อยตัดสินใจ'] }];
function drawFeed(x, w, h, key) { const scroll = +(key.split(':')[1] ?? 0), P = feedPics(); x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
  POSTS.forEach((p, i) => { const y0 = HEAD_H + i * POST - scroll; if (y0 > h || y0 + POST < 0) return;
    x.fillStyle = p.av; x.beginPath(); x.arc(52, y0 + 52, 32, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.font = '600 34px Kanit'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(p.name.slice(0, 1), 52, y0 + 64);
    x.textAlign = 'left'; x.fillStyle = '#16181f'; x.font = '600 34px Kanit'; x.fillText(p.name, 98, y0 + 46); x.fillStyle = '#6a6f7a'; x.font = '500 25px Anuphan'; x.fillText(p.sub, 98, y0 + 82);
    const pic = P[p.pic], py = y0 + 104; x.drawImage(pic, 0, py, w, w * PIC_H / PIC_W); // the picture, full width, 4:5
    // a plain outline heart and a speech bubble (no counts: likes are not proof of anything)
    const iy = py + w * PIC_H / PIC_W + 46; x.strokeStyle = '#16181f'; x.lineWidth = 3.4; x.beginPath(); const hx = 44, hy = iy - 16; x.moveTo(hx, hy + 10); x.bezierCurveTo(hx, hy - 8, hx - 22, hy - 8, hx - 22, hy + 6); x.bezierCurveTo(hx - 22, hy + 20, hx, hy + 28, hx, hy + 36); x.bezierCurveTo(hx, hy + 28, hx + 22, hy + 20, hx + 22, hy + 6); x.bezierCurveTo(hx + 22, hy - 8, hx, hy - 8, hx, hy + 10); x.stroke();
    x.beginPath(); x.ellipse(104, iy, 21, 17, 0, 0, 7); x.stroke();
    x.fillStyle = '#16181f'; x.font = '600 42px Kanit'; p.cap.forEach((ln, j) => x.fillText(ln, 28, iy + 66 + j * 52)); });
  // the app's top bar stays put
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, HEAD_H - 8); x.fillStyle = '#e6e6e2'; x.fillRect(0, HEAD_H - 9, w, 2); x.fillStyle = '#16181f'; x.font = '600 46px Kanit'; x.textAlign = 'left'; x.fillText('ฟีด', 28, 66);
  x.fillStyle = '#9aa0aa'; x.font = '500 24px Anuphan'; x.textAlign = 'right'; x.fillText('สำหรับคุณ', w - 28, 62); x.textAlign = 'left'; x.restore(); }
(globalThis.__screens ??= {}).feed = drawFeed;

// ---- e217: the thumb scrolls; content follows the thumb while it is on the glass, then glides on (a flick) and settles on the second post
const SCROLL_MAX = POST; // the second post's header just under the top bar
const SWIPE = { land: 2.35, go: 2.45, off: 2.85, settle: 3.5 }, Y0 = -0.058, Y1 = -0.012, GLASS_H = 0.1438, UNITS = 1110 / 0.95; // screen metres → feed units
/** The thumb's target height on the glass (phone local y) and its lift at t; and the feed's scroll from the same path. */
export function swipeAt(t) { const drag = seg(t, SWIPE.go, SWIPE.off), ly = mix(Y0, Y1, drag), down = seg(t, SWIPE.land - 0.2, SWIPE.land), up = seg(t, SWIPE.off, SWIPE.off + 0.15), lift = 0.012 * (1 - down) + 0.014 * up;
  const dragUnits = (ly - Y0) / GLASS_H * UNITS, flick = seg(t, SWIPE.off, SWIPE.settle), scroll = t < SWIPE.off ? dragUnits : mix((Y1 - Y0) / GLASS_H * UNITS, SCROLL_MAX, flick);
  // before the swipe and after it the thumb rests lower on the glass's edge, near the side (where a thumb waits); it reaches up to Y0 to land
  const rest = -0.0705, lyAll = t < SWIPE.land - 0.2 ? rest : t < SWIPE.go ? mix(rest, Y0, down) : t < SWIPE.off + 0.15 ? ly : mix(Y1, rest, seg(t, SWIPE.off + 0.15, SWIPE.off + 0.55));
  return { ly: lyAll, lift: t > SWIPE.off + 0.15 ? 0.014 : lift, on: t >= SWIPE.land && t <= SWIPE.off, scroll: Math.round(scroll) }; }

function e217(ctx, t, d) { feedPics(); const { s, rm } = dayRoom('e217', t, d, { cast: ['naraClean'] }), P = s.people.naraClean, J = P.J, marks = {};
  bedSit(P, { settle: 1, lean: 0.08 }); marks.leftOnBed = leftOnBed(P); const { fw, left } = axes(P);
  // held a little further out than in e216 (the elbow still bent), so the camera fits between the glass and her face
  const ph = rm.phone; ph.visible = true; const at = readAt(P, 1, { out: 0.35, down: -0.21 }); const g = gripBack(P, ph, at, { tilt: -0.05, left: false }); marks.grip = { wrist: +g.err.toFixed(4), front: +g.front.toFixed(4) };
  const sw = swipeAt(t), th = thumbOn(P, ph, sw.ly, sw.lift); if (sw.on) marks.thumbGap = th.gap; marks.thumb = [+th.at.x.toFixed(3), +th.at.y.toFixed(3), +th.gap.toFixed(4)]; ph.userData.tex.redraw(`feed:${sw.scroll}`); marks.scroll = sw.scroll;
  // her head: on the phone; on "ปักปากกา…" it tips a little away (thinking), back for the clinic post
  const away = seg(t, 1.6, 2.1) * (1 - seg(t, 2.3, 2.6)) + 0.6 * seg(t, 4.4, 4.9) * (1 - seg(t, 5.5, 5.9)), look = at.clone().addScaledVector(left, 0.25 * away).add(V3(0, 0, 0.18 * away)); aimHead(J, look, 0.75);
  face(P, { look, lid: 0.28, brow: 0.12 + 0.2 * away, browIn: 0.3 * away, smile: 0.05 });
  // OWNER 2026-11-14: the whole screen visible, upright and readable. The camera looks along the phone's own axis from between the glass and her eyes (Z: out
  // of the glass towards her face; her head stays behind the lens), rolled to the phone (up = the screen's up), so the glass is seen face-on, like EP1
  // phoneClose. The lens is shifted parallel to the glass so the phone sits on the LEFT of the frame (glass x ~14–534, y ~300–1390): big, beside the HUD
  // panel (x >= 548) and above the bottom app band. The back-grip fingers that rise beside the phone's left edge (they looked like a giant paw when the
  // phone was centred) fall outside the frame; her thumb works the glass. The lens sits 24 cm off the glass (a natural, not fisheye, thumb), creeping in 4 mm
  const k = seg(t, 0, d), dist = 0.24 - 0.004 * k, C0 = at.clone().addScaledVector(g.Y, 0.0026), vf = 2 * Math.atan(0.1322 / 0.24) * 180 / Math.PI, shift = g.X.clone().multiplyScalar(0.0366).addScaledVector(g.Y, -0.0171);
  const eye = C0.clone().addScaledVector(g.Z, dist).add(shift); fitSun(at, 0.7); const C = frame(ctx, { pos: eye.toArray(), look: C0.clone().add(shift).toArray(), up: g.Y.toArray(), vfov: vf });
  const px = (p) => { const q = C.math.toCam(p.toArray()); return q[2] > 0 ? C.math.toScreen(q).map(Math.round) : null; }, corner = (sx, sy) => px(ph.localToWorld(V3(sx * 0.0339, sy * 0.0719, 0.0041)));
  marks.screenPx = { tl: corner(-1, 1), br: corner(1, -1) }; marks.eyeToHead = +eye.distanceTo(HEAD(P)).toFixed(3);
  // the camera must stay outside her face (nearest sampled head/hair vertex, metres; the lens's near plane is 0.05)
  { let near = 9; const v = V3(); J.head.updateWorldMatrix(true, true); J.head.traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); near = Math.min(near, v.distanceTo(eye)); } }); marks.camToFace = +near.toFixed(3); } return { ...marks, pics: PIX }; }

/** Dev board (edit-dev-e.json only): both post pictures large, to judge the faces at a readable size. */
function e217p(ctx) { const P = feedPics(); ctx.fillStyle = '#20222a'; ctx.fillRect(0, 0, 1080, 1920); ctx.drawImage(P.gym, 156, 0, 768, 960); ctx.drawImage(P.clinic, 156, 960, 768, 960); return { noHud: true, pics: PIX }; }
export const SHOTS_E_FEED = { e217: { f: e217 }, e217p: { f: e217p } };
