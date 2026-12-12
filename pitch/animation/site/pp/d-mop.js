// NARA REUNION EP2 part D: e213 the mop (16:30–16:50). She mops the room backwards towards the way out (the entry door in the north wall), so she never steps
// on the wet boards: facing the window, walking backwards, the string mop swinging side to side in front of her feet, the bucket waiting by the door.
// The whole job is ONE route through the room (route time τ, seconds of a continuous take); the shot shows two pieces of it, the middle of the room and the last
// strokes at the door. The wet map at any τ is painted from every hub position before τ on the same route, so the trail the first beat leaves is still there,
// a little drier, after the cut. Nothing is remembered between frames.
import { dayRoom } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, clamp } from '/pp/rig.js';
import { kit, poseMop, gripStick, gripSlide, paintWet, stickDepth, bodyDepth, MOP, seg, ease } from '/pp/d-kit.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r4 = (x) => +(+x).toFixed(4);
const shoulder = (J, k) => V3().setFromMatrixPosition(J.arm[k].sh.matrixWorld);
// she faces east (towards the bathroom door) the whole time, backing west along the open strip north of the low table to the entry door; her right is −y
const YAW = Math.PI / 2, FW = V3(1, 0, 0), RT = V3(0, -1, 0), rot = (v) => v.clone().applyAxisAngle(V3(0, 0, 1), YAW);

// ---- the route: where her body is. The mop's sweep stays clear of the low table (y ≤ 2.57), the basket (2.85, 2.5), the shoes along the north wall
// (y ≥ 3.94) and the kitchen counter (x ≤ 0.6). Speed ~0.25 m/s, one mop swing a second.
const PTS = [V3(2.62, 3.22), V3(1.12, 3.22)], SPEED = 0.25;
const LEN = PTS.slice(1).reduce((a, p, i) => a + p.distanceTo(PTS[i]), 0), TAU_END = LEN / SPEED;
/** Her body (floor point) at route time τ (eased at both ends of the job). */
function bodyAt(tau) { let s = clamp(tau / TAU_END) * LEN; for (let i = 1; i < PTS.length; i++) { const L = PTS[i].distanceTo(PTS[i - 1]); if (s <= L || i === PTS.length - 1) return PTS[i - 1].clone().lerp(PTS[i], clamp(s / L)); s -= L; } }
const SWING = 1.0, LAT = 0.26;
/** The mop hub at route time τ: in front of her by ~0.68 m, swinging across in a shallow arc (closer to her at the ends of each swing). */
// at the very end she stops swinging and straightens up to look over the wet floor she has done
const doneAt = (tau) => seg(tau, TAU_END - 0.95, TAU_END - 0.35);
function hubAt(tau) { const b = bodyAt(tau), l = LAT * (1 - doneAt(tau)) * Math.sin((2 * Math.PI * tau) / SWING), f = 0.76 - 0.09 * (l / LAT) ** 2; return b.addScaledVector(FW, f).addScaledVector(RT, -l).setZ(0); }
const velAt = (tau) => hubAt(tau + 0.02).sub(hubAt(tau - 0.02)).divideScalar(0.04);

// ---- feet: each foot steps back about every 0.8 s (the right half a period after the left), planted under where the body will be mid-stance
const STEP = 0.8, SW = 0.28, FOOT = { l: rot(V3(0.12, 0.02)), r: rot(V3(-0.12, -0.04)) };
function footAt(k, tau) { const ph = k === 'l' ? 0 : STEP / 2, n = Math.floor((tau - ph) / STEP), t0 = ph + n * STEP, plant = (m) => bodyAt(ph + m * STEP + STEP / 2).add(FOOT[k]);
  // the swing ends at t0 + SW; before that the foot travels from plant n−1 to plant n, lifted on the way
  const u = clamp((tau - t0) / SW), a = plant(n - 1), b = plant(n), p = a.lerp(b, ease(u)); p.z = 0.05 * Math.sin(Math.PI * u) * (a.distanceTo(b) > 0.01 ? 1 : 0); return p; }

