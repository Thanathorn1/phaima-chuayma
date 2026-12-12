// NARA REUNION EP2, part A: e212 the bathroom (15:35–15:55). Twenty minutes in three beats, each its own picture (a cut between them hides the tool change):
//   A the basin: the sponge spirals in from the rim to the drain under her right palm (the grime goes only where it passed), her left hand on the rim;
//   B the floor: the long-handled floor brush in both hands, four push strokes fanned towards the shower drain, a clean swath with suds behind each;
//   C the rinse: the bucket hanging by its bail from her left hand, her right hand lifting its base; the poured water runs to the drain and takes the suds.
// Same yellow gloves as e211. Every pose and every bit of dirt is a function of the shot's time: the tool paths in a-bath.js pose the tools and erase the dirt.
import { dayRoom } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { face, setSweat } from '/pp/cast.js';
import { V3, clamp, aimHead, standPose } from '/pp/rig.js';
import { bath, BATH, basinZ, basinN, spongeXY, basinLook, floorBrushAt, floorLook, SCRUB, POUR_AT, bathDoor, poseFloorBrush, bucketHang, pourStream } from '/pp/a-bath.js';
import { sm, axesOf, yawTo, wp, orth, gripAt, palmAt, extentBody, isArm, reachLean } from '/pp/a-pose.js';

const f4 = (x) => +(+x).toFixed(4);
/** Nominal beat times for a 4.0 s shot (a longer or shorter cut scales them). */
const NOM = 4.0, A_END = 1.35, B_END = 2.8;
const sideOf = (fw) => V3(-fw.y, fw.x, 0);

// ---- A: the basin -------------------------------------------------------------------------------------------------------------------------------------
const STAND_A = { x: 4.12, y: 3.47, yaw: Math.PI };
function beatA(P, B, T) { const J = P.J, s = sm(0.05, A_END - 0.05, T) * 0.35 + clamp((T - 0.05) / (A_END - 0.1)) * 0.65; basinLook(s); floorLook(0);
  // the sponge: its long side along the spiral (where the bowl curves least), its foam squeezed onto the porcelain
  // a flat sponge on a curved bowl: its plane is fitted to the porcelain under its four corners (the two diagonals), then lifted just until no corner is
  // under the porcelain; the gap left at its centre is reported (the squeezed foam fills it)
  const c = spongeXY(s); c.z = basinZ(c.x, c.y); const c2 = spongeXY(Math.min(1, s + 0.004)), dir0 = c2.clone().sub(c).setZ(0).lengthSq() > 1e-9 ? c2.sub(c).setZ(0).normalize() : V3(1, 0, 0);
  let n = basinN(c.x, c.y), tan, Y, corners; const CN = [[0.05, 0.032], [-0.05, -0.032], [-0.05, 0.032], [0.05, -0.032]];
  for (let it = 0; it < 3; it++) { tan = orth(dir0, n); Y = n.clone().cross(tan); const on = CN.map(([a, b]) => { const p = c.clone().addScaledVector(tan, a).addScaledVector(Y, b); return p.setZ(basinZ(p.x, p.y)); }); const m = on[0].clone().sub(on[1]).cross(on[2].clone().sub(on[3])).normalize(); if (m.z < 0) m.negate(); n = m; }
  tan = orth(dir0, n); Y = n.clone().cross(tan); corners = CN.map(([a, b]) => c.clone().addScaledVector(tan, a).addScaledVector(Y, b));
  let lift = 0; for (const p of corners) { const pen = (basinZ(p.x, p.y) - p.z) * n.z; if (pen > lift) lift = pen; }
  B.sponge.position.copy(c).addScaledVector(n, 0.0005 + lift); B.sponge.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tan, Y, n)); B.sponge.updateMatrixWorld(true);
  const top = B.sponge.position.clone().addScaledVector(n, 0.034), fingers = orth(V3(-0.15, 1, 0), n), brace = V3(3.95, 3.838, BATH.basin.top + 0.002);
  const pose = (lean) => standPose(P, { ...STAND_A, lean, twist: 0.12, side: -0.04, pelvisX: 0.06 });
  const L = reachLean(J, pose, [['r', top.clone().addScaledVector(fingers, -0.046)], ['l', brace.clone().add(V3(0, -0.046, 0))]], { from: 0.18, to: 0.8 }); pose(L.lean);
  const shR = wp(J.arm.r.sh), shL = wp(J.arm.l.sh), errR = palmAt(J, 'r', top, n.clone().negate(), fingers, shR.clone().add(V3(0.35, -0.1, -0.35)), { curl: 0.32 }), errL = palmAt(J, 'l', brace, V3(0, 0, -1), V3(0.1, 1, 0), shL.clone().add(V3(-0.35, -0.1, -0.35)), { curl: 0.55 });
  aimHead(J, c, 0.8); face(P, { look: c, lid: 0.3, squint: 0.2, brow: -0.15, browIn: 0.4 });
  fitSun(V3(4.1, 3.8, 0.8), 1.2); const cam = { pos: [4.8, 3.8, 1.62], look: [4.06, 3.9, 0.84], vfov: 52 };
  const belly = extentBody(P, 'y', 1, 9, (v) => v.z > 0.66 && v.z < 0.9 && v.x > 3.85 && v.x < 4.35);
  return { cam, k: 0.35 * s, m: { beat: 'A', s: f4(s), lean: f4(L.lean), reachShort: f4(L.short), palmR: f4(errR), palmL: f4(errL), spongeLift: f4(lift), bellyY: f4(belly), basinFront: 3.82 } }; }

