// NARA REUNION EP2, part E · after the shower, on the clean bed (e216 19:20; the same seat carries e217 and e218). naraClean (the same face, mole, acne and body
// as Nara, a clean pink tee, blue pants, her hair in a towel) lowers herself onto the west edge of the bed, her left hand back on the mattress to take her
// weight, the phone in her right hand in the EP1 r6 back grip; she lifts it to read and says N06. Part C's 'bed' layer makes the bed clean by now.
import { frame, fitSun } from '/pp/stage.js';
import { sitPose, aimHead } from '/pp/rig.js';
import { face } from '/pp/cast.js';
import { R } from '/pp/room.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, HEAD, axes, gripBack, palmDown, handLow } from '/pp/e-common.js';

/** Where she sits: on the bed's west edge, a little south of its middle, facing the room (west). Mattress (sheet) top 0.507 (room.js buildBed). */
export const SIT = { x: R.bed.x[0] + 0.19, y: 1.18, yaw: -Math.PI / 2, seat: 0.49 }, MATTRESS = 0.507;
/** Seat her on the bed edge. settle 0 (still half standing, leaning over her knees) … 1 (down, upright); lean adds forward lean; twist turns the chest. */
export function bedSit(P, { settle = 1, lean = 0, twist = 0, side = 0 } = {}) { const up = 1 - settle, e = sitPose(P, { x: SIT.x - 0.04 * up, y: SIT.y, yaw: SIT.yaw, seat: SIT.seat + 0.27 * up, lean: 0.1 + 0.36 * up + lean, twist, side,
  feet: { l: V3(SIT.x - 0.43, SIT.y - 0.13, 0), r: V3(SIT.x - 0.43, SIT.y + 0.13, 0) } }); P.root.updateMatrixWorld(true); return e; }
/** Her left palm flat on the mattress behind and beside her left hip (fingers pointing back, east), taking a little of her weight. Returns the palm's lowest
 * point over the mattress top (contact: ≈ 0, never below −0.004 since the mattress gives a little). */
export function leftOnBed(P, back = 0.16) { const J = P.J, { fw, left } = axes(P), hip = V3().setFromMatrixPosition(J.leg.l.hip.matrixWorld), W = hip.clone().addScaledVector(left, 0.16).addScaledVector(fw, -back).setZ(MATTRESS);
  palmDown(P, 'l', W, fw.clone().negate().addScaledVector(left, 0.35).normalize(), V3().setFromMatrixPosition(J.arm.l.sh.matrixWorld).addScaledVector(left, 0.35).addScaledVector(fw, 0.25), 0.15); return +(handLow(P, 'l') - MATTRESS).toFixed(4); }
/** The phone where she reads it: in front of her chest, below her eyes (EP1 phoneClose geometry turned with her yaw). k 0 at her lap … 1 reading. */
export function readAt(P, k = 1, o = {}) { const { fw, left } = axes(P), h = HEAD(P), lap = V3().setFromMatrixPosition(P.J.pelvis.matrixWorld).addScaledVector(fw, 0.3).addScaledVector(left, -0.06).add(V3(0, 0, 0.12));
  const read = h.clone().addScaledVector(fw, o.out ?? 0.26).addScaledVector(left, o.side ?? -0.03).add(V3(0, 0, o.down ?? -0.2)); return lerpV(lap, read, k); }

function e216(ctx, t, d) { const { s, rm } = dayRoom('e216', t, d, { cast: ['naraClean'] }), P = s.people.naraClean, J = P.J, marks = {};
  // 0 … 0.95 s she lowers herself onto the edge, the phone lying on her palm in her lap; she says N06 (0.8 … 3.16) looking up into the room, eyes closing a
  // moment on "สบายตัว"; then (2.9 … 3.5) the phone comes up to read and her eyes go to it
  const settle = seg(t, 0.0, 0.95), raise = seg(t, 2.9, 3.5), sink = 0.012 * Math.sin(Math.PI * seg(t, 0.8, 1.2)); bedSit(P, { settle, lean: -0.04 * seg(t, 1.2, 2.0) });
  P.root.position.z -= sink; P.root.updateMatrixWorld(true);
  marks.leftOnBed = leftOnBed(P, mix(0.08, 0.16, settle)); marks.seatOverMattress = +(V3().setFromMatrixPosition(J.pelvis.matrixWorld).z - J.seatDrop - MATTRESS).toFixed(4);
  const ph = rm.phone; ph.visible = true; const at = readAt(P, raise); const g = gripBack(P, ph, at, { tilt: -0.05, left: false }); ph.userData.tex.redraw(raise > 0.5 ? 'lock' : 'off');
  marks.grip = { wrist: +g.err.toFixed(4), front: +g.front.toFixed(4) };
  const room = V3(1.2, 0.9, 1.45), toPhone = seg(t, 3.0, 3.4), look = lerpV(room, at, toPhone); aimHead(J, look, 0.7);
  const ease = seg(t, 1.4, 2.0), shut = seg(t, 2.2, 2.45) * (1 - seg(t, 2.75, 3.0));
  face(P, { look, lid: 0.2 + 0.15 * ease + 0.6 * shut, brow: -0.05 * ease, browIn: 0.1 * (1 - ease), smile: 0.1 + 0.32 * ease });
  // a medium three-quarter from the room, on her right (north-west, clear of the spare chair): the clean bed behind her, the towel, the phone in her hand, her face for the line
  const k = seg(t, 0, d); fitSun(V3(2.6, 1.2, 0.9), 1.4); const C = frame(ctx, { pos: [1.52 + 0.08 * k, 1.98 - 0.04 * k, 1.22], look: [2.6, 1.2, 1.1], vfov: 56 - 4 * k });
  const q = C.math.toCam(HEAD(P).toArray()); return { headPx: q[2] > 0 ? C.math.toScreen(q).map(Math.round) : null, ...marks }; }

export const SHOTS_E_BED = { e216: { f: e216 } };
