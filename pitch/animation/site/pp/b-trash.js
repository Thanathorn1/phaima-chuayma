// NARA REUNION EP2 part B · e203 TRASH (09:15–09:40, 25 story minutes in one shot of three cuts; Nara says N03 from 0.6 s, her face in view and tired).
//   1 LOW TABLE: kneeling at the table, the bin's overflowing liner (already lifted out, its overflow inside) open on the floor at the table's west end, held by
//     its rim in her right hand; her left hand puts the two bottles in, then sweeps the three boxes along the table and off its edge into the bag.
//   2 DESK (seen from in front of her): the bag hanging open from her left hand at the desk's edge; her right hand drops the noodle cup in, sweeps the tissues
//     off, and then both hands gather the bag's neck and twist it into a knot.
//   3 DOOR (from the building corridor): all three tied bags in her left fist, her right hand turns the knob and pushes the entry door open (it swings OUT on
//     its hinge at x 0.3) and she carries them out, tired, finishing the line.
// Nothing leaves a surface unless her hand (or what her hand pushes) has it: every item's place is computed from the same hand path that poses the arm.
// After the shot (k = 1, every later shot): the table and desk clear, a fresh liner in the bin, no bags, no flies.
import { getStage, frame, fitSun, V3 } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { R, flyAt } from '/pp/room.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, softHand, solveArm, clamp } from '/pp/rig.js';
import { walk, pathOf } from '/pp/gait.js';
import { addLayer } from '/pp/state.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { link, makeSack, poseSack, kneelPose, entryDoor, knobWorld, sm } from '/pp/b-props.js';
import { wrapGrip, rimGrip, sweepHand, fistAt, palmPoint, elbowOut, faceMark, onScreen } from '/pp/b-hands.js';
import { curlFinger, curlThumb } from '/pp/beam.js';

const lerpV = (a, b, k) => a.clone().lerp(b, k), seg = (t, a, b) => sm(a, b, t);
/** A piecewise path in time: keys [[t, V3], …] eased between keys. */
const track = (keys, t) => { if (t <= keys[0][0]) return keys[0][1].clone(); for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return lerpV(keys[i - 1][1], keys[i][1], sm(keys[i - 1][0], keys[i][0], t)); return keys.at(-1)[1].clone(); };

// ---- the old bags (by the bin before e203): tied sacks standing where the room's blobs were
const OLD = [{ x: 0.2, y: 1.55 }, { x: 0.45, y: 2.2 }];
function poseOldBags(bp) { bp.oldBags.forEach((b, i) => poseSack(b, { base: V3(OLD[i].x, OLD[i].y, 0), top: V3(OLD[i].x + 0.01, OLD[i].y + 0.02, 0.37), R: 0.15, fill: 0.9, tie: 1, floor: 1 })); }

addLayer('trash', (rm, k, { id }) => { const bp = getStage().sets.bprops; link(rm, bp);
  if (k >= 1) { rm.layers.trash.visible = false; bp.liner.visible = true; return; }
  if (id === 'e203') return; // the shot poses every item itself
  poseOldBags(bp); });

