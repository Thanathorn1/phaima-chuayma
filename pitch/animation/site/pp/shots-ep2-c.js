// EP2 part C: e206 the desk (wipe, find the empty Valentine box, look, put it in the drawer), e207 the window (wipe the glass in passes), e209 the bed (strip,
// fit a clean sheet, fresh pillowcase, duvet folded at the foot). Every pose is a function of the shot's own time; the props are in c-desk.js, c-window.js,
// c-bed.js, which also register how their task's state looks before and after (addLayer).
import { frame, fitSun, V3 } from '/pp/stage.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { aimHead, softHand, standPose } from '/pp/rig.js';
import { pointAt } from '/pp/beam.js';
import { face, setSweat } from '/pp/cast.js';
import { R } from '/pp/room.js';
import { THREE, seg, lerpV, wpos, r4, palmOn, handClear, leanTo, blendArm, poleOf, barGap, poseRag, hangRag, PALM, PALM_IN, clamp } from '/pp/c-kit.js';
import { deskProps, poseBox, boxAtRest, poseNotebook, filmUV, BOX, BOX_REST, DRAWER, NB } from '/pp/c-desk.js';
import { windowProps, curtainsOpen, winUV, GLASS, WIPER, poseWiper } from '/pp/c-window.js';
import { e209 } from '/pp/c-e209.js'; // also registers the bed layer (c-bed.js)

const TOP = R.desk.top, HEAD = (P) => wpos(P.J.head).add(V3(0, -0.02, 0.03));
/** Chairs this part moves for a shot go back to the plan when the room is shown again (so no other shot inherits them). */
function chairsHome(rm) { if (rm.__cChairs) return; rm.__cChairs = true; (rm.resets ??= []).push((set) => { set.deskChair.position.set(R.chair.x, R.chair.y, 0); set.deskChair.rotation.set(0, 0, 0); set.spare.position.set(R.spare.x, R.spare.y, 0); set.spare.rotation.set(0, 0, R.spare.yaw); }); }

// ================================================================================================================================================ e206
/** The rag's path over the desk (its centre, world) during the wipe: a back-and-forth stroke working from the front of the desk to the back, west of her. */
const WIPE_T = 1.05;
function wipeAt(t) { const u = clamp(t / WIPE_T), x = 0.62 - 0.25 * Math.sin(2 * Math.PI * u * 1.5), y = 0.56 - 0.15 * u; return { c: V3(x, y, TOP), a: 0.25 * Math.cos(2 * Math.PI * u * 1.5) - 0.15 }; }
/** Nominal time: the shot is built for 4.2 s; anything longer slows only the part after the line's first half (closing the box and the drawer). */
const tn206 = (t, d) => (t <= 3.0 ? t : 3.0 + (t - 3.0) * 1.2 / Math.max(0.6, d - 3.0));

