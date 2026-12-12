// EP2 part F (owner 2026-11-14: "when she done clean before take a shower we feel hungry and go eat ร้านบะหมี่ แล้วนางก็ย้อนนึกถึงตอนที่บอลเคยนั่งป้อนบะหมี่เธอ
// so ค่าความเครียด gain"). Three shots between the clean room (e214) and the shower (e215):
//   n201 (18:10–18:25) hungry: in the clean room at dusk her hand goes to her stomach and she glances at the door; then the noodle shop (f-noodle.js, built at
//        x = +80): she sits on a stool in her sweaty sage tee, the bowl in front of her, and lifts egg noodles with her chopsticks out of the steaming soup.
//   n202 (memory, sepia) the same table years ago: teen Ball feeds teen Nara noodles with his chopsticks, his other hand cupped under them; she laughs, opens
//        her mouth, takes the bite; he smiles. Tender, nonsexual.
//   n203 (18:30–18:45) back now: alone at the same table, the noodles stop halfway, she stares at the empty red stool where he sat; her eyes drop, brows knit.
// No voice here (no lines exist); her mouth stays closed except to eat. The HUD (clock, BMI, kcal, the stress meter climbing) is drawn by the wrapper.
// Contacts are solved and reported in marks (metres): the chopstick tips on their target, the sticks through the finger pads (by construction) and their
// miss at the thumb web, the noodles at her lips (in front of them, never through her face), palms on the table/belly, the belly clear of the table edge.
import { show, frame, fitSun, V3 } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, sitPose, solveArm, softHand, flatHand, aimHead, lipFrame, clamp } from '/pp/rig.js';
import { HEAD, seg, lerpV, lapHand } from '/pp/shots.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { SHOP, OX, soupZ, chopGrip, hang, steam } from '/pp/f-noodle.js';

const fwOf = (P) => V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), leftOf = (P) => { const f = fwOf(P); return V3(-f.y, f.x, 0); };
const shoulder = (P, k) => V3().setFromMatrixPosition(P.J.arm[k].sh.matrixWorld);
/** The sepia of the EP1 memories (same filter as shots-ep1 memoryGrade), drawn over the frame already on the canvas. */
function memoryGrade(ctx, a = 1) { if (a <= 0.001) return; ctx.save(); ctx.globalAlpha = a; ctx.filter = 'sepia(0.55) saturate(0.8) brightness(1.06) contrast(0.92)'; ctx.drawImage(ctx.canvas, 0, 0); ctx.filter = 'none'; const g = ctx.createRadialGradient(540, 960, 500, 540, 960, 1150); g.addColorStop(0, 'rgba(40,24,10,0)'); g.addColorStop(1, 'rgba(40,24,10,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); ctx.restore(); }
const flash = (ctx, a) => { if (a <= 0.001) return; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#fff4dc'; ctx.fillRect(0, 0, 1080, 1920); ctx.restore(); };

/** The most forward point of the torso (the tee) at height z and lateral offset lat (her left +), in world space. */
function torsoFront(P, z, lat) { const m = P.J.chest.children[0]; m.updateWorldMatrix(true, false); const pa = m.geometry.attributes.position, fw = fwOf(P), lf = leftOf(P), o = P.root.position, v = V3(); let best = null, bd = -1;
  for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.z - z) > 0.02) continue; const l = v.clone().sub(o).dot(lf); if (Math.abs(l - lat) > 0.025) continue; const f = v.clone().sub(o).dot(fw); if (f > bd) { bd = f; best = v.clone(); } } return best; }
