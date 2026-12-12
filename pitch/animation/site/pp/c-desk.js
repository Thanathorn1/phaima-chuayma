// EP2 part C: the desk (e206). Props this part adds to the room: a dust film over the desk top that clears only under the rag, a faded notebook, the EMPTY
// Valentine heart box from the EP1 school memory (same design: red heart, gold ribbon, the small "รักนะ" card; here faded and dusty, its hinged lid opens
// onto empty paper cups), and a real drawer in the drawer unit under the desk top (x 1.25 … 1.65) that slides out and back with the box inside.
// The desk's state is registered with addLayer('desk'): dirty before e206, the shot poses its own progress, clean (and the box in the drawer) after.
import { THREE, toon, V3, film, makeRag } from '/pp/c-kit.js';
import { R } from '/pp/room.js';
import { addLayer } from '/pp/state.js';

const TOP = R.desk.top;
/** The heart outline (EP1 shots-ep1.js school set), scaled about its middle. */
const HEART = [[[-0.02, -0.05], [-0.085, -0.01], [-0.085, 0.03]], [[-0.085, 0.07], [-0.035, 0.085], [0, 0.05]], [[0.035, 0.085], [0.085, 0.07], [0.085, 0.03]], [[0.085, -0.01], [0.02, -0.05], [0, -0.07]]];
export function heart(p, s = 1, cy = 0.005) { const f = (x, y) => [x * s, cy + (y - cy) * s]; p.moveTo(...f(0, -0.07)); for (const [a, b, c] of HEART) p.bezierCurveTo(...f(...a), ...f(...b), ...f(...c)); return p; }
export const BOX = { wall: 0.03, hinge: 0.056, lidS: 1.05, tipY: -0.0745 }; // base wall height; hinge line (local y) across the lobes; lid scale; lid tip (local y)

function heartBox() { const g = new THREE.Group(), red = '#a8434e', redIn = '#7d2f38', gold = '#c9ab62';
  // the base: a heart ring (walls) on a floor, a faded gold liner, six EMPTY brown paper cups
  const ring = heart(new THREE.Shape(), 1); ring.holes.push(heart(new THREE.Path(), 0.88)); const walls = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: BOX.wall, bevelEnabled: false, curveSegments: 28 }), [toon(red), toon(redIn)]); g.add(walls);
  const floor = new THREE.Mesh(new THREE.ExtrudeGeometry(heart(new THREE.Shape(), 0.9), { depth: 0.004, bevelEnabled: false, curveSegments: 28 }), toon(redIn)); g.add(floor);
  const liner = new THREE.Mesh(new THREE.ShapeGeometry(heart(new THREE.Shape(), 0.87), 28), toon('#cdb27a')); liner.position.z = 0.0045; g.add(liner);
  for (const [x, y] of [[-0.036, 0.032], [0.036, 0.032], [-0.04, -0.004], [0.04, -0.004], [0, 0.012], [0, -0.034]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.011, 18, 1, true).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ color: '#c9a56e', side: THREE.DoubleSide })); c.position.set(x, y, 0.0105); g.add(c); const b = new THREE.Mesh(new THREE.CircleGeometry(0.012, 18), toon('#e2cfa4')); b.position.set(x, y, 0.0052); g.add(b); }
  // the lid on a hinge across the lobes (it opens from the tip, the end nearest her)
  const pivot = new THREE.Group(); pivot.position.set(0, BOX.hinge, BOX.wall); g.add(pivot); const lid = new THREE.Group(); lid.position.set(0, -BOX.hinge, 0); pivot.add(lid);
  const lg = new THREE.ExtrudeGeometry(heart(new THREE.Shape(), BOX.lidS), { depth: 0.007, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 28 }); lg.translate(0, 0, 0.0025); lid.add(new THREE.Mesh(lg, toon(red)));
  const under = new THREE.Mesh(new THREE.ShapeGeometry(heart(new THREE.Shape(), 0.98), 28), toon('#d9c08a')); under.rotation.x = Math.PI; under.position.z = -0.0002; lid.add(under); // the lid's paper lining, seen when it opens
  const zt = 0.0122; const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.002), toon(gold)); rib.position.set(0, 0.005, zt); lid.add(rib); const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.012, 0.002), toon(gold)); rib2.position.set(0, 0.014, zt); lid.add(rib2);
  for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10).scale(0.018, 0.011, 0.005), toon(gold)); b.position.set(sx * 0.016, 0.03, zt + 0.004); b.rotation.z = sx * 0.5; lid.add(b); }
  const cc = document.createElement('canvas'); cc.width = 320; cc.height = 200; { const x = cc.getContext('2d'); x.fillStyle = '#f3ead6'; x.fillRect(0, 0, 320, 200); x.strokeStyle = '#d8a6a8'; x.lineWidth = 8; x.strokeRect(8, 8, 304, 184); x.fillStyle = '#b5404c'; x.font = '600 92px Kanit'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('รักนะ', 160, 104); }
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; const card = new THREE.Mesh(new THREE.PlaneGeometry(0.086, 0.054), new THREE.MeshLambertMaterial({ map: ct })); card.position.set(0, -0.02, zt + 0.0016); card.rotation.z = -0.06; lid.add(card); g.userData.card = ct;
  // years of dust on the lid
  const dm = new THREE.MeshBasicMaterial({ color: '#b9b0a0', transparent: true, opacity: 0.45, depthWrite: false }); for (let i = 0; i < 14; i++) { const a = i * 2.39, r = 0.012 + 0.05 * ((i * 0.37) % 1); const d = new THREE.Mesh(new THREE.CircleGeometry(0.003 + 0.004 * ((i * 0.61) % 1), 8), dm); d.position.set(Math.cos(a) * r, 0.005 + Math.sin(a) * r * 0.8, zt + 0.0024); lid.add(d); }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.userData.pivot = pivot; return g; }

