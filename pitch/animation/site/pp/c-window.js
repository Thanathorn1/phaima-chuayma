// EP2 part C: the window (e207). Props this part adds to the room: real glass in the south window's two panes (x 0.35 … 0.93 and 0.97 … 1.55, z 0.95 … 2.1),
// a grime film on the glass's room side (a canvas whose alpha is erased only where the cloth has passed), a yellow glass cloth, and the curtains pushed aside.
// The window's state is registered with addLayer('window'): grimy with the curtains drawn before e207, the shot poses its own progress, clean (and the
// curtains left open, the room brighter) after.
import { THREE, toon, V3, film, makeRag } from '/pp/c-kit.js';
import { R } from '/pp/room.js';
import { addLayer } from '/pp/state.js';

const W0 = R.window;
/** The glass sits in the wall's depth, behind the frame's inner face; the grime is a hair in front of it (room side). */
export const GLASS = { y: -0.03, film: -0.024, x: W0.x, z: W0.z, panes: [[W0.x[0], 0.93], [0.97, W0.x[1]]] };
export const winUV = (x, z) => ({ u: (x - GLASS.x[0]) / (GLASS.x[1] - GLASS.x[0]), v: (z - GLASS.z[0]) / (GLASS.z[1] - GLASS.z[0]) });

