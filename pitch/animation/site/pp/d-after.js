// NARA REUNION EP2 part D: e214 (18:00) the same room before and after, May's voice note, "ห้องสะอาดแล้ว… เหลือเรา", and her own sweaty tee.
//   A  the entrance wide (WIDE's position, turned a little west so the desk and the floor under it are in frame; the same camera for both halves): the room as it was at 09:00 (the e201 state, morning light) and as it is now (the e214
//      state, evening light), a vertical wipe across the one frame so every landmark lines up. The case is open on the desk before and shut under it after.
//   B  over her right shoulder: the phone in the EP1 back grip, May's chat, the newest voice note playing (its bar fills with M02; Nara's mouth stays shut).
//   C  facing her: she lowers the phone, looks round the clean room as she says N05; on "เหลือเรา" she looks down at herself, pinches the soaked tee off her
//      chest, sniffs and winces. The tee is pulled by bending the tee's own surface round the pinch (restored right after the picture).
// Beat times come from the voice lines' own places in the edit (cues), so the shot still fits if the lead moves the lines or changes the length.
import { dayRoom, WIDE } from '/pp/shots-ep2.js';
import { frame, fitSun } from '/pp/stage.js';
import { THREE } from '/pp/gl.js';
import { face, setSweat } from '/pp/cast.js';
import { standPose, aimHead, restHand, clamp } from '/pp/rig.js';
import { pinchAt } from '/pp/beam.js';
import { holdPhone, HEAD } from '/pp/shots.js';
import { seg, ease, bodyDepth } from '/pp/d-kit.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r4 = (x) => +(+x).toFixed(4), chip = (...a) => globalThis.__chip(...a);
const shoulder = (J, k) => V3().setFromMatrixPosition(J.arm[k].sh.matrixWorld);
/** A voice line's start and length relative to this shot (from the cues; the edit's defaults if the piece is silent). */
function line(id, t, def) { const l = globalThis.__cues?.lines?.find((x) => x.id === id), T = globalThis.__filmT; if (!l || T == null) return def; return { at: l.start - (T - t), dur: l.end - l.start }; }

// she stands in the gap between the low table and the bed, facing the window (−y), so EP1's back grip (written for −y) applies as it is
// (moved 0.18 m south-west of the old spot: part C's full laundry bag now stands at (2.17, 2.12) behind her)
const ME = V3(2.02, 1.66), CAM_OTS = (h, ph) => ({ pos: h.clone().add(V3(0.46, 0.22, 0.04)).toArray(), look: ph.clone().add(V3(0, 0, 0.0)).toArray(), vfov: 40 });
// (over her LEFT shoulder: from the right her hair hides the phone; the phone is held a little further out from her chest than EP1's, so armclear.js swings her elbow less)
// the comparison camera: WIDE's eye at the entry, its aim swung ~10° west so the desk (and the case under it) is in the picture with the bed
// (a function: shots-ep2.js imports this module before WIDE exists)
const cmp = () => ({ pos: WIDE.pos, look: [1.75, 0.95, 0.45], vfov: WIDE.vfov });
// facing her from the window side, aimed a little high and off to her left so her head sits left of and below the owner's HUD panel (x 548+, y < 530)
// (aimed higher than before so her whole head sits below the panel's bottom edge, y 530, while she speaks N05)
const CAM_C = { pos: [ME.x + 0.62, 0.12, 1.3], look: [ME.x + 0.16, ME.y, 1.32], vfov: 64 };

