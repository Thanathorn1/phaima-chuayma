// NARA REUNION EP2, part E · e208 (12:30, lunch break; the HUD says "พัก · ไม่นับ" by itself): she sits at the clean desk with a plain plate of rice, a fried
// egg and greens; the water bottle in her right hand comes up to her lips and she drinks while her phone, face up beside the plate, lights with May's voice
// note (M01 plays from the phone at 0.8 s; Nara's mouth stays shut on the bottle). Then the bottle comes down onto the desk (her hand stays on it) and we look
// over her left shoulder at the phone: the note playing, readable. Every pose is a function of t; the bottle moves only inside her hand.
import { addSet, frame, fitSun } from '/pp/stage.js';
import { THREE, toon } from '/pp/gl.js';
import { lathe, rbox, curlFinger, curlThumb } from '/pp/beam.js';
import { solveArm, aimHead, lipFrame, clamp } from '/pp/rig.js';
import { face, setSweat } from '/pp/cast.js';
import { R } from '/pp/room.js';
import { naraSeat, lapHand } from '/pp/shots.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, HEAD, palmAt, palmDown, handLow } from '/pp/e-common.js';

const TOP = R.desk.top, PLATE = V3(0.9, 0.5, TOP), PHONE = V3(1.2, 0.47, TOP + 0.0039), CAP_AT = V3(0.68, 0.6, TOP), BOTTLE_REST = V3(0.66, 0.5, TOP);
const BR = 0.032, BH = 0.215; // the bottle's radius and height (a plain 600 ml bottle, no label, no brand)
export const M01 = { at: 0.8, dur: 1.96 }; // May's line in this shot (edit-full-th.json: 30.0 s on film, the shot starts at 29.2 s)

addSet('eLunch', (S) => { const g = new THREE.Group(); S.scene.add(g); g.visible = false;
  // the plate: a shallow white dish with a rim; on it a mound of rice, a fried egg on top, a few stir-fried greens beside it, and a spoon on the rim
  const plate = new THREE.Mesh(lathe([[0.0, 0.0], [0.08, 0.0], [0.1, 0.008], [0.122, 0.02], [0.125, 0.022], [0.118, 0.016], [0.09, 0.008], [0.0, 0.008]], 1, 40), toon('#f4f2ec')); plate.castShadow = plate.receiveShadow = true; g.add(plate); plate.position.copy(PLATE);
  const rice = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 0.62), toon('#fbf8ef')); rice.position.copy(PLATE).add(V3(-0.02, 0.01, 0.008)); rice.castShadow = true; g.add(rice);
  const white = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.006, 22).rotateX(Math.PI / 2).scale(1, 0.82, 1), toon('#fffdf6')); white.position.copy(PLATE).add(V3(-0.018, 0.012, 0.047)); white.rotation.set(0.12, -0.1, 0.3); g.add(white);
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 10).scale(1, 1, 0.55), toon('#f2a91c')); yolk.position.copy(white.position).add(V3(0.004, 0.0, 0.006)); g.add(yolk);
  for (let i = 0; i < 7; i++) { const v = new THREE.Mesh(rbox(0.03, 0.012, 0.008, 0.4, 2), toon(i % 2 ? '#4f8f3a' : '#6aa64a')); v.position.copy(PLATE).add(V3(0.055 + 0.012 * Math.cos(i * 2.1), -0.035 + 0.03 * Math.sin(i * 1.7), 0.013 + 0.003 * (i % 3))); v.rotation.z = i * 0.9; g.add(v); }
  const spoon = new THREE.Group(); spoon.add(new THREE.Mesh(rbox(0.012, 0.13, 0.003, 0.5, 2), toon('#c9ccd2'))); const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 8).scale(1, 1.35, 0.25), toon('#d4d7dc')); bowl.position.y = 0.075; spoon.add(bowl);
  spoon.position.copy(PLATE).add(V3(0.075, 0.055, 0.024)); spoon.rotation.set(0.12, 0, -0.5); g.add(spoon);
  // the bottle (axis +z from its base): clear blue-tinted plastic with ribs, a narrow neck and an open mouth; its blue cap lies on the desk
  const prof = [[0, 0], [BR - 0.004, 0], [BR, 0.006], [BR, 0.13], [BR - 0.003, 0.14], [BR, 0.15], [BR - 0.006, 0.172], [0.014, 0.198], [0.0125, 0.2], [0.0125, BH], [0.011, BH], [0.011, 0.2]];
  const bottle = new THREE.Group(), bm = new THREE.MeshLambertMaterial({ color: '#cfe7f5', transparent: true, opacity: 0.62, emissive: '#2a4a60', emissiveIntensity: 0.15, depthWrite: false });
  const body = new THREE.Mesh(lathe(prof, 1, 32), bm); body.renderOrder = 2; bottle.add(body); const water = new THREE.Mesh(new THREE.CylinderGeometry(BR - 0.003, BR - 0.003, 0.09, 24).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8ec8ea', transparent: true, opacity: 0.35, depthWrite: false })); water.position.z = 0.048; bottle.add(water); bottle.userData.water = water;
  for (const z of [0.03, 0.06, 0.09, 0.12]) { const rib = new THREE.Mesh(new THREE.TorusGeometry(BR + 0.0005, 0.0012, 4, 28), bm); rib.position.z = z; bottle.add(rib); } g.add(bottle);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.018, 16).rotateX(Math.PI / 2), toon('#2f7fd0')); cap.position.copy(CAP_AT).add(V3(0, 0, 0.009)); g.add(cap);
  return { g, bottle, show() { g.visible = false; } }; });