let PROPS = null;
/** Build the window props once (first frame that shows the room). */
export function windowProps(rm) { if (PROPS?.rm === rm) return PROPS; const g = new THREE.Group(); g.name = 'c-window'; rm.g.add(g);
  const Wd = GLASS.x[1] - GLASS.x[0], Ht = GLASS.z[1] - GLASS.z[0];
  // clear glass: a faint cool tint and a soft diagonal sheen, so a clean pane still reads as glass (not a hole)
  const sheen = document.createElement('canvas'); sheen.width = 256; sheen.height = 256; { const x = sheen.getContext('2d'); x.fillStyle = 'rgba(200,225,240,0.10)'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(255,255,255,0.16)'; for (const [a, w] of [[40, 34], [120, 14], [170, 22]]) { x.beginPath(); x.moveTo(a, 0); x.lineTo(a + w, 0); x.lineTo(a + w - 140, 256); x.lineTo(a - 140, 256); x.fill(); } }
  const st = new THREE.CanvasTexture(sheen); st.colorSpace = THREE.SRGBColorSpace;
  for (const [x0, x1] of GLASS.panes) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, Ht), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set((x0 + x1) / 2, GLASS.y, (GLASS.z[0] + GLASS.z[1]) / 2); m.rotation.x = Math.PI / 2; m.renderOrder = 1; g.add(m); }
  // the grime: months of city dust, rain streaks running down, a dirtier band along the bottom, fly specks; painted once, erased per frame along the cloth
  const grime = film(Wd, Ht, 600, 576, (x, w, h) => { let s = 19; const q = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(150,140,118,0.62)'); gr.addColorStop(0.7, 'rgba(140,128,104,0.72)'); gr.addColorStop(1, 'rgba(118,104,82,0.86)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(${120 + q() * 40},${110 + q() * 36},${90 + q() * 30},${0.12 + q() * 0.2})`; x.beginPath(); x.ellipse(q() * w, q() * h, 6 + q() * 30, 4 + q() * 18, q() * 3, 0, 7); x.fill(); }
    for (let i = 0; i < 70; i++) { const sx = q() * w, sy = q() * h * 0.7, len = 40 + q() * 160; x.strokeStyle = `rgba(100,88,68,${0.18 + q() * 0.22})`; x.lineWidth = 1.5 + q() * 3; x.beginPath(); x.moveTo(sx, sy); x.bezierCurveTo(sx + 3, sy + len * 0.3, sx - 3, sy + len * 0.6, sx + q() * 4 - 2, sy + len); x.stroke(); }
    for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(60,50,40,0.5)'; x.beginPath(); x.arc(q() * w, q() * h, 0.8 + q() * 1.8, 0, 7); x.fill(); } });
  grime.material.side = THREE.DoubleSide; grime.material.toneMapped = false; grime.position.set((GLASS.x[0] + GLASS.x[1]) / 2, GLASS.film, (GLASS.z[0] + GLASS.z[1]) / 2); grime.rotation.x = Math.PI / 2; grime.renderOrder = 2; g.add(grime);
  // the room's day sky (setClock paints rm.night) is a plane that faces away from the room, so from inside the window only its culled back shows; this copy of
  // it faces the room (same texture, same place, turned about the vertical so nothing reads mirrored)
  if (rm.night) { const sky = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshBasicMaterial({ map: rm.night, toneMapped: false })); sky.position.set(0.95, -1.38, 1.5); sky.rotation.x = Math.PI / 2; sky.rotateY(Math.PI); g.add(sky); }
  const rag = makeRag('#e6c23a', 0.2, 0.15); g.add(rag); rag.visible = false;
  // the room's curtains (EP1 build: two boxes in #7e8aa0 hanging in front of the window); remembered so they can be gathered at the sides and put back
  const curtains = []; rm.g.traverse((m) => { if (m.isMesh && m.material?.color?.getHexString?.() === '7e8aa0' && Math.abs(m.position.y - 0.06) < 0.01) curtains.push({ m, x: m.position.x, w: m.geometry.parameters.width }); });
  const wiper = makeWiper(); g.add(wiper); wiper.visible = false;
  g.traverse((m) => (m.userData.keep = true));
  PROPS = { rm, g, grime, rag, curtains, wiper }; return PROPS; }

/**
 * The window wiper: a flat pad wrapped in a yellow microfibre cloth (the part that touches the glass) on a swivel, and a 0.7 m handle. The desk stands in front
 * of the window and the glass is out of arm's reach over it, so she cleans it the way people do over furniture: with a cloth pad on a handle.
 * Local frame of the head: origin at the middle of the cloth's face, +y out of the glass (into the room), x along the pad's width, z up.
 */
export const WIPER = { w: 0.26, h: 0.075, cloth: 0.006, back: 0.034, len: 0.7, r: 0.0125 };
function makeWiper() { const g = new THREE.Group(), head = new THREE.Group(); g.add(head); const W = WIPER;
  // the cloth: a soft slab with a lumpy face and fringed edges
  const cg = new THREE.BoxGeometry(W.w + 0.014, W.cloth + 0.012, W.h + 0.014, 26, 2, 8), p = cg.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setY(i, y + 0.0015 * Math.sin(x * 160) * Math.sin(z * 120)); } cg.computeVertexNormals(); cg.translate(0, (W.cloth + 0.012) / 2, 0);
  const cloth = new THREE.Mesh(cg, toon('#e6c23a')); head.add(cloth);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W.w - 0.01, W.back - 0.012, W.h - 0.012), toon('#4a5260')); back.position.y = W.cloth + 0.012 + (W.back - 0.012) / 2; head.add(back);
  const sw = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), toon('#3a404c')); sw.position.y = W.cloth + W.back + 0.004; head.add(sw);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(W.r, W.r, W.len, 14).translate(0, W.len / 2, 0), toon('#8fa3b8')); g.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(W.r + 0.003, W.r + 0.003, 0.16, 14).translate(0, W.len - 0.1, 0), toon('#2f3540')); handle.add(grip);
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.userData = { head, handle }; return g; }
/** Pose the wiper: the cloth's face centred on C (on the glass, outward normal N), the pad's width along X; the handle leaves the swivel along dir.
 * Returns the handle's axis as a segment { a, b } (world) for the grip check. */
export function poseWiper(wp, C, N, X, dir) { const { head, handle } = wp.userData, y = N.clone().normalize(), x = X.clone().sub(y.clone().multiplyScalar(X.dot(y))).normalize(), z = x.clone().cross(y);
  wp.position.set(0, 0, 0); wp.quaternion.identity(); head.position.copy(C); head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const sw = C.clone().addScaledVector(y, WIPER.cloth + WIPER.back + 0.004), d = dir.clone().normalize(); handle.position.copy(sw); handle.quaternion.setFromUnitVectors(V3(0, 1, 0), d); wp.updateMatrixWorld(true);
  return { a: sw, b: sw.clone().addScaledVector(d, WIPER.len), d }; }

/** Curtains: 0 drawn as in EP1 … 1 gathered at the sides of the window (so the whole glass shows). */
export function curtainsOpen(W, k) { for (const c of W.curtains) { const west = c.x < 0.95, w1 = west ? 0.15 : 0.15, x1 = west ? 0.27 + w1 / 2 : 1.66 - w1 / 2, sc = 1 + (w1 / c.w - 1) * k;
  c.m.scale.set(sc, 1 + 0.9 * k, 1); c.m.position.x = c.x + (x1 - c.x) * k; } }

// ---- the window's state through the day: grimy, curtains drawn (before e207); clean, curtains open (after). e207 poses its own frames.
addLayer('window', (rm, k, { id }) => { const W = windowProps(rm); W.rag.visible = false; if (rm.layers.window) rm.layers.window.visible = k < 1;
  if (id === 'e207' && k > 0 && k < 1) return;
  W.grime.visible = k < 1; if (k < 1) W.grime.userData.set('full'); curtainsOpen(W, k >= 1 ? 1 : 0); });
