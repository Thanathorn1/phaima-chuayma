// NARA REUNION EP2, part E · e201 (09:00, the first scene): a bathroom scale on the bedroom floor just inside the bathroom door. She comes out of the
// doorway, steps on with her right foot, then her left; the load builds and wobbles, the digits run, and only once both soles are planted and the body has
// settled does the display lock. OWNER DECISION 2026-11-14 (final, after a '??.?' try): the scale SHOWS the number: the digits climb with the load as
// it settles, then lock on 95.0 kg (the ledger's fictional weight). The HUD still shows no kg/height. A cut-in from between her knees reads the display the way she sees it
// (upright from where she stands); then her face, a small honest reaction, and the rest of N01. No joke, no broken scale, the body unchanged.
import { addSet } from '/pp/stage.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE, toon } from '/pp/gl.js';
import { canvasTex } from '/pp/room.js';
import { rbox } from '/pp/beam.js';
import { standPose, solveArm, softHand, aimHead } from '/pp/rig.js';
import { face, setSweat } from '/pp/cast.js';
import { dayRoom } from '/pp/shots-ep2.js';
import { V3, seg, lerpV, mix, badge, axes, HEAD } from '/pp/e-common.js';

export const KG = 95.0; // CALORIE_LEDGER.json weight_kg (a fictional art assumption, not a measurement)
/** Where the scale stands (world): its centre on the floor; its display end faces west (the room), the person stands facing west on it. */
export const SCALE = { c: V3(3.2, 3.2, 0), top: 0.045, len: 0.38, wid: 0.32, yaw: -Math.PI / 2 };
const ONTO = (lx, ly, z = SCALE.top) => V3(lx, ly, z).applyAxisAngle(V3(0, 0, 1), SCALE.yaw).add(SCALE.c); // scale-local (x across, −y towards the display) → world

// ---- the display: seven-segment digits drawn on a canvas (no font needed), upright for the person standing on the scale
const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', '?': 'abge' };
function seven(x, ch, X, Y, w, h, on, off) { const t = w * 0.17, L = { a: [X + t, Y, w - 2 * t, t], d: [X + t, Y + h - t, w - 2 * t, t], g: [X + t, Y + (h - t) / 2, w - 2 * t, t], f: [X, Y + t * 0.6, t, h / 2 - t * 0.9], b: [X + w - t, Y + t * 0.6, t, h / 2 - t * 0.9], e: [X, Y + h / 2 + t * 0.3, t, h / 2 - t * 0.9], c: [X + w - t, Y + h / 2 + t * 0.3, t, h / 2 - t * 0.9] };
  for (const [k, r] of Object.entries(L)) { x.fillStyle = (SEGS[ch] ?? '').includes(k) ? on : off; x.beginPath(); x.roundRect(...r, t * 0.45); x.fill(); } }
const LCD = (x, w, h, key) => { x.fillStyle = '#0d1418'; x.beginPath(); x.roundRect(0, 0, w, h, 26); x.fill(); const [mode, val = '0', blink = '1'] = key.split(':'); if (mode === 'off') return;
  const on = blink === '0' ? 'rgba(126,240,255,0.10)' : '#7ef0ff', off = 'rgba(126,240,255,0.07)', s = mode === 'lock' ? KG.toFixed(1).padStart(5, ' ') : mode === 'run' ? Number(val).toFixed(1).padStart(5, ' ') : '  0.0', dw = 64, dh = 118, X0 = 46, Y0 = 32;
  let i = 0; for (const ch of s) { if (ch === '.') { x.fillStyle = on; x.beginPath(); x.arc(X0 + i * (dw + 14) - 7, Y0 + dh - 7, 7.5, 0, 7); x.fill(); continue; } seven(x, ch === ' ' ? '' : ch, X0 + i * (dw + 14), Y0, dw, dh, on, off); i++; }
  x.fillStyle = mode === 'lock' && blink !== '0' ? '#7ef0ff' : 'rgba(126,240,255,0.35)'; x.font = '600 44px Kanit'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('kg', X0 + 4 * (dw + 14) + 6, Y0 + dh - 4); };

addSet('eScale', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.copy(SCALE.c); g.rotation.z = SCALE.yaw; const T = SCALE.top;
  for (const [x, y] of [[-0.13, -0.15], [0.13, -0.15], [-0.13, 0.15], [0.13, 0.15]]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.012, 14).rotateX(Math.PI / 2), toon('#5c6066')); f.position.set(x, y, 0.006); g.add(f); }
  const body = new THREE.Mesh(rbox(SCALE.wid, SCALE.len, T - 0.012, 0.18, 5), toon('#e9ecee')); body.position.z = 0.012 + (T - 0.012) / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  // a slightly darker glass inlay where the feet go, so the platform reads as a scale top
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(SCALE.wid - 0.03, SCALE.len - 0.1), toon('#d3d8dc')); pad.position.set(0, 0.03, T + 0.0006); pad.receiveShadow = true; g.add(pad);
  const tex = canvasTex(440, 180, LCD), lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.045), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); lcd.position.set(0, -SCALE.len / 2 + 0.042, T + 0.0009); lcd.rotation.z = Math.PI; g.add(lcd);
  return { g, tex, lcd, show() { g.visible = false; } }; });