// (drawn forward AND out to her left, so the tent shows in profile from the front camera instead of pointing into the lens)
// ---- the tee pull: a smooth tent in the tee surface at a point just under the neckline (her left of centre), drawn forward. The point is found in WORLD
// space (the most forward tee point at that height and side), so it does not depend on how the tee mesh is laid out internally.
const TEE = { sig: 0.085, side: 0.06, below: 0.22 };
function teePull(P, amt) { const J = P.J, m = J.chest.children[0], g = m.geometry, pos = g.getAttribute('position'), u = g.userData; u.base ??= Float32Array.from(pos.array); u.nbase ??= Float32Array.from(g.getAttribute('normal').array);
  m.updateWorldMatrix(true, false); const M = m.matrixWorld, inv = M.clone().invert(), b = u.base, sh = shoulder(J, 'l').lerp(shoulder(J, 'r'), 0.5), fw = V3(0, -1, 0).applyAxisAngle(V3(0, 0, 1), P.root.rotation.z), left = V3(-fw.y, fw.x, 0);
  const zc = HEAD(P).z - TEE.below, xc = sh.clone().addScaledVector(left, TEE.side), w = V3(); let c = -1, best = -9;
  for (let k = 0; k < pos.count; k++) { w.set(b[3 * k], b[3 * k + 1], b[3 * k + 2]).applyMatrix4(M); if (Math.abs(w.z - zc) > 0.012) continue; const lat = w.clone().sub(xc).dot(left); if (Math.abs(lat) > 0.015) continue; const f = w.clone().sub(sh).dot(fw); if (f > best) { best = f; c = k; } }
  const C = V3(b[3 * c], b[3 * c + 1], b[3 * c + 2]), nW = fw.clone().addScaledVector(left, 0.75).add(V3(0, 0, -0.1)).normalize(), n = nW.clone().transformDirection(inv);
  if (amt > 1e-4) { for (let k = 0; k < pos.count; k++) { const dx = b[3 * k] - C.x, dy = b[3 * k + 1] - C.y, dz = b[3 * k + 2] - C.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 9 * TEE.sig * TEE.sig) continue;
      const wt = Math.exp(-d2 / (TEE.sig * TEE.sig)); pos.setXYZ(k, b[3 * k] + n.x * amt * wt, b[3 * k + 1] + n.y * amt * wt, b[3 * k + 2] + n.z * amt * wt); }
    pos.needsUpdate = true; g.computeVertexNormals(); }
  const mv = V3(pos.getX(c), pos.getY(c), pos.getZ(c)).distanceTo(C); return { moved: mv, at: C.clone().applyMatrix4(M).addScaledVector(nW, amt), n: nW, restore() { if (amt <= 1e-4) return; pos.array.set(b); pos.needsUpdate = true; g.getAttribute('normal').array.set(u.nbase); g.getAttribute('normal').needsUpdate = true; } }; }

/** Where her free left hand hangs: beside her hip, moved out from the shoulder until the hand clears her hip and thigh (her body is wide there). */
function restAt(J) { const sh = shoulder(J, 'l'); let p = null; for (let o = 0.06; o <= 0.32; o += 0.02) { p = sh.clone().add(V3(o, -0.1, -0.46)); if (bodyDepth(J, p, 0.05).d < -0.01) break; } return p; }
const hangL = (J, W) => restHand(J, 'l', W, V3(0.15, -0.25, -1).normalize(), V3(1, 0, 0), { c: 0.45, th: 0.3 });

/** Nara in the clean room at ME with the phone in the EP1 back grip at `lift` (1 up at her eyes … 0 lowered to her waist). */
function stand(P, rm, lift, key) { const J = P.J; standPose(P, { x: ME.x, y: ME.y, yaw: 0, lean: 0.02, height: J.standZ - 0.02, feet: { l: V3(ME.x + 0.13, ME.y + 0.02, 0), r: V3(ME.x - 0.13, ME.y - 0.03, 0) } });
  const ph = rm.phone; ph.visible = true; const h = HEAD(P), up = h.clone().add(V3(0.0, -0.32, -0.23)), low = h.clone().add(V3(-0.2, -0.38, -0.56)), at = low.lerp(up, ease(lift));
  const g = holdPhone(P, ph, at, { tilt: -0.08 - 0.3 * (1 - lift), back: true }); ph.userData.tex.redraw(key); return { at, g }; }