/** Where the bottle's mouth is at t, as a blend of three holds: by her chest (shot start), at her lips (0.55 … 1.45), standing on the desk (from 1.95). */
const RAISE = [0.12, 0.55], LOWER = [1.45, 1.95];

/** Pose the bottle from its mouth point and its axis (base → mouth). */
function poseBottle(b, mouth, axis) { const z = axis.clone().normalize(), x = V3(1, 0, 0).sub(z.clone().multiplyScalar(z.x)).normalize(), y = z.clone().cross(x); b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); b.position.copy(mouth).addScaledVector(z, -BH); b.updateMatrixWorld(true); return { z, base: b.position.clone() }; }

/** The right hand wrapped round the bottle at height h above its base, palm on the side facing out (n: from the axis towards the palm, world). */
function gripBottle(P, b, h, n, pole) { const J = P.J, A = J.arm.r, z = V3(0, 0, 1).applyQuaternion(b.quaternion), nn = n.clone().sub(z.clone().multiplyScalar(n.dot(z))).normalize(), along = z.clone().cross(nn).normalize(); // fingers go round the far side
  const S = b.localToWorld(V3(0, 0, h)).addScaledVector(nn, BR), W = S.clone().addScaledVector(nn, 0.016).addScaledVector(along, -0.048);
  solveArm(J, 'r', W, pole, along, nn.clone().negate()); A.hand.fingers.forEach((f, i) => curlFinger(f, 1.0 + i * 0.06, 0, A.s)); curlThumb(A.hand.thumb, 0.75, 0.55, A.s);
  // contact: the palm centre's distance from the bottle's surface (+ outside)
  const pc = palmAt(P, 'r'), ax = b.localToWorld(V3(0, 0, 0)), q = pc.clone().sub(ax), r = q.clone().sub(z.clone().multiplyScalar(q.dot(z))).length(); return +(r - BR - 0.013).toFixed(4); }

