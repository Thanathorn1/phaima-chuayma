// NARA REUNION EP2 part F: the noodle shop (owner 2026-11-14: "when she done clean before take a shower we feel hungry and go eat ร้านบะหมี่ แล้วนางก็ย้อนนึกถึง
// ตอนที่บอลเคยนั่งป้อนบะหมี่เธอ"). A small ORIGINAL Thai street noodle shop at dusk, built far from the room (x = +80): a stainless cart with a glass cabinet and a
// steaming pot, a hand-painted sign with a made-up name (no real brand), a stainless square table with a condiment caddy, plastic stools, warm hanging bulbs.
// Also the props the shots pose: bowls of egg-noodle soup, chopsticks (a real two-stick grip solved against the finger pads), hanging noodle strands and steam.
// Everything is posed from the shot's own time; nothing here remembers an earlier frame.
import { addSet, V3 } from '/pp/stage.js';
import { THREE, toon, rng } from '/pp/gl.js';
import { lathe, padWorld, curlFinger, curlThumb, solveArm, reachDigit } from '/pp/beam.js';

export const OX = 80;
/** Shop plan (world metres, z up; the shop's local origin at x = OX): the table, her stool (north side, facing south), the other stool (the table's east end, facing west). */
export const SHOP = { table: V3(OX, 0.7, 0), top: 0.72, half: 0.375, seat: 0.45, nara: { x: OX, y: 1.4, yaw: 0 }, ball: { x: OX + 0.74, y: 0.8, yaw: -Math.PI / 2 },
  bowlN: V3(OX - 0.03, 0.9, 0.72), bowlB: V3(OX + 0.21, 0.8, 0.72), pot: V3(OX - 0.85, 1.95, 0.85), sign: V3(OX - 1.3, 2.47, 1.92) };
const BOWL_R = 0.088, SOUP_Z = 0.058; // the bowl's rim radius and the soup's height above the table
export const soupZ = () => SHOP.top + SOUP_Z;

function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const basic = (map, o = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o });

/** A bowl of egg-noodle soup (บะหมี่น้ำ): white bowl with a painted band, brown broth, yellow noodle nests, red-edged roast pork, fish balls, greens, scallion. */
function bowl(seed) { const g = new THREE.Group(), q = rng(seed);
  const prof = [[0.036, 0], [0.04, 0.002], [0.041, 0.009], [0.05, 0.011], [0.066, 0.025], [0.08, 0.048], [0.088, 0.072], [0.085, 0.074], [0.079, 0.05], [0.064, 0.028], [0.044, 0.015], [0.001, 0.014]];
  const band = tex(256, 32, (x, w, h) => { x.fillStyle = '#f7f4ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#3f8a5a'; x.fillRect(0, 4, w, 5); x.fillStyle = '#c8402e'; for (let i = 0; i < 16; i++) { x.beginPath(); x.arc(i * 16 + 8, 18, 4, 0, 7); x.fill(); } x.fillStyle = '#3f8a5a'; x.fillRect(0, 26, w, 3); });
  const geo = lathe(prof, 1, 48), uv = geo.getAttribute('uv'); // the band sits on the outer wall near the rim: map the profile's v range there and plain white elsewhere
  for (let i = 0; i < uv.count; i++) { const v = uv.getY(i); uv.setY(i, Math.min(0.999, Math.max(0.001, (v - 0.42) / 0.2))); }
  const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: band, side: THREE.DoubleSide, gradientMap: toon('#fff').gradientMap })); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const soup = new THREE.Mesh(new THREE.CircleGeometry(0.079, 40), toon('#c47f3c')); soup.position.z = SOUP_Z; g.add(soup);
  const noodle = toon('#f0c94e'); for (let i = 0; i < 9; i++) { const a = q() * 6.28, r = 0.012 + q() * 0.05, tor = new THREE.Mesh(new THREE.TorusGeometry(0.012 + q() * 0.01, 0.0024, 6, 20, 4 + q() * 2), noodle); tor.position.set(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, SOUP_Z + 0.002); tor.rotation.set(0.1 * (q() - 0.5), 0.1 * (q() - 0.5), q() * 6.28); g.add(tor); }
  for (let i = 0; i < 4; i++) { const a = 0.6 + i * 0.42, s = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.005), toon('#e9d2b8')); s.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, SOUP_Z + 0.006 + i * 0.001); s.rotation.set(0.12, 0, a + 1.4); g.add(s);
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.005, 0.0055), toon('#c2382a')); e.position.set(0, 0.0115, 0); s.add(e); }
  for (const [a, r] of [[3.5, 0.045], [4.1, 0.052], [2.8, 0.03]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), toon('#f1ede2')); b.position.set(Math.cos(a) * r, Math.sin(a) * r, SOUP_Z + 0.004); g.add(b); }
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.028, 0.012, 0.003), toon('#3f8a3a')); l.position.set(-0.03 + i * 0.012, -0.04 + i * 0.008, SOUP_Z + 0.005); l.rotation.z = 0.5 + i * 0.6; g.add(l); }
  for (let i = 0; i < 14; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.002, 8), toon('#7cc04e')); s.rotation.x = Math.PI / 2; s.position.set((q() - 0.5) * 0.11, (q() - 0.5) * 0.11, SOUP_Z + 0.007); if (Math.hypot(s.position.x, s.position.y) < 0.07) g.add(s); }
  return g; }