/** Lowest / most-forward point of a group's meshes (world), for contact checks. */
function extreme(obj, score) { obj.updateWorldMatrix(true, true); let best = null, bs = -Infinity; const v = V3(); obj.traverse((m) => { if (!m.isMesh || !m.visible || m.material?.isShaderMaterial) return; const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 2) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); const s = score(v); if (s > bs) { bs = s; best = v.clone(); } } }); return { p: best, s: bs }; }
/** How close the body (tee + pants) comes to the table's near edge: positive = clear (metres). */
function bellyClear(P, edgeY, sign = 1) { const P0 = P.J.chest.children[0], P1 = P.J.pelvis.children[0]; let worst = Infinity; for (const m of [P0, P1]) { m.updateWorldMatrix(true, false); const pa = m.geometry.attributes.position, v = V3(); for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); if (v.z < SHOP.top - 0.07 || v.z > SHOP.top + 0.25) continue; worst = Math.min(worst, sign * (v.y - edgeY)); } } return +worst.toFixed(4); }
/** Nearest distance from a set of world points to a person's head surface (its skin mesh): positive = in front of the face, never through it. */
function headClear(P, pts) { const m = P.J.head.children.find((c) => c.isMesh && c.geometry.attributes.position.count > 2000) ?? P.J.head.children[0]; m.updateWorldMatrix(true, false); const pa = m.geometry.attributes.position, v = V3(), ctr = V3().setFromMatrixPosition(P.J.head.matrixWorld); let best = Infinity;
  for (const p of pts) { const dir = p.clone().sub(ctr), dl = dir.length(); dir.normalize(); let rr = 0, bd = -1; for (let i = 0; i < pa.count; i += 3) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).sub(ctr); const c = v.dot(dir) / v.length(); if (c > bd) { bd = c; rr = v.length(); } } best = Math.min(best, dl - rr); } return +best.toFixed(4); }

/** How far a hand stays outside the props it rests among (metres, positive = clear; null = nothing of the hand that low): his bowl's wall, the other bowl and
 * the chopstick tube with the sticks standing in it (to 0.235 above the top). */
function propClear(wr) { wr.updateWorldMatrix(true, true); const v = V3(), out = { bowlB: Infinity, bowlN: Infinity, tube: Infinity }, cyl = [['bowlB', BOWL_B, 0.09, 0.075], ['bowlN', SHOP.bowlN, 0.09, 0.075], ['tube', V3(OX + 0.3, SHOP.table.y - 0.08, 0), 0.03, 0.235]];
  wr.traverse((m) => { if (!m.isMesh || !m.visible) return; const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 2) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); for (const [k, c, r, h] of cyl) if (v.z < SHOP.top + h) out[k] = Math.min(out[k], Math.hypot(v.x - c.x, v.y - c.y) - r); } });
  for (const k in out) out[k] = +out[k].toFixed(4); return out; }
/** Where a world point lands on screen (px), for the HUD-overlap check. */
const scr = (C, p) => C.math.toScreen(C.math.toCam(p.toArray())).map((x) => Math.round(x));
/** Seat a person on a shop stool. */
const seatOn = (P, at, o = {}) => { const e = sitPose(P, { x: at.x, y: at.y, seat: SHOP.seat, yaw: at.yaw + (o.yaw ?? 0), lean: o.lean ?? 0.18, twist: o.twist ?? 0, side: o.side ?? 0 }); P.root.updateMatrixWorld(true); return e; };
/** A palm flat on the table top at world point W (the palm's centre), fingers along fwd. Returns the palm's miss above the top (metres, ≥ 0 means not through). */
function tableHand(P, k, at, fwd, o = {}) { const J = P.J, A = J.arm[k], sh = shoulder(P, k), lf = leftOf(P), out = lf.clone().multiplyScalar(k === 'l' ? 1 : -1), pole = sh.clone().addScaledVector(out, 0.4).add(V3(0, 0, -0.25)).addScaledVector(fwOf(P), -0.1);
  let W = at.clone().addScaledVector(fwd, -0.046).add(V3(0, 0, 0.016)), lo = null; for (let it = 0; it < 3; it++) { solveArm(J, k, W, pole, fwd, V3(0, 0, -1)); softHand(A.hand, o.c ?? 0.16, 0.18, 0.4); lo = extreme(A.wr, (v) => -v.z); W = W.clone().add(V3(0, 0, SHOP.top + 0.001 - lo.p.z)); }
  return +(lo.p.z - SHOP.top).toFixed(4); }

