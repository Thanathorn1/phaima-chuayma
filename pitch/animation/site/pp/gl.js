// ASTEROID ACTION EP1: the Three.js core. One WebGL2 renderer, one post chain (scene → selective bloom → sRGB output), toon materials
// and ink lines shared by every world. Render time comes from the frame index alone: no clock, no free-running animation.
import * as THREE from '/deps/three.module.js';
import { EffectComposer } from '/deps/addons/postprocessing/EffectComposer.js';
import { OutputPass } from '/deps/addons/postprocessing/OutputPass.js';
import { RenderPass } from '/deps/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '/deps/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '/deps/addons/postprocessing/UnrealBloomPass.js';
import { LineMaterial } from '/deps/addons/lines/LineMaterial.js';
import { LineSegments2 } from '/deps/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from '/deps/addons/lines/LineSegmentsGeometry.js';

export const W = 1080, H = 1920;
export const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
export const GL = renderer.domElement;

const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.setPixelRatio(1); composer.setSize(W, H);
const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0, 0.55, 1.0);
const gradePass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uExpo: { value: 1 }, uVig: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uExpo, uVig; varying vec2 vUv; void main() { vec3 c = texture2D(tDiffuse, vUv).rgb * uExpo; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.3, 0.95, length(q * vec2(0.8, 1.0)) * 1.5); gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }` });
gradePass.enabled = false;
// one bad pixel from a shader (not a number, or infinite) would bloom into a white ball for a frame; it is cleaned here, before the bloom sees it
const cleanPass = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) || c.r > 16.0 || c.g > 16.0 || c.b > 16.0) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = c; }' });
composer.addPass(renderPass); composer.addPass(cleanPass); composer.addPass(bloomPass); composer.addPass(gradePass); composer.addPass(new OutputPass());
/** Cinema grade for the impact shots: exposure, a filmic highlight shoulder, a vignette. The dorm keeps its flat drawn colours. */
export function setGrade({ on = false, expo = 1, vig = 0 } = {}) { gradePass.enabled = on; gradePass.uniforms.uExpo.value = expo; gradePass.uniforms.uVig.value = vig; }

/** Render a world through a camera, bloom only where light exceeds `threshold` (hot material, never the whole frame). */
export function present(scene, cam3, { bloom = 0, radius = 0.55, threshold = 1.0 } = {}) {
  renderPass.scene = scene; renderPass.camera = cam3;
  bloomPass.enabled = bloom > 0; bloomPass.strength = bloom; bloomPass.radius = radius; bloomPass.threshold = threshold;
  composer.render();
}

const v = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
/** One camera, two faces: the Three.js camera and the same projection as plain math, for the 2D actor (z up, as the rig's stage expects). */
export function camera({ pos, look, vfov, near = 0.05, far = 200, up = [0, 0, 1] /* a rolled camera (space): the screen's up */ }) {
  const f = v.norm(v.sub(look, pos)), r = v.norm(v.cross(f, up)), u = v.cross(r, f), focal = (H / 2) / Math.tan((vfov * Math.PI) / 360);
  const math = { kind: 'persp', pos, f, r, u, focal, W, H, near, toCam: (p) => { const d = v.sub(p, pos); return [v.dot(d, r), v.dot(d, u), v.dot(d, f)]; }, toScreen: ([x, y, z]) => [W / 2 + (focal * x) / z, H / 2 - (focal * y) / z], scaleAt: (z) => focal / z };
  const three = new THREE.PerspectiveCamera(vfov, W / H, near, far);
  three.up.set(...up); three.position.set(...pos); three.lookAt(...look); three.updateProjectionMatrix(); three.updateMatrixWorld(true);
  return { math, three };
}

const GRAD = new THREE.DataTexture(new Uint8Array([128, 200, 255]), 3, 1, THREE.RedFormat);
GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
const toonCache = new Map();
/** A flat-banded material: two or three readable tones per surface, no noise. */
export function toon(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!toonCache.has(k)) toonCache.set(k, new THREE.MeshToonMaterial({ color, gradientMap: GRAD, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o }));
  return toonCache.get(k);
}
/** The world ink: every edge collected, then one fat-line object (2–3 px at 1080 wide), depth-tested so it hides behind what is in front. */
export class Ink {
  constructor() { this.p = []; }
  seg(a, b) { this.p.push(...a, ...b); }
  box([x0, x1], [y0, y1], [z0, z1]) {
    const c = (x, y, z) => [x, y, z];
    for (const [a, b] of [[c(x0, y0, z0), c(x1, y0, z0)], [c(x0, y1, z0), c(x1, y1, z0)], [c(x0, y0, z1), c(x1, y0, z1)], [c(x0, y1, z1), c(x1, y1, z1)], [c(x0, y0, z0), c(x0, y1, z0)], [c(x1, y0, z0), c(x1, y1, z0)], [c(x0, y0, z1), c(x0, y1, z1)], [c(x1, y0, z1), c(x1, y1, z1)], [c(x0, y0, z0), c(x0, y0, z1)], [c(x1, y0, z0), c(x1, y0, z1)], [c(x0, y1, z0), c(x0, y1, z1)], [c(x1, y1, z0), c(x1, y1, z1)]]) this.seg(a, b);
  }
  build(linewidth = 2.4, color = '#181C2C', opacity = 1) {
    const g = new LineSegmentsGeometry().setPositions(this.p), m = new LineMaterial({ color, linewidth, transparent: opacity < 1, opacity });
    m.resolution.set(W, H);
    const l = new LineSegments2(g, m); l.computeLineDistances(); l.frustumCulled = false; return l;
  }
}
/** A dark shell just outside a rounded mesh: its silhouette line, without doubling any 2D drawn edge. */
export function hull(mesh, grow = 1.05, color = '#181C2C') {
  const h = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })); h.scale.setScalar(grow); return h;
}
/** Seeded random numbers: the same film every render. */
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { THREE };

// DRAGON BREATH KING: a depth pre-pass, so fog and fire can fade softly where they meet a wall, a desk or a body instead of ending in a hard line. Ink lines and glass are left out of it.
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
export const depthRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
depthRT.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
export function renderDepth(scene, cam3, hide = []) {
  const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
  const au = renderer.shadowMap.autoUpdate, bg = scene.background; renderer.shadowMap.autoUpdate = false; scene.background = null; scene.overrideMaterial = depthOnly;
  renderer.setRenderTarget(depthRT); renderer.clear(); renderer.render(scene, cam3); renderer.setRenderTarget(null);
  scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.autoUpdate = au; hide.forEach((o, i) => (o.visible = vis[i]));
}