export function e214(ctx, t, d) { const M = line('M02', t, { at: 1.0, dur: 1.73 }), N = line('N05', t, { at: 3.2, dur: 2.56 }), played = clamp((t - M.at) / M.dur);
  // the wipe takes 0.75 s, then the full AFTER frame holds ~1.45 s so the landmarks can be compared (M02 starts over it); the phone then shows the end of May's note
  const key = 'voicenote:both:' + played.toFixed(2), tB = Math.max(2.25, Math.min(M.at + 1.3, M.at + M.dur - 0.4)), tC = Math.max(tB + 0.8, N.at - 0.05), boxes = [];
  // ---- A: before | after
  if (t < tB) { const wipe = seg(t, 0.1, Math.min(0.85, tB - 1.2)), X = Math.round(1080 * wipe);
    { const { s, rm } = dayRoom('e201', 0, 1, { cast: [] }); rm.phone.visible = false; fitSun(V3(1.6, 2.1, 0.5), 3.0); frame(ctx, cmp()); }
    // the after half is the empty room too, so nothing stands in front of a landmark (May's note is heard over it; the next beat shows it playing)
    const { rm, st } = dayRoom('e214', t, d, { cast: [] }); rm.phone.visible = false;
    if (X > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, X, 1920); ctx.clip(); fitSun(V3(1.6, 2.1, 0.5), 3.0); frame(ctx, cmp()); ctx.restore(); }
    // the wipe's edge, and which side is which (the AFTER label rides in with the wipe)
    if (X > 2 && X < 1078) { ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(X - 3, 0, 6, 1920); }
    if (X < 900) boxes.push(chip('ก่อน · 09:00', Math.max(X + 24, 600), 1290, { size: 34, align: 'left', fill: 'rgba(15,17,19,0.8)', color: '#fff6df', role: 'label' }));
    if (X > 300) boxes.push(chip('หลัง · 18:00', Math.min(X - 24, 480), 1290, { size: 34, align: 'right', fill: 'rgba(209,254,23,0.95)', color: '#141704', role: 'label' }));
    // where the case is now, on screen: a small tag points at it once the after half has reached it
    const CMP = cmp(), bag = rm.bag.position, cam = new THREE.PerspectiveCamera(CMP.vfov, 1080 / 1920, 0.05, 50); cam.position.set(...CMP.pos); cam.up.set(0, 0, 1); cam.lookAt(...CMP.look); cam.updateMatrixWorld(true);
    const q = bag.clone().add(V3(0, 0, 0.2)).project(cam), qx = (q.x + 1) * 540, qy = (1 - q.y) * 960;
    if (X > qx + 20 && wipe > 0.6) boxes.push(chip('กระเป๋า+สัญญา เก็บแล้ว ↓', qx, qy - 70, { size: 26, align: 'center', fill: 'rgba(15,17,19,0.82)', color: '#fff6df', alpha: seg(wipe, 0.6, 0.9), role: 'label' }));
    return { caseOnScreen: [r4(qx), r4(qy)], boxes, beat: 'A', wipe: r4(wipe), caseAfter: bag.toArray().map(r4), caseShut: rm.bag.userData.hinge.rotation.x === 0, state: st }; }
  const { s, rm } = dayRoom('e214', t, d, { cast: ['nara'] }), P = s.people.nara, J = P.J; setSweat(P, 1);
  // ---- B: over her shoulder, the voice note playing
  if (t < tC) { const { at, g } = stand(P, rm, 1 - 0.45 * seg(t, tC - 0.45, tC), key); hangL(J, restAt(J)); aimHead(J, at, 0.85); face(P, { look: at, lid: 0.3, smile: 0.1 + 0.35 * played, brow: 0.1 * played });
    fitSun(V3(2.0, 1.6, 1.0), 1.6); frame(ctx, CAM_OTS(HEAD(P), at)); return { beat: 'B', played: r4(played), phoneGrip: r4(g.err), handFront: r4(g.front) }; }
  // ---- C: facing her. She has lowered the phone to her waist (still in the back grip, screen up) and looks round the room (N05's first half), then on
  // "เหลือเรา" down at herself; she pinches the soaked tee off her chest, fans it, sniffs and winces. The sniff and wince end 0.3 s before the cut.
  const Nend = N.at + N.dur, look = seg(t, N.at + 0.2, N.at + 1.1), down = seg(t, N.at + 1.15, N.at + 1.55), sh0 = Math.min(N.at + 1.45, d - 1.6), tEnd = Math.min(Nend + 0.4, d - 0.3);
  const pinch = seg(t, sh0, sh0 + 0.32), pull = seg(t, sh0 + 0.22, sh0 + 0.48), sniff = seg(t, tEnd - 0.55, tEnd - 0.3), wince = seg(t, tEnd - 0.28, tEnd);
  const { g } = stand(P, rm, 0, key), h = HEAD(P);
  // where she looks: the phone, then round the clean room (the bed, the window), then down at her own chest, into the collar for the sniff, away for the wince
  const roomPt = V3(3.0, 1.0, 0.7).lerp(V3(1.0, 0.2, 1.2), look), chest = h.clone().add(V3(0.05, -0.12, -0.35)); let gaze = h.clone().add(V3(-0.05, -0.5, -0.6)).lerp(roomPt, look).lerp(chest, down);
  gaze = gaze.lerp(h.clone().add(V3(0.06, -0.06, -0.3)), sniff).lerp(h.clone().add(V3(-0.15, -0.4, -0.05)), wince * 0.6);
  aimHead(J, gaze, 0.8 + 0.15 * sniff);
  // the tee: pinched at her left upper chest and drawn out up to 10 cm; she fans it off her skin (out, back a little, out) before she sniffs it
  const fan = pull * (0.8 + 0.2 * Math.cos(2 * Math.PI * clamp((t - sh0 - 0.5) / Math.max(0.2, tEnd - 0.55 - sh0 - 0.5)) * 2)), tp = teePull(P, 0.1 * fan); let pe = null, via = null;
  // the left hand hangs relaxed by her thigh until the reach starts
  const rest = restAt(J); hangL(J, rest); // (out beside her hip, not in it)
  if (pinch > 0) { const tI = tp.at.clone().addScaledVector(tp.n, -0.006).add(V3(0, 0, -0.012)), tT = tp.at.clone().addScaledVector(tp.n, 0.01).add(V3(0, 0, 0.006));
    // the reach swings OUT in front of her belly and up (a quadratic curve through `via`), never through her body: the straight line from the hip to the
    // collar runs inside the tee
    via = shoulder(J, 'l').add(V3(0.08, -0.48, -0.2)); const bez = (a, b, c, u) => a.clone().multiplyScalar((1 - u) ** 2).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(c, u * u);
    const go = bez(rest, via, tI, pinch), goT = bez(rest.clone().add(V3(0, -0.02, 0.01)), via.clone().add(V3(0, -0.02, 0.01)), tT, pinch);
    pe = pinchAt(J, 'l', go, goT, V3(-0.6, -0.3, -0.75).normalize(), shoulder(J, 'l').add(V3(0.3, -0.02, -0.55)), { fingerDir: V3(-0.2, 0.75, 0.65).normalize() }); }
  face(P, { look: gaze, lid: 0.28 + 0.2 * down + 0.15 * sniff, brow: 0.12 * look - 0.1 * sniff, browIn: 0.5 * sniff + 0.6 * wince, squint: 0.35 * sniff + 0.6 * wince, smile: 0.2 * look * (1 - down) - 0.5 * wince - 0.15 * sniff, purse: 0.35 * sniff * (1 - wince) });
  // how far the hand is in front of her belly on the reach (world y in front of the pelvis; > 0 is in front)
  J.pelvis.updateWorldMatrix(true, false); J.arm.l.wr.updateWorldMatrix(true, true); const wrW = V3().setFromMatrixPosition(J.arm.l.wr.matrixWorld), pel = V3().setFromMatrixPosition(J.pelvis.matrixWorld);
  fitSun(V3(2.0, 1.6, 1.0), 1.6); frame(ctx, CAM_C); tp.restore();
  return { beat: 'C', played: r4(played), phoneGrip: r4(g.err), handFront: r4(g.front), restIn: bodyDepth(J, rest, 0.05).d, pinch: pe ? { index: r4(pe.index), thumb: r4(pe.thumb), wrist: r4(pe.wrist) } : null, pull: r4(0.1 * fan),
    reach: r4(pinch), wristAhead: r4(pel.y - wrW.y), sniff: r4(sniff), wince: r4(wince), pinchBelowHead: r4(HEAD(P).z - tp.at.z), teeMoved: r4(tp.moved) }; }