/** A chopstick: a tapered square-ish stick, 23 cm; local +y from the tip (0) to the back end (L). */
export const STICK = 0.23;
function stick(color) { const g = new THREE.CylinderGeometry(0.0032, 0.0021, STICK, 8); g.translate(0, -STICK / 2, 0); g.rotateZ(Math.PI); const m = new THREE.Mesh(g, toon(color)); m.castShadow = true; return m; }

/** Steam: soft white puffs (sprites) that rise and fade; posed from t only. */
const puffTex = tex(64, 64, (x) => { const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); });
function puffs(n) { const out = []; for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false })); s.renderOrder = 5; out.push(s); } return out; }
/** Pose a steam column: base point, its radius, height, size, rate; a = overall strength. */
export function steam(list, base, t, { r = 0.05, h = 0.35, size = 0.09, rate = 0.45, a = 0.5, seed = 1 } = {}) { const n = list.length;
  list.forEach((s, i) => { const ph = ((t * rate + i / n + seed * 0.37) % 1 + 1) % 1, ang = i * 2.39 + seed, sway = Math.sin(t * 1.7 + i * 1.3) * 0.02 * (0.3 + ph);
    s.visible = a > 0.01; s.position.set(base.x + Math.cos(ang) * r * (0.4 + 0.6 * ph) + sway, base.y + Math.sin(ang) * r * (0.4 + 0.6 * ph), base.z + 0.01 + h * ph); s.scale.setScalar(size * (0.6 + 1.2 * ph)); s.material.opacity = a * Math.sin(Math.PI * ph) ** 1.4 * (0.55 + 0.45 * Math.sin(i * 7.1) ** 2); }); }

