// NARA REUNION EP2, part E · e202 (09:05): the audience's real EP1 choice shows briefly as a chip (no numbers); she says N02, slides the signed contract to the
// desk's edge, pinches it there and lays it on the money inside the open black case, pulls the lid down by its top edge and presses it shut with both palms;
// after a cut she pushes the closed case the last stretch under the desk (CASE_STORE, where state.js keeps it for the rest of the day). The paper and the case
// move only while a hand is on them (the paper's last 1.5 cm is a drop after she lets go).
import { frame, fitSun } from '/pp/stage.js';
import { R, BAG_AT } from '/pp/room.js';
import { CASE_STORE } from '/pp/state.js';
import { solveArm, aimHead, standPose } from '/pp/rig.js';
import { curlFinger, curlThumb, padWorld, pointAt, pinchAt } from '/pp/beam.js';
import { face, setSweat } from '/pp/cast.js';
import { lapHand } from '/pp/shots.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, chip, HEAD, palmAt, palmDown, handLow } from '/pp/e-common.js';

const BD = 0.34, BH = 0.13, LIDT = BH * 0.28, MONEY = BH * 0.72 - 0.02 + 0.025; // the bag's depth, height, lid thickness (room.js); top of the money over the bag's base
/** Lid angle (open … 0 shut); it moves only while her hand is on it (1.35 … 2.15). The morning after EP1 the lid leans back at 1.35 rad, not EP1's night-time
 * 1.9 (no shot shows the case between EP1's end and this one). */
export const LID0 = 1.35; const lidAt = (t) => LID0 * (1 - seg(t, 1.35, 2.15));
const TOP = R.contractRest.z, P0 = { p: R.contractRest.clone(), rz: Math.PI + 0.1 }, PS = { p: V3(1.15, 0.6, TOP), rz: Math.PI + 0.03 }, P1 = { p: BAG_AT.clone().add(V3(0, 0.005, MONEY + 0.0008)), rz: Math.PI };
/** The paper (centre, z-rotation) at t: slid under her fingertips to the desk edge (its near edge then overhangs by 3 cm), pinched there, carried over the case wall,
 * let go 1.5 cm over the money, where it drops flat. */
function paperAt(t) { if (t < 0.6) { const k = seg(t, 0.28, 0.6); return { p: lerpV(P0.p, PS.p, k), rz: mix(P0.rz, PS.rz, k), phase: k > 0 && k < 1 ? 'slide' : 'rest' }; }
  const k = seg(t, 0.75, 1.15), drop = seg(t, 1.15, 1.22), p = lerpV(PS.p, P1.p.clone().add(V3(0, 0, 0.015)), k); p.z += 0.11 * Math.sin(Math.PI * k) - 0.015 * drop; return { p, rz: mix(PS.rz, P1.rz, k), phase: t < 1.15 ? 'carry' : 'laid' }; }