/** The load the scale feels (0 … 1 of her weight) and its wobble at shot time t, from the same step timing that poses her feet. */
const STEP = { r0: 0.35, r1: 0.85, l0: 1.1, l1: 1.55, lock: 3.05 };
export function loadAt(t) { const on = seg(t, STEP.r1 - 0.04, STEP.r1 + 0.22), push = 0.07 * Math.sin(Math.PI * seg(t, STEP.l0 - 0.05, STEP.l1)), land = t > STEP.l1 ? 0.05 * Math.exp(-(t - STEP.l1) * 2.4) * Math.cos((t - STEP.l1) * 13) : 0;
  return on * (1 + push + land); }
/** What the display shows at t: off until the first touch, then the reading as a real scale gives it (the load times her weight, ten updates a second, with a
 * little sensor jitter) while the load wobbles, then it locks on 95.0 (two blinks). */
const reading = (tq) => { const L = loadAt(tq / 10), j = 0.6 * Math.sin(tq * 12.9898) * Math.max(0, 1 - tq / 30); return Math.max(0, KG * L + j); };
export function displayAt(t) { if (t < STEP.r1 - 0.02) return 'off'; if (t < STEP.r1 + 0.12) return 'zero';
  if (t < STEP.lock) { const tq = Math.round(Math.floor(t * 10)); return `run:${reading(tq).toFixed(1)}`; }
  const b = t - STEP.lock, blink = b < 0.45 && Math.floor(b / 0.12) % 2 === 1 ? '0' : '1'; return `lock:${KG.toFixed(1)}:${blink}`; }

/** Her feet: from the doorway onto the platform, right then left; returns soles, pitches and how high the pelvis rides. */
function stepFeet(t) { const st = 0.1, home = (s, x) => ONTO(s * st, x, 0), on = (s) => ONTO(s * 0.1, 0.07), out = {};
  // she faces west (the scale's −y); scale-local +x is her left (world −y), so the right foot is s = −1
  const L = (t0, t1, a, b) => { const k = seg(t, t0, t1), p = lerpV(a, b, k); p.z = mix(a.z, b.z, k) + 0.09 * Math.sin(Math.PI * k); return { p, pitch: 0.3 * Math.sin(Math.PI * k), k }; };
  const r = L(STEP.r0, STEP.r1, home(-1, 0.36), on(-1)), l = L(STEP.l0, STEP.l1, home(1, 0.36), on(1)); out.feet = { r: r.p, l: l.p }; out.pitch = { r: r.pitch, l: l.pitch }; out.rk = r.k; out.lk = l.k; return out; }

/** An arm hanging loose at her side (out: how far the hand sits out from the shoulder line; lift: raised a little for balance). */
export function hangArm(P, k, out = 0.15, lift = 0) { const J = P.J, A = J.arm[k], sg = k === 'l' ? 1 : -1, { fw, left } = axes(P), side = left.clone().multiplyScalar(sg), sh = V3().setFromMatrixPosition(A.sh.matrixWorld);
  solveArm(J, k, sh.clone().addScaledVector(side, out).addScaledVector(fw, 0.06).add(V3(0, 0, -0.5 + lift)), sh.clone().addScaledVector(side, 0.3).addScaledVector(fw, -0.3).add(V3(0, 0, -0.25)), side.clone().multiplyScalar(-0.08).addScaledVector(fw, 0.12).add(V3(0, 0, -1)).normalize(), side.clone().negate().addScaledVector(fw, -0.3).normalize()); softHand(A.hand, 0.42, 0.28); }