// ---- B: the floor ---------------------------------------------------------------------------------------------------------------------------------------
function beatB(P, B, T) { const J = P.J, u = clamp((T - A_END) / (B_END - A_END)), s = sm(0, 1, u) * 0.25 + u * 0.75, q = floorBrushAt(s); basinLook(1); floorLook(0.5, { phase: 'scrub', s });
  const d0 = BATH.drain.clone().sub(SCRUB.at).setZ(0).normalize(), lf0 = sideOf(d0), turn = Math.atan2(d0.x * q.dir.y - d0.y * q.dir.x, d0.dot(q.dir));
  const feet = { l: SCRUB.at.clone().addScaledVector(lf0, 0.15).addScaledVector(d0, 0.06), r: SCRUB.at.clone().addScaledVector(lf0, -0.13).addScaledVector(d0, -0.16) };
  const yaw = yawTo(d0) + 0.55 * turn, { fw } = axesOf(yaw), lf = sideOf(fw);
  // the handle comes back to a point in front of her middle that goes out with the push
  const toward = SCRUB.at.clone().addScaledVector(fw, 0.3 + 0.16 * q.out).addScaledVector(lf, 0.03).setZ(1.0 - 0.08 * q.out), H = poseFloorBrush(q.p, toward), Lh = toward.distanceTo(H.pivot);
  const G1 = H.at(Math.min(1.17, Lh)), G2 = H.at(Math.min(1.17, Lh) - 0.27), D = H.h.clone().negate();
  const pose = (lean) => standPose(P, { x: SCRUB.at.x, y: SCRUB.at.y, yaw, lean, twist: 0.2 * turn, feet, pelvisX: 0.04 });
  const L = reachLean(J, pose, [['l', G1], ['r', G2]], { from: 0.16 + 0.1 * q.out, to: 0.75 }); pose(L.lean);
  const shL = wp(J.arm.l.sh), shR = wp(J.arm.r.sh);
  const errL = gripAt(J, 'l', G1, D, orth(lf.clone().negate().addScaledVector(fw, 0.6), D), shL.clone().addScaledVector(lf, 0.3).addScaledVector(fw, -0.2).add(V3(0, 0, -0.35)), { curl: 0.92 });
  const errR = gripAt(J, 'r', G2, D, orth(lf.clone().addScaledVector(fw, 0.6), D), shR.clone().addScaledVector(lf, -0.35).addScaledVector(fw, -0.1).add(V3(0, 0, -0.35)), { curl: 0.92 });
  aimHead(J, q.p, 0.7); face(P, { look: q.p, lid: 0.3, squint: 0.25, brow: -0.2, browIn: 0.5 });
  fitSun(V3(4.5, 3.4, 0.4), 1.3); const cam = { pos: [5.15, 2.68, 1.98], look: [4.42, 3.42, 0.42], vfov: 70 };
  // the bristles stand on the floor: the head's lowest corner height (0 = touching)
  const toe = extentBody(P, 'x', 1, 9, (v) => v.z < 0.15);
  return { cam, k: 0.35 + 0.45 * s, m: { beat: 'B', s: f4(s), out: f4(q.out), lean: f4(L.lean), reachShort: f4(L.short), gripL: f4(errL), gripR: f4(errR), handleTilt: f4(B.fb.userData.stick.rotation.x), toeX: f4(toe) } }; }