/** The shop's light at dusk: the stage's own values (reset by show every frame), warm and low; the bulbs light the table. */
function shopStage(cast, dk = 0.55) { const s = show({ where: 'noodle', cast, sky: '#4a4060', mood: 'day', dayK: dk }); s.sun.color.set('#ffb27a'); s.sun.intensity = 0.55 + 0.4 * dk; s.hemi.intensity = 0.62 + 0.25 * dk; s.amb.intensity = 0.34; return s; }

// ---- n201: hungry, then the shop -----------------------------------------------------------------------------------------------------------------------
const ROOM_END = 1.25, NX = 2.14, NY = 2.6, DX = NX - 1.78; // her stand point in the room and the camera's matching shift
function hungryRoom(ctx, t, d) { const { s } = dayRoom('n201', t, d, { cast: ['nara'] }), P = s.people.nara, J = P.J; setSweat(P, 1);
  // she stands in the clear floor between the low table (x ≤ 1.8) and the bed / basket (x ≥ 2.5), not inside the table's footprint (review r2), and north
  // of part C's sheet hamper at the bed's foot (x 1.98–2.37, y 1.92–2.32, top 0.55)
  standPose(P, { x: NX, y: NY, yaw: Math.PI + 0.12, lean: 0.03 }); const fw = fwOf(P), lf = leftOf(P);
  // the right arm hangs OUTSIDE the hip (the default rest pose sank 3 cm into her side): wrist beside the thigh's outer side, palm toward it
  { const shR = shoulder(P, 'r'), rt = lf.clone().negate(); solveArm(J, 'r', shR.clone().addScaledVector(rt, 0.19).addScaledVector(fw, 0.04).add(V3(0, 0, -0.46)), shR.clone().addScaledVector(rt, 0.3).addScaledVector(fw, -0.3).add(V3(0, 0, -0.2)), V3(0.0, 0, -1).addScaledVector(rt, 0.12).normalize(), lf); softHand(J.arm.r.hand, 0.3, 0.25, 0.4); }
  // her left palm on her stomach, a small slow rub; the right arm hangs
  const rub = Math.sin(t * 5.2), bz = 0.93 + 0.008 * rub, B = torsoFront(P, bz, 0.03 + 0.012 * rub), hd = lf.clone().multiplyScalar(-0.9).add(V3(0, 0, -0.35)).normalize(), A = J.arm.l, sh = shoulder(P, 'l');
  const W = B.clone().addScaledVector(fw, 0.016).addScaledVector(hd, -0.046); solveArm(J, 'l', W, sh.clone().addScaledVector(lf, 0.35).addScaledVector(fw, -0.15).add(V3(0, 0, -0.35)), hd, fw.clone().negate()); flatHand(A.hand); softHand(A.hand, 0.12, 0.15, 0.5);
  const palm = V3().setFromMatrixPosition(A.wr.matrixWorld).addScaledVector(hd, 0.046), h = HEAD(P), door = V3(0.75, 4.1, 1.05), look = t < 0.62 ? lerpV(B, B, 0) : lerpV(B, door, seg(t, 0.62, 0.95));
  aimHead(J, look, 0.75); face(P, { look, lid: 0.28 - 0.08 * seg(t, 0.62, 0.95), brow: 0.25 + 0.15 * seg(t, 0.2, 0.5), browIn: 0.35, smile: -0.05 });
  fitSun(V3(1.7, 2.3, 0.9), 2.4); frame(ctx, { pos: lerpV(V3(2.52 + DX, 4.02, 1.5), V3(2.46 + DX, 3.95, 1.49), seg(t, 0, ROOM_END)).toArray(), look: [1.66 + DX, 2.2 + (NY - 2.45), 1.22], vfov: 62 - 2 * seg(t, 0, ROOM_END) }); // her face below the HUD panel, the clean room behind her void h;
  // the low table's top spans x 1.2–1.8, y 2.13–2.57, z ≤ 0.34: how far her body (anything below the top's height) stays east of it, positive = clear
  const lowT = extreme(P.root, (v) => (v.z < 0.36 && v.y > 2.1 && v.y < 2.6 ? -v.x : -Infinity)), hamper = extreme(P.root, (v) => (v.z < 0.57 && v.x > 1.96 && v.x < 2.39 ? -v.y : -Infinity));
  return { W: { h: HEAD(P).toArray().map((x) => +x.toFixed(3)), palm: palm.toArray().map((x) => +x.toFixed(3)) }, beat: 'room', lowTableGap: lowT.p ? +(lowT.p.x - 1.8).toFixed(4) : null, hamperGap: hamper.p ? +(hamper.p.y - 2.32).toFixed(4) : null, palmOnBelly: +palm.distanceTo(B.clone().addScaledVector(fw, 0.013)).toFixed(4) }; }