function e208(ctx, t, d) { const { s, rm } = dayRoom('e208', t, d, { cast: ['nara'] }), P = s.people.nara, J = P.J, L = s.sets.eLunch; setSweat(P, 0.5); L.g.visible = true;
  const drink = seg(t, RAISE[0], RAISE[1]) * (1 - seg(t, LOWER[0], LOWER[1])), sip = seg(t, 0.6, 0.9) * (1 - seg(t, 1.25, 1.45)), over = t >= 1.75, marks = {}; // the cut to the phone comes as the bottle reaches the desk, while May is still talking
  naraSeat(P, { lean: 0.2 + 0.08 * (1 - drink) - 0.12 * sip, twist: 0.0 });
  // the head tips back a little as she drinks; while May talks her eyes go down to the phone; after, she looks at it and smiles a little
  const ph = rm.phone; ph.visible = true; ph.position.copy(PHONE); ph.rotation.set(0, 0, Math.PI + 0.12); ph.updateMatrixWorld(true);
  const lit = t >= M01.at - 0.25, played = clamp((t - M01.at) / M01.dur); ph.userData.tex.redraw(lit ? `voicenote:M01:${played.toFixed(2)}` : 'lock');
  const h0 = HEAD(P), up = lerpV(V3(0.95, 0.3, h0.z - 0.25), V3(0.95, 0.2, h0.z + 0.2), sip), look = lerpV(up, PHONE, seg(t, 0.95, 1.25) * (1 - sip * 0.5));
  aimHead(J, t < 1.5 ? up : lerpV(up, PHONE, seg(t, 1.5, 1.9)), 0.75);
  // the bottle: at her lips while drinking (its mouth on the lower lip, the base tipped up), then down onto the desk at BOTTLE_REST
  const lip = lipFrame(J), atLip = lip.p.clone().addScaledVector(lip.d, 0.004).add(V3(0, 0, -0.006)), axLip = lip.d.clone().negate().add(V3(0, 0, -0.22 - 0.38 * sip)).normalize(); // base → mouth: towards her face and down (the base is tipped up)
  const chest = V3(0.82, 0.72, 0.98), axChest = V3(0.05, -0.15, 1).normalize(), desk = BOTTLE_REST.clone().add(V3(0, 0, BH)), axDesk = V3(0, 0, 1);
  const lowerK = seg(t, LOWER[0], LOWER[1]), raiseK = seg(t, RAISE[0], RAISE[1]);
  let mouth, axis; if (t < LOWER[0]) { mouth = lerpV(chest.clone().add(V3(0, 0, BH * 0.4)), atLip, raiseK); axis = lerpV(axChest, axLip, raiseK).normalize(); mouth.z += 0.05 * Math.sin(Math.PI * raiseK); }
  else { mouth = lerpV(atLip, desk, lowerK); axis = lerpV(axLip, axDesk, lowerK).normalize(); mouth.z += 0.06 * Math.sin(Math.PI * lowerK); }
  const B = poseBottle(L.bottle, mouth, axis); if (raiseK >= 1 && t < LOWER[0]) marks.lipGap = +mouth.distanceTo(lip.p).toFixed(4);
  if (t >= LOWER[1]) marks.bottleBase = +(B.base.z - TOP).toFixed(4);
  const shR = V3().setFromMatrixPosition(J.arm.r.sh.matrixWorld), pole = shR.clone().add(V3(-0.45, 0.25, -0.35)), side = V3(-1, 0.25, -0.15).normalize();
  marks.gripR = gripBottle(P, L.bottle, 0.085, side, pole);
  // left hand: resting on her thigh (lunch is a pause; nothing for it to do)
  lapHand(P, 'l');
  // her face: lips closed on the bottle (no talking: M01 is May's voice from the phone); then a small warm smile at the note
  const warm = seg(t, 2.1, 2.7); face(P, { look: t < 1.5 ? (t < 0.95 ? up : PHONE) : PHONE, lid: 0.3 + 0.1 * sip, open: 0.0, purse: 0.25 * drink, smile: 0.05 + 0.3 * warm, brow: 0.1 * warm });
  // from her left front, against the window over the desk: her face in three-quarter, the bottle at her lips on the far side (her arm never crosses her face),
  // the plate and the lit phone on the desk in front of her
  let C; if (!over) { const k = seg(t, 0, 2.0); fitSun(V3(0.95, 0.75, 0.95), 1.3); C = frame(ctx, { pos: [1.36 - 0.03 * k, 0.13, 1.4], look: [0.9, 0.95, 1.12], vfov: 66 - 3 * k }); }
  // then down onto the phone from beside her left shoulder: the note playing, upright and large
  else { const k = seg(t, 1.75, 3.6); fitSun(PHONE, 0.6); const top = PHONE.clone().add(V3(0.004, -0.03, 0)), eye = top.clone().add(V3(0.05, 0.16, 0.27 - 0.03 * k)), aim = top; /* the note sits in the top half of the screen */ C = frame(ctx, { pos: eye.toArray(), look: aim.toArray(), up: [0, -1, 0], vfov: 40 }); }
  const q = C.math.toCam(HEAD(P).toArray()), qp = C.math.toCam(PHONE.toArray());
  return { view: over ? 'phone' : 'drink', headPx: q[2] > 0 ? C.math.toScreen(q).map(Math.round) : null, phonePx: qp[2] > 0 ? C.math.toScreen(qp).map(Math.round) : null, played: +played.toFixed(2), ...marks }; }

export const SHOTS_E_LUNCH = { e208: { f: e208 } };