function e202(ctx, t, d) { const cut = t >= 2.45; const { s, rm } = dayRoom('e202', t, d, { cast: ['nara'], k: cut ? 0.999 : 0 }), P = s.people.nara, J = P.J; setSweat(P, 0.3);
  const bag = rm.bag, hinge = bag.userData.hinge, c = rm.contract, marks = {}; let C;
  if (!cut) {
    // she has stood up from the desk chair and leans over the desk between the two chairs: the case at her right hand, the paper in front of her
    const reach = seg(t, 0.05, 0.35), lid = seg(t, 1.25, 1.5); standPose(P, { x: 1.37, y: 0.98, yaw: 0.12, lean: 0.34 + 0.14 * reach + 0.16 * lid, twist: -0.3 * lid, height: J.standZ - 0.05 }); P.root.updateMatrixWorld(true);
    bag.visible = true; bag.position.copy(BAG_AT); bag.rotation.set(0, 0, 0); hinge.rotation.x = lidAt(t); bag.updateMatrixWorld(true);
    const pp = paperAt(t); c.visible = true; c.position.copy(pp.p); c.rotation.set(0, 0, pp.rz); c.children[0].material[4].map.redraw('sig:1.00'); c.updateMatrixWorld(true);
    // her left palm flat on the desk by the front edge, taking her weight as she leans (until both palms go to the lid)
    const leftOnDesk = () => { const W = V3(1.6, 0.58, R.desk.top), A = palmDown(P, 'l', W, V3(-0.25, -1, 0).normalize(), V3().setFromMatrixPosition(J.arm.l.sh.matrixWorld).add(V3(0.45, 0.2, 0)), 0.04); marks.leftPalmLow = { hand: +(handLow(P, 'l') - R.desk.top).toFixed(4), thumb: +(handLow(P, 'l', (H) => H.thumb.base) - R.desk.top).toFixed(4), index: +(handLow(P, 'l', (H) => H.fingers[0].base) - R.desk.top).toFixed(4) }; };
    const shR = V3().setFromMatrixPosition(J.arm.r.sh.matrixWorld), shL = V3().setFromMatrixPosition(J.arm.l.sh.matrixWorld), poleR = shR.clone().add(V3(-0.4, 0.2, -0.15));
    if (t < 1.3) { // the paper: index and middle pads slide it to the edge; then index on top and thumb under the overhang; carry; open the fingers
      const top = c.localToWorld(V3(0.0, -0.105, 0.0006)), edgeTop = c.localToWorld(V3(0.0, -0.135, 0.0006)), edgeBot = c.localToWorld(V3(0.0, -0.135, -0.0006));
      if (t < 0.6) { const land = seg(t, 0.12, 0.28), tip = lerpV(top.clone().add(V3(0.03, 0.1, 0.1)), top, land); const e = pointAt(J, 'r', tip, V3(-0.1, -0.55, -0.83).normalize(), V3(0, 0, -1), poleR, 0.12, { fold: 0.25, thumb: 0.3, oppose: 0.5 }); marks.slidePad = land >= 1 ? +e.toFixed(4) : null; }
      else { const open = seg(t, 1.15, 1.28), lift = V3(0, 0.01, 0.03 * open); const r = pinchAt(J, 'r', edgeTop.clone().add(lift).add(V3(0, 0, 0.012 * open)), edgeBot.clone().add(lift).add(V3(0, 0.004, -0.012 * open)), V3(0.15, 0.6, -0.78).normalize(), poleR);
        if (t < 1.15 && t > 0.72) marks.pinch = { index: +r.index.toFixed(4), thumb: +r.thumb.toFixed(4) }; }
      leftOnDesk(); }
    // the lid: right fingers hook over its top edge and pull it towards her; once it is low, both palms come down on top and press it shut
    const u = V3(0, 1, 0).transformDirection(hinge.matrixWorld), nOut = V3(0, 0, 1).transformDirection(hinge.matrixWorld), onLid = (x, y, z = LIDT) => hinge.localToWorld(V3(x, y, z));
    if (t >= 1.3) { const th = lidAt(t);
      if (th > 0.55) { const edge = onLid(0.13, BD, LIDT * 0.5), A = J.arm.r; // knuckles at the edge, palm against the lining, the fingers curled over onto the outer face
        solveArm(J, 'r', edge.clone().addScaledVector(u, -0.095).addScaledVector(nOut, -0.022), poleR, u.clone(), nOut.clone()); A.hand.fingers.forEach((f, i) => curlFinger(f, 1.05 + i * 0.03, 0, A.s)); curlThumb(A.hand.thumb, 0.35, 0.4, A.s);
        const tip = padWorld(A.hand.fingers[1], A.s), gap = tip.clone().sub(onLid(0, 0, LIDT)).dot(nOut); marks.lidHook = { outerFaceGap: +gap.toFixed(4) }; leftOnDesk(); }
      else { for (const [k, x] of [['r', 0.04], ['l', 0.19]]) { const at = onLid(x, BD * 0.66), A = J.arm[k], sh = k === 'r' ? shR : shL; // palm centre on the top, fingers towards the hinge
          solveArm(J, k, at.clone().addScaledVector(u, 0.05).addScaledVector(nOut, 0.014), sh.clone().add(V3(k === 'r' ? -0.4 : 0.4, 0.2, -0.15)), u.clone().negate(), nOut.clone().negate()); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.1 + i * 0.03, (i - 1.5) * 0.05, A.s)); curlThumb(A.hand.thumb, 0.15, 0.6, A.s);
          marks['press' + k.toUpperCase()] = +(palmAt(P, k).sub(at).dot(nOut) - 0.013).toFixed(4); } }
      marks.lid = +th.toFixed(3); }
    const look = t < 1.3 ? c.position : onLid(0.05, BD * 0.8); aimHead(J, look, 0.6); face(P, { look, lid: 0.28, brow: 0.12, smile: 0.12 });
    fitSun(V3(1.1, 0.6, 0.9), 1.4); C = frame(ctx, { pos: [0.12, 0.3, 1.06], look: [1.2, 0.74, 1.04], vfov: 60 });
  } else {
    // after the cut: from under the desk, the shut case on the floor; her hands on its front push it the last stretch in under the desk, then let go
    const k = seg(t, 2.5, 3.1), rel = seg(t, 3.15, 3.38); bag.visible = true; hinge.rotation.x = 0; bag.position.copy(CASE_STORE).add(V3(0, 0.13 * (1 - k), 0)); bag.rotation.set(0, 0, 0.08 * k); bag.updateMatrixWorld(true); c.visible = false;
    // a deep squat beside the desk chair, feet wide and turned out, leaning in over her knees; she shuffles forward a little as the case goes in
    const root = V3(0.42, 1.02 - 0.06 * k, 0), up = seg(t, 3.15, 3.4); standPose(P, { x: root.x, y: root.y, yaw: -0.1, height: 0.36 + 0.08 * up, lean: 0.74 - 0.2 * up, feet: { l: V3(root.x + 0.22, root.y + 0.02, 0), r: V3(root.x - 0.2, root.y + 0.04, 0) }, toe: { l: V3(0.35, -1, 0).normalize(), r: V3(-0.35, -1, 0).normalize() } }); P.root.updateMatrixWorld(true);
    const front = (x) => bag.localToWorld(V3(x, BD / 2 + 0.004, BH * 0.5));
    for (const [k2, x] of [['r', -0.12], ['l', 0.12]]) { const at = front(x).add(V3(0, 0.07 * rel, 0.03 * rel)), A = J.arm[k2], sh = V3().setFromMatrixPosition(A.sh.matrixWorld), dir = V3(0, -0.35, -0.94).normalize(), n = V3(0, -1, 0);
      solveArm(J, k2, at.clone().addScaledVector(dir, -0.05).addScaledVector(n, -0.014), sh.clone().add(V3(k2 === 'l' ? 0.4 : -0.4, 0.25, -0.1)), dir, n); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.12 + i * 0.03, 0, A.s)); curlThumb(A.hand.thumb, 0.2, 0.6, A.s);
      if (rel <= 0) marks['push' + k2.toUpperCase()] = +(palmAt(P, k2).sub(at).dot(n.clone().negate()) - 0.013).toFixed(4); }
    aimHead(J, front(0), 0.6); face(P, { look: front(0), lid: 0.32, smile: 0.1 }); fitSun(V3(0.6, 0.8, 0.4), 1.2); C = frame(ctx, { pos: [1.55, 0.78, 0.36], look: [0.55, 0.78, 0.32], vfov: 64 });
  }
  const boxes = [], a = seg(t, 0.05, 0.3) * (1 - seg(t, 1.9, 2.2)); if (a > 0) boxes.push(chip('คนดูเลือก: ทำความสะอาดห้องก่อน', 56, 300, { size: 30, alpha: a, role: 'poll-winner', fill: 'rgba(209,254,23,0.95)', color: '#141704' }));
  const h = HEAD(P), q = C.math.toCam(h.toArray()); return { view: cut ? 'store' : 'desk', headPx: q[2] > 0 ? C.math.toScreen(q).map(Math.round) : null, ...marks, boxes }; }

export const SHOTS_E_CASE = { e202: { f: e202 } };