/** Adult Nara at the shop table with her chopsticks: tip height lift (0 in the soup … 1 high), lean; returns marks. */
function naraEating(s, t, { lift = 0, lean = 0.22, toward = 0, look = null, expr = {}, lap = false, yaw = 0 } = {}) { const P = s.people.nara, J = P.J, set = s.sets.noodle; setSweat(P, 1); seatOn(P, SHOP.nara, { lean, yaw });
  const bowl = set.bowlN; bowl.visible = true; bowl.position.copy(SHOP.bowlN); bowl.rotation.set(0, 0, 0.4);
  const base = SHOP.bowlN.clone().add(V3(0.012, 0.0, soupZ() - SHOP.top + 0.004)), tip = base.clone().add(V3(0.0, 0.06 * toward, 0.16 * lift + 0.05 * toward));
  const sh = shoulder(P, 'r'), D = V3(0.32, -0.55 - 0.2 * lift, -0.8 + 0.3 * lift + 0.25 * toward).normalize(), pole = sh.clone().add(V3(-0.45, 0.1, -0.3));
  const g = chopGrip(P, 'r', tip, D, V3(-0.1, 0.35, 1).normalize(), pole, set.sticks, { open: lift > 0.04 ? 0 : 0.5 });
  // noodles hang from the tips back into the soup, only once lifted clear of it
  const n = lift > 0.04 ? 7 : 0, ends = (i) => base.clone().add(V3(-0.02 + 0.007 * i, (i % 3 - 1) * 0.012, -0.006)); hang(set.strands, g, ends, { n, sag: 0.008 + 0.02 * (1 - lift) });
  let palmZ = null; if (lap) lapHand(P, 'l'); else palmZ = tableHand(P, 'l', V3(OX + 0.17, 0.98, SHOP.top), V3(-0.2, -1, 0).normalize());
  const L = look ?? g.Tu.clone().lerp(g.Tl, 0.5); aimHead(J, L, 0.8); face(P, { look: L, lid: 0.25, ...expr });
  steam(set.steamN, SHOP.bowlN.clone().setZ(soupZ()), t, { r: 0.045, h: 0.26, size: 0.055, rate: 0.5, a: 0.2 });
  steam(set.steamPot, SHOP.pot.clone().setZ(1.13), t, { r: 0.12, h: 0.75, size: 0.18, rate: 0.32, a: 0.32, seed: 3 });
  return { grip: g.grip, leftPalmAboveTop: palmZ, bellyClear: bellyClear(P, SHOP.table.y + SHOP.half, 1), tipsAboveSoup: +((g.Tu.z + g.Tl.z) / 2 - soupZ()).toFixed(4), g }; }

function shopN201(ctx, t) { const s = shopStage(['nara'], 0.6), u = t - ROOM_END, lift = seg(u, 0.55, 1.5), bob = 0.08 * Math.sin(Math.max(0, u - 1.5) * 4.2) * seg(u, 1.5, 1.8), happy = seg(u, 1.3, 1.9);
  const m = naraEating(s, t, { lift: lift + bob, lean: 0.2, lap: false, expr: { lid: 0.12 - 0.12 * happy, lidLo: 0.12 * happy, brow: 0.2 + 0.25 * happy, smile: 0.15 + 0.55 * happy } });
  fitSun(V3(OX, 1.0, 0.9), 2.6); const k = seg(u, 0.0, 1.7), cam0 = { pos: lerpV(V3(OX - 0.35, -2.4, 1.55), V3(OX + 0.45, -0.5, 1.25), k).toArray(), look: lerpV(V3(OX - 0.6, 1.6, 1.3), V3(OX - 0.01, 1.08, 1.04), k).toArray(), vfov: 56 - 14 * k };
  const C = frame(ctx, cam0); delete m.g; return { beat: 'shop', ...m, screen: { face: scr(C, HEAD(s.people.nara)), sign: scr(C, SHOP.sign) } }; }