/** e201: three views inside one shot: the step (0 … 2.5), the display cut-in (2.5 … 3.5), her face and the rest of N01 (3.5 … end). */
function e201(ctx, t, d) { const { s, rm } = dayRoom('e201', t, d, { cast: ['nara'] }), P = s.people.nara, J = P.J, sc = s.sets.eScale; setSweat(P, 0.3); sc.g.visible = true;
  const key = displayAt(t); sc.tex.redraw(key);
  // her body: over the doorway sill, then over the scale; the pelvis rides up by the platform's height as the weight moves onto it
  const F = stepFeet(t), shift = seg(t, STEP.r1 - 0.1, STEP.l0 + 0.05), settle = t > STEP.l1 ? 0.006 * Math.exp(-(t - STEP.l1) * 2.4) * Math.cos((t - STEP.l1) * 13) : 0, c0 = ONTO(0, 0.36, 0), c1 = ONTO(0, 0.07, 0);
  const root = lerpV(c0, c1, shift), rise = SCALE.top * Math.min(F.rk, 1) * 0.5 + SCALE.top * Math.min(F.lk, 1) * 0.5;
  const errs = standPose(P, { x: root.x, y: root.y, yaw: -Math.PI / 2, height: J.standZ - 0.02 + rise - 0.012 * Math.sin(Math.PI * seg(t, STEP.r0, STEP.l1)) - settle, lean: 0.05 + 0.06 * Math.sin(Math.PI * seg(t, STEP.r0, STEP.l1)), side: 0.04 * (seg(t, STEP.r0, STEP.r1) - seg(t, STEP.l0, STEP.l1)), feet: F.feet, pitch: F.pitch, toe: { l: V3(-1, 0.05, 0).normalize(), r: V3(-1, -0.05, 0).normalize() } }); // toes west, as she faces (yaw −π/2); axes(P) is not valid until standPose has set the yaw
  P.root.updateMatrixWorld(true); const { fw, left } = axes(P);
  // arms: loose at her sides, a little out for balance while a foot is in the air
  const bal = Math.sin(Math.PI * seg(t, STEP.r0, STEP.r1)) + Math.sin(Math.PI * seg(t, STEP.l0, STEP.l1)); for (const k of ['l', 'r']) hangArm(P, k, 0.15 + 0.04 * bal, 0.04 * bal);
  const disp = ONTO(0, -SCALE.len / 2 + 0.042), h = HEAD(P), cam = V3(0.75, 3.36, 1.0), boxes = [];
  // where she looks: the scale while she steps and reads; then (face view) down at the number, a breath, then up and across the room she means to save
  const up = seg(t, 3.95, 4.45), lookAt = t < 3.5 ? disp : lerpV(disp, V3(1.2, 2.6, 1.25), up); aimHead(J, lookAt, t < 3.5 ? 0.8 : 0.4 + 0.45 * up);
  const react = seg(t, 3.55, 3.85) * (1 - seg(t, 4.2, 4.6)); face(P, { look: lookAt, lid: 0.3 + 0.12 * react - 0.08 * up, brow: 0.12 * react + 0.12 * up, browIn: 0.45 * react, smile: -0.18 * react + 0.05 * up, open: 0.06 * react });
  let view = 'step';
  // the wide is panned south (look y 2.86): she walks in on the LEFT half, her head clear of the HUD panel (top-right, to y ~530)
  let C; if (t < 2.5) { fitSun(V3(3.1, 3.1, 0.8), 1.6); C = frame(ctx, { pos: cam.toArray(), look: [3.3, 2.86, 0.8], vfov: 66 }); boxes.push(badge(1 - seg(t, 2.1, 2.45))); }
  else if (t < 3.5) { view = 'display'; fitSun(disp, 0.6); const k = seg(t, 2.5, 3.5), eye = ONTO(0.02, -0.26, 0.74 - 0.03 * k); C = frame(ctx, { pos: eye.toArray(), look: ONTO(0, -0.075, SCALE.top).toArray(), up: fw.toArray(), vfov: 50 - 4 * k }); }
  else { view = 'face'; fitSun(h, 1.0); const k = seg(t, 3.5, 5.6), c = h.clone().addScaledVector(fw, 1.6 - 0.15 * k).addScaledVector(left, 0.22).add(V3(0, 0, -0.22)); C = frame(ctx, { pos: c.toArray(), look: h.clone().add(V3(0, 0, -0.09)).toArray(), vfov: 42 }); }
  // contact marks: how far each ankle missed its sole target, and each sole's height over what it stands on (platform top once planted)
  const sole = (k) => { const an = V3().setFromMatrixPosition(J.leg[k].an.matrixWorld); return an.z - J.leg[k].ankleH; }, on = (k) => (k === 'r' ? F.rk : F.lk) >= 1;
  const scr = (p) => { const q = C.math.toCam(p.toArray()); return q[2] > 0 ? C.math.toScreen(q).map((v) => Math.round(v)) : null; };
  return { view, headPx: scr(h), displayPx: scr(disp), display: key, load: +loadAt(t).toFixed(3), footErr: { l: +errs.l.toFixed(4), r: +errs.r.toFixed(4) }, soleGap: { l: on('l') ? +(sole('l') - SCALE.top).toFixed(4) : null, r: on('r') ? +(sole('r') - SCALE.top).toFixed(4) : null }, boxes }; }

export const SHOTS_E_SCALE = { e201: { f: e201 } };
