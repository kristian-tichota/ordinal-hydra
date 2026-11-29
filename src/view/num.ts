export const TAU = Math.PI * 2;
/** First integer past which doubles lose exact steps of one. */
export const EXACT = 2 ** 53;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Smoothstep of t clamped to [0, 1]. */
export function smooth(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** Smootherstep of t clamped to [0, 1]: zero slope and curvature at both ends. */
export function smoother(t: number): number {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Moves x toward goal by the share that easing at rate covers in dt. */
export function approach(x: number, goal: number, rate: number, dt: number): number {
  return x + (goal - x) * (1 - Math.exp(-dt * rate));
}

/** Wraps an angle into [−π, π]. */
export function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

function channel(a: number, b: number, t: number, shift: number): number {
  const x = (a >> shift) & 255;
  const y = (b >> shift) & 255;
  return Math.round(x + (y - x) * t) << shift;
}

/** Blends two 0xRRGGBB colors; t = 0 gives a, t = 1 gives b. */
export function mix(a: number, b: number, t: number): number {
  return channel(a, b, t, 16) | channel(a, b, t, 8) | channel(a, b, t, 0);
}

/** Hashes a key with an index into a new 32-bit key. */
export function childKey(key: number, index: number): number {
  let h = Math.imul(key ^ (index + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}
