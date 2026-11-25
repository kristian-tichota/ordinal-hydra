const CUT = 6;
const FACE = 12;
const TAU = Math.PI * 2;
const CAP = 6;
const COLS = 4;

/** Discs to wrap: centres and radii, refilled each frame. */
export class Discs {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly r: Float64Array;
  readonly h: Float64Array;
  count = 0;

  constructor(readonly max: number) {
    this.x = new Float64Array(max);
    this.y = new Float64Array(max);
    this.r = new Float64Array(max);
    this.h = new Float64Array(max);
  }

  add(x: number, y: number, r: number): void {
    if (this.count >= this.max) return;
    this.x[this.count] = x;
    this.y[this.count] = y;
    this.r[this.count++] = r;
  }
}

/** A sampled open curve with unit outward normals and arc length. */
export class Curve {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly nx: Float64Array;
  readonly ny: Float64Array;
  readonly len: Float64Array;
  count = 0;

  constructor(readonly max: number) {
    this.x = new Float64Array(max);
    this.y = new Float64Array(max);
    this.nx = new Float64Array(max);
    this.ny = new Float64Array(max);
    this.len = new Float64Array(max);
  }

  /** Fills the cumulative arc length and returns the total. */
  measure(): number {
    const { x, y, len } = this;
    len[0] = 0;
    for (let i = 1; i < this.count; i++) len[i] = len[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    return this.count > 0 ? len[this.count - 1] : 0;
  }
}

const HIT = new Float64Array(2);

/** Puts the hull point with outward normal angle a in HIT and returns its disc. */
function sample(d: Discs, a: number, tau: number): number {
  const { x, y, r, h } = d;
  const n = d.count;
  const nx = Math.sin(a);
  const ny = -Math.cos(a);
  let m = -Infinity;
  let best = 0;
  for (let j = 0; j < n; j++) {
    const v = x[j] * nx + y[j] * ny + r[j];
    h[j] = v;
    if (v > m) {
      m = v;
      best = j;
    }
  }
  let s = m;
  let along = y[best] * nx - x[best] * ny;
  if (tau > 0) {
    const cut = m - CUT * tau;
    let sum = 0;
    let moment = 0;
    for (let j = 0; j < n; j++) {
      if (h[j] <= cut) continue;
      const e = Math.exp((h[j] - m) / tau);
      sum += e;
      moment += e * (y[j] * nx - x[j] * ny);
    }
    s = m + tau * Math.log(sum);
    along = moment / sum;
  }
  HIT[0] = s * nx - along * ny;
  HIT[1] = s * ny + along * nx;
  return best;
}

/** Samples the discs' convex hull by outward normal angle; a positive tau softens it. */
export function hull(d: Discs, a0: number, a1: number, tau: number, count: number, out: Curve): void {
  for (let i = 0; i < count; i++) {
    const a = a0 + ((a1 - a0) * i) / (count - 1);
    sample(d, a, tau);
    out.x[i] = HIT[0];
    out.y[i] = HIT[1];
    out.nx[i] = Math.sin(a);
    out.ny[i] = -Math.cos(a);
  }
  out.count = count;
}

function polar(theta: number): number {
  const off = Math.atan2(HIT[0], -HIT[1]) - theta;
  return off - TAU * Math.round(off / TAU);
}

/** Writes where the ray at polar angle theta leaves the hull, and its normal angle. */
export function ray(d: Discs, theta: number, tau: number, out: Float64Array): void {
  let lo = theta - Math.PI / 2;
  let hi = theta + Math.PI / 2;
  sample(d, lo, tau);
  let lx = HIT[0];
  let ly = HIT[1];
  sample(d, hi, tau);
  let hx = HIT[0];
  let hy = HIT[1];
  for (let i = 0; i < FACE; i++) {
    const mid = (lo + hi) / 2;
    sample(d, mid, tau);
    if (polar(theta) < 0) {
      lo = mid;
      lx = HIT[0];
      ly = HIT[1];
    } else {
      hi = mid;
      hx = HIT[0];
      hy = HIT[1];
    }
  }
  const ux = Math.sin(theta);
  const uy = -Math.cos(theta);
  const across = ux * (hy - ly) - uy * (hx - lx);
  const t = Math.abs(across) > 1e-12 ? Math.min(1, Math.max(0, -(ux * ly - uy * lx) / across)) : 0;
  out[0] = lx + (hx - lx) * t;
  out[1] = ly + (hy - ly) * t;
  out[2] = lo;
}

/** Vertex rows a stroke over a curve of count samples needs. */
export function strokeRows(count: number): number {
  return CAP + count;
}

/** Triangle indices for a stroke of the given rows of four vertices. */
export function strokeIndices(rows: number): Uint32Array {
  const out = new Uint32Array((rows - 1) * (COLS - 1) * 6);
  let k = 0;
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < COLS; c++) {
      const a = r * COLS + c;
      const b = a + COLS;
      out.set([a, a + 1, b, a + 1, b + 1, b], k);
      k += 6;
    }
  }
  return out;
}

/** Writes one cross-section with a one-pixel feather; below a pixel wide it fades instead. */
function row(pos: Float32Array, uv: Float32Array, at: number, mx: number, my: number, nx: number, ny: number, hw: number, pixel: number): void {
  const half = pixel * 0.5;
  const shown = Math.max(hw, half);
  const alpha = shown > 0 ? hw / shown : 0;
  const core = shown - half;
  const edge = shown + half;
  const p = at * 8;
  pos[p] = mx + nx * edge;
  pos[p + 1] = my + ny * edge;
  pos[p + 2] = mx + nx * core;
  pos[p + 3] = my + ny * core;
  pos[p + 4] = mx - nx * core;
  pos[p + 5] = my - ny * core;
  pos[p + 6] = mx - nx * edge;
  pos[p + 7] = my - ny * edge;
  const u = 0.25 + 0.5 * alpha;
  uv[p] = 0.25;
  uv[p + 2] = u;
  uv[p + 4] = u;
  uv[p + 6] = 0.25;
  uv[p + 1] = uv[p + 3] = uv[p + 5] = uv[p + 7] = 0.5;
}

/** Writes a band outside the curve, round at its start and pointed at its end. */
export function stroke(c: Curve, width: number, taper: number, pixel: number, pos: Float32Array, uv: Float32Array, start: Float64Array, turn = 1): void {
  const total = c.measure();
  const hw0 = width * 0.5;
  const mx0 = c.x[0] + c.nx[0] * hw0;
  const my0 = c.y[0] + c.ny[0] * hw0;
  const tx = -c.ny[0] * turn;
  const ty = c.nx[0] * turn;
  for (let k = 0; k < CAP; k++) {
    const a = (Math.PI / 2) * (k / CAP);
    const back = hw0 * Math.cos(a);
    row(pos, uv, k, mx0 - tx * back, my0 - ty * back, c.nx[0], c.ny[0], hw0 * Math.sin(a), pixel);
  }
  for (let i = 0; i < c.count; i++) {
    const s = total > 0 ? c.len[i] / total : 0;
    const hw = hw0 * Math.pow(Math.cos((Math.PI / 2) * s), taper);
    row(pos, uv, CAP + i, c.x[i] + c.nx[i] * hw0, c.y[i] + c.ny[i] * hw0, c.nx[i], c.ny[i], hw, pixel);
  }
  start[0] = mx0;
  start[1] = my0;
}