// ---- cut 1: the low table. Item homes (room.js): boxes (1.36,2.29) (1.6,2.43) (1.66,2.23) 0.18×0.14×0.06; bottles (1.72,2.49) (1.28,2.47) r 0.03 h 0.2
// the camera: low in the room's south-east, looking across the table at her (her face clear of the HUD panel, the bag's mouth above the task card)
const CAMT = V3(1.9, 1.1, 1.0), TOP = R.table.top, BAG1 = { base: V3(1.02, 2.42, 0), top: V3(1.03, 2.44, TOP) }, EDGE_X = R.table.x - 0.3;
const SW = [[1.12, V3(1.84, 2.32, TOP)], [1.4, V3(1.55, 2.31, TOP)], [1.68, V3(1.24, 2.36, TOP)]]; // the sweep's palm path on the table top (cut-1 time, s)
const handFront = (tt) => track(SW, tt).add(V3(-0.07, 0, 0)); // the leading edge of the cupped hand (it moves west)
let PUSH = null;
/** When each box starts moving (touched by the hand, or by a box the hand already pushes) and when it tips over the table's edge: sampled once, the same every frame. */
function pushTimes(link0) { if (PUSH) return PUSH; const homes = link0.table.map((o) => o.position.clone().setZ(0)), T = homes.map(() => Infinity), F = homes.map(() => Infinity);
  const at = (i, t) => (t < T[i] ? homes[i].clone() : homes[i].clone().add(handFront(t).sub(handFront(T[i])).setZ(0)));
  // contact is box against box (0.18 × 0.14 footprints, all square to the table) or the hand's leading edge (0.12 wide) against a box's east face
  const hit = (a, b, ex, ey) => Math.abs(a.x - b.x) < ex && Math.abs(a.y - b.y) < ey;
  for (let t = SW[0][0]; t <= SW.at(-1)[0] + 1e-9; t += 0.004) { const h = handFront(t).setZ(0); homes.forEach((p, i) => { if (T[i] < Infinity) return; if (hit(h, p, 0.09 + 0.01, 0.07 + 0.06)) T[i] = t; else for (let j = 0; j < homes.length; j++) if (j !== i && T[j] <= t && hit(at(j, t), p, 0.181, 0.14)) { T[i] = t; break; } });
    homes.forEach((_, i) => { if (F[i] === Infinity && T[i] <= t && at(i, t).x < EDGE_X + 0.01) F[i] = t; }); }
  return (PUSH = { homes, T, F, at }); }
/** A box's pose at cut-1 time tt: home → pushed with the hand → over the edge, falling into the bag mouth (then out of sight inside it). */
function boxAt(L, i, tt) { const P = pushTimes(L), o = L.table[i], z0 = o.position.z; if (tt < P.T[i]) return { p: P.homes[i].clone().setZ(z0), rot: 0, vis: true };
  if (tt < P.F[i]) return { p: P.at(i, tt).setZ(z0), rot: 0, vis: true }; const u = tt - P.F[i], e = P.at(i, P.F[i]), mouth = BAG1.top.clone().setZ(0.2), k = clamp(u / 0.3);
  const p = lerpV(e.clone().setZ(z0), mouth, k); p.z = z0 + (0.2 - z0) * k * k + 0.03 * Math.sin(Math.PI * k); return { p, rot: 1.6 * k, vis: p.z > TOP - 0.04 || k < 0.6 }; }
/** The bottles: grabbed (wrap grip), lifted over the bag, let go, dropped in. Keys per bottle: [reach, grip, over the bag, release]. */
const BOT = [{ home: V3(1.28, 2.47, 0.44), keys: [0.0, 0.16, 0.38, 0.42] }, { home: V3(1.72, 2.49, 0.44), keys: [0.46, 0.7, 0.98, 1.02] }];
const OVER = V3(1.06, 2.46, 0.56);
function bottleAt(i, tt) { const B = BOT[i], [a, g, o, r] = B.keys; if (tt < g) return { p: B.home.clone(), held: false, vis: true }; if (tt < o) { const k = sm(g, o, tt), p = lerpV(B.home, OVER, k); p.z += 0.06 * Math.sin(Math.PI * k); return { p, held: true, vis: true }; }
  if (tt < r) return { p: OVER.clone(), held: true, vis: true }; const u = tt - r, p = OVER.clone(); p.z -= 4.9 * u * u; return { p, held: false, vis: p.z > TOP + 0.02 }; void a; }