function notebook() { const g = new THREE.Group(), add = (sx, sy, sz, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), toon(c)); m.position.z = z; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(0.15, 0.21, 0.0015, 0.00075, '#5f7590'); add(0.143, 0.205, 0.009, 0.006, '#ece5d4'); add(0.15, 0.21, 0.0015, 0.01125, '#6f86a6'); add(0.012, 0.21, 0.0125, 0.00625, '#4d607a'); return g; }
export const NB = { h: 0.012 };

/** The drawer: a front with a bar handle and an open wooden tray behind it; the group slides along +y (open, metres). */
export const DRAWER = { x: [1.27, 1.63], front: 0.68, z: [0.535, 0.695], bar: V3(1.45, 0.7205, 0.615), barR: 0.0065, floor: 0.5485, max: 0.27 };
function drawer(g) { const d = new THREE.Group(); g.add(d); const add = (x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]), toon(c)); m.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2); m.castShadow = m.receiveShadow = true; d.add(m); return m; };
  const X = DRAWER.x, F = DRAWER.front, Z = DRAWER.z; add(X, [F, F + 0.016], Z, '#7d6248'); add([X[0] + 0.01, X[1] - 0.01], [F + 0.0158, F + 0.0168], [Z[0] + 0.012, Z[1] - 0.012], '#86694e');
  // the tray: floor and walls, light wood inside
  add([X[0] + 0.01, X[1] - 0.01], [0.17, F], [0.542, DRAWER.floor], '#b89a76'); add([X[0] + 0.01, X[0] + 0.022], [0.17, F], [0.542, 0.675], '#a88a66'); add([X[1] - 0.022, X[1] - 0.01], [0.17, F], [0.542, 0.675], '#a88a66'); add([X[0] + 0.01, X[1] - 0.01], [0.17, 0.182], [0.542, 0.675], '#a88a66');
  const B = DRAWER.bar; const bar = new THREE.Mesh(new THREE.CylinderGeometry(DRAWER.barR, DRAWER.barR, 0.11, 14).rotateZ(Math.PI / 2), toon('#c9b48a')); bar.position.copy(B); d.add(bar); for (const dx of [-0.045, 0.045]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.026, 8).rotateX(Math.PI / 2), toon('#c9b48a')); s.position.set(B.x + dx, F + 0.016 + 0.013 - 0.0005, B.z); d.add(s); }
  return d; }

// ---- where things are
/** The box at rest on the desk (bottom centre, its tip towards her); the clean heart it leaves in the dust is drawn from the same pose. */
export const BOX_REST = { p: V3(1.07, 0.52, TOP + 0.0004), yaw: Math.PI + 0.25 };
/** The notebook lying over the box at the start (its west edge on the box, east edge on the desk) and where she slides it to. */
export const NB0 = V3(1.08, 0.52, TOP), NB1 = V3(1.44, 0.52, TOP);
const FILM = { x: [0.22, 1.68], y: [0.12, 0.71] };
export const filmUV = (x, y) => ({ u: (x - FILM.x[0]) / (FILM.x[1] - FILM.x[0]), v: (y - FILM.y[0]) / (FILM.y[1] - FILM.y[0]) });