function n201(ctx, t, d) { return t < ROOM_END ? hungryRoom(ctx, t, d) : shopN201(ctx, t); }

// his bowl in the memory sits 4 cm further from the table's east edge than SHOP.bowlB, so his resting left hand (thumb toward the bowl) clears its wall
const BOWL_B = V3(OX + 0.17, 0.815, SHOP.top);
// ---- n202: the memory -----------------------------------------------------------------------------------------------------------------------------------
function n202(ctx, t) { const s = shopStage(['naraYoung', 'ballYoung'], 0.85), set = s.sets.noodle, N = s.people.naraYoung, B = s.people.ballYoung;
  const lean = 0.2 + 0.08 * seg(t, 1.8, 2.3) * (1 - seg(t, 3.0, 3.5)); seatOn(N, SHOP.nara, { yaw: 0.55, lean, twist: 0.15 }); seatOn(B, SHOP.ball, { yaw: -0.25, lean: 0.16 + 0.06 * seg(t, 1.4, 2.4) * (1 - seg(t, 3.0, 3.6)), twist: -0.2 });
  for (const [b, at] of [[set.bowlN, SHOP.bowlN], [set.bowlB, BOWL_B]]) { b.visible = true; b.position.copy(at); }
  const lips = () => { N.root.updateMatrixWorld(true); return lipFrame(N.J); };
  // her face first (head toward him), so the lips are where they will be drawn
  const nh = HEAD(N), bh = HEAD(B); aimHead(N.J, lerpV(bh, bh.clone().add(V3(0, 0, -0.12)), seg(t, 1.6, 2.2)), 0.7);
  const lp = lips(), bite = lp.p.clone().addScaledVector(lp.d, 0.024).add(V3(0, 0, -0.004)), dip = BOWL_B.clone().add(V3(-0.01, 0.0, soupZ() - SHOP.top + 0.004)), up = dip.clone().add(V3(-0.02, 0.06, 0.16));
  const kUp = seg(t, 0.45, 1.3), kGo = seg(t, 1.4, 2.4), kBack = seg(t, 3.0, 3.7), T = kBack > 0 ? lerpV(bite, up.clone().add(V3(0.04, -0.06, -0.04)), kBack) : kGo > 0 ? lerpV(up, bite, kGo) : lerpV(dip, up, kUp);
  const sh = shoulder(B, 'r'), feedDir = bite.clone().sub(sh).normalize(), D = lerpV(V3(-0.45, 0.3, -0.8).normalize(), feedDir.clone().setZ(0).normalize().add(V3(0, 0, -0.22)).normalize(), kGo * (1 - kBack)).normalize(), lf = leftOf(B);
  const g = chopGrip(B, 'r', T, D, V3(0, 0, 1), sh.clone().addScaledVector(lf, -0.45).add(V3(0, 0, -0.3)), set.sticksB, { open: kUp < 0.05 ? 0.5 : 0 });
  // the noodles: before the bite they hang from the tips; at the bite they run from the tips into her mouth; after, a little hangs from her lips and is slurped up
  const inMouth = lp.p.clone().addScaledVector(lp.d, -0.006), atLips = seg(t, 2.45, 2.75), slurp = seg(t, 3.0, 3.8); let strandPts = [];
  if (kUp > 0.05 && t < 3.0) { const top = g.Tu.clone().lerp(g.Tl, 0.5); hang(set.strandsB, g, (i) => (atLips > 0 ? lerpV(top.clone().add(V3(0.004 * (i - 3), 0.002 * (i % 2), -0.055 - 0.004 * i)), inMouth.clone().add(V3(0.003 * (i - 3), 0, 0.001 * (i % 3))), atLips) : t < 1.4 ? lerpV(dip.clone().add(V3(0.006 * (i - 3), 0.01 * (i % 3 - 1), 0)), top.clone().add(V3(0.004 * (i - 3), 0.002 * (i % 2), -0.06 - 0.004 * i)), kUp) : top.clone().add(V3(0.004 * (i - 3), 0.002 * (i % 2), -0.06 - 0.004 * i + 0.006 * Math.sin(t * 6 + i)))), { sag: atLips > 0 ? 0.012 * (1 - atLips) + 0.004 : 0.004, swing: 1 });
    strandPts = set.strandsB.filter((m) => m.visible).flatMap((m) => { const p = m.geometry.attributes.position, out = []; for (let i = 0; i < p.count; i += 40) out.push(V3().fromBufferAttribute(p, i)); return out; }); }
  else if (t >= 3.0 && slurp < 1) { const len = 0.055 * (1 - slurp); set.strandsB.forEach((m, i) => { if (i > 4) { m.visible = false; return; } const a = inMouth.clone().add(V3(0.003 * (i - 2), 0, 0)), e = lp.p.clone().addScaledVector(lp.d, 0.012).add(V3(0.004 * (i - 2), 0, -len - 0.004 * i * (1 - slurp))); const c = new THREE.CatmullRomCurve3([a, lp.p.clone().addScaledVector(lp.d, 0.012).add(V3(0.003 * (i - 2), 0, -0.006)), e]); m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(c, 16, 0.0022, 6, false); m.visible = len > 0.004; }); }
  // his left hand cupped under the noodles while they travel to her (palm up, kept behind the tips so it never reaches her chin)
  // One continuous path (review r2: it used to blend from a rest point UNDER the table top and snap onto the top): the move starts from the palm-down table pose
  // itself, its wrist lifts straight up off the top before it travels over his bowl (an arc high above the rim), and the palm turns over through facing his midline (down → in → up), so nothing crosses the top.
  const cup = seg(t, 1.3, 1.7) * (1 - seg(t, 2.9, 3.3)), A = B.J.arm.l, shL = shoulder(B, 'l'), tFwd = V3(-1, -0.3, 0).normalize(); // fingers between his bowl and the chopstick tube
  const tableMiss = tableHand(B, 'l', V3(SHOP.ball.x - 0.4, 0.705, SHOP.top), tFwd); let cupLow = null;
  if (cup > 0.001) { const W0 = V3().setFromMatrixPosition(A.wr.matrixWorld), out = lf.clone(), dir = feedDir.clone().setZ(0).normalize(), Wc = T.clone().addScaledVector(dir, -0.13 - 0.09 * kGo).add(V3(0, 0, -0.105)), ph = Math.PI * cup;
    const cxy = seg(cup, 0.15, 1), W = lerpV(W0, Wc, cxy).setZ(W0.z + (Wc.z - W0.z) * cup + 0.12 * Math.sin(ph)), pole0 = shL.clone().addScaledVector(out, 0.4).add(V3(0, 0, -0.25)).addScaledVector(fwOf(B), -0.1), pole1 = shL.clone().addScaledVector(lf, 0.4).add(V3(0, 0, -0.3));
    const hd = lerpV(tFwd, dir.clone().add(V3(0, 0, 0.12)).normalize(), cup).normalize(), pn = V3(0, 0, -Math.cos(ph)).addScaledVector(lf.clone().negate(), Math.sin(ph)); pn.addScaledVector(hd, -pn.dot(hd)).normalize();
    solveArm(B.J, 'l', W, lerpV(pole0, pole1, cup), hd, pn); softHand(A.hand, 0.16 + 0.22 * cup, 0.18 + 0.12 * cup, 0.4); cupLow = +(extreme(A.wr, (v) => -v.z).p.z - SHOP.top).toFixed(4); }
  const nPalm = tableHand(N, 'r', V3(OX - 0.2, 1.0, SHOP.top), V3(0.3, -1, 0).normalize()), nPalm2 = tableHand(N, 'l', V3(OX + 0.125, 1.045, SHOP.top), V3(-0.15, -1, 0).normalize()); // nearer her own edge: clear of his bowl's wall
  // faces: she laughs at his "aaa" (mouth open, eyes squeezed), opens for the bite, closes on it and laughs again chewing; he smiles at her throughout
  const laugh1 = seg(t, 0.5, 0.8) * (1 - seg(t, 1.5, 1.8)), aaa = seg(t, 1.9, 2.3) * (1 - seg(t, 2.7, 2.95)), laugh2 = seg(t, 3.3, 3.7);
  const nLook = t < 2.2 ? bh : t < 2.9 ? lerpV(bh, g.Tu.clone().lerp(g.Tl, 0.5), seg(t, 2.2, 2.45)) : lerpV(g.Tu, bh, seg(t, 3.1, 3.5)); face(N, { look: nLook, lid: 0.15 + 0.4 * laugh1 + 0.35 * laugh2, lidLo: 0.05 + 0.25 * (laugh1 + laugh2), smile: 0.55 + 0.45 * Math.max(laugh1, laugh2) - 0.3 * aaa, open: Math.max(0.42 * laugh1, 0.58 * aaa, 0.06 * laugh2), brow: 0.25 * laugh1 + 0.2 * aaa });
  if (laugh1 + laugh2 > 0.02) N.J.head.rotateX(0.08 * Math.sin(t * 18) * (laugh1 + laugh2) * 0.5 + 0.06 * laugh2);
  aimHead(B.J, lerpV(nh, lp.p, kGo * (1 - kBack)), 0.75); face(B, { look: lerpV(nh, lp.p, 0.5 * kGo * (1 - kBack)), lid: 0.18 + 0.15 * laugh2, smile: 0.7 + 0.25 * Math.max(laugh1, laugh2), open: 0.12 * laugh1 + 0.18 * aaa });
  steam(set.steamN, SHOP.bowlN.clone().setZ(soupZ()), t, { r: 0.045, h: 0.26, size: 0.055, rate: 0.5, a: 0.2 }); steam(set.steamB, BOWL_B.clone().setZ(soupZ()), t, { r: 0.045, h: 0.26, size: 0.055, rate: 0.5, a: 0.2, seed: 2 });
  steam(set.steamPot, SHOP.pot.clone().setZ(1.13), t, { r: 0.12, h: 0.75, size: 0.18, rate: 0.32, a: 0.3, seed: 3 });
  fitSun(V3(OX + 0.3, 1.0, 0.9), 2.2); const k = seg(t, 0, 4.8), C = frame(ctx, { pos: lerpV(V3(OX - 0.45, -1.3, 1.42), V3(OX - 0.38, -1.18, 1.4), k).toArray(), look: [OX + 0.33, 1.0, 1.08], vfov: 40 - k }); memoryGrade(ctx); flash(ctx, 0.85 * (1 - seg(t, 0, 0.35)));
  const tipMid = g.Tu.clone().lerp(g.Tl, 0.5), front = tipMid.clone().sub(lp.p).dot(lp.d);
  return { boxes: [globalThis.__chip('ม.6 · ความทรงจำ', 56, 296, { size: 26, role: 'memory', fill: 'rgba(40,24,10,0.62)' })],
    grip: g.grip, tipsInFrontOfLips: kGo > 0.99 && kBack < 0.01 ? +front.toFixed(4) : null, noodlesToFace: strandPts.length && atLips < 0.01 ? headClear(N, strandPts) : null, tipsToFace: kGo > 0.9 && kBack < 0.5 ? headClear(N, [g.Tu, g.Tl]) : null,
    cupToFace: cup > 0.5 ? headClear(N, [extreme(A.wr, (v) => v.clone().sub(SHOP.ball.x > 0 ? V3(SHOP.ball.x, SHOP.ball.y, 0) : V3()).setZ(0).length()).p]) : null, palms: { nr: nPalm, nl: nPalm2, ballL: cup > 0.001 ? null : tableMiss }, ballLHandAboveTop: cupLow, ballLProps: propClear(A.wr), naraHandsProps: { r: propClear(N.J.arm.r.wr), l: propClear(N.J.arm.l.wr) },
    bellyClear: bellyClear(N, SHOP.table.y + SHOP.half, 1), screen: { nara: scr(C, nh), ball: scr(C, bh) }, W: { nh: nh.toArray().map((x) => +x.toFixed(3)), bh: bh.toArray().map((x) => +x.toFixed(3)), lip: lp.p.toArray().map((x) => +x.toFixed(3)), T: T.toArray().map((x) => +x.toFixed(3)) } }; }

