import { clamp } from "../num";

export interface EyeInput {
  cx: number;
  cy: number;
  /** Screen radius in pixels. */
  L: number;
  asleep: boolean;
  failed: boolean;
  /** 0..1 as the top dial nears its write. */
  anticipation: number;
  /** 0..1 inner ring flow. */
  spin: number;
  pointerX: number;
  pointerY: number;
  /** Radius around the eye in which the pointer draws its attention. */
  reach: number;
  hoverRing: boolean;
  bead: boolean;
  beadX: number;
  beadY: number;
  topX: number;
  topY: number;
  eastX: number;
  eastY: number;
  /** Interest points as x, y pairs: ring readers from inner to outer, then the label tape. */
  points: Float64Array;
  count: number;
}

/** Pose of the eye in screen-radius units. */
export class Pose {
  gx = 0;
  gy = 0;
  w = 1;
  h = 1;
  smile = 0;
  tilt = 0;
  sx = 1;
  sy = 1;
  hop = 0;
  glow = 1;
  ring = 0;
  clock = 0;
  lidTop = 0;
  lidBot = 0;
  lidTilt = 0;
  finL = 0;
  finR = 0;
  finSplay = 0;
}

/** Pupil radius at w = h = 1, in screen radii. */
export const IRIS = 0.46;
/** Arch half-thickness share of height at full smile or sleep. */
export const ARCH = 0.27;
/** Largest screen extent any act reaches through squash and hop, in screen radii. */
export const REACH = 1.08;
/** Gaze margin inside the screen bezel, in screen radii. */
export const RIM = 0.91;
/** Outline samples per edge. */
export const STEPS = 22;
/** Length of an outline buffer: both edges as x, y pairs. */
export const OUTLINE = 4 * (STEPS + 1);
/** Arch parabolic bend factor relative to pupil width. */
export const BEND = 0.56;
const PLUMP = 0.28;
const PROBE = new Float64Array(OUTLINE);

/** Uniform outer glow padding in screen radii for share 0..1 of the aura. */
export function glowPad(p: Pose, share: number): number {
  const avg = 0.5 * (p.w + Math.max(0.25, p.h));
  return share * (0.045 + 0.075 * avg);
}

/** Writes a bent rounded pupil outline as x, y pairs around the gaze point. */
export function outline(p: Pose, scaleX: number, scaleY: number, pad: number, out: Float64Array): void {
  const sm = clamp(p.smile, -1, 1);
  const a = Math.abs(sm);
  const rx0 = IRIS * p.w;
  const ry0 = IRIS * Math.max(0.06, p.h) * (1 - (1 - ARCH) * a);
  const bend = sm * BEND * rx0;
  const rx = rx0 * scaleX + pad;
  const ry = ry0 * scaleY + pad;
  const kBend = pad > 0 ? bend * (1 + 0.08 * (pad / Math.max(0.1, rx0))) : bend * scaleX * scaleX;
  const pow = 1 - PLUMP * a;
  const c = Math.cos(p.tilt);
  const sn = Math.sin(p.tilt);
  const topEnd = 2 * (STEPS + 1);
  for (let i = 0; i <= STEPS; i++) {
    const q = Math.PI - (Math.PI * i) / STEPS;
    const u = Math.cos(q);
    const s = Math.sin(q);
    const sx = rx * u;
    const sy = pad > 0 ? kBend * (u * u - 0.25) : bend * (scaleX * scaleX * u * u - 0.25);
    const ty = 2 * kBend * u;
    const len = Math.hypot(rx, ty) || 1;
    const nx = ty / len;
    const ny = -rx / len;
    const thick = ry * Math.pow(Math.max(0, s), pow);
    const tx = sx + nx * thick;
    const ty1 = sy + ny * thick;
    const kTop = 2 * i;
    out[kTop] = tx * c - ty1 * sn;
    out[kTop + 1] = tx * sn + ty1 * c;
    const bx = sx - nx * thick;
    const by = sy - ny * thick;
    const kBot = topEnd + 2 * (STEPS - i);
    out[kBot] = bx * c - by * sn;
    out[kBot + 1] = bx * sn + by * c;
  }
}

/** Largest gaze offset along unit (dx, dy) that keeps the outer glow inside the screen. */
export function fit(p: Pose, dx: number, dy: number): number {
  outline(p, 1, 1, glowPad(p, 1), PROBE);
  let m = Infinity;
  for (let i = 0; i < OUTLINE; i += 2) {
    const x = PROBE[i];
    const y = PROBE[i + 1];
    const r2 = x * x + y * y;
    const b = dx * x + dy * y;
    m = Math.min(m, r2 >= RIM * RIM ? 0 : Math.sqrt(b * b - r2 + RIM * RIM) - b);
  }
  return m;
}
