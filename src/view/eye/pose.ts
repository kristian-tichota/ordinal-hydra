import { clamp } from "../num";

export interface EyeInput {
  cx: number;
  cy: number;
  /** Screen radius in pixels. */
  L: number;
  asleep: boolean;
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
}

/** Pupil radius at w = h = 1, in screen radii. */
export const IRIS = 0.44;
/** Crescent thickness as a share of the pupil height. */
export const BAND = 0.46;
/** Scale of the outermost glow layer. */
export const GLOW = 1.3;
/** Largest screen extent any act reaches through squash and hop, in screen radii. */
export const REACH = 1.22;
/** Outline samples per edge. */
export const STEPS = 18;
/** Length of an outline buffer: both edges as x, y pairs. */
export const OUTLINE = 4 * (STEPS + 1);
const RIM = 0.96;
const PROBE = new Float64Array(OUTLINE);

/** Returns the crescent's mid-line offset from the pupil centre, in screen radii. */
function crest(p: Pose): number {
  const smile = clamp(p.smile, -1, 1);
  return IRIS * Math.max(0.04, p.h) * (1 - BAND / 2) * (Math.max(0, -smile) - Math.max(0, smile));
}

/** Returns the vertical shift of the pupil centre from the gaze point. */
export function lift(p: Pose): number {
  return -0.8 * crest(p);
}

/** Writes the pupil outline at scale s as x, y pairs around the gaze point. */
export function outline(p: Pose, s: number, out: Float64Array): void {
  const smile = clamp(p.smile, -1, 1);
  const w = IRIS * p.w * s;
  const h = IRIS * Math.max(0.04, p.h) * s;
  const mid = crest(p);
  const dy = mid * (1 - s);
  const up = -0.8 * mid;
  const top = 1 - Math.max(0, -smile) * (2 - BAND);
  const bottom = 1 - Math.max(0, smile) * (2 - BAND);
  const c = Math.cos(p.tilt);
  const sn = Math.sin(p.tilt);
  let k = 0;
  for (let i = 0; i <= STEPS; i++) {
    const q = Math.PI - (Math.PI * i) / STEPS;
    const x = Math.cos(q) * w;
    const y = -Math.sin(q) * h * top + dy;
    out[k++] = x * c - y * sn;
    out[k++] = x * sn + y * c + up;
  }
  for (let i = STEPS; i >= 0; i--) {
    const q = Math.PI - (Math.PI * i) / STEPS;
    const x = Math.cos(q) * w;
    const y = Math.sin(q) * h * bottom + dy;
    out[k++] = x * c - y * sn;
    out[k++] = x * sn + y * c + up;
  }
}

/** Largest gaze offset along unit (dx, dy) that keeps the outer glow inside the screen. */
export function fit(p: Pose, dx: number, dy: number): number {
  outline(p, GLOW, PROBE);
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