// ---- n203: back to now ----------------------------------------------------------------------------------------------------------------------------------
function n203(ctx, t) { const s = shopStage(['nara'], 0.42), set = s.sets.noodle, stool = V3(SHOP.ball.x + 0.02, SHOP.ball.y, SHOP.seat), lift = 0.55 * seg(t, 0.0, 0.55) + 0.0, droop = seg(t, 2.1, 2.9);
  const turn = seg(t, 0.55, 1.15), drop = seg(t, 1.9, 2.6), down = SHOP.table.clone().add(V3(0.22, -0.05, SHOP.top)), L = lerpV(lerpV(SHOP.bowlN.clone().setZ(SHOP.top + 0.15), stool, turn), down, drop);
  // review r2: the stare did not read (head and eyes stayed on the bowl): her whole upper body now turns toward the empty stool (her left) while she stares
  const m = naraEating(s, t, { lift: lift - 0.15 * droop, lean: 0.2 - 0.04 * turn, yaw: 0.32 * turn * (1 - 0.6 * drop), look: L, expr: { lid: 0.24 + 0.1 * turn + 0.22 * drop, brow: 0.15 + 0.35 * turn, browIn: 0.9 * seg(t, 0.9, 1.8), smile: -0.1 - 0.25 * turn, lidLo: 0.1 * drop } });
  fitSun(V3(OX + 0.3, 1.0, 0.8), 2.4); const k = seg(t, 0, 3.0), C = frame(ctx, { pos: lerpV(V3(OX + 2.02, -0.52, 1.16), V3(OX + 1.96, -0.46, 1.15), k).toArray(), look: [OX + 0.4, 1.0, 0.86], vfov: 48 - 2 * k }); m.screen = { face: scr(C, HEAD(s.people.nara)), stool: scr(C, stool) }; m.W = { h: HEAD(s.people.nara).toArray().map((x) => +x.toFixed(3)), tips: m.g.Tu.toArray().map((x) => +x.toFixed(3)) };
  memoryGrade(ctx, 1 - seg(t, 0, 0.45)); delete m.g; return { ...m, stoolEmpty: true }; }

