// NARA REUNION EP2, part E · the three women in e217's feed (owner 2026-11-14: "on nara watching fitness gym girl and clinic post make all girl different face
// style and cute sexy"). Each has HER OWN face design, none like Nara, May, Am or each other: head shape, eyes, brows, nose, lips, hairstyle, hair colour and
// skin tone all differ. All are adults (25–32), attractive and styled (lashes, liner, eyeshadow, blush, lip colour, flattering hair), dressed normally for
// where they are: a fitted sports tank and leggings at the gym, smart casual at the clinic, a white coat for the clinician. Tasteful: no revealing cuts.
//   ฝน Fon (27)     gym: a heart-shaped face with high cheekbones and a small pointed chin, a button nose, BIG round doe eyes with thick lashes, bold arched
//                   brows, glossy berry lips, rosy blush; deep golden-bronze skin; jet-black hair slicked up into a high top-knot bun, a white sports
//                   headband, two loose tendrils at the temples; small gold hoops. Berry-pink racer tank, charcoal leggings, white trainers.
//   มุก Muk (29)    clinic client: a long soft oval face, a slim straight nose, gently DOWN-turned almond "puppy" eyes with rose-mauve shadow, soft straight
//                   brows, small full coral-pink lips, peach blush under the eyes; fair porcelain skin; long ash-honey-brown hair in soft waves with a
//                   deep side part and a side-swept fringe; pearl studs. A sage blazer over a cream knit top, cream trousers, nude flats.
//   the clinician (about 32): a rounder face with full cheeks and a soft wide jaw, narrower UP-turned smiling eyes behind thin round gold glasses, a fine
//                   brown liner, softly arched thin brows, classic rose-red lips; warm honey skin; a short espresso-burgundy pixie with a long side-swept
//                   fringe; tiny gold studs. A white coat over light-blue scrubs, grey trousers.
import { THREE } from '/pp/gl.js';
import { part, lock, mat, clipShell } from '/pp/beam.js';
import { SPECS } from '/pp/cast.js';
import { CAST } from '/pp/stage.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hair tools on this person's own head surface (as cast.js amExtra): a shell offset out(d) from the skin, kept where keep(d) > 0; a lock in her hair colour. */
function kit(J, h, colour) { const surfR = (d) => h.surf(d).p.length();
  const shell = (out, keep, seg = 144) => { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)).rotateZ(Math.PI / 2), p = g.getAttribute('position'), v = V3(), val = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); val[i] = keep(v); v.multiplyScalar(surfR(v.clone()) + out(v)); p.setXYZ(i, v.x, v.y, v.z); } return clipShell(g, val); };
  const hair = (g, c = colour, o = {}) => { const m = part(g, c, { mat: { side: THREE.DoubleSide }, ...o }); J.head.add(m); return m; };
  return { shell, hair, at: (x, y, z, o = 0.01) => h.at(x, y, z, o) }; }

