// 30 วันก่อนงานเลี้ยงรุ่น (NARA REUNION, 30 episodes): the cast. Six NEW original adults on the people.js grammar (metres, z up, faces −y; a person's
// left is +x). Nothing is taken from the Skin Sag Nara: no sag field, no canopy, no shared mesh. Each has their own head shape, eyes, brows, mouth colour,
// hair silhouette, height and colour family, so no two read as the same face recoloured.
//   นารา Nara 22   larger soft build, round full face with a soft double chin, a mole on her LEFT cheek beside the nose, long unwashed hair with flyaways
//                  in a loose low tie, a few acne marks, faded oversized sage tee, lounge pants, slippers. Neglect is shown as separate small marks and by the
//                  room, never by her size or skin tone: the same face and body carry her later, cleaner episodes.
//   เมย์ May 22     petite, short bob with a mustard clip, big bright eyes, mustard cardigan over white.
//   บอล Ball 24     tall, lean, side-swept hair, long jaw, strong straight brows, pale-blue shirt, chinos.
//   แอม Am 21       her own V-line face with cat-eye makeup and curtain bangs, auburn high ponytail, gold studs, rose sleeveless V-neck top, short white skirt (see amExtra).
//   เจต Jet 28      trainer: broad shoulders, cropped hair and a short beard, teal sports polo, black joggers.
//   คุณเงา the demon (adult, ageless): very tall and narrow, long face, ash-lilac skin, slicked black hair, two small dark horns, gold eyes with a faint
//                  glow, charcoal suit over a wine-red shirt. Own design.
import { THREE } from '/pp/gl.js';
import { buildPerson } from '/pp/people.js';
import { ell, mat, part, lock, setFace, clipShell } from '/pp/beam.js';
import { installArmClear } from '/pp/armclear.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const H0 = { rx: 0.112, ryF: 0.118, ryB: 0.128, rzT: 0.133, rzB: 0.145, jaw: 0.12, cheek: 0.012, chin: 0.008, ex: 0.038 };

/** Small marks laid on the head surface (a mole, acne): each a flat ellipsoid sitting on the skin, along its normal. */
function marks(J, h, list) { for (const [d, r, col, flat = 0.4] of list) { const s = h.surf(V3(...d)), m = part(ell(r, r, r * flat, 12), col, { outline: false }); m.position.copy(s.p).addScaledVector(s.n, r * 0.15); m.lookAt(m.position.clone().add(s.n)); J.head.add(m); } }