let PROPS = null;
/** Build this part's desk props once (first frame that shows the room). */
export function deskProps(rm) { if (PROPS?.rm === rm) return PROPS; const g = new THREE.Group(); g.name = 'c-desk'; rm.g.add(g);
  const box = heartBox(); g.add(box); const nb = notebook(); g.add(nb); const dr = drawer(g); const rag = makeRag('#4fa3c7', 0.2, 0.15); g.add(rag);
  const W = FILM.x[1] - FILM.x[0], H = FILM.y[1] - FILM.y[0];
  const dust = film(W, H, 640, 260, (x, w, h) => { x.fillStyle = 'rgba(176,166,150,0.42)'; x.fillRect(0, 0, w, h); let s = 7; const q = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${150 + q() * 40},${142 + q() * 34},${128 + q() * 30},${0.12 + q() * 0.22})`; x.beginPath(); x.ellipse(q() * w, q() * h, 3 + q() * 22, 2 + q() * 12, q() * 3, 0, 7); x.fill(); }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(120,108,92,0.35)'; x.beginPath(); x.arc(q() * w, q() * h, 1 + q() * 2, 0, 7); x.fill(); } // crumbs
    // where the box has lain for years: a clean heart in the dust
    const c = filmUV(BOX_REST.p.x, BOX_REST.p.y); x.save(); x.globalCompositeOperation = 'destination-out'; x.translate(c.u * w, (1 - c.v) * h); x.scale(w / W, -h / H); x.rotate(BOX_REST.yaw); x.fillStyle = 'rgba(0,0,0,0.92)'; x.fill(new Path2D(heartSvg())); x.restore(); });
  dust.position.set((FILM.x[0] + FILM.x[1]) / 2, (FILM.y[0] + FILM.y[1]) / 2, TOP + 0.0007); dust.renderOrder = 1; g.add(dust);
  for (const o of [g]) o.traverse((m) => (m.userData.keep = true));
  PROPS = { rm, g, box, nb, dr, rag, dust }; return PROPS; }
/** The heart as an SVG path in metres (for the canvas). */
function heartSvg() { const f = (x, y) => `${x.toFixed(4)} ${y.toFixed(4)}`; let d = `M ${f(0, -0.07)}`; for (const [a, b, c] of HEART) d += ` C ${f(...a)} ${f(...b)} ${f(...c)}`; return d + ' Z'; }

/** Pose the box from a bottom-centre point and its local axes (X across the lobes, Z out of the lid); lid 0 shut … 1 open (≈ 110°). */
export function poseBox(box, C, X, Z, lid = 0) { const x = X.clone().normalize(), z = Z.clone().sub(x.clone().multiplyScalar(Z.dot(x))).normalize(), y = z.clone().cross(x); box.position.copy(C); box.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); box.userData.pivot.rotation.x = -1.92 * lid; box.updateMatrixWorld(true); return { X: x, Y: y, Z: z }; }
export const boxAtRest = (box) => poseBox(box, BOX_REST.p, V3(Math.cos(BOX_REST.yaw), Math.sin(BOX_REST.yaw), 0), V3(0, 0, 1));
/** The notebook at slide s (0 lying flat on top of the box … 1 at NB1 on the desk): it slides flat on the box until its middle passes the box's east edge,
 * then tips off it onto the desk. Returns the world point at the middle of its cover (where her palm pushes it) and the cover's normal. */
export function poseNotebook(nb, s) { const p = NB0.clone().lerp(NB1, s), off = 1 - Math.min(1, Math.max(0, (p.x - 1.14) / 0.12)), e = off * off * (3 - 2 * off), h = 0.0452 * e, tilt = 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (p.x - 1.14) / 0.12)));
  nb.position.set(p.x, p.y, TOP + 0.0004 + h + 0.075 * Math.sin(tilt)); nb.quaternion.setFromEuler(new THREE.Euler(0, 0, 0.08 + 0.05 * s)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tilt, 0))); nb.updateMatrixWorld(true);
  return { top: nb.localToWorld(V3(0, 0, NB.h)), n: V3(0, 0, 1).applyQuaternion(nb.quaternion) }; }

// ---- the desk's state through the day: dirty (dust film, dots, notebook over the box), clean (no dust, notebook squared away, the box in the shut drawer)
addLayer('desk', (rm, k) => { const D = deskProps(rm); D.rag.visible = false; D.dr.position.set(0, 0, 0);
  if (k >= 1) { rm.layers.desk.visible = false; D.dust.visible = false; D.box.visible = false; poseNotebook(D.nb, 1); return; }
  rm.layers.desk.visible = true; D.dust.visible = true; D.dust.userData.set('full'); D.box.visible = true; if (D.box.parent !== D.g) D.g.add(D.box); boxAtRest(D.box); poseNotebook(D.nb, 0); });