function cutTable(ctx, tt, t, d, marks) { const { s, rm } = dayRoom('e203', t, d, { k: 0.1 + 0.45 * clamp(tt / 1.8) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, L = link(rm, bp); setSweat(P, 0.3);
  // the bin: its liner is out (in her hand), so no overflow on it; the old bags still by it
  for (const o of L.overflow) o.visible = false; poseOldBags(bp); rm.noodle.visible = true; rm.tissues.visible = true;
  // the bag on the floor, its mouth at the table's edge; it fills as things go in
  let inBag = 0; L.bottles.forEach((o, i) => { const b = bottleAt(i, tt); o.position.copy(b.p); o.visible = b.vis; if (!b.vis) inBag++; }); L.table.forEach((o, i) => { const b = boxAt(L, i, tt); o.position.copy(b.p); o.rotation.set(0, b.rot, 0); o.visible = b.vis; if (!b.vis) inBag++; });
  const toHer = V3(0.25, 0.6, 0).normalize(), sk = poseSack(bp.newBag, { base: BAG1.base, top: BAG1.top, R: 0.15, rimR: 0.14, fill: 0.35 + 0.12 * inBag, floor: 1, side: toHer, inside: 1 });
  // kneeling at the table's north-west corner, turned to it; leaning further when the left hand reaches the far bottle or the far end of the sweep
  const reachFar = Math.max(seg(tt, 0.46, 0.66) * (1 - seg(tt, 0.85, 1.0)), seg(tt, 1.0, 1.15) * (1 - seg(tt, 1.4, 1.65)) * 0.9), yaw = 0.42 + 0.12 * reachFar;
  const legs = kneelPose(P, { x: 1.12, y: 2.95, yaw, hipZ: 0.44, lean: 0.42 + 0.22 * reachFar, twist: -0.1 + 0.25 * reachFar });
  // her right hand holds the rim on its north-west side (towards her right), so the left hand drops things in over the middle without crossing it
  const RA = 1.2, rimP = sk.rim(RA), rimOut = sk.x.clone().multiplyScalar(Math.cos(RA)).addScaledVector(sk.y, Math.sin(RA)); marks.bagRim = rimGrip(J, 'r', rimP, rimOut, { curl: 0.75 });
  // the left hand: bottle 1, bottle 2, then the sweep
  const A = J.arm.l; let held = null;
  if (tt < 1.05) { const i = tt < 0.44 ? 0 : 1, B = BOT[i], b = bottleAt(i, tt), [a, g] = B.keys; const from = J.arm.l.sh.getWorldPosition(V3()).setZ(0.55);
    if (b.held) { const e = wrapGrip(J, 'l', b.p.clone().add(V3(0, 0, 0.02)), 0.03, from, { curl: 0.95 }); held = e; }
    else if (tt < g) { const k = sm(a - 0.05, g, tt), c = lerpV(i === 0 ? B.home.clone().add(V3(-0.12, 0.12, 0.2)) : OVER.clone().add(V3(0.15, 0.05, 0.05)), B.home.clone().add(V3(0, 0, 0.02)), k); const e = wrapGrip(J, 'l', c, 0.03, from, { curl: 0.35 + 0.6 * k * k }); if (k > 0.98) held = e; }
    else { const e = wrapGrip(J, 'l', OVER.clone().add(V3(0.0, 0, 0.04)), 0.03, from, { curl: 0.25 }); void e; } }
  else if (tt < SW[0][0]) { const k = sm(1.02, SW[0][0], tt), p = lerpV(OVER.clone().add(V3(0.05, 0.05, 0.05)), SW[0][1].clone().add(V3(0, 0, 0.0)), k); p.z = Math.max(TOP, p.z + 0.1 * Math.sin(Math.PI * k)); marks.sweep = sweepHand(J, 'l', p, V3(-1, 0.15, 0)); }
  else { const p = track(SW, tt); if (tt > SW.at(-1)[0]) p.z += 0.12 * sm(SW.at(-1)[0], SW.at(-1)[0] + 0.25, tt); marks.sweep = sweepHand(J, 'l', p, V3(-1, 0.2, 0)); }
  if (held) marks.bottleGrip = held; marks.legs = legs; marks.inBag = inBag;
  // flies over the food boxes until the sweep scatters them
  if (tt < 1.75) flyAt(rm, t, V3(1.52, 2.35, TOP + 0.08), { n: 3, scatter: seg(tt, 1.1, 1.7), r: 0.13 });
  const work = tt < 1.05 ? palmPoint(A) : track(SW, tt), up = seg(tt, 0.4, 0.6) * (1 - seg(tt, 0.85, 1.05)) + 0.8 * seg(tt, 1.62, 1.78), look = lerpV(work, CAMT, 0.3 + 0.6 * up); aimHead(J, look, 0.6); // she talks while she works: the face stays half up towards us face(P, { look, lid: 0.4, lidLo: 0.12, brow: 0.12, browIn: 0.75, smile: -0.2 });
  fitSun(V3(1.35, 2.5, 0.4), 1.6); const C = frame(ctx, { pos: CAMT.toArray(), look: [1.5, 2.55, 0.55], vfov: 60 }); faceMark(marks, C, P); }

// ---- cut 2: the desk, seen from the window side IN FRONT of her (so her face reads while she speaks N03). Items: noodle cup (0.62,0.24) r 0.045 h 0.1 (an EP1
// group: its meshes keep world coords, the group is offset), tissues (0.3,0.66) (0.86,0.66) (0.25,0.2) (room.js meshes placed at their world points).
// The bag stands open ON the desk at her front-left (she set it there), its rim held open by her left hand, so everything goes in over the desk, in front of
// her (no arm across her belly): the cup is carried over and dropped in; the right hand sweeps the two front tissues east along the desk, closes on them and
// drops them in; then she ties it: the left hand gathers the rim into a neck and lifts it, the right fist takes the neck above it and twists; the knot shows.
const DZ = R.desk.top, HOME = { x: 0.6, y: 0.95 }, BAGD = V3(0.95, 0.46, DZ), BH = 0.34, MOUTH = BAGD.clone().setZ(DZ + BH);
const NOO = { home: V3(0.62, 0.24, DZ), keys: [0.0, 0.16, 0.38, 0.41] }, OVER2 = MOUTH.clone().add(V3(-0.03, 0.03, 0.05));
const SW2 = [[0.5, V3(0.24, 0.6, DZ)], [0.62, V3(0.52, 0.6, DZ)], [0.74, V3(0.8, 0.61, DZ)]], GRAB = [0.74, 0.8], CARRY = [0.8, 0.95], LET = 0.96;
const TIS = [V3(0.3, 0.66, DZ + 0.02), V3(0.86, 0.66, DZ + 0.02)], TIE = [1.0, 1.36];
function cutDesk(ctx, tt, t, d, marks) { const { s, rm } = dayRoom('e203', t, d, { k: 0.55 + 0.3 * clamp(tt / 1.4) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, L = link(rm, bp); setSweat(P, 0.32);
  for (const o of [...L.overflow, ...L.table, ...L.bottles]) o.visible = false; poseOldBags(bp); rm.deskChair.position.x = R.chair.x + 0.36;
  // standing at the desk, leaning over it for the far reach (the cup), less for the sweep, upright-ish for the tie
  const lean = 0.3 + 0.3 * seg(tt, 0, 0.14) * (1 - seg(tt, 0.3, 0.42)) + 0.1 * seg(tt, 0.44, 0.54) * (1 - seg(tt, 0.76, 0.9));
  const legs = standPose(P, { x: HOME.x, y: HOME.y, yaw: 0.45 + 0.1 * seg(tt, 0.8, 1.0), lean, height: P.J.standZ - 0.05 - 0.04 * lean });
  // the bag on the desk: open (rim held by the left hand) until the tie, then its neck is gathered and lifted a little, the bag still standing on the desk
  const tieK = seg(tt, TIE[0] + 0.08, TIE[1]), gather = seg(tt, TIE[0], TIE[0] + 0.16), toHer = V3(HOME.x, HOME.y, 0).sub(BAGD.clone().setZ(0)).normalize();
  const top = MOUTH.clone().add(V3(0, 0, 0.07 * gather)), fillN = (n) => 0.55 + 0.1 * n;
  // the noodle cup: grabbed, carried over the bag, let go, falls in (hidden once it is below the rim)
  const [, g, o, r] = NOO.keys; let cup = NOO.home.clone(), cupVis = true; if (tt >= g && tt < o) { const k = sm(g, o, tt); cup = lerpV(NOO.home, OVER2, k); cup.z += 0.08 * Math.sin(Math.PI * k); } else if (tt >= o && tt < r) { cup = OVER2.clone(); } else if (tt >= r) { const u = tt - r; cup = OVER2.clone(); cup.z -= 4.9 * u * u; cupVis = cup.z > MOUTH.z - 0.06; }
  rm.noodle.visible = cupVis; rm.noodle.position.copy(cup.clone().sub(NOO.home));
  let inBag = cupVis ? 0 : 1;
  // the far tissue (0.25,0.2) by the mirror's corner: her fingers take it with the cup (it rides on the cup's rim, in her hand) and it goes in with the cup
  const far = rm.tissues.children[2]; rm.tissues.visible = true; if (tt >= g) { far.position.copy(cup.clone().add(V3(0.035, 0.03, 0.1))); far.visible = cupVis; if (!cupVis) inBag++; } else { far.position.copy(V3(0.25, 0.2, DZ + 0.02)); far.visible = true; }
  // the right hand's path: cup, then to the sweep's start, the sweep east along the desk's front strip, the grab, the carry to over the bag, the drop
  const A = J.arm.r, from = A.sh.getWorldPosition(V3()).setZ(DZ + 0.05); let palm = null;
  if (tt < g) { const k = sm(0, g, tt), c = lerpV(NOO.home.clone().add(V3(-0.1, 0.25, 0.12)), NOO.home.clone().add(V3(0, 0, 0.06)), k); const e = wrapGrip(J, 'r', c, 0.047, from, { curl: 0.3 + 0.55 * k * k, tilt: -0.1 }); if (k > 0.98) marks.cupGrip = e; }
  else if (tt < r) { marks.cupGrip = wrapGrip(J, 'r', cup.clone().add(V3(0, 0, 0.06)), 0.047, from, { curl: 0.85, tilt: -0.1 }); }
  else if (tt < SW2[0][0]) { const k = sm(r, SW2[0][0], tt), p = lerpV(OVER2.clone().add(V3(-0.06, 0.04, 0.02)), SW2[0][1], k); p.z = Math.max(DZ, p.z + 0.06 * Math.sin(Math.PI * k)); marks.sweep = sweepHand(J, 'r', p, V3(1, 0, 0)); }
  else if (tt < GRAB[0]) { const p = track(SW2, tt); marks.sweep = sweepHand(J, 'r', p, V3(1, 0.04, 0)); }
  else if (tt < LET) { // the hand closes on the bunched tissues and carries them over the bag's mouth
    const k = seg(tt, CARRY[0], CARRY[1]), H = lerpV(SW2.at(-1)[1].clone().add(V3(0.02, 0, 0.05)), MOUTH.clone().add(V3(-0.04, 0.04, 0.13)), k); H.z += 0.06 * Math.sin(Math.PI * k);
    palm = fistAt(J, 'r', H, V3(1, -0.6, 0).normalize()); const c = seg(tt, GRAB[0], GRAB[1]); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.45 + 0.6 * c + i * 0.03, 0, A.s)); curlThumb(A.hand.thumb, 0.4 + 0.4 * c, 0.6, A.s); marks.carry = +palm.distanceTo(H.clone().add(V3(0, 0, 0))).toFixed(3); }
  else if (tt < TIE[0] + 0.08) { // let go over the mouth, then the hand comes to the neck
    const k = seg(tt, LET + 0.02, TIE[0] + 0.08), H = lerpV(MOUTH.clone().add(V3(-0.04, 0.04, 0.13)), top.clone().add(V3(0, 0, 0.07)), k); palm = fistAt(J, 'r', H, V3(1, -0.6, 0).normalize()); softHand(A.hand, 0.35, 0.3, 0.4); }
  else { // the right fist closes on the neck above the left hand and twists it a half turn
    const H = top.clone().add(V3(0, 0, 0.07)), fw = toHer.clone().negate().applyAxisAngle(V3(0, 0, 1), 1.6 * seg(tt, TIE[0] + 0.1, TIE[1])), pp = fistAt(J, 'r', H, fw); marks.neckR = +pp.distanceTo(H).toFixed(4); }
  // the tissues: still where they lay until the leading (east) edge of the sweeping hand reaches them, then pushed along with it (bunched at its front), in
  // the closing hand, let go over the mouth, falling in
  const lead = (u) => track(SW2, Math.min(u, GRAB[0])).add(V3(0.06, 0, 0)), Tt = TIS.map((p) => { for (let u = SW2[0][0]; u <= GRAB[0]; u += 0.004) if (lead(u).x >= p.x - 0.03 && Math.abs(lead(u).y - p.y) < 0.09) return u; return Infinity; });
  const handAt = palm ? palm.clone().add(V3(0, 0, -0.03)) : null, rel = MOUTH.clone().add(V3(-0.04, 0.04, 0.09));
  TIS.forEach((p, i) => { const m = rm.tissues.children[i]; let q = p.clone(), vis = true;
    if (tt >= Tt[i] && tt < GRAB[0]) q = V3(lead(tt).x + 0.03 - 0.035 * i, p.y - 0.03 * i, p.z);
    else if (tt >= GRAB[0] && tt < LET) { const pushed = V3(lead(GRAB[0]).x + 0.03 - 0.035 * i, p.y - 0.03 * i, p.z), k = seg(tt, GRAB[0], GRAB[1]); q = handAt ? lerpV(pushed, handAt.clone().add(V3(0.02 * (i ? -1 : 1), 0, 0)), k) : pushed; }
    else if (tt >= LET) { const u = tt - LET; q = rel.clone().add(V3(0.02 * (i ? -1 : 1), 0, -4.9 * u * u)); if (q.z < MOUTH.z - 0.05) { vis = false; inBag++; } }
    m.position.copy(q); m.visible = vis; });
  const sk = poseSack(bp.newBag, { base: BAGD, top, R: 0.15, rimR: 0.14, fill: fillN(inBag), floor: 1, side: toHer, inside: 1 - gather, tie: tieK });
  // the left hand: on the rim's near side holding it open; then it draws the rim together into a neck and holds the neck under the right fist
  const rimP = sk.rim(0), neck = top.clone().add(V3(0, 0, -0.02)); marks.bagRim = rimGrip(J, 'l', lerpV(rimP, neck, gather), toHer, { curl: 0.75 + 0.3 * gather });
  marks.legs = legs; marks.inBag = inBag; marks.tie = +tieK.toFixed(2);
  // she looks at her hands' work, but not all the way down: the face stays half towards the camera (she is talking)
  const CAMD = V3(1.8, 0.12, 1.9), work = (tt < r ? cup : palm ?? neck).clone(), look = work.clone().lerp(CAMD, 0.25 + 0.3 * tieK); aimHead(J, look, 0.6); face(P, { look: work.clone().lerp(CAMD, 0.3 + 0.5 * tieK), lid: 0.42, lidLo: 0.12, brow: 0.1, browIn: 0.8, smile: -0.25 });
  fitSun(V3(0.7, 0.6, 0.9), 1.4); const C = frame(ctx, { pos: CAMD.toArray(), look: [0.6, 0.5, 1.0], vfov: 74 }); faceMark(marks, C, P); marks.bagScr = onScreen(C, top); marks.bagW = top.toArray().map((v) => +v.toFixed(3)); }

// ---- cut 3: out through the entry door, seen from the building corridor. The three tied bags hang from her LEFT fist (the hinge side, clear of the swinging
// door and of the east jamb); her right hand turns the inner knob and pushes, lets go, and the door swings on out; she walks out and along the corridor.
const CAM_LOOK = V3(0.7, 4.7, 0.8), OUT = pathOf([[0.8, 3.98, 0], [0.8, 4.55, 0], [1.0, 4.88, 0], [1.3, 4.98, 0]]);
function cutDoor(ctx, tt, t, d, marks) { const { s, rm } = dayRoom('e203', t, d, { k: 0.85 + 0.15 * seg(tt, 0.6, 1.7) }), P = s.people.nara, J = P.J, bp = s.sets.bprops, L = link(rm, bp); setSweat(P, 0.35);
  for (const o of [...L.overflow, ...L.table, ...L.bottles]) o.visible = false; rm.noodle.visible = false; rm.tissues.visible = false; bp.liner.visible = true;
  const push = seg(tt, 0.0, 0.3), open = 0.1 + 0.14 * push + 0.62 * seg(tt, 0.32, 0.85); entryDoor(rm, open);
  const sW = clamp(0.85 * (tt - 0.06), 0, OUT.len), g = walk(P, OUT, Math.max(0, sW), { stride: 0.56, arms: false }); setSweat(P, 0.35);
  const fw = g.dir, lf = V3(-fw.y, fw.x, 0), sh = J.arm.l.sh.getWorldPosition(V3()), fist = sh.clone().addScaledVector(lf, 0.05).addScaledVector(fw, 0.05).setZ(sh.z - 0.5), pp = fistAt(J, 'l', fist, fw);
  // the bags, gathered in the fist and hanging one behind another (front to back), swinging a little with her step
  const sway = 0.05 * Math.sin(sW * Math.PI / 0.56); [bp.newBag, ...bp.oldBags].forEach((b, i) => { const off = fw.clone().multiplyScalar((1 - i) * 0.11).addScaledVector(lf, 0.02 * (i - 1)), top = pp.clone().add(V3(0, 0, -0.03)).addScaledVector(off, 0.15);
    poseSack(b, { base: top.clone().add(off).addScaledVector(fw, -sway * (1 + 0.3 * i)).add(V3(0, 0, -0.36 + 0.02 * i)), top, R: i ? 0.13 : 0.15, fill: 0.95, tie: 1, side: lf }); });
  marks.fist = +pp.distanceTo(fist).toFixed(3);
  // the right hand on the inner knob (palm towards the door, the knob in the curled fingers) while she turns it and pushes; then it swings free
  const A = J.arm.r; if (tt < 0.34) { const kn = knobWorld(rm, true), q = L.pivot.getWorldQuaternion(new THREE.Quaternion()), toDoor = V3(0, 1, 0).applyQuaternion(q), hinge = V3(-1, 0, 0).applyQuaternion(q), target = kn.clone().addScaledVector(toDoor, -0.03);
    const fing = hinge.clone().multiplyScalar(0.55).add(V3(0, 0, -0.75)).normalize(); let Wp = target.clone().addScaledVector(fing, -0.05).addScaledVector(toDoor, -0.013), pole = elbowOut(J, 'r', 0.35, 0.35);
    for (let it = 0; it < 4; it++) { solveArm(J, 'r', Wp, pole, fing, toDoor); Wp.sub(palmPoint(A).sub(target)); } solveArm(J, 'r', Wp, pole, fing, toDoor); A.hand.fingers.forEach((f, i) => curlFinger(f, 0.95 + i * 0.05, 0, A.s)); curlThumb(A.hand.thumb, 0.7, 0.8, A.s);
    marks.knob = +palmPoint(A).distanceTo(target).toFixed(4); marks.knobCentre = +palmPoint(A).distanceTo(kn).toFixed(4); }
  else { const sh2 = A.sh.getWorldPosition(V3()), a = Math.sin(sW * Math.PI / 0.56), k = seg(tt, 0.34, 0.6); solveArm(J, 'r', sh2.clone().addScaledVector(lf, -0.06).addScaledVector(fw, 0.12 * (1 - k) - 0.08 * a * k).add(V3(0, 0, -0.5 + 0.15 * (1 - k))), sh2.clone().addScaledVector(lf, -0.3).add(V3(0, 0, -0.2)), V3(0, 0, -1), lf.clone()); softHand(A.hand, 0.4, 0.3); }
  const cam = V3(3.6, 5.5, 1.8); aimHead(J, tt < 0.45 ? knobWorld(rm, true).add(V3(0, 0.3, 0.4)) : cam.clone().lerp(V3(1.8, 5.0, 1.0), 0.6), 0.55); face(P, { look: tt < 0.45 ? cam.clone().add(V3(-1, -0.6, -0.4)) : cam, lid: 0.45, lidLo: 0.12, brow: 0.15, browIn: 0.8, smile: -0.25 });
  marks.walk = g.errs; marks.door = +open.toFixed(3);
  fitSun(V3(0.9, 4.6, 0.9), 1.6, V3(0.12, 0.3, 1).normalize()); const C = frame(ctx, { pos: cam.toArray(), look: CAM_LOOK.toArray(), vfov: 52 }); faceMark(marks, C, P); const bw = bp.newBag.ears.getWorldPosition(V3()).add(V3(0, 0, -0.2)); marks.bagsScr = onScreen(C, bw); marks.bagsW = bw.toArray().map((v) => +v.toFixed(3)); }

/** e203: three cuts on one clock (cut times scale with the shot's length d; written for 5.0 s). */
export function e203(ctx, t, d) { const tt = t * 5.0 / d, marks = {};
  if (tt < 1.75) { cutTable(ctx, tt, t, d, marks); marks.cut = 'table'; } else if (tt < 3.15) { cutDesk(ctx, tt - 1.75, t, d, marks); marks.cut = 'desk'; } else { cutDoor(ctx, tt - 3.15, t, d, marks); marks.cut = 'door'; }
  return marks; }
void THREE; void makeSack; void fistAt;