addSet('noodle', (S) => { const g = new THREE.Group(); S.scene.add(g); g.position.set(OX, 0, 0); const q = rng(80);
  const b = (sx, sy, sz, x, y, z, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), typeof c === 'string' ? toon(c) : c); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = o.cast ?? true; g.add(m); return m; };
  const cy = (r0, r1, h, x, y, z, c, seg = 20) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg).rotateX(Math.PI / 2), typeof c === 'string' ? toon(c) : c); m.position.set(x, y, z + h / 2); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  // floor (concrete), the street edge in front, back and side walls (green tiles below, cream paint above), ceiling
  b(9, 9, 0.05, 0, 0.5, -0.025, '#9a9387', { cast: false }); b(9, 0.12, 0.1, 0, -1.05, 0.05, '#b8b1a4', { cast: false }); b(9, 3, 0.05, 0, -2.6, -0.03, '#4c4a50', { cast: false });
  const tiles = tex(512, 256, (x, w, h) => { x.fillStyle = '#cfe0d6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a9c2b5'; x.lineWidth = 3; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, h); x.stroke(); } for (let j = 0; j <= 8; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(w, j * 32); x.stroke(); } });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(4.8, 1.1);
  const tileM = new THREE.MeshToonMaterial({ map: tiles, gradientMap: toon('#fff').gradientMap });
  b(4.9, 0.06, 1.1, 0, 2.53, 0.55, tileM, { cast: false }); b(4.9, 0.06, 1.9, 0, 2.53, 2.05, '#eadcb8', { cast: false }); b(4.9, 0.03, 0.06, 0, 2.5, 1.1, '#8fb3a0', { cast: false });
  const sideTiles = tiles.clone(); sideTiles.repeat.set(3.4, 1.1); sideTiles.needsUpdate = true; const sideM = new THREE.MeshToonMaterial({ map: sideTiles, gradientMap: toon('#fff').gradientMap });
  for (const x of [-2.45, 2.45]) { b(0.06, 3.6, 1.1, x, 0.75, 0.55, sideM, { cast: false }); b(0.06, 3.6, 1.9, x, 0.75, 2.05, '#e4d4ae', { cast: false }); }
  b(4.9, 3.6, 0.05, 0, 0.75, 3.0, '#d9cfb8', { cast: false });
  // the front: a rolled-up steel shutter box and an awning edge over the street (seen from inside only as a line)
  b(4.9, 0.25, 0.3, 0, -1.0, 2.85, '#7c8088');
  // the cart (stainless) against the back wall on the west: body, top, a glass cabinet with noodle nests and red pork, the pot with its lid off, a ladle
  const steel = toon('#c3c9cf'), steelD = toon('#9aa1a9');
  b(1.4, 0.58, 0.82, -1.3, 1.98, 0.41, steel); b(1.46, 0.64, 0.03, -1.3, 1.98, 0.835, steelD); for (const x of [-1.96, -0.64]) for (const y of [1.72, 2.24]) cy(0.03, 0.03, 0.06, x, y, 0, '#3a3c40', 12);
  b(1.38, 0.02, 0.6, -1.3, 1.685, 0.4, '#b3bac1'); for (let i = 0; i < 3; i++) b(0.02, 0.01, 0.5, -1.75 + i * 0.45, 1.676, 0.42, steelD);
  const glass = new THREE.MeshToonMaterial({ color: '#cfe8f0', transparent: true, opacity: 0.28, depthWrite: false, gradientMap: toon('#fff').gradientMap });
  const cab = new THREE.Group(); g.add(cab); cab.position.set(-1.62, 1.98, 0.85);
  for (const [sx, sy, sz, x, y, z] of [[0.74, 0.01, 0.5, 0, -0.2, 0.25], [0.74, 0.01, 0.5, 0, 0.2, 0.25], [0.01, 0.4, 0.5, -0.37, 0, 0.25], [0.01, 0.4, 0.5, 0.37, 0, 0.25], [0.76, 0.42, 0.01, 0, 0, 0.5]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), glass); m.position.set(x, y, z); m.renderOrder = 3; cab.add(m); }
  for (const [x, y, z] of [[-0.37, -0.2, 0.25], [0.37, -0.2, 0.25], [-0.37, 0.2, 0.25], [0.37, 0.2, 0.25]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.5), steelD); m.position.set(x, y, z); cab.add(m); }
  { const m = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.38, 0.01), steelD); m.position.set(0, 0, 0.23); cab.add(m); }
  for (let i = 0; i < 6; i++) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.014, 8, 16), toon('#f0c94e')); n.position.set(-0.26 + (i % 3) * 0.13, -0.06 + Math.floor(i / 3) * 0.12, 0.02); n.scale.z = 0.7; cab.add(n); }
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.2), toon('#b8302a')); r.position.set(-0.2 + i * 0.12, 0.1, 0.36); r.rotation.y = 0.1 * (i - 1); cab.add(r); const h = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.002, 6, 12), steelD); h.position.set(-0.2 + i * 0.12, 0.1, 0.47); h.rotation.x = Math.PI / 2; cab.add(h); }
  { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.7, 8).rotateZ(Math.PI / 2), steelD); bar.position.set(0, 0.1, 0.485); cab.add(bar); }
  for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.022, 0.016, 0.008), toon('#f4e9cf')); w.position.set(0.1 + (i % 3) * 0.06, -0.12 + Math.floor(i / 3) * 0.05, 0.25); cab.add(w); }
  const pot = cy(0.21, 0.21, 0.3, SHOP.pot.x - OX, SHOP.pot.y - 0.02, 0.85, steel, 32); const potIn = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), toon('#b98443')); potIn.position.set(SHOP.pot.x - OX, SHOP.pot.y - 0.02, 1.12); g.add(potIn);
  { const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 8, 40), steelD); rim.position.set(SHOP.pot.x - OX, SHOP.pot.y - 0.02, 1.15); g.add(rim); const lid = cy(0.18, 0.18, 0.015, -0.55, 2.35, 0.85, steelD, 28); lid.rotation.x = 0; const lad = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 8), steelD); lad.position.set(SHOP.pot.x - OX + 0.1, SHOP.pot.y + 0.02, 1.2); lad.rotation.set(0.5, 0.35, 0); g.add(lad); }
  // the hand-painted sign (made-up name) on the back wall above the cart, and a small menu board beside it
  const signT = tex(1024, 340, (x, w, h) => { x.fillStyle = '#f6e7c4'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c8402e'; x.lineWidth = 14; x.strokeRect(12, 12, w - 24, h - 24); x.fillStyle = '#c8402e'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 150px Kanit'; x.fillText('บะหมี่ลมเย็น', w / 2, 140); x.fillStyle = '#2f6b45'; x.font = '600 62px Kanit'; x.fillText('บะหมี่ · เกี๊ยว · หมูแดง', w / 2, 262); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.45), new THREE.MeshToonMaterial({ map: signT, gradientMap: toon('#fff').gradientMap })); m.position.set(SHOP.sign.x - OX, SHOP.sign.y, SHOP.sign.z); m.rotation.set(Math.PI / 2, 0, 0); g.add(m); b(1.42, 0.03, 0.51, SHOP.sign.x - OX, SHOP.sign.y + 0.025, SHOP.sign.z, '#7a4a2a'); }
  const menuT = tex(400, 520, (x, w, h) => { x.fillStyle = '#2b3a33'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8a6a44'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = '#f6efe0'; x.font = '600 50px Kanit'; x.textAlign = 'left';
    [['บะหมี่น้ำ', '50'], ['บะหมี่แห้ง', '50'], ['เกี๊ยวน้ำ', '50'], ['พิเศษ', '60']].forEach(([a, p], i) => { x.fillText(a, 34, 96 + i * 104); x.textAlign = 'right'; x.fillText(p, w - 34, 96 + i * 104); x.textAlign = 'left'; }); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), new THREE.MeshToonMaterial({ map: menuT, gradientMap: toon('#fff').gradientMap })); m.position.set(0.05, 2.495, 1.75); m.rotation.set(Math.PI / 2, 0, 0); g.add(m); }
  // a drinks fridge (plain, no logo), a wall fan, a shelf with a radio and a small shrine-free plant, a wall calendar picture (generic landscape)
  b(0.62, 0.6, 1.75, 1.75, 2.15, 0.875, '#e8e6e2'); { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.2), new THREE.MeshToonMaterial({ color: '#9ec7d6', transparent: true, opacity: 0.6, gradientMap: toon('#fff').gradientMap })); m.position.set(1.75, 1.845, 1.0); m.rotation.x = Math.PI / 2; g.add(m);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) cy(0.025, 0.025, 0.2, 1.57 + i * 0.07, 2.0, 0.5 + r * 0.3, ['#3f8a5a', '#d7a13a', '#c8402e', '#e9e6dc', '#4a78b0'][(i + r) % 5], 10); }
  { const fan = new THREE.Group(); g.add(fan); fan.position.set(2.38, 1.0, 2.25); const c = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.01, 6, 30), steelD); c.rotation.y = Math.PI / 2; fan.add(c); const hub = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), toon('#4a78b0')); fan.add(hub); for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.006, 0.08, 0.035), toon('#7fb0d8')); bl.position.set(0, Math.cos(i * 2.09) * 0.09, Math.sin(i * 2.09) * 0.09); bl.rotation.x = i * 2.09; fan.add(bl); } fan.rotation.z = -0.5; }
  const calT = tex(256, 360, (x, w, h) => { x.fillStyle = '#fffaf0'; x.fillRect(0, 0, w, h); const gr = x.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, '#f0a35a'); gr.addColorStop(1, '#f6d58e'); x.fillStyle = gr; x.fillRect(16, 16, w - 32, 190); x.fillStyle = '#3f6b4a'; x.beginPath(); x.moveTo(16, 206); x.lineTo(90, 110); x.lineTo(150, 170); x.lineTo(200, 120); x.lineTo(240, 206); x.fill(); x.fillStyle = '#c8402e'; x.font = '600 40px Kanit'; x.textAlign = 'center'; x.fillText('พฤศจิกายน', w / 2, 262); x.fillStyle = '#6a6a6a'; for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) x.fillRect(22 + c * 31, 286 + r * 22, 22, 12); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), new THREE.MeshToonMaterial({ map: calT, gradientMap: toon('#fff').gradientMap })); m.position.set(-2.415, 0.45, 1.75); m.rotation.set(Math.PI / 2, 0, 0); m.rotateOnWorldAxis(V3(0, 0, 1), Math.PI / 2); g.add(m); }
  // the tables: ours (stainless, square), a second one behind on the west; condiment caddy, chopstick tube, tissue roll on each
  const table = (x, y) => { b(0.75, 0.75, 0.025, x, y, SHOP.top - 0.0125, steel); b(0.71, 0.71, 0.06, x, y, SHOP.top - 0.055, steelD, { cast: false }); for (const sx of [-1, 1]) for (const sy of [-1, 1]) cy(0.016, 0.016, SHOP.top - 0.03, x + sx * 0.33, y + sy * 0.33, 0, steelD, 10); };
  const caddy = (x, y) => { const c = new THREE.Group(); g.add(c); c.position.set(x, y, SHOP.top); const tray = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.01), steelD); tray.position.z = 0.005; c.add(tray); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), steelD); hd.position.z = 0.09; c.add(hd); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 12), steelD); ring.position.z = 0.175; ring.rotation.x = Math.PI / 2; c.add(ring);
    [['#c8402e', '#d84a2a'], ['#f4f2ec', '#ffffff'], ['#b8742a', '#c98a3a'], ['#e9e0c0', '#efe7cf']].forEach(([fill], i) => { const px = (i % 2 ? 1 : -1) * 0.05, py = (i < 2 ? 1 : -1) * 0.05, jar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.075, 18).rotateX(Math.PI / 2), glass); jar.position.set(px, py, 0.048); jar.renderOrder = 3; c.add(jar);
      const inside = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.028, 0.05, 16).rotateX(Math.PI / 2), toon(fill)); inside.position.set(px, py, 0.037); c.add(inside); if (i === 2 || i === 3) for (let k = 0; k < 4; k++) { const ch = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), toon(i === 2 ? '#d84a2a' : '#5aa04a')); ch.position.set(px + (k - 1.5) * 0.01, py + Math.sin(k) * 0.01, 0.062); c.add(ch); }
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.008, 18).rotateX(Math.PI / 2), steel); lid.position.set(px, py, 0.089); c.add(lid); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.1, 6), steelD); sp.position.set(px + 0.01, py, 0.1); sp.rotation.x = 0.25; c.add(sp); }); return c; };
  const tube = (x, y) => { cy(0.03, 0.03, 0.13, x, y, SHOP.top, '#e0dad0', 16); for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0025, 0.23, 6).rotateX(Math.PI / 2), toon('#b5352b')); s.position.set(x + Math.cos(i * 2.4) * 0.016, y + Math.sin(i * 2.4) * 0.016, SHOP.top + 0.115); s.rotation.x = 0.06 * Math.sin(i); g.add(s); } };
  const roll = (x, y) => { const r = cy(0.05, 0.05, 0.1, x, y, SHOP.top, '#f2d6dc', 18); const h = cy(0.018, 0.018, 0.102, x, y, SHOP.top, '#b8a07a', 12); void r; void h; };
  const T = SHOP.table; table(T.x - OX, T.y); caddy(T.x - OX + 0.2, T.y - 0.24); tube(T.x - OX + 0.3, T.y - 0.08); roll(T.x - OX - 0.26, T.y - 0.26);
  table(-1.5, 0.15); caddy(-1.5, 0.15); tube(-1.3, 0.3);
  // plastic stools: hers (blue), the east one (red: the seat Ball used to take), more around the second table
  const stool = (x, y, c) => { const s = new THREE.Group(); g.add(s); s.position.set(x, y, 0); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.03, 28).rotateX(Math.PI / 2), toon(c)); top.position.z = SHOP.seat - 0.015; top.castShadow = top.receiveShadow = true; s.add(top);
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.175, 0.06, 28, 1, true).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ color: c, side: THREE.DoubleSide, gradientMap: toon('#fff').gradientMap })); sk.position.z = SHOP.seat - 0.06; s.add(sk);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, SHOP.seat - 0.05), toon(c)); l.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, (SHOP.seat - 0.05) / 2); l.rotation.set(0, 0, a); l.rotateOnAxis(V3(0, 1, 0), 0); l.castShadow = true; s.add(l); const fo = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.012), toon(c)); fo.position.set(Math.cos(a) * 0.165, Math.sin(a) * 0.165, 0.006); fo.rotation.z = a; s.add(fo); }
    { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.008, 6, 28), toon(c)); ring.position.z = 0.16; s.add(ring); } return s; };
  const stN = stool(SHOP.nara.x - OX, SHOP.nara.y - 0.02, '#3d72b8'), stB = stool(SHOP.ball.x - OX + 0.02, SHOP.ball.y, '#c8382e'); stool(-1.5, 0.75, '#c8382e'); stool(-2.05, 0.1, '#3d72b8'); stool(-1.0, -0.2, '#2f8a5a');
  // hanging bulbs (warm), their wires, and two lights
  const bulbs = []; for (const [x, y, z] of [[0.05, 0.95, 2.02], [-1.25, 1.55, 2.12], [1.35, 1.1, 2.15]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 3.0 - z, 6).rotateX(Math.PI / 2), toon('#222')); w.position.set(x, y, (3.0 + z) / 2); g.add(w); const so = cy(0.018, 0.022, 0.05, x, y, z + 0.04, '#2c2c2c', 12); void so;
    const bu = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 14), new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false })); bu.position.set(x, y, z); g.add(bu); bulbs.push(bu); }
  const L1 = new THREE.PointLight('#ffc983', 3.2, 6.5, 1.4); L1.position.set(0.05, 0.95, 1.95); g.add(L1); const L2 = new THREE.PointLight('#ffc983', 2.4, 6, 1.4); L2.position.set(-1.25, 1.55, 2.05); g.add(L2);
  // a fluorescent tube over the cart (cool), the sky beyond the open front at dusk (a plane far south)
  { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.1, 10).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f4fbff', toneMapped: false })); t.position.set(-1.3, 2.42, 2.6); g.add(t); }
  const skyT = tex(8, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3c3f78'); gr.addColorStop(0.55, '#b0688a'); gr.addColorStop(1, '#f2a35e'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), basic(skyT)); m.position.set(0, -12, 4); m.rotation.x = Math.PI / 2; m.rotateOnWorldAxis(V3(0, 0, 1), Math.PI); g.add(m); }
  // props the shots pose (world space)
  const bowlN = bowl(3), bowlB = bowl(7); S.scene.add(bowlN, bowlB); const sticks = { u: stick('#b5352b'), l: stick('#b5352b') }, sticksB = { u: stick('#b5352b'), l: stick('#b5352b') }; for (const s of [sticks, sticksB]) S.scene.add(s.u, s.l);
  const noodleM = toon('#f0c94e'), strands = [], strandsB = []; for (let i = 0; i < 7; i++) { for (const list of [strands, strandsB]) { const m = new THREE.Mesh(new THREE.BufferGeometry(), noodleM); m.castShadow = true; S.scene.add(m); list.push(m); } }
  const steamN = puffs(10), steamB = puffs(8), steamPot = puffs(14); for (const s of [...steamN, ...steamB, ...steamPot]) S.scene.add(s);
  const props = [bowlN, bowlB, sticks.u, sticks.l, sticksB.u, sticksB.l, ...strands, ...strandsB, ...steamN, ...steamB, ...steamPot];
  return { g, stN, stB, bowlN, bowlB, sticks, sticksB, strands, strandsB, steamN, steamB, steamPot, bulbs, L1, L2,
    show(where) { g.visible = where === 'noodle'; for (const p of props) p.visible = false; } }; });