// ---- C: the rinse -----------------------------------------------------------------------------------------------------------------------------------------
const STAND_C = V3(3.79, 3.14, 0), DIR_C = POUR_AT.clone().sub(STAND_C).setZ(0).normalize();
function beatC(P, B, T) { const J = P.J, u = T - B_END, tilt = 0.12 + 1.13 * sm(0.1, 0.55, u) - 0.5 * sm(0.95, 1.2, u), flow = sm(0.42, 0.58, u) * (1 - sm(0.95, 1.12, u)), w = sm(0.45, 1.2, u); basinLook(1);
  const fw = DIR_C, lf = sideOf(fw), yaw = yawTo(fw), G = STAND_C.clone().addScaledVector(fw, 0.66 + 0.03 * sm(0.1, 0.55, u)).addScaledVector(lf, 0.1).setZ(0.86 + 0.04 * Math.sin(Math.PI * clamp(u / 1.2)));
  // she aims the pour: the bucket (and her hands) shift in plan until the stream lands on POUR_AT, the start of the water's run to the drain
  // (the shift is found at the full pouring tilt and eased in while she tips the bucket, so before and after the pour she holds it where she naturally would)
  { const b0 = bucketHang(G, Math.atan2(fw.y, fw.x), 1.25), l0 = b0.lip.clone().addScaledVector(fw, 0.8 * Math.sqrt(2 * b0.lip.z / 9.8)).setZ(0); G.addScaledVector(POUR_AT.clone().sub(l0).setZ(0), sm(0.1, 0.5, u)); }
  const bk = bucketHang(G, Math.atan2(fw.y, fw.x), tilt), land = pourStream(bk.lip, fw, 0.8, flow); floorLook(0.9, { phase: 'rinse', w });
  // her right hand steadies the bucket's right side while it is near upright, then slides under the back of its base to tip it
  const bar0 = V3(0, 1, 0).applyQuaternion(bk.q), under = sm(0.3, 0.55, u), handC = bk.side.clone().lerp(bk.base, under), handN = bar0.clone().lerp(bk.up, under).normalize(), handF = V3(0, 0, -1).lerp(bk.O.clone().sub(bk.base), under);
  const feet = { l: STAND_C.clone().addScaledVector(lf, 0.16).addScaledVector(fw, 0.04), r: STAND_C.clone().addScaledVector(lf, -0.14).addScaledVector(fw, -0.12) };
  const pose = (lean) => standPose(P, { x: STAND_C.x, y: STAND_C.y, yaw, lean, twist: 0.08, feet, pelvisX: 0.08 });
  const L = reachLean(J, pose, [['l', G.clone().add(V3(0, 0, 0.06))], ['r', handC.clone().addScaledVector(handN, -0.05)]], { from: 0.3, to: 0.95 }); pose(L.lean);
  const shL = wp(J.arm.l.sh), shR = wp(J.arm.r.sh), bar = V3(0, 1, 0).applyQuaternion(bk.q);
  const errL = gripAt(J, 'l', G, bar.dot(lf) > 0 ? bar : bar.clone().negate(), V3(0, 0, -1).addScaledVector(fw, 0.25), shL.clone().addScaledVector(lf, 0.35).add(V3(0, 0, -0.2)), { r: 0.011, curl: 0.95 });
  const errR = palmAt(J, 'r', handC, handN, orth(handF, handN), shR.clone().addScaledVector(lf, -0.4).add(V3(0, 0, -0.3)), { curl: 0.4 });
  const look = flow > 0.1 ? land : bk.lip; aimHead(J, look, 0.75); face(P, { look, lid: 0.28, squint: 0.15, brow: -0.1, browIn: 0.35 });
  fitSun(V3(4.4, 3.3, 0.4), 1.3); const cam = { pos: [5.0, 2.78, 2.4], look: [4.2, 3.3, 0.4], vfov: 72 };
  // the bucket must not go into her legs or belly: the nearest of her vertices to the bucket's axis, minus its radius
  return { cam, k: 0.8 + 0.2 * w, m: { beat: 'C', tilt: f4(tilt), flow: f4(flow), w: f4(w), lean: f4(L.lean), reachShort: f4(L.short), gripL: f4(errL), palmR: f4(errR), land: [f4(land.x), f4(land.y)], pourAt: [POUR_AT.x, POUR_AT.y], bucketBody: f4(bodyGap(P, bk)), leafGap: f4(extentBody(P, 'y', -1, 7, (v) => v.x > 3.72 && v.x < 4.62 && v.z < 2.0) - 2.72) } }; }
/** Clearance between the bucket's side (a cylinder r ≈ 0.16 from its base up 0.3) and her body's vertices (sampled). Negative: the bucket is inside her. */
function bodyGap(P, bk) { let m = 9; P.root.updateWorldMatrix(true, true); const v = V3(); P.root.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || o.material?.isShaderMaterial || isArm(P.J, o)) return; if (wp(o).distanceTo(bk.O) > 1.2) return; const p = o.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const r = v.clone().sub(bk.O), a = r.dot(bk.up); if (a < -0.02 || a > 0.31) continue; const rad = r.addScaledVector(bk.up, -a).length() - 0.16; if (rad < m) m = rad; } }); return m; }

export function e212(ctx, t, d) { const T = t * NOM / Math.max(0.5, d), B = bath(); let k = T < A_END ? 0 : T < B_END ? 0.35 : 0.8;
  // the room state needs k before the pose; each beat's own k is set from the same tool path below (clamped below 1 so this shot draws its own looks)
  const kA = T < A_END ? 0.35 * (sm(0.05, A_END - 0.05, T) * 0.35 + clamp((T - 0.05) / (A_END - 0.1)) * 0.65) : null; if (kA != null) k = kA;
  const { s, rm } = dayRoom('e212', t, d, { cast: ['nara'], k: Math.min(0.999, Math.max(0.001, k)) }), P = s.people.nara; setSweat(P, 0.68); B.gloves(true); bathDoor(rm, 1);
  const r = T < A_END ? beatA(P, B, T) : T < B_END ? beatB(P, B, T) : beatC(P, B, T); B.fb.visible = true;
  // dev views (the 'e212z' sub-shot only): another camera, optionally without her
  const dev = globalThis.__aDev; if (dev?.hide) P.root.visible = false; frame(ctx, dev?.cam ?? r.cam); return { task: 'bathroom', k: f4(r.k), ...r.m }; }