/** Soft blush on both cheeks: a radial fade (rgba prefix, e.g. 'rgba(242,128,112,') on a small plane laid on the cheek surface. */
function blushPair(J, h, rgba, w, ht) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, rgba + '0.4)'); g.addColorStop(0.5, rgba + '0.18)'); g.addColorStop(1, rgba + '0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) { const sp = h.surf(V3(s * 0.64, -0.74, -0.08)), b = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); b.position.copy(sp.p).addScaledVector(sp.n, 0.0015); b.lookAt(b.position.clone().add(sp.n)); J.head.add(b); } }
/** Smooth (non-banded) material, as the Skin Sag film used for skin and soft clothes. */
const softMats = new Map(); function softMat(c, em = '#000000') { if (!softMats.has(c)) softMats.set(c, new THREE.MeshLambertMaterial({ color: c, emissive: em, emissiveIntensity: 0.18, side: THREE.DoubleSide })); return softMats.get(c); }
/**
 * A sagging donut: a ring around a body part (ellipse rx × ry in plan), its tube a wide × b tall; the lower half of the tube hangs (hang × longer), most at the
 * front (−y), where the whole ring also droops and bulges outward. The inner half of the tube sits inside the body.
 */
function sagRing({ rx, ry, a, b, hang = 1.6, droop = 0.02, bulge = 0.01, seg = 72, tube = 22, shade = null }) { const pos = [], idx = [], col = [], c0 = shade && new THREE.Color(shade[0]), c1 = shade && new THREE.Color(shade[1]);
  for (let i = 0; i <= seg; i++) { const u = (i / seg) * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u), front = Math.max(0, -su) ** 1.4, nl = Math.hypot(cu * ry, su * rx), nx = (cu * ry) / nl, ny = (su * rx) / nl, cz = -droop * front;
    for (let j = 0; j <= tube; j++) { const v = (j / tube) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v), lo = sv < 0; let out = a * (1 + 0.35 * front) * cv + (lo ? -sv * bulge * front : 0); const up = lo ? b * sv * hang * (1 + 0.4 * front) : b * sv; if (lo && cv > 0) out += a * 0.25 * cv * -sv; pos.push(rx * cu + nx * out, ry * su + ny * out, cz + up); if (shade) { const k = Math.max(sm(0.35, 0.95, sv) * sm(0.5, -0.4, cv), sm(-0.55, -0.95, sv) * 0.85, sm(-0.2, -0.8, cv) * 0.6); const c = c0.clone().lerp(c1, Math.min(1, k)); col.push(c.r, c.g, c.b); } } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) { const A = i * (tube + 1) + j, B = A + tube + 1; idx.push(A, B, A + 1, A + 1, B, B + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (shade) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
/**
 * Nara's tee as ONE surface (chest space, metres, front −y): the people.js chest profile, densely sampled, then pushed out along its normal by smooth fields: a bust
 * that sits low, an underbust and a mid-belly crease, an upper roll that wraps to the sides, a lower belly that hangs over the waistband, love handles and back
 * rolls, and a back hem lowered and pushed out to drape over her seat. Vertex colours carry the fabric's fold shading and an old stain.
 */
function torsoGeo(TC = DIRTY) { const tr = 1.22, K = 0.208 / 0.2, ky = 0.86, wa = 1.1, prof = [[0.17 * tr, -0.355], [0.18 * tr, -0.3], [0.182 * tr, -0.22], [0.172 * tr * wa, -0.1], [0.19 * K, 0.02], [0.205 * K, 0.12], [0.2 * K, 0.17], [0.12, 0.21], [0.075, 0.225], [0.07, 0.235]];
  const rows = 110, segs = 96, Rz = (z) => { for (let i = 1; i < prof.length; i++) if (z <= prof[i][1]) { const [r0, z0] = prof[i - 1], [r1, z1] = prof[i], t = (z - z0) / (z1 - z0), e = t * t * (3 - 2 * t); return r0 + (r1 - r0) * e; } return 0.07; };
  const G = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), pos = [], col = [], idx = [], tee = new THREE.Color(TC.tee), fold = new THREE.Color(TC.fold), stain = new THREE.Color(TC.stain), sweatC = new THREE.Color(TC.sweat), sw = [];
  for (let j = 0; j <= rows; j++) { const z0 = -0.355 + (0.59 * j) / rows, r = Rz(z0);
    for (let i = 0; i <= segs; i++) { const th = (i / segs) * Math.PI * 2 - Math.PI, f = Math.max(0, Math.cos(th)) ** 1.3, bk = Math.max(0, -Math.cos(th)) ** 1.4, sd = 1 - Math.abs(Math.cos(th)), up = sm(0.17, 0.235, z0);
      // the bust under the tee; a looser tee (TC.drape > 0, the clean one) drapes over it as one soft shape instead of two (review: no breast/nipple detail on the pale tee)
      let d = 0; const dr = TC.drape ?? 0; for (const s of [-1, 1]) { const w = z0 < 0.04 ? 0.08 + 0.03 * dr : 0.055 + 0.04 * dr; d += 0.05 * (1 - 0.35 * dr) * Math.exp(-(((th - s * 0.42 * (1 - 0.6 * dr)) / (0.34 + 0.2 * dr)) ** 2) - (((z0 - 0.04) / w) ** 2)); }
      const roll = 0.03 * G(z0, -0.06, 0.045) * (0.35 + 0.65 * f), belly = 0.072 * G(z0, -0.215, 0.075) * f ** 0.9 * (1 - 0.85 * sm(-0.29, -0.345, z0)), handles = 0.026 * G(z0, -0.16, 0.04) * (sd + 0.4 * bk) + 0.018 * bk * G(z0, -0.03, 0.035) + 0.014 * bk * G(z0, 0.07, 0.03);
      const crease = 0.011 * G(z0, -0.115, 0.016) * (0.4 + 0.6 * f + 0.4 * bk) + 0.01 * G(z0, -0.012, 0.014) * f + 0.007 * bk * G(z0, 0.02, 0.012), seat = 0.068 * Math.max(0, -Math.cos(th)) ** 0.55 * sm(-0.15, -0.3, z0);
      d += roll + belly + handles + seat - crease; d *= 1 - up; const nx0 = Math.sin(th) / r, ny0 = -Math.cos(th) / (r * ky), nl = Math.hypot(nx0, ny0), nx = nx0 / nl, ny = ny0 / nl;
      // owner 2026-11-14 ("the shirt overlaps the neck sag; show all of the neck sag"): a scooped neckline at the front, pulled in and down under the sagging neck ring
      const scoop = f ** 0.8 * sm(0.15, 0.235, z0); d -= 0.03 * scoop;
      const zz = z0 - 0.02 * f * sm(-0.05, -0.25, z0) - 0.01 * bk * sm(-0.2, -0.33, z0) - 0.045 * scoop; pos.push(r * Math.sin(th) + nx * d, -r * Math.cos(th) * ky + ny * d, zz);
      const k = Math.min(1, crease * 70), c = tee.clone().lerp(fold, k).lerp(stain, 0.7 * Math.exp(-(((th + 0.35) / 0.18) ** 2) - (((z0 + 0.08) / 0.03) ** 2))); col.push(c.r, c.g, c.b);
      // EP2: where a long day of cleaning soaks the tee (under the arms, down the chest, a patch on the back): a second colour set, blended in by setSweat
      const wet = Math.max(Math.exp(-(((Math.abs(th) - 1.45) / 0.28) ** 2) - (((z0 - 0.12) / 0.06) ** 2)), 0.8 * Math.exp(-((th / 0.3) ** 2) - (((z0 - 0.06) / 0.09) ** 2)), 0.75 * Math.exp(-(((Math.abs(th) - Math.PI) / 0.45) ** 2) - (((z0 - 0.02) / 0.12) ** 2))), cw = c.clone().lerp(sweatC, Math.min(1, wet)); sw.push(cw.r, cw.g, cw.b); } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + 1, c = a + segs + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.dry = new Float32Array(col); g.userData.wet = new Float32Array(sw); return g; }
/** EP2: how sweat-soaked her tee looks, 0 dry … 1 soaked at the end of the cleaning day. */
export function setSweat(P, k) { const g = P.J.chest.children[0].geometry, u = g.userData; if (!u.dry || u.k === k) return; u.k = k; const a = g.getAttribute('color'); for (let i = 0; i < a.array.length; i++) a.array[i] = u.dry[i] + (u.wet[i] - u.dry[i]) * k; a.needsUpdate = true; }
/** Nara's clothes: the EP1 faded sage tee and lounge pants (DIRTY), and after the EP2 shower a clean outfit (CLEAN) on the same body. */
const DIRTY = { tee: '#8f9f90', fold: '#6f7e70', stain: '#77866f', sweat: '#6a7a6b', pants: '#4d5166' }, CLEAN = { tee: '#e6cdd6', fold: '#c9adb8', stain: '#e6cdd6', sweat: '#e6cdd6', pants: '#5d76a8', drape: 1 };
const naraExtraWith = (TC) => (J, h) => {
  // flyaways: a few dry strands lifting off the crown and the sides (unwashed, not styled)
  for (const [a, b, c] of [[[0.2, -0.1, 0.97], [0.35, -0.2, 1.12], [0.5, -0.12, 1.2]], [[-0.15, 0.1, 0.98], [-0.32, 0.05, 1.14], [-0.5, 0.15, 1.18]], [[0.7, 0.2, 0.7], [0.92, 0.18, 0.78], [1.06, 0.3, 0.72]], [[-0.72, 0.25, 0.66], [-0.95, 0.3, 0.7], [-1.08, 0.42, 0.6]], [[0.05, 0.45, 0.9], [0.1, 0.62, 1.04], [0.0, 0.8, 1.06]]]) {
    J.head.add(part(lock([h.at(...a, 0.012), h.at(...b, 0.03), h.at(...c, 0.05)], 0.006, 0.002), '#2a2025', { outline: false })); }
  // the loose low tie on the long hair, slipping down
  const tie = part(new THREE.TorusGeometry(0.03, 0.007, 8, 18), '#7d6a8a', { outline: false }); tie.position.set(0, 0.145, -0.2); tie.rotation.x = 1.35; J.head.add(tie);
  // her mole: a small dark mole on her LEFT cheek beside the nose (kept in every episode, before and after)
  marks(J, h, [[[0.36, -0.9, -0.2], 0.0042, '#3a2420', 0.5]]);
  // acne: a few small marks on the cheeks, forehead and chin (removable later as her routine changes; not drawn on any other cast member)
  J.acne = new THREE.Group(); J.head.add(J.acne); const before = J.head.children.length;
  marks(J, h, [[[0.55, -0.78, -0.12], 0.0038, '#c4675c'], [[0.48, -0.82, -0.32], 0.0032, '#bf6a5f'], [[-0.52, -0.8, -0.18], 0.0036, '#c4675c'], [[-0.42, -0.86, -0.34], 0.003, '#b8645a'], [[0.18, -0.92, 0.48], 0.0034, '#c26b60'], [[-0.12, -0.84, -0.72], 0.0032, '#be685d']]);
  for (const m of J.head.children.slice(before)) J.acne.attach(m);
  // owner 2026-11-13: "double chin and fat layers", then "like the donut sag from my Skin Sag animation". A soft chin pad with a crease, then a SAGGING DONUT around
  // the neck (a thick skin ring under the jaw, resting on the collar, hanging lower at the front), and three soft rings of fat all round the torso under the tee,
  // the lowest hanging over the waistband. Drawn fresh here (no Skin Sag code, no day-by-day growth): a fixed body for this series; smooth-shaded like that film.
  const dc = part(ell(0.072, 0.052, 0.036, 28), '#c99670', { outline: false }); dc.position.set(0, -0.042, -0.124); J.head.add(dc);
  J.head.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-0.052, -0.066, -0.112), V3(-0.026, -0.081, -0.119), V3(0, -0.086, -0.121), V3(0.026, -0.081, -0.119), V3(0.052, -0.066, -0.112)]), 16, 0.0016, 6, false), '#a4714c', { outline: false }));
  const PANTS = softMat(TC.pants, '#1e241e');
  // the sagging donut around the neck; its folds (where it tucks under the chin and where it rests on the chest) are darker, as real skin is in a crease
  const neck = part(sagRing({ rx: 0.084, ry: 0.078, a: 0.05, b: 0.038, hang: 1.9, droop: 0.034, bulge: 0.02, shade: ['#c99670', '#8a5a3c'] }), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#5a3020', emissiveIntensity: 0.16, side: THREE.DoubleSide })); neck.position.set(0, -0.006, 0.02); J.neck.add(neck); J.neckDonut = neck;
  { const cr = part(new THREE.TorusGeometry(0.07, 0.006, 8, 40), new THREE.MeshLambertMaterial({ color: '#8f6042' }), { outline: false }); cr.scale.set(1.05, 0.98, 1); cr.position.set(0, -0.004, 0.058); J.neck.add(cr); }
  // owner: "bust and stomach look too separate, make it one flesh": the tee IS one continuous mesh shaped by her body (bust, roll creases, a lower belly that hangs
  // over the waistband, love handles, back rolls), and its back hem drapes over the top of her seat. Replaces the chest shell people.js built.
  // the plain round collar people.js puts on every top would sit in front of the neck ring: Nara's tee has the scooped neckline instead
  for (const c of J.chest.children) if (c.geometry?.type === 'TorusGeometry' && Math.abs((c.geometry.parameters?.radius ?? 0) - 0.068) < 1e-6) c.visible = false;
  { const m = J.chest.children[0], g = torsoGeo(TC); m.geometry = g; if (m.userData.outline) m.userData.outline.geometry = g; m.material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#1e241e', emissiveIntensity: 0.18, side: THREE.DoubleSide }); }
  // owner: a big seat, wide hips and thick thighs, under her lounge pants
  for (const sx of [-1, 1]) { const g = part(ell(0.13, 0.125, 0.12, 28), PANTS); g.position.set(sx * 0.08, 0.085, -0.035); J.pelvis.add(g); const hp = part(ell(0.09, 0.11, 0.1, 24), PANTS); hp.position.set(sx * 0.15, 0.0, -0.05); J.pelvis.add(hp); }
  { const c = part(ell(0.11, 0.115, 0.1, 24), PANTS, { outline: false }); c.position.set(0, 0.11, -0.02); J.pelvis.add(c); }
  for (const k of ['l', 'r']) { const t = part(ell(0.118, 0.118, 0.2, 24), PANTS); t.position.set(0, 0, -0.16); J.leg[k].hip.add(t); }
  // the hair's surface (head space) for things that sit on it, and the tiny bugs for the scratching close-up (hidden unless a shot shows them)
  J.hairAt = (d, out = 0.022) => h.at(d[0], d[1], d[2], out); J.lice = new THREE.Group(); J.lice.visible = false; J.head.add(J.lice);
  for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.0022, 0.0034, 0.0014), mat('#6b4a2c'))); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.00035, 0.00035, 0.003, 4), mat('#4a3020')); l.position.set(s * 0.0026, k * 0.0013, 0); l.rotation.z = s * (1.2 + k * 0.3); b.add(l); } J.lice.add(b); }
  J.fxReset = () => { J.lice.visible = false; };
  // teeth: a little yellowed (stylised neglect; a dental plot point is not claimed)
  J.teeth.material = mat('#ddcf9e');
  // EP2 (owner: "her hand overlaps the belly / the leg"): before every picture her arms are kept out of her own body (armclear.js)
  installArmClear(J);
  // EP2, after the shower (clean outfit only): a towel wrapped round the washed hair, a soft turban with its tucked twist at the back; J.towel.visible toggles it
  if (TC === CLEAN) { const T = new THREE.Group(), tm = new THREE.MeshLambertMaterial({ color: '#f1ece2', emissive: '#3a3630', emissiveIntensity: 0.12 }); T.name = 'towel';
    const wrap = new THREE.Mesh(ell(0.142, 0.15, 0.1, 32), tm); wrap.position.set(0, 0.022, 0.085); wrap.rotation.x = -0.3; T.add(wrap);
    for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.105 - i * 0.012, 0.014, 8, 32, Math.PI * 1.15), tm); f.position.set(0, 0.03 + i * 0.012, 0.07 + i * 0.03); f.rotation.set(-0.35 - i * 0.12, 0, Math.PI * 0.92); T.add(f); }
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.09, 14), tm); tw.position.set(0, 0.13, 0.02); tw.rotation.x = 1.0; T.add(tw);
    T.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); J.head.add(T); J.towel = T; }
};
const naraExtra = naraExtraWith(DIRTY);