/** Soft blush (a radial fade on a small plane on each cheek); where: the cheek direction (x, y, z) for the left side. */
function blush(J, h, rgba, w, ht, where = [0.64, -0.74, -0.08], peak = 0.42) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, rgba + peak + ')'); g.addColorStop(0.5, rgba + (peak * 0.45).toFixed(3) + ')'); g.addColorStop(1, rgba + '0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) { const sp = h.surf(V3(s * where[0], where[1], where[2])), b = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); b.position.copy(sp.p).addScaledVector(sp.n, 0.0015); b.lookAt(b.position.clone().add(sp.n)); J.head.add(b); } }

/**
 * Eye makeup and shape: scale (the eye's size; z smaller = a narrower opening), tilt (+ lifts the outer corners, − turns them down), shadow (the upper lid's
 * colour), a lash line of thickness lash (and a flick of length wing at the outer corner), a lower line, lower lashes (n small spikes).
 */
function eyes(J, { scale = [1.5, 1.5, 1.35], tilt = 0, drop = 0, shadow = null, lash = 0.0019, wing = 0, lower = 0, lowerCol = '#4a2a24', lowLashes = 0, lashCol = '#141016' }) {
  for (const k of ['l', 'r']) { const E = J.eyes[k], sg = k === 'l' ? 1 : -1; E.e.scale.set(...scale); E.e.position.z -= drop; E.e.rotation.y = -tilt * sg; if (shadow) E.up.children[0].material = new THREE.MeshLambertMaterial({ color: shadow });
    const L = new THREE.Mesh(new THREE.TorusGeometry(0.0138 * 1.13, lash, 6, 24, Math.PI), mat(lashCol)); L.rotation.z = Math.PI; E.up.add(L);
    if (wing) { const tip = new THREE.Mesh(new THREE.ConeGeometry(lash * 1.1, wing, 6), mat(lashCol)); tip.position.set(sg * (0.0172 + wing * 0.25), -0.001, 0.0024); tip.rotation.z = -sg * 1.25; E.up.add(tip); }
    // a few longer lashes along the outer half of the upper lid: in the lash arc's plane (front half of the eye circle), standing out and up off the line
    for (let i = 0; i < 4; i++) { const a = sg > 0 ? 0.14 + i * 0.17 : Math.PI - 0.14 - i * 0.17, rad = V3(Math.cos(a), -Math.sin(a), 0), dir = rad.clone().add(V3(0, 0, 0.75)).normalize(), len = 0.0036 + i * 0.0005;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(lash * 0.75, len, 5), mat(lashCol)); sp.quaternion.setFromUnitVectors(V3(0, 1, 0), dir); sp.position.copy(rad).multiplyScalar(0.0138 * 1.13).addScaledVector(dir, len * 0.45); E.up.add(sp); }
    if (lower) { const lo = new THREE.Mesh(new THREE.TorusGeometry(0.0138 * 1.08, lower, 4, 16, Math.PI * 0.55), mat(lowerCol)); lo.rotation.z = sg > 0 ? -0.15 : Math.PI * 0.45 + 0.15; E.lo.add(lo); }
    for (let i = 0; i < lowLashes; i++) { const a = sg > 0 ? 0.2 + i * 0.16 : Math.PI - 0.2 - i * 0.16, rad = V3(Math.cos(a), -Math.sin(a), 0), dir = rad.clone().add(V3(0, 0, -0.6)).normalize(), sp = new THREE.Mesh(new THREE.ConeGeometry(0.0006, 0.0026, 4), mat(lashCol));
      sp.quaternion.setFromUnitVectors(V3(0, 1, 0), dir); sp.position.copy(rad).multiplyScalar(0.0138 * 1.1).addScaledVector(dir, 0.0011); E.lo.add(sp); } } }
const studs = (J, h, c, r = 0.0045) => { for (const s of [-1, 1]) { const e = part(new THREE.SphereGeometry(r, 10, 8), c, { outline: false }); e.position.set(s * (h.surf(V3(1, 0, 0)).p.x + 0.004), -0.004, -0.03); J.head.add(e); } };
const hoops = (J, h, c) => { for (const s of [-1, 1]) { const e = part(new THREE.TorusGeometry(0.011, 0.0016, 8, 24), c, { outline: false }); e.position.set(s * (h.surf(V3(1, 0, 0)).p.x + 0.005), -0.004, -0.045); e.rotation.y = Math.PI / 2; J.head.add(e); } };
/** Sleeveless: bare upper arms in her skin, no cuff at the elbow (as cast.js amExtra). */
const bareArms = (J, skin) => { for (const k of ['l', 'r']) { const A = J.arm[k]; A.up.children[0].material = mat(skin); if (A.el.children[1]) A.el.children[1].visible = false; } };