function e206(ctx, t, d) { const T = tn206(t, d);
  // the box goes from the desk to her hands at 1.3 … 1.75, its lid opens 1.85 … 2.35, shuts 3.0 … 3.25; the drawer opens 3.3 … 3.55, the box goes in 3.55 … 3.9, the drawer shuts 3.95 … 4.2
  const lift = seg(T, 1.3, 1.75), lidK = (0.62 * seg(T, 1.85, 2.2) + 0.38 * seg(T, 2.18, 2.34)) * (1 - seg(T, 3.0, 3.25)), open = DRAWER.max * (seg(T, 3.32, 3.55) - seg(T, 3.95, 4.2)), place = seg(T, 3.55, 3.88), slideOut = seg(T, 3.86, 3.98);
  // the desk's progress: how much of the dust film the rag has crossed (by area, sampled on a grid), from the same path that poses the rag
  const stamps = []; for (let s = 0; s <= Math.min(T, WIPE_T) + 1e-6; s += 1 / 90) { const w = wipeAt(s), uv = filmUV(w.c.x, w.c.y); stamps.push({ ...uv, a: w.a, w: 0.2, h: 0.15, k: 0.95 }); }
  const k = clamp(Math.min(T, WIPE_T) / WIPE_T) * 0.55 + 0.45 * seg(T, 3.9, 4.2);
  const { s, rm } = dayRoom('e206', t, d, { k: Math.min(0.999, k) }), P = s.people.nara, J = P.J, D = deskProps(rm); chairsHome(rm); setSweat(P, 0.4);
  rm.deskChair.position.set(0.42, 1.62, 0); rm.deskChair.rotation.set(0, 0, 0.55); rm.spare.position.set(1.95, 1.42, 0); // she rolled the desk chair aside and pushed the spare chair back to stand at the desk
  D.dust.visible = true; D.dust.userData.set('w' + stamps.length, stamps); rm.layers.desk.visible = true;
  // the old dust dots on the desk go where the rag has been
  const hit = (x, y) => stamps.some((st) => { const c = V3(st.u, st.v, 0), w = wipeAt(0); void w; const X = 0.22 + st.u * 1.46, Y = 0.12 + st.v * 0.59, ca = Math.cos(st.a), sa = Math.sin(st.a), dx = x - X, dy = y - Y, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca; void c; return (lx / 0.1) ** 2 + (ly / 0.075) ** 2 < 1; });
  for (const dot of rm.layers.desk.children) if (dot.userData.xy) dot.visible = !hit(...dot.userData.xy);

  // ---- her stance: in front of the desk, a little east of the chair's place; she turns towards the drawer at the end
  const feet = { l: V3(1.12, 0.99, 0), r: V3(0.9, 0.96, 0) }, yaw = 0.55 * seg(T, 1.3, 1.8) - 0.05 * seg(T, 3.2, 3.5) - 0.1 * seg(T, 4.0, 4.2), base = { x: 1.01, y: 0.98, yaw, feet, twist: 0.25 * seg(T, 3.25, 3.5) * (1 - seg(T, 3.95, 4.2)) };
  // the box: at rest, lifted between both hands to in front of her chest, tilted towards her face; then lowered into the open drawer
  const restB = boxAtRest(D.box), eye = V3(1.0, 1.0, 1.45), fy = 0.55, fw = V3(Math.sin(fy), -Math.cos(fy), 0), holdC = V3(1.01, 0.98, 1.1).addScaledVector(fw, 0.36), toCam = V3(0.95, -0.3, 0).normalize(), holdY = V3(-0.62, -0.78, 0.12).normalize(), holdZ = V3(0, 0, 0.92).addScaledVector(toCam, 0.35).normalize(), holdX = holdY.clone().cross(holdZ).normalize();
  const inDrawer = V3(1.45, 0.47 + DRAWER.max, DRAWER.floor + 0.0005); let BC, BX, BZ;
  if (T < 1.3) { BC = restB.C ?? D.box.position.clone(); BX = restB.X; BZ = restB.Z; }
  else if (T < 3.55) { BC = lerpV(BOX_REST.p, holdC, lift).add(V3(0, 0, 0.05 * Math.sin(Math.PI * lift))); BX = lerpV(restB.X, holdX, lift); BZ = lerpV(V3(0, 0, 1), holdZ, lift).normalize(); BC.z += 0.01 * Math.sin(T * 2.1) * seg(T, 1.75, 2.0); }
  else { const hand = slideOut > 0 ? 0 : 0; BC = lerpV(holdC, inDrawer.clone().add(V3(0, 0, 0.025 + 0.004 * (1 - slideOut) + hand)), place); BC.z += 0.07 * Math.sin(Math.PI * place); BC.z -= 0.022 * slideOut; BX = lerpV(holdX, V3(-1, 0, 0), place); BZ = lerpV(holdZ, V3(0, 0, 1), place).normalize(); }
  if (T >= 3.98) { BC = inDrawer.clone().add(V3(0, open - DRAWER.max, 0)); BX = V3(-1, 0, 0); BZ = V3(0, 0, 1); }
  const box = poseBox(D.box, BC, BX, BZ, lidK);
  D.dr.position.set(0, open, 0);
  // the notebook: lying on the box, then slid east by her left palm (0.72 … 1.1)
  const nbS = seg(T, 0.72, 1.1), nb = poseNotebook(D.nb, nbS);

  // ---- arm targets (the rag under the right palm, the left palm on the desk / notebook), and the lean that lets them reach
  const w = wipeAt(Math.min(T, WIPE_T)), ragC = w.c.clone().add(V3(0, 0, 0.0007)), U = V3(Math.cos(w.a), Math.sin(w.a), 0); const ragTop = ragC.clone().add(V3(0, 0, 0.006));
  const wipeFwd = V3(-0.35, -1, 0).normalize().applyAxisAngle(V3(0, 0, 1), 0.3 * Math.sin(2 * Math.PI * clamp(T / WIPE_T) * 1.5));
  const deskL = V3(1.3, 0.6, TOP), nbTop = nb.top;
  const needs = []; if (T < 1.3) needs.push(['r', ragTop.clone().add(V3(0, 0.05, 0.015))]); if (T < 1.2) needs.push(['l', (nbS > 0 ? nbTop : deskL).clone().add(V3(0, 0.05, 0.015))]);
  if (T >= 3.25 && T < 4.2) needs.push(['l', DRAWER.bar.clone().add(V3(0, open + 0.05, 0.04))]); if (T >= 3.55 && T < 3.98) needs.push(['r', BC.clone().add(V3(0, 0.08, 0.03))]);
  const L = leanTo(P, { ...base, lean: T >= 1.3 && T < 3.3 ? 0.1 : 0 }, needs, { max: 0.8, hip: 0.5, dip: 0.16 });

  // ---- right hand: the rag (0 … 1.05), let go and reach for the box's right side (… 1.3), the box (side, then palm under it from 1.75), into the drawer, out
  const marks = { lean: r4(L.lean), over: r4(L.over) }, poleR = poleOf(P, 'r'), poleL = poleOf(P, 'l');
  const rag = D.rag; rag.visible = true;
  const ragOn = () => palmOn(P, 'r', ragTop, V3(0, 0, 1), wipeFwd, poleR, { curl: 0.02 });
  const sideOf = (sg) => () => { const c = D.box.localToWorld(V3(sg * 0.088, 0.008, 0.016)), n = box.X.clone().multiplyScalar(sg), f = box.Z.clone().negate().addScaledVector(box.Y, -0.35).normalize(); return palmOn(P, sg > 0 ? 'r' : 'l', c, n, f, sg > 0 ? poleR : poleL, { curl: 0.55 }); };
  const under = () => { const c = D.box.localToWorld(V3(0.0, 0.03, 0)), f = c.clone().sub(wpos(J.arm.r.sh)).setZ(0).normalize(); return palmOn(P, 'r', c, box.Z.clone().negate(), f, poleR, { curl: 0.12 }); };
  const restR = () => { const W = wpos(J.arm.r.sh).add(V3(-0.06, 0.06, -0.5)); return palmOn(P, 'r', W, V3(-1, 0, 0), V3(0.1, -0.2, -1), poleR, { curl: 0.35 }) * 0; };
  let eR;
  if (T < WIPE_T) { eR = ragOn(); poseRag(rag, ragC, V3(0, 0, 1), U, { bunch: 0.3, seed: 1 }); marks.rag = { palmMiss: r4(eR), fingerClear: r4(handClear(P, 'r', ragC, V3(0, 0, 1))) }; }
  else { poseRag(rag, wipeAt(WIPE_T).c.clone().add(V3(0, 0, 0.0007)), V3(0, 0, 1), V3(Math.cos(wipeAt(WIPE_T).a), Math.sin(wipeAt(WIPE_T).a), 0), { bunch: 0.45, seed: 1 });
    if (T < 1.3) eR = blendArm(P, 'r', ragOn, sideOf(1), seg(T, WIPE_T, 1.3), poleR);
    else if (T < 1.75) eR = sideOf(1)();
    else if (T < 1.9) eR = blendArm(P, 'r', sideOf(1), under, seg(T, 1.75, 1.9), poleR, 0.0);
    else if (T < 3.92) eR = under();
    else eR = blendArm(P, 'r', under, restR, seg(T, 3.92, 4.2), poleR, 0.05);
    if (eR != null) marks.boxR = r4(eR); }
  // ---- left hand: palm on the desk, then on the notebook sliding it east, then the box's left side, the lid's tip, the drawer handle, the drawer front
  const deskOn = () => palmOn(P, 'l', deskL, V3(0, 0, 1), V3(0.2, -1, 0).normalize(), poleL, { curl: 0.25 });
  const nbOn = () => palmOn(P, 'l', poseNotebook(D.nb, nbS).top, nb.n, V3(0.25, -1, 0).normalize(), poleL, { curl: 0.15 });
  const tipPt = () => D.box.userData.pivot.localToWorld(V3(0, BOX.tipY - BOX.hinge + 0.004, -0.0015));
  const lidUp = () => { D.box.updateMatrixWorld(true); const pv = D.box.userData.pivot, zl = V3(0, 0, 1).transformDirection(pv.matrixWorld), yl = V3(0, 1, 0).transformDirection(pv.matrixWorld); return pointAt(J, 'l', tipPt(), box.Y.clone().multiplyScalar(0.8).addScaledVector(box.Z, 0.45).normalize(), zl, wpos(J.arm.l.sh).add(V3(0.3, 0.1, -0.6)), 0.15, { fold: 0.9, thumb: 0.4, oppose: 0.3 }); };
  const underL = () => { const c = D.box.localToWorld(V3(0.01, -0.035, 0)), f = c.clone().sub(wpos(J.arm.l.sh)).setZ(0).normalize(); return palmOn(P, 'l', c, box.Z.clone().negate(), f, poleL, { curl: 0.12 }); };
  const lidPush = () => { D.box.updateMatrixWorld(true); const pv = D.box.userData.pivot, zl = V3(0, 0, 1).transformDirection(pv.matrixWorld), yl = V3(0, 1, 0).transformDirection(pv.matrixWorld), p = pv.localToWorld(V3(0, BOX.tipY - BOX.hinge + 0.012, 0.0125)); return pointAt(J, 'l', p, yl.clone().multiplyScalar(0.6).addScaledVector(zl, -0.8).normalize(), zl.clone().negate(), wpos(J.arm.l.sh).add(V3(0.3, 0.1, -0.6)), 0.15, { fold: 0.9, thumb: 0.4, oppose: 0.3 }); };
  const bar = DRAWER.bar.clone().add(V3(0, open, 0)), hook = () => { const A = J.arm.l, f = V3(0, -0.28, -1).normalize(), W = bar.clone().add(V3(0, DRAWER.barR + 0.017, 0.02)).addScaledVector(f, -0.085); solveArm2(J, 'l', W, poleL, f, V3(0, -1, 0)); A.hand.fingers.forEach((fg, i) => curlFn(fg, 0.95 + i * 0.04, A.s)); return barGap(A, bar.clone().add(V3(-0.055, 0, 0)), bar.clone().add(V3(0.055, 0, 0)), DRAWER.barR); };
  const push = () => palmOn(P, 'l', V3(1.43, DRAWER.front + 0.0168 + open, 0.6), V3(0, 1, 0), V3(0.75, 0, -0.65).normalize(), poleL, { curl: 0.1 });
  const restL = () => palmOn(P, 'l', wpos(J.arm.l.sh).add(V3(0.08, 0.04, -0.52)), V3(1, 0, 0), V3(-0.1, -0.2, -1), poleL, { curl: 0.35 }) * 0;
  let eL;
  if (T < 0.6) { eL = deskOn(); marks.deskL = r4(eL); }
  else if (T < 0.72) eL = blendArm(P, 'l', deskOn, nbOn, seg(T, 0.6, 0.72), poleL, 0.04);
  else if (T < 1.1) { eL = nbOn(); marks.notebookL = r4(eL); }
  else if (T < 1.3) eL = blendArm(P, 'l', nbOn, sideOf(-1), seg(T, 1.1, 1.3), poleL);
  else if (T < 1.82) { eL = sideOf(-1)(); marks.boxL = r4(eL); }
  else if (T < 1.92) eL = blendArm(P, 'l', sideOf(-1), lidUp, seg(T, 1.82, 1.92), poleL, 0.03);
  else if (T < 2.2) { eL = lidUp(); marks.lidPad = r4(eL); }
  else if (T < 2.45) eL = blendArm(P, 'l', lidUp, underL, seg(T, 2.2, 2.45), poleL, 0.0);
  else if (T < 2.9) { eL = underL(); marks.boxL = r4(eL); }
  else if (T < 3.0) eL = blendArm(P, 'l', underL, lidPush, seg(T, 2.9, 3.0), poleL, 0.05);
  else if (T < 3.25) { eL = lidPush(); marks.lidPush = r4(eL); }
  else if (T < 3.34) eL = blendArm(P, 'l', lidPush, hook, seg(T, 3.25, 3.34), poleL, 0.03);
  else if (T < 3.9) { eL = hook(); marks.handleGap = r4(eL); }
  else if (T < 3.97) eL = blendArm(P, 'l', hook, push, seg(T, 3.9, 3.97), poleL, 0.02);
  else if (T < 4.2) { eL = push(); marks.pushL = r4(eL); }
  else eL = restL();
  if (T >= 1.3 && T < 3.55) marks.box = { held: true, lid: r4(lidK) };
  marks.drawer = r4(open); marks.k = r4(k);

  // ---- head and face: the rag, then the box (the line at 1.4 s: "อันนี้… ยังเก็บอยู่อีกเหรอ"), then the drawer
  const lookAt = T < 0.95 ? ragC : T < 1.3 ? lerpV(ragC, BC, seg(T, 0.95, 1.2)) : T < 3.3 ? BC.clone().add(box.Z.clone().multiplyScalar(0.02)) : lerpV(BC, bar, seg(T, 3.3, 3.5));
  aimHead(J, lookAt, 0.85); const memo = seg(T, 1.15, 1.6) * (1 - seg(T, 3.6, 4.2));
  face(P, { look: lookAt, lid: 0.3 + 0.12 * memo, brow: 0.15 + 0.35 * memo, browIn: 0.75 * memo, smile: -0.05 - 0.1 * memo });
  fitSun(V3(1.0, 0.7, 0.9), 1.4);
  // the camera starts wide on the desk, eases in on her face and the open box for the line, then finds the drawer
  const cA = [V3(2.42, 0.62, 1.34), V3(1.0, 0.66, 0.95), 64], cB = [V3(1.95, 0.42, 1.14), V3(1.12, 0.86, 1.2), 56], cC = [V3(2.2, 1.0, 1.45), V3(1.28, 0.74, 0.8), 58], kB = seg(T, 1.15, 2.0), kC = seg(T, 3.1, 3.5);
  const cam = { pos: lerpV(lerpV(cA[0], cB[0], kB), cC[0], kC).toArray(), look: lerpV(lerpV(cA[1], cB[1], kB), cC[1], kC).toArray(), vfov: cA[2] + (cB[2] - cA[2]) * kB + (cC[2] - cB[2]) * kC };
  frame(ctx, cam); return marks; }