const mayExtra = (J, h) => { const c = part(new THREE.BoxGeometry(0.034, 0.008, 0.01), '#e8b631', { outline: false }); const s = h.surf(V3(0.62, -0.42, 0.66)); c.position.copy(s.p).addScaledVector(s.n, 0.022); c.lookAt(c.position.clone().add(s.n)); c.rotateZ(0.5); J.head.add(c);
  marks(J, h, [[[0.45, -0.86, -0.1], 0.0018, '#b07a5a'], [[0.52, -0.82, -0.05], 0.0016, '#b07a5a'], [[-0.45, -0.86, -0.1], 0.0018, '#b07a5a'], [[-0.52, -0.82, -0.05], 0.0016, '#b07a5a']]); };
// Am (owner 2026-11-13, two notes): "more cute and beautiful makeup", then "why is Am's face the same as the Skin Sag animation, I want a different face". So Am has
// HER OWN face, at the same finish (smooth-shaded skin, lashed eyes, blush) but a different design from the Skin Sag Nara: a slimmer oval V-line face with a
// defined chin, a slim straight nose with a bridge, almond cat-eyes lifted at the outer corners with long winged liner, straight thin brows, hazel-amber irises,
// centre-parted curtain bangs that show her forehead, long face-framing strands, peach-coral eyeshadow, coral blush high on the cheekbones, fuller berry lips.
// Her auburn high ponytail and gold studs stay; no mole (Nara keeps the only mole). Outfit: sleeveless rose V-neck fitted top, fine gold necklace, short white
// skirt, bare legs, nude low heels. Adult (21).
const AM_HAIR = '#5a2f24';
const amExtra = (J, h) => {
  const surfR = (d) => h.surf(d).p.length(), shell = (out, keep, seg = 128) => { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)).rotateZ(Math.PI / 2), p = g.getAttribute('position'), v = V3(), val = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); val[i] = keep(v); v.multiplyScalar(surfR(v.clone()) + out(v)); p.setXYZ(i, v.x, v.y, v.z); } return clipShell(g, val); };
  const hair = (g, c = AM_HAIR) => { const m = part(g, c, { mat: { side: THREE.DoubleSide } }); J.head.add(m); return m; }, at = (x, y, z, o = 0.01) => h.at(x, y, z, o);
  // the cap (hairline high at the front, the bangs cover the forehead), the side-swept bangs, the strands framing the face
  hair(shell((d) => 0.009 + 0.009 * sm(-0.2, 0.8, d.z), (d) => d.z - 0.78 * sm(-0.25, -0.9, d.y) + 0.3 * sm(-0.2, 0.3, d.y) + 0.62 * sm(0.1, 0.7, d.y) - (Math.abs(d.x) > 0.74 && d.y < 0.05 ? 0.35 : 0)));
  // centre-parted curtain bangs: from the part they sweep out to each temple and frame the eyes, the forehead shows between them
  for (const s of [-1, 1]) { hair(lock([at(s * 0.04, -0.42, 0.92, 0.012), at(s * 0.3, -0.8, 0.6, 0.012), at(s * 0.66, -0.66, 0.26, 0.01)], 0.03, 0.008)); hair(lock([at(s * 0.1, -0.36, 0.94, 0.012), at(s * 0.44, -0.72, 0.62, 0.013), at(s * 0.74, -0.56, 0.36, 0.011)], 0.026, 0.008));
    // long face-framing strands to the collarbone
    hair(lock([at(s * 0.74, -0.5, 0.42, 0.012), at(s * 0.93, -0.38, -0.05, 0.014), at(s * 0.9, -0.28, -0.6, 0.02), at(s * 0.8, -0.2, -1.0, 0.03)], 0.019, 0.006)); }
  // strands over the cap up to the crown, then her high ponytail with a rose tie
  for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.21; hair(lock([at(x * 0.5, 0.2, 0.98, 0.014), at(x * 0.8, 0.5, 0.82, 0.016), at(x * 0.4, 0.62, 0.72, 0.016)], 0.014, 0.009)); }
  hair(lock([V3(0, 0.095, 0.115), V3(0, 0.15, 0.13), V3(0.006, 0.2, 0.05), V3(0.014, 0.205, -0.08), V3(0.02, 0.17, -0.2)], 0.034, 0.008)); hair(lock([V3(0.01, 0.1, 0.11), V3(0.02, 0.165, 0.1), V3(0.03, 0.19, -0.02), V3(0.04, 0.16, -0.14)], 0.02, 0.006));
  const tie = part(new THREE.TorusGeometry(0.024, 0.007, 8, 18), '#e0697f', { outline: false }); tie.position.set(0, 0.112, 0.118); tie.rotation.x = 0.5; J.head.add(tie);
  // big eyes, rose eyeshadow on the upper lids, a lash line that ends in a small wing
  for (const k of ['l', 'r']) { const E = J.eyes[k], sg = k === 'l' ? 1 : -1; E.e.scale.set(1.62, 1.62, 1.42); E.e.position.z -= 0.004; E.e.position.x *= 1.04; E.e.rotation.y = -0.17 * sg; E.up.children[0].material = new THREE.MeshLambertMaterial({ color: '#df9a80' });
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.0138 * 1.13, 0.0019, 6, 20, Math.PI), mat('#1b1519')); lash.rotation.z = Math.PI; E.up.add(lash); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0021, 0.012, 6), mat('#1b1519')); tip.position.set(sg * 0.0185, -0.0012, 0.0028); tip.rotation.z = -sg * 1.32; E.up.add(tip);
    const lo = new THREE.Mesh(new THREE.TorusGeometry(0.0138 * 1.08, 0.0007, 4, 16, Math.PI * 0.55), mat('#4a2a24')); lo.rotation.z = sg > 0 ? -0.15 : Math.PI * 0.45 + 0.15; E.lo.add(lo); }
  // soft blush, fading into the skin
  blushPair(J, h, 'rgba(242,128,112,', 0.05, 0.028);
  J.mouth.scale.set(0.9, 1, 1.25); J.head.traverse((o) => { if (o.isMesh) o.receiveShadow = false; }); for (const k of ['l', 'r']) J.brows[k].scale.set(1.08, 1, 0.45);
  for (const s of [-1, 1]) { const e = part(new THREE.SphereGeometry(0.0045, 10, 8), '#e2c062', { outline: false }); e.position.set(s * 0.104, -0.004, -0.03); J.head.add(e); }
  // the neckline: the crew collar is removed and a V of skin opens the front of the top (a curved panel 3 mm proud of the chest surface)
  for (const c of J.chest.children) if (c.geometry?.type === 'TorusGeometry') c.visible = false;
  { const K = 0.168 / 0.2, ky = 0.66, prof = [[-0.1, 0.172 * 0.84 * 0.84], [0.02, 0.19 * K], [0.12, 0.205 * K], [0.17, 0.2 * K], [0.21, 0.12], [0.225, 0.075], [0.235, 0.07]], Rz = (z) => { for (let i = 1; i < prof.length; i++) if (z <= prof[i][0]) { const [z0, r0] = prof[i - 1], [z1, r1] = prof[i]; return r0 + (r1 - r0) * (z - z0) / (z1 - z0); } return 0.07; };
    const rows = 14, cols = 10, pos = [], idx = []; for (let i = 0; i <= rows; i++) { const v = i / rows, z = 0.238 - v * 0.15, w = 0.072 * (1 - v) ** 1.1 + 0.002, R0 = Rz(z); for (let j = 0; j <= cols; j++) { const x = (j / cols - 0.5) * 2 * w, y = -R0 * ky * Math.sqrt(Math.max(0.05, 1 - (x / R0) ** 2)) - 0.003; pos.push(x, y, z); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    J.chest.add(part(g, '#f3cbab', { mat: { side: THREE.DoubleSide }, outline: false }));
    // a fine gold chain with a small pendant in the V
    const ch = part(new THREE.TorusGeometry(0.06, 0.0014, 6, 40, Math.PI), '#e2c062', { outline: false }); ch.rotation.x = -1.2; ch.rotation.z = Math.PI; ch.position.set(0, -0.03, 0.235); ch.scale.set(1, 1.1, 1); J.chest.add(ch); const pd = part(new THREE.SphereGeometry(0.005, 10, 8), '#e2c062', { outline: false }); pd.position.set(0, -0.098, 0.182); J.chest.add(pd); }
  // a short white skirt over the hips (flared to mid-thigh; standing poses)
  const sk = part(new THREE.LatheGeometry([[0.205, -0.225], [0.219, -0.22], [0.2, -0.16], [0.178, -0.05], [0.166, 0.04], [0.162, 0.1]].map(([r, z]) => new THREE.Vector2(r, z)), 36).rotateX(Math.PI / 2).scale(1, 0.72, 1), '#f7f2ea', { mat: { side: THREE.DoubleSide } }); J.pelvis.add(sk); J.skirt = sk;
  // sleeveless: bare upper arms, no cuff at the elbow
  for (const k of ['l', 'r']) { const A = J.arm[k]; A.up.children[0].material = mat('#f3cbab'); A.el.children[1].visible = false; /* the cuff (children: forearm, cuff, wrist) */ }
};
const jetExtra = (J) => { const w = part(new THREE.TorusGeometry(0.05, 0.006, 6, 20), '#20262c', { outline: false }); w.rotation.x = Math.PI / 2; J.arm.l.wr.add(w); w.position.set(0, 0, 0.03); };
const demonExtra = (J, h) => {
  // two small dark horns curving back from the hairline
  for (const s of [-1, 1]) { const pts = [h.at(s * 0.44, -0.4, 0.78, -0.004), h.at(s * 0.52, -0.3, 0.86, 0.03), h.at(s * 0.6, -0.12, 0.9, 0.05)]; J.head.add(part(lock(pts, 0.017, 0.003), '#231d2a')); }
  // gold eyes with a faint glow of their own (not a light source)
  for (const k of ['l', 'r']) { const iris = J.eyes[k].ball.children[1]; iris.material = new THREE.MeshToonMaterial({ color: '#e8b43c', emissive: '#a8730c', emissiveIntensity: 0.55 }); }
  // the suit's lapels: two dark panels over the red shirt
  for (const s of [-1, 1]) { const l = part(new THREE.BoxGeometry(0.05, 0.008, 0.2), '#1d1a24', { outline: false }); l.position.set(s * 0.06, -0.142, 0.07); l.rotation.y = s * 0.28; J.chest.add(l); }
};

export const SPECS = {
  nara: { name: 'nara', seed: 51, softSkin: true, softCloth: ['#8f9f90', '#7f8f80', '#4d5166'], skin: '#c99670', lip: '#a65e57', hair: '#221a1e', brow: '#2a2024', iris: '#3e2a1c', nail: '#d8ab8c',
    head: { rx: 0.118, ryF: 0.112, ryB: 0.124, rzT: 0.126, rzB: 0.14, jaw: 0.02, jawAt: -0.1, cheek: 0.024, chin: 0.004, ex: 0.04 }, headScale: 1.18, nose: [0.019, 0.019, 0.017],
    hairStyle: 'long', L: [0.37, 0.345], hipX: 0.118, shoulder: 0.208, neckR: 0.066, armR: 1.24, torso: { r: 1.22, ky: 0.86, waist: 1.1 },
    top: { color: '#8f9f90', sleeve: 'short', collar: '#7f8f80' }, leg: { color: '#4d5166', r: 1.42 }, shoe: { color: '#c9b8a0', sole: '#8e7f6a' }, browW: 0.0044, extra: naraExtra },
  may: { name: 'may', seed: 52, skin: '#ecc4a0', lip: '#cc6462', hair: '#2b1f1a', iris: '#4a301c',
    head: { ...H0, rx: 0.106, ryF: 0.11, ryB: 0.122, rzT: 0.126, rzB: 0.136, jaw: 0.1, cheek: 0.02, chin: 0.004, ex: 0.042 }, headScale: 1.2, nose: [0.013, 0.015, 0.013],
    hairStyle: 'bob', bobLow: 0.5, L: [0.35, 0.33], hipX: 0.08, shoulder: 0.168, neckR: 0.042, armR: 0.84, torso: { r: 0.86, ky: 0.68, waist: 0.94 },
    top: { color: '#e2a93a', sleeve: 'long', inner: '#f8f4ea', vee: 0.05, buttons: '#8a5a12', collar: '#cf9426' }, leg: { color: '#6f8db3', r: 0.86 }, shoe: { color: '#f2eee4', sole: '#c9c2b2' }, browW: 0.0036, extra: mayExtra },
  ball: { name: 'ball', seed: 53, skin: '#d6a37b', lip: '#a45f52', hair: '#2a1d16', iris: '#2a1a10',
    head: { ...H0, rx: 0.104, ryF: 0.114, ryB: 0.124, rzT: 0.14, rzB: 0.156, jaw: 0.16, cheek: 0.006, chin: 0.014, ex: 0.036 }, headScale: 1.14, bridge: true, nose: [0.016, 0.022, 0.019],
    hairStyle: 'side', L: [0.435, 0.41], hipX: 0.086, shoulder: 0.214, neckR: 0.052, armR: 0.98, torso: { r: 0.98, ky: 0.7 },
    top: { color: '#a6c4de', sleeve: 'long', collar: '#f2f4f6' }, leg: { color: '#c2ad86', r: 0.94 }, shoe: { color: '#6a4528', sole: '#2e1e12' }, browW: 0.0052 },
  am: { name: 'am', seed: 54, softSkin: true, seg: 150, skin: '#f3cbab', lip: '#c8445f', hair: AM_HAIR, brow: '#4a2a20', iris: '#8a5530', nail: '#e7768c',
    head: { rx: 0.099, ryF: 0.106, ryB: 0.12, rzT: 0.13, rzB: 0.152, jaw: 0.24, jawAt: -0.03, cheek: 0.006, chin: 0.014, ex: 0.038 }, headScale: 1.2, bridge: true, nose: [0.0085, 0.0125, 0.011],
    hairStyle: 'own', L: [0.38, 0.36], hipX: 0.08, shoulder: 0.168, neckR: 0.037, armR: 0.78, torso: { r: 0.84, ky: 0.66, waist: 0.84 },
    top: { color: '#e8768f', sleeve: 'none', collar: '#e8768f' }, leg: { color: '#f3cbab', r: 0.84 }, shoe: { color: '#e6bfa2', sole: '#8a5a40' }, browW: 0.0034, extra: amExtra },
  jet: { name: 'jet', seed: 55, skin: '#9c6747', lip: '#7c4436', hair: '#16130f', iris: '#24170e',
    head: { ...H0, rx: 0.116, ryF: 0.12, rzT: 0.13, rzB: 0.146, jaw: 0.1, cheek: 0.01, chin: 0.01, ex: 0.037 }, headScale: 1.1, nose: [0.02, 0.022, 0.02],
    hairStyle: 'crop', moustache: '#1e1814', L: [0.41, 0.385], hipX: 0.094, shoulder: 0.236, neckR: 0.062, armR: 1.26, torso: { r: 1.1, ky: 0.78, waist: 0.9 },
    top: { color: '#1f8a83', sleeve: 'short', collar: '#156a64' }, leg: { color: '#24262c', r: 1.08 }, shoe: { color: '#f0f0ec', sole: '#e8643a' }, browW: 0.005, extra: jetExtra },
  demon: { name: 'demon', seed: 56, ownMats: true, skin: '#aca5bc', lip: '#5c3a52', hair: '#0f0d13', brow: '#0f0d13', iris: '#e8b43c', nail: '#3e3348',
    head: { ...H0, rx: 0.098, ryF: 0.112, ryB: 0.124, rzT: 0.146, rzB: 0.162, jaw: 0.2, cheek: 0.0, chin: 0.014, ex: 0.035 }, headScale: 1.1, bridge: true, nose: [0.013, 0.024, 0.02],
    hairStyle: 'grey', hairTop: '#1c1824', L: [0.455, 0.425], hipX: 0.08, shoulder: 0.2, neckR: 0.042, armR: 0.8, torso: { r: 0.86, ky: 0.62, extra: 0.03, waist: 0.88 },
    top: { color: '#2b2733', sleeve: 'long', inner: '#7a1e2c', vee: 0.04, buttons: '#c9a24a', collar: '#2b2733' }, leg: { color: '#2b2733', r: 0.82 }, shoe: { color: '#121116', sole: '#060508' }, browW: 0.003, extra: demonExtra },
};
// school memory (EP1 flashback, about 17–18 at school): the same faces in plain school uniform; Nara slimmer and neat, her mole kept; nothing sexualised.
/**
 * A pleated school skirt that behaves like cloth (owner 2026-11-13: "the skirt overlaps the shirt and the leg; make it a realistic skirt with physics").
 * Built in pelvis space: an A-line from a waistband that encloses the blouse hem (the blouse is tucked in) to a hem at the knee, with box pleats that open
 * toward the hem. Before every draw (J.beforeDraw) it is re-shaped from the pose alone, so a frame still depends only on its time: each point is pushed out
 * of the blouse and of both legs (thigh and shin capsules, 1 cm clear), the push spreads round the ring and up the cloth as fabric would, and the pleats
 * ride on top. A forward thigh therefore tents the front of the skirt and lifts its hem, instead of passing through it.
 */
function pleatedSkirt(J, color, { top = 0.11, hem = -0.4, rw = 0.168, kyW = 0.74, flare = 1.45, kyH = 0.86, cols = 120, rows = 18, pleats = 16 } = {}) {
  const N = (rows + 1) * (cols + 1), base = new Float32Array(N * 3), pos = new Float32Array(N * 3), idx = [];
  for (let j = 0; j <= rows; j++) { const v = j / rows, z = top + (hem - top) * v, k = 1 + (flare - 1) * v ** 0.85, ky = kyW + (kyH - kyW) * v;
    for (let i = 0; i <= cols; i++) { const th = (i / cols) * Math.PI * 2, o = 3 * (j * (cols + 1) + i); base[o] = Math.sin(th) * rw * k; base[o + 1] = -Math.cos(th) * rw * k * ky; base[o + 2] = z; } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); pos.set(base); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const sk = part(g, color, { mat: { side: THREE.DoubleSide } }); J.pelvis.add(sk); J.skirt = sk;
  const shirt = J.chest.children[0].geometry.getAttribute('position'), M = new THREE.Matrix4(), q = V3(), a = V3(), b = V3(), push = new Float32Array(N), BINS = 72, shirtR = new Float32Array(BINS * 8);
  const segs = () => { const out = []; for (const k of ['l', 'r']) { const L = J.leg[k], h = J.pelvis.worldToLocal(L.hip.getWorldPosition(V3())), kn = J.pelvis.worldToLocal(L.kn.getWorldPosition(V3())), an = J.pelvis.worldToLocal(L.an.getWorldPosition(V3())); out.push([h, kn, 0.072, 0.058], [kn, an, 0.056, 0.046]); } return out; };
  J.beforeDraw = () => { if (!sk.visible) return; J.pelvis.updateWorldMatrix(true, true); const P = J.pelvis.matrixWorld.clone().invert(); M.multiplyMatrices(P, J.chest.matrixWorld);
    // the blouse below the ribs, binned by angle and height (8 bands from the waistband down to the blouse hem): its outer radius there
    shirtR.fill(0); for (let i = 0; i < shirt.count; i++) { q.fromBufferAttribute(shirt, i); if (q.z > -0.16) continue; q.applyMatrix4(M); const band = Math.floor((top + 0.02 - q.z) / 0.03); if (band < 0 || band > 7) continue; const bi = Math.floor(((Math.atan2(q.x, -q.y) / (Math.PI * 2) + 1) % 1) * BINS), r = Math.hypot(q.x, q.y); for (const d of [-1, 0, 1]) { const x = (bi + d + BINS) % BINS; shirtR[band * BINS + x] = Math.max(shirtR[band * BINS + x], r); } }
    const S = segs(); push.fill(0);
    for (let n = 0; n < N; n++) { const o = 3 * n; q.set(base[o], base[o + 1], base[o + 2]); const r0 = Math.hypot(q.x, q.y), ux = q.x / r0, uy = q.y / r0; let r = r0;
      const band = Math.floor((top + 0.02 - q.z) / 0.03); if (band >= 0 && band <= 7) { const bi = Math.floor(((Math.atan2(q.x, -q.y) / (Math.PI * 2) + 1) % 1) * BINS), need = shirtR[band * BINS + bi]; if (need > 0) r = Math.max(r, need + 0.007); }
      for (const [A, B, ra, rb] of S) { a.subVectors(B, A); const t = Math.min(1, Math.max(0, q.clone().sub(A).dot(a) / a.lengthSq())), c = A.clone().addScaledVector(a, t), need = ra + (rb - ra) * t + 0.012; // the leg's point nearest this ray: march out along the ray until clear
        for (let it = 0; it < 6; it++) { const pz = V3(ux * r, uy * r, q.z), d = pz.distanceTo(c); if (d >= need) break; const tt = Math.min(1, Math.max(0, pz.clone().sub(A).dot(a) / a.lengthSq())); c.copy(A).addScaledVector(a, tt); const dd = pz.distanceTo(c); if (dd >= need) break; const cx = c.x * ux + c.y * uy, perp = Math.hypot(c.x - ux * cx, c.y - uy * cx), dz = pz.z - c.z, reach = need * need - perp * perp - dz * dz; r = reach > 0 ? Math.max(r, cx + Math.sqrt(reach)) : r; } }
      push[n] = r - r0; }
    // cloth: the push spreads round each ring and up toward the waist (fabric pulled out by a leg pulls its neighbours with it)
    const tmp = new Float32Array(cols + 1); for (let pass = 0; pass < 3; pass++) for (let j = 0; j <= rows; j++) { for (let i = 0; i <= cols; i++) { const n = j * (cols + 1) + i, l = j * (cols + 1) + ((i - 1 + cols) % cols), rr = j * (cols + 1) + ((i + 1) % cols); tmp[i] = Math.max(push[n], 0.25 * push[l] + 0.5 * push[n] + 0.25 * push[rr], 0.85 * Math.max(push[l], push[rr])); } for (let i = 0; i <= cols; i++) push[j * (cols + 1) + i] = tmp[i]; }
    for (let j = rows - 1; j >= 0; j--) for (let i = 0; i <= cols; i++) { const n = j * (cols + 1) + i; push[n] = Math.max(push[n], push[n + cols + 1] * 0.72); }
    for (let j = 0; j <= rows; j++) { const v = j / rows; for (let i = 0; i <= cols; i++) { const n = j * (cols + 1) + i, o = 3 * n, th = (i / cols) * Math.PI * 2, x = base[o], y = base[o + 1], r0 = Math.hypot(x, y), pl = 1 - 2 * Math.abs(((th * pleats) / (Math.PI * 2)) % 1 - 0.5), r = r0 + push[n] + (0.004 + 0.016 * v) * (pl - 0.5); pos[o] = (x / r0) * r; pos[o + 1] = (y / r0) * r; pos[o + 2] = base[o + 2] + 0.035 * v * Math.min(1, push[n] / 0.06) * (push[n] > 0.01 ? 1 : 0); } }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); }; }