function dbgGrip(ctx, t) { const s = shopStage(['nara'], 0.6), m = naraEating(s, 9, { lift: 0.8 }), { wr, s: sg } = m.g, L = (x, y, z) => wr.localToWorld(V3(x, y, z)), i = Math.min(3, Math.floor(t));
  const cams = [[V3(0, -0.34, -0.1), V3(sg, 0, 0)], [V3(sg * 0.34, 0, -0.1), V3(0, -1, 0)], [V3(-sg * 0.34, 0, -0.1), V3(0, -1, 0)], [V3(0.0, -0.24, -0.32), V3(sg, 0, 0)]], [p, up] = cams[i], o = L(0, 0, 0);
  fitSun(V3(OX, 1.0, 0.9), 2.6); frame(ctx, { pos: L(p.x, p.y, p.z).toArray(), look: L(0, 0, -0.1).toArray(), up: L(up.x, up.y, up.z).sub(o).toArray(), vfov: 40, near: 0.22 }); delete m.g; return { ...m, noHud: true, dbg: globalThis.__gDbg }; }
export const SHOTS_F = { n201: { f: n201 }, n202: { f: n202 }, n203: { f: n203 }, n201z: { f: dbgGrip } };
// dev hook (lead 2026-11-14): the registry also merges globalThis.__extraShots, so these shots show up even before shots-ep2.js imports SHOTS_F
Object.assign((globalThis.__extraShots ??= {}), SHOTS_F);
void clamp; void flatHand;