// ================================================================================================================================================ e207
/** The wiper's strokes: vertical passes, one pad-width apart, alternating down and up: the west pane where her face is first, then the east pane. Between
 * strokes the pad lifts a finger's width off the glass and crosses to the next column. Returns the pad's face centre (x, z), whether it is on the glass
 * (on: 0 … 1) and the pad's small tilt in the glass plane. */
const STROKE = { cols: [0.79, 0.52, 1.12, 1.39], z: [1.86, 1.03], t0: 0.06, dur: 0.6, gap: 0.16 };
function strokeAt(t) { const per = STROKE.dur + STROKE.gap, n = STROKE.cols.length, u = Math.max(0, t - STROKE.t0), i = Math.min(n - 1, Math.floor(u / per)), r = u - i * per, down = i % 2 === 1; // up first (she starts low, in front of her face), so the last stroke ends low and near her
  const zs = down ? STROKE.z : [STROKE.z[1], STROKE.z[0]];
  if (r <= STROKE.dur || i === n - 1) { const e = seg(Math.min(r, STROKE.dur), 0, STROKE.dur); return { x: STROKE.cols[i] + 0.008 * Math.sin(u * 17), z: zs[0] + (zs[1] - zs[0]) * e, on: 1, a: 0.03 * Math.sin(u * 9) }; }
  // crossing to the next column: off the glass, along the end of the stroke (bottom after a down stroke, top after an up stroke)
  const e = seg(r, STROKE.dur, per), x = STROKE.cols[i] + (STROKE.cols[i + 1] - STROKE.cols[i]) * e; return { x, z: zs[1], on: 1 - Math.sin(Math.PI * e), a: 0 }; }

