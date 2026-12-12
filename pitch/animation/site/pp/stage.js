// NARA REUNION: one scene for every shot. Sets register here; a shot names where it is and who is in it, everything else is hidden, and every pose is set from
// the shot's own time, so a frame depends only on its index.
import { GL, THREE, camera, present, setGrade } from '/pp/gl.js';
import { restPose } from '/pp/beam.js';
import { legSpec, V3 } from '/pp/rig.js';
import { person, opacity } from '/pp/cast.js';

let S = null;
const hooks = [];
export function addSet(name, build) { hooks.push({ name, build }); }
// EP2 adds naraClean (after the shower); EP2 modules may push more keys (with their SPECS) before the first frame builds the stage
export const CAST = ['nara', 'may', 'ball', 'am', 'jet', 'demon', 'naraYoung', 'ballYoung', 'naraClean'];
export function getStage() { if (S) return S;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2c33');
  const amb = new THREE.AmbientLight('#fff6e6', 0.35), hemi = new THREE.HemisphereLight('#f2eee6', '#8a7a66', 1.0), sun = new THREE.DirectionalLight('#fff0d8', 1.4);
  scene.add(amb, hemi, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const people = {}; for (const k of CAST) { const P = person(k); legSpec(P.J); restPose(P.J); P.root.visible = false; scene.add(P.root); people[k] = P; }
  S = { scene, amb, hemi, sun, people, sets: {} };
  for (const h of hooks) S.sets[h.name] = h.build(S);
  return S; }
/** The key light's shadow fitted around what the shot looks at. */
export function fitSun(target, half, dir = V3(0.35, -0.6, 0.9).normalize()) { const k = S.sun, L = half * 4 + 12; k.target.position.copy(target); k.position.copy(target).addScaledVector(dir, L); k.target.updateMatrixWorld(); Object.assign(k.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: Math.max(0.5, L - half * 2 - 6), far: L + half * 2 + 6 }); k.shadow.camera.updateProjectionMatrix(); k.shadow.bias = -0.0004; k.shadow.normalBias = half * 0.004; }
/** What a shot wants: where (a set name or 'none'), cast (person keys), sky, light mood, walls to cut away. Everyone and every set not asked for is hidden. */
export function show({ where = 'none', cast = [], sky = '#2a2c33', cut = [], mood = 'night', dayK = 1 } = {}) { const s = getStage();
  for (const set of Object.values(s.sets)) set.show?.(where, { cast, cut, mood });
  for (const [k, P] of Object.entries(s.people)) { P.root.visible = cast.includes(k); if (P.root.visible) { restPose(P.J); P.root.position.set(0, 0, 0); P.root.rotation.set(0, 0, 0); P.root.scale.setScalar(1); if (P.S.ownMats) opacity(P, 1); } P.J.fxReset?.(); }
  s.scene.background.set(sky); s.amb.intensity = 0.32; s.hemi.intensity = mood === 'board' ? 1.25 : 0.72; s.sun.intensity = mood === 'board' ? 2.0 : 0.85; s.sun.color.set(mood === 'board' ? '#fff3df' : '#d8dcff');
  // EP2 daylight: day = 0…1 (1 full day, 0 night); the shot passes it from the story clock
  if (mood === 'day') { const d = dayK; s.amb.intensity = 0.32 + 0.12 * d; s.hemi.intensity = 0.72 + 0.48 * d; s.sun.intensity = 0.15 + 1.45 * d ** 1.6; /* evening (d ~0.25 from 19:00): hardly any sun, the lamp carries the room */ s.sun.color.set(d > 0.5 ? '#fff1dc' : '#ffd2a0'); } return s; }
/** Render through a camera into the WebGL canvas only (for a picture inside the picture). */
/** Cloth that follows the pose (a skirt) re-shapes itself once the shot has posed everyone, just before the picture is taken. */
const cloth = (s) => { for (const P of Object.values(s.people)) if (P.root.visible) P.J.beforeDraw?.(); };
export function renderView(cam) { const s = getStage(), C = camera(cam); cloth(s); C.three.far = cam.far ?? 200; C.three.updateProjectionMatrix(); C.three.updateMatrixWorld(true); setGrade({ on: false }); present(s.scene, C.three, { bloom: 0 }); return { GL, C }; }
/** Draw through a camera; rect draws the frame into a box (cropped from the centre of the 9:16 frame). */
export function frame(ctx, cam, { bloom = 0, threshold = 1.0, radius = 0.5, grade = null, rect = null, border = false } = {}) { const s = getStage(), C = camera(cam); cloth(s); C.three.far = cam.far ?? 200; C.three.updateProjectionMatrix(); C.three.updateMatrixWorld(true); setGrade(grade ?? { on: false }); present(s.scene, C.three, { bloom, threshold, radius });
  if (rect) { const [x, y, w, h] = rect, ar = w / h; let sw = 1080, sh = 1080 / ar; if (sh > 1920) { sh = 1920; sw = 1920 * ar; } ctx.drawImage(GL, (1080 - sw) / 2, (1920 - sh) / 2, sw, sh, x, y, w, h); if (border) { ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = '#3a3e45'; ctx.strokeRect(x, y, w, h); ctx.restore(); } } else ctx.drawImage(GL, 0, 0); return C; }
export { V3 };