/** Place a chopstick so its tip is at `tip` and it runs back along -dir (dir points from the back end to the tip). */
export function placeStick(m, tip, dir) { m.visible = true; m.position.copy(tip); m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize().negate()); m.updateMatrixWorld(true); }

/**
 * The chopstick grip (owner rule: a real grip, no stick floating beside the hand). The classic two-stick hold: the LOWER stick lies still in the thumb web
 * and on the side of the ring finger's last joint; the UPPER stick is held like a pen, its back end against the base of the index finger, pinched between the
 * thumb pad and the index pad with the middle finger under it. The shot gives where the tips are (`tip`, world), which way the sticks point (`D`, world) and
 * which way the thumb side faces (`U`, world, ~up): the hand is turned so the sticks run along D, the wrist is placed so the tips land on `tip`, the sticks
 * are laid from their rests in the hand to the tips, and then every finger pad is solved onto its stick (reachDigit). `open` parts the tips (0 … 1).
 * Returns the tips and the contact misses (metres): each pad to its stick surface, the tip error and the wrist's reach error.
 */
const SR = 0.0028; // a stick's radius where the fingers hold it
const Qb = (a, b) => { const e1 = a.clone().normalize(), e2 = b.clone().sub(e1.clone().multiplyScalar(e1.dot(b))).normalize(); return new THREE.Matrix4().makeBasis(e1, e2, e1.clone().cross(e2)); };
const onStick = (o, a, x) => { const v = x.clone().sub(o), c = o.clone().addScaledVector(a, v.dot(a)), n = x.clone().sub(c); return { c, n: n.lengthSq() > 1e-10 ? n.normalize() : V3(0, 0, 1) }; };
export function chopGrip(P, k, tip, D, U, pole, sticks, { open = 0.1 } = {}) { const J = P.J, A = J.arm[k], H = A.hand, s = A.s, F = H.fingers, sc = A.up.scale.x;
  for (const d of [...F, H.thumb]) { d._c = undefined; d._a = undefined; } // reachDigit's warm start would carry state between frames
  // the pen hold, in hand space (the hand is first put anywhere: digit poses do not depend on where it is). The upper stick lies on the thumb pad and runs
  // forward over the index pad (two contacts, like a pen); its back end rests in the web. The lower stick lies deep in the thumb web and runs out under the
  // middle finger to meet the upper one at the tips; the middle and ring fingers are then solved onto the sticks.
  curlFinger(F[0], 0.62, -0.03, s); curlFinger(F[1], 0.55, 0.0, s); curlFinger(F[2], 0.85, 0.05, s); curlFinger(F[3], 1.05, 0.12, s); curlThumb(H.thumb, 0.3, 0.75, s);
  const pre = new THREE.Quaternion().setFromRotationMatrix(Qb(D, U)); solveArm(J, k, tip.clone(), pole, V3(0, 0, -1).applyQuaternion(pre), V3(-s, 0, 0).applyQuaternion(pre)); A.wr.updateWorldMatrix(true, true);
  const loc = (w) => A.wr.worldToLocal(w.clone()), wld = (l) => A.wr.localToWorld(l.clone());
  const tpL = loc(padWorld(H.thumb, s)), ipL = loc(padWorld(F[0], s)), aUL = ipL.clone().sub(tpL).normalize(), TL = tpL.clone().addScaledVector(aUL, 0.165), restU = tpL.clone().addScaledVector(aUL, -0.045);
  F[0].base.updateWorldMatrix(true, false); H.thumb.base.updateWorldMatrix(true, false); const ibL = loc(V3().setFromMatrixPosition(F[0].base.matrixWorld)), tbL = loc(V3().setFromMatrixPosition(H.thumb.base.matrixWorld));
  const restL = ibL.clone().lerp(tbL, 0.5).add(V3(-s * 0.012, -0.008, 0)), aLL = TL.clone().sub(restL).normalize();
  // turn the hand so the sticks run along D with the thumb side towards U; then the wrist goes where the tips land on `tip`
  const mean = aUL.clone().add(aLL).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(Qb(D, U).multiply(Qb(mean, V3(s * 0.3, -1, 0)).transpose()));
  const handDir = V3(0, 0, -1).applyQuaternion(q), palmN = V3(-s, 0, 0).applyQuaternion(q), W = tip.clone().sub(TL.clone().multiplyScalar(sc).applyQuaternion(q));
  solveArm(J, k, W, pole, handDir, palmN); A.wr.updateWorldMatrix(true, true);
  const rU = wld(restU), rL = wld(restL), T = wld(TL), side = wld(tpL).sub(rL), Dn = T.clone().sub(rU).normalize(); side.sub(Dn.clone().multiplyScalar(side.dot(Dn))).normalize();
  const sep = 0.0058 + 0.016 * open, Tu = T.clone().addScaledVector(side, sep / 2), Tl = T.clone().addScaledVector(side, -sep / 2), aU = Tu.clone().sub(rU).normalize(), aL = Tl.clone().sub(rL).normalize();
  placeStick(sticks.u, Tu, aU); placeStick(sticks.l, Tl, aL);
  const put = (d, o, a, along = 0) => { const p = padWorld(d, s), { c, n } = onStick(o, a, p); return reachDigit(H, d, c.addScaledVector(a, along).addScaledVector(n, SR + 0.004), false, 1); };
  put(F[1], Tu, aU, 0.0); put(F[2], Tl, aL, 0.0);
  const surf = (d, o, a) => { const p = padWorld(d, s), { c } = onStick(o, a, p); return +(p.distanceTo(c) - SR).toFixed(4); };
  const pads = { thumb: surf(H.thumb, Tu, aU), index: surf(F[0], Tu, aU), middle: surf(F[1], Tu, aU), ring: surf(F[2], Tl, aL), webL: +(onStick(Tl, aL, wld(restL)).c.distanceTo(wld(restL))).toFixed(4) };
  const grip = { pads, tip: +tip.distanceTo(Tu.clone().lerp(Tl, 0.5)).toFixed(4), reach: +V3().setFromMatrixPosition(A.wr.matrixWorld).distanceTo(W).toFixed(4) };
  return { Tu, Tl, aU, aL, grip, hand: V3().setFromMatrixPosition(A.wr.matrixWorld).addScaledVector(handDir, 0.07), wr: A.wr, s }; }

/** Noodle strands hanging from the chopstick tips: each from a point between the tips, sagging, down to `end(i)` (a point in the soup or at the lips). */
export function hang(strands, tips, endOf, { sag = 0.03, swing = 0, n = strands.length } = {}) { const top = tips.Tu.clone().lerp(tips.Tl, 0.5), out = [];
  strands.forEach((m, i) => { if (i >= n) { m.visible = false; return; } const e = endOf(i), a = top.clone().add(V3((i - 3) * 0.0016, ((i * 7) % 5 - 2) * 0.0012, -0.004)), mid = a.clone().lerp(e, 0.5).add(V3(swing * Math.sin(i * 1.7) * 0.01, swing * Math.cos(i * 2.3) * 0.006, -sag * (0.6 + 0.4 * Math.sin(i * 3.1) ** 2)));
    const c = new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, 0.5).add(V3(0.002 * Math.sin(i), 0, -0.004)), mid, mid.clone().lerp(e, 0.6).add(V3(0.003 * Math.cos(i * 1.3), 0.002, 0)), e]); m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(c, 24, 0.0022, 6, false); m.visible = true; out.push(e); }); return top; }
export { V3 };
