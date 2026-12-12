// Deterministic time: everything is a pure function of the frame index (no wall clock, no Math.random), so any frame
// can be drawn alone and the same inputs give the same pixels in the same browser build.

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 0→1 progress of frame f through [start, end). */
export const span = (f, start, end) => clamp01((f - start) / (end - start));
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const lerp = (a, b, t) => a + (b - a) * t;

/** Seeded PRNG (mulberry32) for any texture that needs noise; seed it from stable ids, never from time. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