function e207(ctx, t, d) { const T = t * 3.2 / Math.max(1.5, d); // built for 3.2 s; another length scales the whole action
  // the pad's stamps so far (only while it touches the glass; the same path that poses it) and the share of the window they have cleared (the task's k)
  const stamps = []; for (let s = 0; s <= T + 1e-6; s += 1 / 120) { const w = strokeAt(s); if (w.on < 0.98) continue; const uv = winUV(w.x, w.z); stamps.push({ ...uv, a: w.a, w: WIPER.w + 0.012, h: WIPER.h + 0.03, k: 1 }); }
  let hitN = 0, allN = 0; for (let i = 0; i < 36; i++) for (let j = 0; j < 30; j++) { const x = 0.36 + 1.18 * (i + 0.5) / 36, z = 0.96 + 1.13 * (j + 0.5) / 30; if (x > 0.925 && x < 0.975) continue; allN++;
    if (stamps.some((s) => { const X = GLASS.x[0] + s.u * 1.2, Z = GLASS.z[0] + s.v * 1.15; return Math.abs(x - X) < s.w / 2 && Math.abs(z - Z) < s.h / 2; })) hitN++; }
  const k = Math.min(0.999, Math.max(0.001, hitN / allN)), { s, rm } = dayRoom('e207', t, d, { k }), P = s.people.nara, J = P.J, W = windowProps(rm), D = deskProps(rm); chairsHome(rm); setSweat(P, 0.5);
  rm.deskChair.position.set(0.42, 1.62, 0); rm.deskChair.rotation.set(0, 0, 0.55); // the chair is still rolled aside from the desk job
  W.grime.visible = true; W.grime.userData.set('e207:' + stamps.length, stamps); curtainsOpen(W, 1); D.rag.visible = false; W.rag.visible = false;
  // ---- the wiper: pad flat on the glass (or just off it while crossing), handle running back to her right hand over the desk
  const w = strokeAt(T), N = V3(0, 1, 0), C = V3(w.x, GLASS.y + 0.012 * (1 - w.on), w.z), X = V3(Math.cos(w.a), 0, Math.sin(w.a));
  // she works the west pane from the desk's west half, then side-steps east for the east pane (between the second and third strokes)
  const step = seg(T, 1.36, 1.62), rootX = 0.78 + 0.45 * step, per = STROKE.dur + STROKE.gap;
  // feet: planted, the left foot leads the side-step and the right follows (each lifts while it travels)
  const fl = seg(T, 1.36, 1.52), fr = seg(T, 1.46, 1.62), feet = { l: V3(0.92 + 0.45 * fl, 1.0, 0.06 * Math.sin(Math.PI * fl)), r: V3(0.65 + 0.45 * fr, 1.04, 0.06 * Math.sin(Math.PI * fr)) }, base0 = { x: rootX, y: 0.98, yaw: 0.02, feet };
  // the handle runs from the pad's swivel back towards a comfortable point in front of her right shoulder; she holds it near its end
  const comfy = V3(rootX - 0.3 + 0.2 * step, 0.62, 1.08 + 0.4 * clamp((w.z - 1.03) / 0.83)), sw0 = C.clone().addScaledVector(N, WIPER.cloth + WIPER.back + 0.004), dir = comfy.clone().sub(sw0).normalize();
  W.wiper.visible = true; const hd = poseWiper(W.wiper, C, N, X, dir), gripL = 0.64, G = hd.a.clone().addScaledVector(hd.d, gripL);
  // the right hand closes round the handle at G: the fingers carry on the forearm's line (from her shoulder to the grip) and curl round the handle, the palm
  // on its west side; the wrist sits back along the forearm, so a high grip has the wrist under it and a low one behind it
  standPose(P, { ...base0, lean: 0.08 }); const shR0 = wpos(J.arm.r.sh), fD = G.clone().sub(shR0).projectOnPlane(hd.d).normalize(), nP = hd.d.clone().cross(fD).normalize(); if (nP.x < 0) nP.negate();
  const Wr = G.clone().addScaledVector(nP, -(WIPER.r + PALM + 0.009)).addScaledVector(fD, -0.072);
  void per; const base = base0;
  const L = leanTo(P, { ...base, lean: 0.08 }, [['r', Wr]], { max: 0.4, hip: 0.5, dip: 0.08 });
  const poleR = poleOf(P, 'r', 0.35, 0.1, 0.5), poleL = poleOf(P, 'l', 0.35, 0.2, 0.3), A = J.arm.r;
  solveArm(J, 'r', Wr, poleR, fD, nP); A.hand.fingers.forEach((fg, i) => curlFn(fg, 1.0 + i * 0.05, A.s)); curlThumb(A.hand.thumb, 0.75, 0.35, A.s); A.wr.updateWorldMatrix(true, true);
  const eR = wpos(A.wr).distanceTo(Wr), gap = barGap(A, hd.a.clone().addScaledVector(hd.d, gripL - 0.06), hd.a.clone().addScaledVector(hd.d, gripL + 0.06), WIPER.r);
  // the left hand is free: it hangs relaxed by her side, the fingers lightly closed (the desk top is lower than she can reach standing this straight)
  const hangL = P.root.localToWorld(V3(0.27, -0.04, 0.78)); solveArm(J, 'l', hangL, poleL, V3(0.05, -0.15, -1).normalize(), V3(-1, 0, 0)); softHand(J.arm.l.hand, 0.4, 0.3, 0.3); const eL = wpos(J.arm.l.wr).distanceTo(hangL);
  const el = wpos(A.el), marks = { lean: r4(L.lean), over: r4(L.over), grip: { wristMiss: r4(eR), handleGap: r4(gap) }, padOnGlass: r4(w.on), hangL: r4(eL), elbowOverDesk: r4(el.z - TOP), k: r4(k) };
  // ---- head and face: on the pad, a squint at the bright glass
  aimHead(J, C, 0.75); face(P, { look: C.clone(), lid: 0.26, squint: 0.2, brow: 0.12, browIn: 0.2, smile: 0.04 });
  fitSun(V3(0.95, 0.45, 1.2), 1.4);
  // the camera stands back in the room behind her right shoulder (north-west), so the whole window shows: the sky appears where each stroke passes; she steps away from it
  const kc = seg(t / d, 0, 1), cam = { pos: lerpV(V3(0.22, 3.0, 1.95), V3(0.3, 2.85, 1.92), kc).toArray(), look: lerpV(V3(0.98, 0.0, 1.3), V3(1.02, 0.0, 1.3), kc).toArray(), vfov: 44 };
  frame(ctx, cam); return marks; }

// tiny local aliases (kept here so the shot reads top to bottom)
import { solveArm } from '/pp/rig.js';
import { curlFinger } from '/pp/beam.js';
const solveArm2 = solveArm, curlFn = (f, c, s) => curlFinger(f, c, 0, s);
import { curlThumb } from '/pp/beam.js';
void softHand; void hangRag; void PALM; void PALM_IN; void THREE; void NB; void HEAD;

export const SHOTS_C = {
  e206: { f: e206 },
  e207: { f: e207 },
  e209: { f: e209 },
};