// owner 2026-11-13: "in the old scene, make teen Nara cuter". Same girl (her mole, her skin tone, her round face kept), styled the way a neat 17-year-old would be:
// straight see-through bangs, a small white clip, a navy ribbon bow on her low tie, bigger lashed eyes, a soft rosy blush, a small nose, pink lips. School uniform.
const naraYoungExtra = (J, h) => { marks(J, h, [[[0.36, -0.9, -0.2], 0.0042, '#3a2420', 0.5]]); const at = (x, y, z, o = 0.01) => h.at(x, y, z, o), NAVY = '#28325a';
  const tie = part(new THREE.TorusGeometry(0.026, 0.007, 8, 18), NAVY, { outline: false }); tie.position.set(0, 0.145, -0.2); tie.rotation.x = 1.35; J.head.add(tie);
  for (const s of [-1, 1]) { const loop = part(ell(0.03, 0.009, 0.018, 14), NAVY, { outline: false }); loop.position.set(s * 0.03, 0.15, -0.19); loop.rotation.y = s * 0.35; J.head.add(loop); const tail = part(new THREE.BoxGeometry(0.012, 0.004, 0.05), NAVY, { outline: false }); tail.position.set(s * 0.014, 0.155, -0.235); tail.rotation.y = s * 0.3; J.head.add(tail); }
  // straight bangs from the hairline to just above the brows, in separate soft locks so the forehead shows a little between them
  for (let i = -4; i <= 4; i++) { const x = i * 0.105; J.head.add(part(lock([at(x * 0.55, -0.32, 0.95, 0.012), at(x * 0.95, -0.74, 0.66, 0.013), at(x * 1.02, -0.86, 0.42, 0.012)], 0.03, 0.009), SPECS.nara.hair, { mat: { side: THREE.DoubleSide } })); }
  { const sp = h.surf(V3(0.62, -0.5, 0.6)), c = part(new THREE.BoxGeometry(0.03, 0.007, 0.008), '#f4f1ea', { outline: false }); c.position.copy(sp.p).addScaledVector(sp.n, 0.02); c.lookAt(c.position.clone().add(sp.n)); c.rotateZ(0.55); J.head.add(c); }
  for (const k of ['l', 'r']) { const E = J.eyes[k], sg = k === 'l' ? 1 : -1; E.e.scale.multiplyScalar(1.28); const lash = new THREE.Mesh(new THREE.TorusGeometry(0.0138 * 1.12, 0.0016, 6, 20, Math.PI), mat('#1b1519')); lash.rotation.z = Math.PI; E.up.add(lash);
    for (const a of [0.25, 0.6]) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.0012, 0.006, 5), mat('#1b1519')); l.position.set(sg * (0.0155 - a * 0.004), 0.003 + a * 0.004, 0.0025); l.rotation.z = -sg * (1.0 + a * 0.4); E.up.add(l); } }
  blushPair(J, h, 'rgba(240,120,130,', 0.042, 0.03); J.mouth.scale.set(0.86, 1, 1.1); J.head.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  pleatedSkirt(J, NAVY);
  const bow = part(new THREE.BoxGeometry(0.05, 0.012, 0.02), NAVY, { outline: false }); bow.position.set(0, -0.098, 0.2); J.chest.add(bow); };