// ---------------------------------------------------------------------------------------------------- ฝน Fon
const FON_HAIR = '#121016';
const fonExtra = (J, h) => { const { shell, hair, at } = kit(J, h, FON_HAIR);
  // the cap: slicked back and up from a hairline that shows her forehead, close to the head (gel-smooth)
  hair(shell((d) => 0.006 + 0.006 * sm(-0.2, 0.8, d.z), (d) => d.z - 0.5 * sm(-0.2, -0.9, d.y) + 0.3 * sm(-0.2, 0.3, d.y) + 0.62 * sm(0.1, 0.7, d.y) - (Math.abs(d.x) > 0.72 && d.y < 0.05 ? 0.3 : 0)));
  // combed-up strands from the hairline to the crown (they read as a sleek pulled-up texture)
  for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.17; hair(lock([at(x * 0.95, -0.62, 0.62, 0.008), at(x * 0.7, -0.4, 0.86, 0.011), at(x * 0.25, -0.05, 1.0, 0.013)], 0.012, 0.007)); }
  for (let i = 0; i < 6; i++) { const a = (i / 5 - 0.5) * 2.2; hair(lock([at(Math.sin(a) * 0.95, 0.3 + 0.4 * Math.cos(a), 0.45, 0.009), at(Math.sin(a) * 0.6, 0.25, 0.85, 0.012), at(Math.sin(a) * 0.15, 0.02, 1.0, 0.013)], 0.013, 0.008)); }
  // the top-knot bun at the crown, wound (a ball and a twist around its base)
  const top = at(0, -0.02, 1, 0.0); const bun = part(new THREE.SphereGeometry(1, 28, 20).scale(0.056, 0.052, 0.046), FON_HAIR); bun.position.copy(top).add(V3(0, 0.004, 0.036)); J.head.add(bun);
  const tw = part(new THREE.TorusGeometry(0.046, 0.013, 10, 28), FON_HAIR); tw.position.copy(top).add(V3(0, 0.004, 0.008)); J.head.add(tw);
  for (let i = 0; i < 5; i++) { const a = i * 1.26; hair(lock([top.clone().add(V3(Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.06)), top.clone().add(V3(Math.cos(a + 0.8) * 0.05, Math.sin(a + 0.8) * 0.05, 0.05)), top.clone().add(V3(Math.cos(a + 1.6) * 0.045, Math.sin(a + 1.6) * 0.045, 0.02))], 0.012, 0.006)); }
  // two loose, softly curling tendrils at the temples, framing the face
  for (const s of [-1, 1]) hair(lock([at(s * 0.72, -0.5, 0.42, 0.008), at(s * 0.86, -0.46, 0.12, 0.014), at(s * 0.8, -0.56, -0.18, 0.018), at(s * 0.9, -0.42, -0.42, 0.02)], 0.007, 0.004), FON_HAIR, { outline: false });
  // a white sports headband just behind the hairline
  hair(lock([at(0.9, 0.0, 0.3, 0.012), at(0.62, -0.42, 0.66, 0.014), at(0, -0.56, 0.84, 0.015), at(-0.62, -0.42, 0.66, 0.014), at(-0.9, 0.0, 0.3, 0.012)], 0.011, 0.011), '#f4f4ef');
  // big round doe eyes, warm bronze shadow, thick lashes with a short flick, lower lashes
  eyes(J, { scale: [1.72, 1.72, 1.6], tilt: 0.05, drop: 0.003, shadow: '#a8684c', lash: 0.0022, wing: 0.008, lower: 0.0007, lowerCol: '#3a2018', lowLashes: 4 });
  blush(J, h, 'rgba(236,96,122,', 0.054, 0.032, [0.6, -0.76, -0.04], 0.5);
  for (const k of ['l', 'r']) J.brows[k].scale.set(1.12, 1, 1.5); // bold and arched
  J.mouth.scale.set(0.94, 1, 1.4); hoops(J, h, '#e2c062'); bareArms(J, SPECS.feedFon.skin);
  J.head.traverse((o) => { if (o.isMesh) o.receiveShadow = false; }); };