// ---- the wet trail: every hub position on the route before τ, aged in story minutes (the job is ~20 min over the route; the boards dry in about an hour,
// so the trail is still wet at the door and dry by e214)
const MIN_PER_TAU = 20 / TAU_END;
function paintTrail(tau) { const st = []; for (let q = 0; q < tau; q += 0.05) { const h = hubAt(q), v = velAt(q); st.push({ x: h.x, y: h.y, ang: Math.atan2(v.y, v.x), age: (tau - q) * MIN_PER_TAU }); }
  paintWet(st, 'mop:' + tau.toFixed(3), { dry: 60 }); return st.length; }

// ---- two beats, one continuous stretch of the route on two cameras: A, low on the boards in front of her (the cords swinging, the water they leave, her
// feet stepping back); B, the last strokes in front of the door from the bed side (the whole wet route between the camera and her, the bucket by the door)
const CAM_A = { pos: [3.42, 2.82, 0.72], look: [2.35, 3.2, 0.02], vfov: 56 }, CAM_B = { pos: [3.3, 1.75, 2.3], look: [1.6, 3.3, 0.4], vfov: 62 };
const BUCKET = V3(1.5, 3.74, 0);
export const MOP_TAU = { A: [TAU_END - 4.0, 2.2], B: [TAU_END - 1.8, 1.8] };

export function e213(ctx, t, d) { const tA = Math.min(2.2, d * 0.55), beatA = t < tA, tau = beatA ? MOP_TAU.A[0] + t : TAU_END - (d - t), k = clamp(tau / TAU_END) * 0.999;
  const { s } = dayRoom('e213', t, d, { k }), P = s.people.nara, J = P.J, K = kit(); setSweat(P, 0.85);
  const n = paintTrail(tau); K.bucket.visible = true; K.bucket.position.copy(BUCKET); K.bucket.rotation.set(0, 0, 0.4);
  const b = bodyAt(tau), H = hubAt(tau), lat = clamp(H.clone().sub(b).dot(RT) / -LAT, -1, 1);
  // body: knees soft, leaning a little over the mop, the chest turning with the swing
  const dn = doneAt(tau); standPose(P, { x: b.x, y: b.y, yaw: YAW, lean: 0.2 - 0.12 * dn, height: J.standZ - 0.05, twist: 0.22 * lat, side: -0.03 * lat, feet: { l: footAt('l', tau), r: footAt('r', tau) } });
  // the handle runs from the hub up to her left hand at the grip end, held out in front of her, a little to her left, at the height of her lower chest (left hand on top, the right a
  // forearm lower). The handle is short (MOP.len) and held well out in front of her, so its end never reaches her chin or her belly.
  const top = b.clone().addScaledVector(FW, 0.44 - 0.04 * dn).addScaledVector(RT, -0.08 + 0.04 * lat).setZ(0.98 + 0.04 * dn), a = top.clone().sub(H.clone().setZ(0.04)).normalize(), mp = poseMop(H, a, velAt(tau));
  const gl = gripStick(J, 'l', mp.at(MOP.top), a, 0.016, shoulder(J, 'l'), -1, shoulder(J, 'l').add(rot(V3(0.3, 0.25, -0.45)))), gr = gripSlide(J, 'r', mp.at, a, 0.0125, shoulder(J, 'r'), -1, shoulder(J, 'r').add(rot(V3(-0.32, 0.2, -0.4))), MOP.low, MOP.low - 0.06, MOP.top - 0.14);
  // the handle against her body (head ball, tee, hips, thighs): > 0 would be inside; endToHead is the gap from the grip end to her head ball's surface
  const end = mp.at(MOP.len), inBody = stickDepth(J, mp.at(0.3), end, 0.016), endToHead = r4(J.head.getWorldPosition(V3()).distanceTo(end) - 0.12);
  const gaze = H.clone().setZ(0.1).lerp(V3(2.7, 2.5, 0.35), dn); aimHead(J, gaze, 0.65 + 0.2 * dn); face(P, { look: gaze, lid: 0.34 - 0.1 * dn, brow: 0.05 + 0.1 * dn, browIn: 0.25 * (1 - dn), smile: 0.02 + 0.3 * dn });
  fitSun(V3(2.0, 3.2, 0.5), 2.2); frame(ctx, beatA ? CAM_A : CAM_B);
  return { k: r4(k), tau: r4(tau), stamps: n, gripL: gl, gripR: gr, handleInBody: inBody, endToHead, hub: H.toArray().map(r4) }; }