SPECS.naraYoung = { ...SPECS.nara, name: 'naraYoung', seed: 61, softCloth: null, lip: '#c4606a', head: { ...SPECS.nara.head, rx: 0.112, cheek: 0.018, chin: 0.006, ex: 0.043 }, headScale: 1.2, nose: [0.014, 0.015, 0.013], torso: { r: 0.9, ky: 0.7, waist: 0.9 }, armR: 0.88, neckR: 0.044, hipX: 0.085, shoulder: 0.18, top: { color: '#f6f4ee', sleeve: 'short', collar: '#e8e6e0' }, leg: { color: '#c99670', r: 0.9 }, shoe: { color: '#1c1c22', sole: '#0e0e12' }, extra: naraYoungExtra };
// EP2: after the shower, the same Nara (same seed: same face, mole, acne, teeth, body) in a clean soft-pink tee and clean blue lounge pants; her voice is Nara's
SPECS.naraClean = { ...SPECS.nara, name: 'naraClean', softCloth: [CLEAN.tee, CLEAN.fold, CLEAN.pants], top: { color: CLEAN.tee, sleeve: 'short', collar: CLEAN.fold }, leg: { color: CLEAN.pants, r: 1.42 }, extra: naraExtraWith(CLEAN), talkKey: 'nara' };
SPECS.ballYoung = { ...SPECS.ball, name: 'ballYoung', seed: 62, top: { color: '#f6f4ee', sleeve: 'short', collar: '#e8e6e0' }, leg: { color: '#2a2e3a', r: 0.94 }, shoe: { color: '#1c1c22', sole: '#0e0e12' } };
export const NAMES = { nara: 'นารา', may: 'เมย์', ball: 'บอล', am: 'แอม', jet: 'เจต', demon: 'คุณเงา' };
export const AGES = { nara: '22 ปี', may: '22 ปี', ball: '24 ปี', am: '21 ปี', jet: '28 ปี', demon: 'ผู้ใหญ่ · ไม่บอกอายุ' };