// ---------------------------------------------------------------------------------------------------- มุก Muk
const MUK_HAIR = '#7a573f', MUK_TIP = '#9a7656';
const mukExtra = (J, h) => { const { shell, hair, at } = kit(J, h, MUK_HAIR);
  // the cap with soft volume, open only for the face; a deep side part on her left (+x)
  hair(shell((d) => 0.012 + 0.016 * sm(0.4, -0.4, d.z) + 0.006 * sm(-0.2, 0.8, d.z), (d) => (Math.max(-0.26 - d.y, 0) > 0 && d.z < 0.5 && Math.abs(d.x) < 0.76 ? -1 : d.z + 1.2), 160));
  // the side-swept fringe: from the part across her forehead to her right temple, two layered locks
  hair(lock([at(0.36, -0.3, 0.96, 0.016), at(0.05, -0.74, 0.7, 0.02), at(-0.45, -0.8, 0.46, 0.018), at(-0.8, -0.5, 0.16, 0.016)], 0.03, 0.01));
  hair(lock([at(0.4, -0.2, 0.96, 0.02), at(0.1, -0.62, 0.82, 0.024), at(-0.5, -0.66, 0.6, 0.022), at(-0.88, -0.36, 0.2, 0.02)], 0.026, 0.01));
  // the short side behind the part sweeps back over her left ear
  hair(lock([at(0.44, -0.4, 0.86, 0.016), at(0.8, -0.42, 0.42, 0.02), at(0.95, -0.12, 0.1, 0.02)], 0.024, 0.012));
  // long soft waves: face-framing locks down to below the jaw (on the head surface), each with an S-wave
  for (const s of [-1, 1]) for (const [y0, w] of [[-0.42, 0.02], [-0.2, 0.024]]) hair(lock([at(s * 0.78, y0, 0.4, 0.014), at(s * 0.97, y0 + 0.04, 0.0, 0.02), at(s * 0.9, y0 + 0.1, -0.4, 0.026), at(s * 0.96, y0 + 0.16, -0.75, 0.03), at(s * 0.86, y0 + 0.24, -1.0, 0.03)], w, 0.01));
  // the long back: a wide fall behind the neck to the shoulder blades (behind the back, clear of it), two wavy side falls
  hair(lock([V3(0, 0.11, -0.03), V3(0, 0.15, -0.16), V3(0, 0.15, -0.3), V3(0, 0.14, -0.4)], 0.1, 0.06));
  for (const s of [-1, 1]) hair(lock([V3(s * 0.07, 0.1, -0.02), V3(s * 0.1, 0.14, -0.15), V3(s * 0.085, 0.16, -0.27), V3(s * 0.1, 0.15, -0.38)], 0.05, 0.026), MUK_TIP);
  // gently down-turned almond eyes, rose-mauve shadow, soft lashes and a thin brown lower line
  eyes(J, { scale: [1.56, 1.56, 1.32], tilt: -0.1, drop: 0.002, shadow: '#d49a98', lash: 0.0017, wing: 0, lower: 0.0006, lowerCol: '#6a3a32', lowLashes: 2, lashCol: '#2a1a16' });
  blush(J, h, 'rgba(250,140,130,', 0.06, 0.03, [0.56, -0.8, -0.0], 0.5);
  for (const k of ['l', 'r']) J.brows[k].scale.set(1.14, 1, 0.35); // soft straight brows
  J.mouth.position.copy(at(0, -0.87, -0.43, 0.003)); J.mouth.scale.set(0.84, 1, 1.5); studs(J, h, '#f6f1e6', 0.005); // the mouth a little higher (a shorter chin), fuller lips
  J.head.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  // the blazer's lapels: two panels of a darker sage over the knit top
  for (const s of [-1, 1]) { const l = part(new THREE.BoxGeometry(0.05, 0.008, 0.18), '#94a68c', { outline: false }); l.position.set(s * 0.066, -0.122, 0.09); l.rotation.y = s * 0.3; J.chest.add(l); } };

// ---------------------------------------------------------------------------------------------------- the clinician
const DOC_HAIR = '#3a1a20';
const docExtra = (J, h) => { const { shell, hair, at } = kit(J, h, DOC_HAIR);
  // a short pixie: a close cap with a soft hairline, short at the nape and over the ears
  hair(shell((d) => 0.008 + 0.012 * sm(-0.1, 0.9, d.z), (d) => d.z - 0.42 * sm(-0.2, -0.9, d.y) + 0.36 * sm(-0.2, 0.3, d.y) + 0.48 * sm(0.1, 0.7, d.y) - (Math.abs(d.x) > 0.74 && d.y < 0.1 ? 0.18 : 0)));
  // textured top, combed towards the front-right
  for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.18; hair(lock([at(x, 0.4, 0.9, 0.012), at(x - 0.08, -0.05, 1.0, 0.02), at(x - 0.14, -0.4, 0.88, 0.022)], 0.02, 0.01)); }
  // the long side-swept fringe: from a part over her left eye across the forehead, its tip at her right temple
  hair(lock([at(0.42, -0.36, 0.92, 0.018), at(0.1, -0.7, 0.74, 0.022), at(-0.36, -0.8, 0.54, 0.02), at(-0.72, -0.56, 0.3, 0.016)], 0.034, 0.008));
  hair(lock([at(0.3, -0.3, 0.96, 0.02), at(-0.06, -0.62, 0.84, 0.024), at(-0.56, -0.6, 0.6, 0.02)], 0.026, 0.008));
  // short pieces in front of the ears
  for (const s of [-1, 1]) hair(lock([at(s * 0.82, -0.36, 0.36, 0.01), at(s * 0.9, -0.4, 0.08, 0.012), at(s * 0.88, -0.44, -0.12, 0.012)], 0.012, 0.004));
  // narrower, up-turned smiling eyes; taupe shadow; a fine brown liner with a small lift
  eyes(J, { scale: [1.5, 1.5, 1.12], tilt: 0.16, drop: 0.0, shadow: '#c08e72', lash: 0.0018, wing: 0.006, lower: 0, lashCol: '#24140f' });
  blush(J, h, 'rgba(232,120,104,', 0.05, 0.03, [0.66, -0.72, -0.12], 0.38);
  for (const k of ['l', 'r']) J.brows[k].scale.set(1.05, 1, 1.15);
  J.mouth.scale.set(0.92, 1, 1.18); studs(J, h, '#e2c062', 0.0035);
  J.head.traverse((o) => { if (o.isMesh) o.receiveShadow = false; }); };