const built = new Map();
/** One rigged person per key (built once, then re-posed every frame). */
export function person(key) { if (!built.has(key)) { const S = SPECS[key], P = buildPerson(S); P.key = key;
    // softSkin (Am): her skin is smooth-shaded, no hard toon bands across the face; clothes stay toon
    if (S.softSkin) { const c = new THREE.Color(S.skin), soft = new THREE.MeshLambertMaterial({ color: S.skin, emissive: '#5a3020', emissiveIntensity: 0.2, side: THREE.DoubleSide }); P.root.traverse((o) => { if (o.isMesh && o.material?.color && !o.material.isMeshBasicMaterial && o.material.color.equals(c)) o.material = soft; }); }
    if (S.softCloth) { const cs = S.softCloth.map((x) => new THREE.Color(x)); P.root.traverse((o) => { if (o.isMesh && o.material?.isMeshToonMaterial && cs.some((c) => c.equals(o.material.color))) o.material = softMat('#' + o.material.color.getHexString(), '#1e241e'); }); }
    built.set(key, P); } return built.get(key); }
/** setFace, then the lips in this person's own colour (setFace draws them in Beam's). */
export function face(P, expr = {}) { const tk = globalThis.__talk?.(P.S.talkKey ?? P.key) ?? 0; if (tk > 0.02) expr = { ...expr, open: Math.max(expr.open ?? 0, 0.1 + 0.8 * tk), purse: 0 }; setFace(P.J, expr); const m = (P.lipMat ??= P.S.ownMats ? Object.assign(mat(P.S.lip).clone(), { userData: { own: true } }) : mat(P.S.lip ?? '#a65a50')); P.J.lips.up.material = m; P.J.lips.lo.material = m; }
/** Fade a person built with ownMats (the demon): 0 invisible … 1 solid. Outlines fade with them. */
export function opacity(P, a) { P.root.visible = a > 0.003; P.root.traverse((m) => { if (!m.isMesh) return; const M = m.material; if (M === undefined) return; const t = a < 0.999; if (M.isShaderMaterial) { m.visible = !t; return; } if (!M.userData.own) { m.material = M.clone(); m.material.userData = { own: true }; return opacity1(m, a, t); } if (M.transparent !== t) { M.transparent = t; M.needsUpdate = true; } M.opacity = a; M.depthWrite = !t || a > 0.6; }); }
function opacity1(m, a, t) { const M = m.material; M.transparent = t; M.needsUpdate = true; M.opacity = a; M.depthWrite = !t || a > 0.6; }