// ---- the SPECS (lower faces kept short and the jaws tapered so each reads as a pretty adult at phone size; the stage builds them with the cast; the keys go into CAST before the first frame)
SPECS.feedFon = { name: 'feedFon', seed: 71, softSkin: true, seg: 150, skin: '#a8714c', lip: '#c2426a', hair: FON_HAIR, brow: '#141016', iris: '#3a2214', nail: '#e86f95',
  head: { rx: 0.104, ryF: 0.108, ryB: 0.12, rzT: 0.13, rzB: 0.138, jaw: 0.27, jawAt: -0.05, cheek: 0.024, chin: 0.012, ex: 0.04 }, headScale: 1.18, nose: [0.0105, 0.0125, 0.0115],
  hairStyle: 'own', L: [0.39, 0.37], hipX: 0.084, shoulder: 0.176, neckR: 0.039, armR: 0.84, torso: { r: 0.86, ky: 0.66, waist: 0.82 },
  top: { color: '#d9466f', sleeve: 'none', collar: '#c23a62' }, leg: { color: '#25262e', r: 0.86 }, shoe: { color: '#f6f6f2', sole: '#d9466f' }, browW: 0.005, extra: fonExtra };
SPECS.feedMuk = { name: 'feedMuk', seed: 72, softSkin: true, seg: 150, skin: '#f2c9ad', lip: '#e0606f', hair: MUK_HAIR, brow: '#5a3e2e', iris: '#6a4a2a', nail: '#f0a6a6',
  head: { rx: 0.099, ryF: 0.108, ryB: 0.122, rzT: 0.137, rzB: 0.137, jaw: 0.22, jawAt: -0.06, cheek: 0.014, chin: 0.011, ex: 0.037 }, headScale: 1.16, bridge: true, nose: [0.0088, 0.0125, 0.0115],
  hairStyle: 'own', L: [0.37, 0.35], hipX: 0.084, shoulder: 0.178, neckR: 0.039, armR: 0.86, torso: { r: 0.9, ky: 0.68, waist: 0.88 },
  top: { color: '#a9bb9f', sleeve: 'long', inner: '#fbf5ea', vee: 0.06, collar: '#fbf5ea' }, leg: { color: '#ebe3d4', r: 0.94 }, shoe: { color: '#dcb8a0', sole: '#b08a72' }, browW: 0.0044, extra: mukExtra };
SPECS.feedDoc = { name: 'feedDoc', seed: 73, softSkin: true, seg: 150, skin: '#dcac80', lip: '#b23c4c', hair: DOC_HAIR, brow: '#2a1614', iris: '#2a1810', nail: '#e3b39a',
  head: { rx: 0.11, ryF: 0.112, ryB: 0.124, rzT: 0.128, rzB: 0.133, jaw: 0.12, jawAt: -0.08, cheek: 0.026, chin: 0.006, ex: 0.04 }, headScale: 1.14, bridge: true, nose: [0.012, 0.0155, 0.0145],
  hairStyle: 'own', glasses: '#b8945a', L: [0.38, 0.36], hipX: 0.086, shoulder: 0.182, neckR: 0.041, armR: 0.88, torso: { r: 0.9, ky: 0.68, waist: 0.9 },
  top: { color: '#f6f6f3', sleeve: 'long', inner: '#86aed0', vee: 0.07, buttons: '#cfcfcf', collar: '#ececea' }, leg: { color: '#5b5f6a', r: 0.94 }, shoe: { color: '#2a2a2e', sole: '#141416' }, browW: 0.0036, extra: docExtra };
for (const k of ['feedFon', 'feedMuk', 'feedDoc']) if (!CAST.includes(k)) CAST.push(k);
export const FEED_WOMEN = ['feedFon', 'feedMuk', 'feedDoc'];
