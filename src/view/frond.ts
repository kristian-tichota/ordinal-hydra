import { type Ord, type Term, ZERO, cmp, finiteValue, isSucc, nat, pred } from "../math/ordinal";
import { crown } from "../math/stride";

export const NECK = 0;
export const HEAD = 1;
export const FOE = 2;
export const WATER = 3;

/** Draws frond parts; fade 0 is the full colour of a role, 1 its far tone. */
export interface Pen {
  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number): void;
  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number): void;
  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number): void;
  /** Draws a line with round ends. */
  stroke(x0: number, y0: number, x1: number, y1: number, width: number, role: number, alpha: number): void;
}

export const IDLE = 0;
export const CUT = 1;
export const UNFOLD = 2;
export const TORCH = 3;
export const MOVE = 4;
export const SWEEP = 5;
export const RUSH = 6;
export const MORPH = 7;
export const CLEAR = 8;

const DUR = [0, 0.6, 1.05, 0.85, 1.3, 1.15, 2.6, 0.75, 2];
const HIT = [0.3, 0.3, 0.25, 0.25, 0.22, 0.3, 0.3, 0.3, 0.3];
const FLIP = [0, 0.3, 0.25, 0.25, 0.22, 0.55, 0.97, 0.55, 0.6];
const SWING_LEAD = [0, 0.08, 0.05, 0.05, 0.04];
const SWING_SPAN = [1, 0.42, 0.4, 0.4, 0.38];
const BARE_SWEEP = 1;
const SWEEP_BASE = 1.15;
const STAGGER = 0.38;
const SWEEP_MAX = 2.6;
const TIPS = 8;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const RUNS = 96;
const DEPTHS = 8;
const SHOWN = 18;
const PITCH = 38;
const BACK = 0.66;
const QUEUE = 0.76;
const FILL = 0.86;
const NECK_LEN = 236;
const BARE_LEN = 176;
const NECK_W = 5.4;
const HEAD_SIZE = 27;
const KNOT = 6;
const BODY = 21;
const CORE = 8;
const STALK = 46;
const STALK_W = 3.4;
const CROWN_HEAD = 20;
const CROWN_HEADS = 15;
const STEM = 54;
const STEM_W = 4;
const STEMS = 12;
const INNER = 0.9;
const CROWN_QUEUE = 0.8;
const CROWN_PITCH = 0.62;
const CROWN_SPAN = 1.4;
const CROWN_EVEN = 0.44;
const DETAIL = 0.1;
const TINY = 0.012;
const SWAY = 0.012;
const FALL_X = 9;
const FALL_Y = 46;
const FALL_SPIN = 1.4;
const GHOST = 0.32;
const RUSH_FRONDS = 9;
const RUSH_BLUR = 16.5;
const SLASH = 20;
const SLASH_W = 3.2;
const SLASH_SWING = 0.8;
const SLASH_REST = 0.26;
const SAW_HZ = 3;
const BLADE_W = 20;
const AEGIS_GAP = 18;
const AEGIS_W = 4;
const AEGIS_PAD = 0.1;
const AEGIS_STEPS = 14;
const SHOW_W = 9;
const BEAD = 0.6;
const LIMB_MIN = 0.12;
const FAR_MIN = 0.5;
const HEAD_MIN = 1;
const TRUNK = 112;
const TRUNK_W = 1.3;
const LIFT = 0.8;
const AEGIS_MIN = 2.4;
const AEGIS_SPAN = 0.5;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function ease(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Returns the drawn size of a run: its count, or Infinity past the drawn copies. */
function num(count: number): number {
  return count <= SHOWN ? count : Infinity;
}

/** Returns the queue limit that shows a whole run of m copies. */
function limitOf(m: number): number {
  return m === Infinity ? SHOWN : m - 0.5;
}

function height(exp: Ord): number {
  const n = finiteValue(exp);
  return n === null ? 3 : Math.min(3, n);
}

function sameStem(a: Ord, b: Ord): boolean {
  const n = a.length - (crown(a) > 0 ? 1 : 0);
  if (b.length - (crown(b) > 0 ? 1 : 0) !== n) return false;
  for (let i = 0; i < n; i++) if (a[i].coef !== b[i].coef || cmp(a[i].exp, b[i].exp) !== 0) return false;
  return true;
}

function depthOf(exp: Ord): number {
  let d = 0;
  for (const t of exp) d = Math.max(d, 1 + depthOf(t.exp));
  return d;
}

/** Returns the reach of a hydra from its body in frond units. */
export function reach(terms: readonly Term[], lift = false): number {
  if (lift) return TRUNK + LIFT * reach(terms);
  let far = BARE_LEN + HEAD_SIZE;
  for (const t of terms) {
    const d = depthOf(t.exp);
    if (d === 0) continue;
    let r = NECK_LEN + STALK * INNER ** (d - 1) + CROWN_HEAD;
    for (let k = 0; k < d - 1; k++) r += STEM * INNER ** k;
    far = Math.max(far, r);
  }
  return far;
}

/** Draws a duel hydra as fronds and plays one beat between two of its states. */
export class Fronds {
  /** Screen position of the body. */
  x = 0;
  y = 0;
  /** Pixels per frond unit. */
  scale = 1;
  kind = IDLE;
  /** Length of the beat in seconds. */
  dur = 0;
  /** Share of the beat at which the cut lands. */
  hit = 0;
  /** Share of the beat at which the counter changes. */
  flip = 0;
  /** Screen x of the head under the blade. */
  cutX = 0;
  /** Share of the necks that stand, from 0 at the body to 1. */
  rise = 1;
  /** Whether the largest run is cut first. */
  canopy = false;
  /** Whether water beads the base of each root neck. */
  hydria = false;
  /** Whether a band shields the bare root heads while a root neck stands. */
  aegis = false;
  /** Whether the opponent holds a blade at the hydra. */
  armed = false;
  /** Whether the runs stand on one trunk above the body. */
  lift = false;
  /** Trunk load before and after the beat: 0 none, 1 runs, 2 one bare head. */
  trunkFrom = 0;
  trunkTo = 0;

  private pen!: Pen;
  private ox = 0;
  private oy = 0;
  private os = 1;
  private stand = 0;
  private bud = 0;
  private clock = 0;
  private n = 0;
  private src = -1;
  private dst = -1;
  private torch = false;
  private readonly exps: Ord[] = [];
  private readonly cb = new Float64Array(RUNS);
  private readonly ca = new Float64Array(RUNS);
  private readonly vb = new Float64Array(RUNS);
  private readonly va = new Float64Array(RUNS);
  private readonly chain = new Uint8Array(RUNS);
  private readonly order = new Int8Array(RUNS);
  private readonly tipX = new Float64Array(TIPS);
  private readonly tipY = new Float64Array(TIPS);
  private readonly tipA = new Float64Array(TIPS);
  private drains = 0;
  private base = SWEEP_BASE;
  private lag = STAGGER;
  private readonly cvb = new Float64Array(RUNS * DEPTHS);
  private readonly cva = new Float64Array(RUNS * DEPTHS);
  private gone: Ord | null = null;
  private lost: Ord | null = null;
  private readonly ghosts: Ord[] = [];
  private ghostCount = 0;
  private ghostTop = 0;
  private stem: Ord = ZERO;
  private rushFrom = 0;
  private rushTo = 0;
  private rushFront = 0;
  private rushRest = 0;
  private rushVast = false;
  private bare = -1;
  private quiet = false;
  private f = 0;
  private g = 0;
  private fade = 0;
  private alpha = 1;
  private pa = 0;
  private pl = 0;
  private ps = 0;
  private co = 0;
  private cl = 0;
  private cs = 0;
  private tx = 0;
  private ty = 0;
  private ta = 0;
  private nx = 0;
  private ny = 0;
  private na = 0;
  private aimed = false;
  private poised = false;
  private bladeSet = false;
  private bladeX = 0;
  private bladeY = 0;
  private bladeA = 0;
  private bladeTurn = -SLASH_SWING;
  private bladeShow = 0;
  private bladeCut = 0;
  private cover = 0;

  /** Shows a hydra at rest. */
  rest(terms: readonly Term[]): void {
    this.load(terms, terms);
    this.set(IDLE);
  }

  /** Plays one cut of the copy under the blade; torch sears the stump. */
  cut(before: readonly Term[], after: readonly Term[], torch = false): void {
    this.load(before, after);
    const { exps, cb, ca, src, n } = this;
    if (src < 0) return this.set(IDLE);
    const from = exps[src];
    const leaf = from.length === 0;
    const down = !leaf && isSucc(from) ? pred(from) : null;
    let dst = -1;
    let odd = cb[src] !== Infinity && cb[src] - ca[src] !== 1;
    for (let k = 0; k < n; k++) {
      if (k === src) continue;
      if (ca[k] > cb[k] && dst < 0 && k > src) dst = k;
      else if (ca[k] !== cb[k]) odd = true;
      else if (down && dst < 0 && cb[k] === Infinity && cmp(exps[k], down) === 0) dst = k;
    }
    this.dst = dst;
    this.gone = down;
    this.torch = false;
    if (odd || (leaf && dst >= 0)) return this.set(MORPH);
    if (leaf) return this.set(CUT);
    if (dst < 0) return this.set(down && this.trace(from, down) ? UNFOLD : MORPH);
    if (!this.trace(from, exps[dst])) return this.set(MORPH);
    const step = down !== null && cmp(exps[dst], down) === 0;
    this.torch = torch && step;
    this.set(this.torch ? TORCH : step ? UNFOLD : MOVE);
  }

  /** Plays runs draining in turn from the blade; ghosts is the regrowth shown below one run. */
  sweep(before: readonly Term[], after: readonly Term[], ghosts = 0): void {
    this.load(before, after);
    const { exps, cb, ca, vb, src, n, order } = this;
    if (src < 0) return this.set(IDLE);
    let drains = 0;
    order.fill(-1, 0, n);
    for (let j = 0; j < n; j++) {
      const k = this.canopy ? j : n - 1 - j;
      if (ca[k] < cb[k] || (k === src && ca[k] === cb[k])) order[k] = drains++;
    }
    const from = exps[src];
    const kind = finiteValue(from);
    this.ghosts.length = 0;
    this.ghostCount = ghosts;
    this.ghostTop = kind !== null ? Math.min(kind - 1, 3) : isSucc(from) ? vb[src] - 1 : Math.min(2, vb[src] - 1);
    if (ghosts > 0 && drains === 1) {
      if (kind === null && isSucc(from)) for (let g = this.ghostTop, e = from; g >= 0 && isSucc(e); g--) this.ghosts.push((e = pred(e)));
      else for (let g = this.ghostTop; g >= 0; g--) this.ghosts.push(nat(g));
    }
    this.set(drains > 0 ? SWEEP : MORPH);
    this.drains = drains;
    this.base = from.length === 0 ? BARE_SWEEP : SWEEP_BASE;
    this.lag = drains > 1 ? Math.min(STAGGER, (SWEEP_MAX - this.base) / (drains - 1)) : 0;
    this.dur = this.base + this.lag * (drains - 1);
    for (let k = 0; k < n; k++) {
      if (order[k] < 0 || order[k] >= TIPS) continue;
      this.aim(k, vb[k]);
      this.tipX[order[k]] = this.tx;
      this.tipY[order[k]] = this.ty;
      this.tipA[order[k]] = this.ta;
    }
    this.aim(src, vb[src]);
  }

  /** Plays any change of the runs in place. */
  morph(before: readonly Term[], after: readonly Term[]): void {
    this.load(before, after);
    this.set(MORPH);
  }

  /** Plays every run draining. */
  clear(before: readonly Term[]): void {
    this.load(before, ZERO);
    this.set(CLEAR);
  }

  /** Plays a chain of cuts that lowers the front crown to `to` heads; vast makes every frond endless. */
  rush(before: readonly Term[], after: readonly Term[], from: number, to: number, vast = false): void {
    this.load(before, after);
    const { exps, cb, src, n, chain } = this;
    if (src < 0 || crown(exps[src]) !== from || to >= from) return this.set(MORPH);
    const top = exps[src];
    this.stem = top.slice(0, -1);
    this.rushFrom = from;
    this.rushTo = to;
    this.rushFront = num(cb[src]);
    this.rushRest = 0;
    chain.fill(0, 0, n);
    chain[src] = 1;
    for (let k = 0; k < n; k++) {
      const c = crown(exps[k]);
      if (c <= from || !sameStem(exps[k], top)) continue;
      if (c !== from + 1 || cb[k] <= 0) continue;
      chain[k] = 1;
      this.rushRest = num(cb[k]);
    }
    this.rushVast = vast;
    if (vast) this.rushFront = this.rushRest = Infinity;
    this.set(RUSH);
  }

  /** Returns the share of a chain of cuts that is done at beat share t. */
  chainShare(t: number): number {
    return 1 - (1 - clamp((t - 0.05) / 0.88, 0, 1)) ** 3;
  }

  /** Advances the sway, the blade, and the worn charms by dt at beat share t. */
  step(dt: number, t: number): void {
    this.clock += dt;
    const kind = this.kind;
    const near = 1 - Math.exp(-dt * BLADE_W);
    const slow = 1 - Math.exp(-dt * SHOW_W);
    const trunk = !this.lift ? 0 : t < (kind >= SWEEP ? 0.9 : this.hit) ? this.trunkFrom : this.trunkTo;
    this.stand += ((trunk > 0 ? 1 : 0) - this.stand) * slow;
    this.bud += ((trunk === 2 ? 1 : 0) - this.bud) * slow;
    this.ox = this.x;
    this.oy = this.y - (this.lift ? TRUNK * this.scale * this.stand : 0);
    this.os = this.scale * (this.lift ? LIFT : 1);
    const S = this.os;
    const live = this.aimed && kind >= CUT && kind <= RUSH;
    let cut = 0;
    let turn = -SLASH_SWING;
    let free = true;
    let done = !live;
    if (live && kind <= MOVE) {
      const phase = clamp((t - SWING_LEAD[kind]) / SWING_SPAN[kind], 0, 1);
      cut = Math.sin(phase * Math.PI);
      done = phase >= 1;
      if (phase > 0 && phase < 1) {
        turn = (phase - 0.5) * 2 * SLASH_SWING;
        free = false;
      }
    } else if (live) {
      if (kind === SWEEP && this.drains > 1) {
        const j = clamp(Math.round((t * this.dur - 0.5 * this.base) / this.lag), 0, Math.min(this.drains, TIPS) - 1);
        this.tx = this.tipX[j];
        this.ty = this.tipY[j];
        this.ta = this.tipA[j];
      }
      cut = clamp(t / 0.08, 0, 1) * clamp((0.9 - t) / 0.1, 0, 1);
      turn = SLASH_SWING * Math.sin(TAU * SAW_HZ * t * this.dur) * cut - SLASH_SWING * (1 - cut);
      free = false;
      done = t >= 0.9;
    }
    if (live) this.cutX = this.ox + this.tx * S;
    if (done ? this.poised : live) {
      const gx = this.ox + (done ? this.nx : this.tx) * S;
      const gy = this.oy + (done ? this.ny : this.ty) * S;
      const ga = done ? this.na : this.ta;
      const k = this.bladeSet ? near : 1;
      this.bladeSet = true;
      this.bladeX += (gx - this.bladeX) * k;
      this.bladeY += (gy - this.bladeY) * k;
      this.bladeA += (ga - this.bladeA) * k;
    }
    this.bladeTurn = free ? this.bladeTurn + (turn - this.bladeTurn) * near : turn;
    this.bladeCut = cut;
    this.bladeShow += ((this.armed && this.bladeSet ? 1 : 0) - this.bladeShow) * slow;
    let necks = 0;
    const counts = t < this.flip ? this.cb : this.ca;
    for (let k = 0; k < this.n; k++) if (this.exps[k].length > 0 && counts[k] > 0) necks = 1;
    this.cover += ((this.aegis ? necks : 0) - this.cover) * slow;
  }

  /** Forgets the blade and the worn charms of the last duel. */
  reset(): void {
    this.bladeSet = false;
    this.bladeShow = 0;
    this.bladeCut = 0;
    this.bladeTurn = -SLASH_SWING;
    this.cover = 0;
    this.clock = 0;
    this.stand = this.lift ? 1 : 0;
    this.bud = 0;
  }

  /** Draws the hydra at share t of the beat. */
  draw(pen: Pen, t: number): void {
    this.pen = pen;
    const { kind, n, exps, cb, vb, va, src, dst } = this;
    const S = this.os;
    const hit = this.hit;
    const shift = kind === IDLE ? 0 : ease((t - hit) / (0.95 - hit));
    if (this.lift) {
      const B = this.scale;
      pen.line(this.x, this.y, this.ox, this.oy, NECK_W * TRUNK_W * B, NECK, 0, 1);
      pen.disc(this.x, this.y, BODY * B, NECK, 0, 1);
      pen.disc(this.x, this.y, CORE * B, HEAD, 0, 1);
    }
    if (kind === RUSH) this.rushing(t);
    else {
      for (let i = 0; i < n; i++) {
        const exp = exps[i];
        const m = num(cb[i]);
        const v = vb[i] + (va[i] - vb[i]) * shift;
        if (kind === CUT && i === src) this.cutting(m, v, t);
        else if (kind >= UNFOLD && kind <= MOVE && i === src) this.leaving(exp, m, v, t);
        else if (kind >= UNFOLD && kind <= MOVE && i === dst) this.arriving(exp, m, v, t);
        else if (kind === SWEEP || kind === MORPH || kind === CLEAR) this.flowing(i, exp, v, t);
        else if (m > 0) this.frond(exp, m, v, 0, 0, 1, SHOWN);
      }
      if (kind === SWEEP && this.ghosts.length > 0) {
        const show = GHOST * Math.sin(ease((t - 0.08) / 0.8) * Math.PI);
        for (let g = 0; g < this.ghosts.length; g++) this.frond(this.ghosts[g], num(this.ghostCount), this.ghostTop - g, 0, 0, show, SHOWN);
      }
    }
    if (!this.lift) {
      pen.disc(this.ox, this.oy, BODY * S, NECK, 0, 1);
      pen.disc(this.ox, this.oy, CORE * S, HEAD, 0, 1);
    } else if (this.stand > 0.02) {
      const B = this.scale;
      pen.head(this.ox, this.oy, Math.PI / 2, HEAD_SIZE * B * this.bud, 0, this.stand);
      pen.disc(this.ox, this.oy, KNOT * TRUNK_W * B * this.stand, NECK, 0, 1 - this.bud);
    }
    if (this.cover > 0.02) this.shield(shift);
    const show = Math.max(this.bladeCut, SLASH_REST * this.bladeShow) * Math.min(1, this.bladeShow * 4);
    if (show > 0.01) {
      const sw = this.bladeA + Math.PI / 2 + this.bladeTurn;
      const dx = Math.cos(sw) * SLASH * S;
      const dy = Math.sin(sw) * SLASH * S;
      pen.stroke(this.bladeX - dx, this.bladeY + dy, this.bladeX + dx, this.bladeY - dy, SLASH_W * S + 0.6, FOE, show);
    }
  }

  /** Merges two run lists into one seated table and finds the run under the blade. */
  private load(before: readonly Term[], after: readonly Term[]): void {
    const { exps, cb, ca, vb, va } = this;
    let i = 0;
    let j = 0;
    let n = 0;
    while ((i < before.length || j < after.length) && n < RUNS) {
      const c = i >= before.length ? -1 : j >= after.length ? 1 : cmp(before[i].exp, after[j].exp);
      exps[n] = c >= 0 ? before[i].exp : after[j].exp;
      cb[n] = c >= 0 ? before[i++].coef : 0;
      ca[n] = c <= 0 ? after[j++].coef : 0;
      n++;
    }
    exps.length = n;
    this.n = n;
    this.seat(cb, vb);
    this.seat(ca, va);
    this.src = -1;
    this.dst = -1;
    for (let k = 0; k < n; k++) {
      if (cb[k] === 0) vb[k] = va[k];
      if (ca[k] === 0) va[k] = vb[k];
      if (cb[k] > 0 && (this.src < 0 || !this.canopy)) this.src = k;
    }
  }

  /** Assigns a place to each run that has copies; the smallest run and its kin take places by their heads. */
  private seat(counts: Float64Array, out: Float64Array): void {
    let prev = -1;
    let front: Ord | null = null;
    for (let k = this.n - 1; k >= 0; k--) {
      if (counts[k] <= 0) continue;
      front ??= this.exps[k];
      prev = Math.max(sameStem(this.exps[k], front) ? Math.min(3, crown(this.exps[k])) : 3, prev + 1);
      out[k] = prev;
    }
    if (!this.canopy || prev <= 3) return;
    for (let k = 0; k < this.n; k++) if (counts[k] > 0) out[k] -= prev - 3;
  }

  private set(kind: number): void {
    const { ca, va, n } = this;
    this.kind = kind;
    this.dur = DUR[kind];
    this.hit = HIT[kind];
    this.flip = FLIP[kind];
    let next = -1;
    for (let k = 0; k < n; k++) if (ca[k] > 0 && (next < 0 || !this.canopy)) next = k;
    this.poised = next >= 0;
    if (next >= 0) this.aim(next, va[next]);
    this.nx = this.tx;
    this.ny = this.ty;
    this.na = this.ta;
    this.aimed = kind !== MORPH && kind !== CLEAR && this.src >= 0;
    if (this.aimed) this.aim(this.src, this.vb[this.src]);
  }

  /** Checks that to follows exp by one cut and notes the limb that regrows nothing. */
  private trace(exp: Ord, to: Ord): boolean {
    this.lost = null;
    for (let depth = 0; depth < DEPTHS - 1; depth++) {
      const n = exp.length;
      const m = to.length;
      if (n === 0 || n > RUNS || m > RUNS) return false;
      const pb = exp[n - 1];
      const bare = pb.exp.length === 0;
      const la = m > 0 ? to[m - 1] : null;
      const fresh = !bare && la !== null && cmp(la.exp, pb.exp) < 0;
      const kept = pb.coef > 1 ? 1 : 0;
      if (m !== n - 1 + kept + (fresh ? 1 : 0)) return false;
      for (let j = 0; j < n - 1; j++) if (to[j].coef !== exp[j].coef || cmp(to[j].exp, exp[j].exp) !== 0) return false;
      if (kept && (to[n - 1].coef !== pb.coef - 1 || cmp(to[n - 1].exp, pb.exp) !== 0)) return false;
      if (bare) return true;
      if (!fresh) {
        if (!isSucc(pb.exp)) return false;
        this.lost = pred(pb.exp);
        return true;
      }
      if (la!.exp.length === 0) return finiteValue(pb.exp) === 1;
      exp = pb.exp;
      to = la!.exp;
    }
    return false;
  }

  /** Sets tx, ty, ta to the first head cut on run k at place v. */
  private aim(k: number, v: number): void {
    let exp = this.exps[k];
    this.place(v, 0, exp.length === 0);
    let a = this.pa;
    let s = this.ps;
    let x = Math.cos(a) * this.pl;
    let y = -Math.sin(a) * this.pl;
    for (let depth = 0; exp.length > 0 && depth < DEPTHS; depth++) {
      const t = exp[exp.length - 1];
      const leaf = t.exp.length === 0;
      this.cpose(height(t.exp), 0, leaf, exp.length === 1, t.coef);
      a += this.co;
      const l = (leaf ? STALK : STEM) * s * this.cl;
      x += Math.cos(a) * l;
      y -= Math.sin(a) * l;
      if (leaf) break;
      s *= INNER * this.cs;
      exp = t.exp;
    }
    this.tx = x;
    this.ty = y;
    this.ta = a;
  }

  /** Sets pa, pl, ps to the pose of copy u of the run at place v. */
  private place(v: number, u: number, leaf: boolean): void {
    const k = Math.max(0, v - 3);
    const low = Math.max(0, -v);
    const q = QUEUE ** u;
    const sc = BACK ** (k + low);
    let a0 = 4 + PITCH * Math.min(Math.max(v, 0), 3);
    if (k > 0) a0 += (PITCH * BACK * (1 - BACK ** k)) / (1 - BACK);
    if (low > 0) a0 -= (PITCH * BACK * (1 - BACK ** low)) / (1 - BACK);
    const ext = FILL * PITCH * BACK ** (Math.max(0, v - 2) + low);
    this.pa = (a0 + ext * (1 - q)) * DEG;
    this.pl = (leaf ? BARE_LEN : NECK_LEN) * sc * (0.6 + 0.4 * q);
    this.ps = sc * q;
  }

  /** Sets co, cl, cs to the pose of copy u of a run at place v on a knot. */
  private cpose(v: number, u: number, leaf: boolean, lone: boolean, count: number): void {
    if (leaf && lone && count <= 4) {
      this.co = (u - (count - 1) / 2) * CROWN_EVEN;
      this.cl = 1;
      this.cs = 1;
      return;
    }
    const k = Math.max(0, v - 3);
    const back = BACK ** k;
    const q = CROWN_QUEUE ** u;
    const front = lone ? (leaf ? -CROWN_PITCH : 0) : CROWN_PITCH * (Math.min(v, 3) - 1) + (k > 0 ? (CROWN_PITCH * BACK * (1 - back)) / (1 - BACK) : 0);
    const room = lone ? CROWN_SPAN : FILL * CROWN_PITCH * BACK ** Math.max(0, v - 2);
    this.co = front + room * (1 - q);
    this.cs = back * q;
    this.cl = back * (0.62 + 0.38 * q);
  }

  /** Sets co, cl, cs to share k of the way between two knot poses. */
  private blend(v0: number, u0: number, lone0: boolean, n0: number, v1: number, u1: number, lone1: boolean, n1: number, leaf: boolean, k: number): void {
    this.cpose(v0, u0, leaf, lone0, n0);
    const o = this.co;
    const l = this.cl;
    const s = this.cs;
    this.cpose(v1, u1, leaf, lone1, n1);
    this.co = o + (this.co - o) * k;
    this.cl = l + (this.cl - l) * k;
    this.cs = s + (this.cs - s) * k;
  }

  /** Draws a run at place v from copy `from`, advanced by p, up to limit. */
  private frond(exp: Ord, m: number, v: number, from: number, p: number, alpha: number, limit: number): void {
    const leaf = exp.length === 0 && this.bare < 0;
    const last = Math.min(m - 1, Math.floor(limit + p) + 1, SHOWN + 2);
    for (let i = last; i >= from; i--) {
      const u = i - p;
      if (u < -0.999 || u > limit) continue;
      this.place(v, Math.max(0, u), leaf);
      const fade = u < 0 ? 1 + u : m === Infinity ? clamp((SHOWN - u) / 5, 0, 1) : 1;
      if (u < 0) this.pl *= 1 + u * 0.35;
      this.copy(exp, alpha * fade * clamp((limit - u) * 2, 0, 1), null, 0);
    }
  }

  /** Draws one root neck at the pose in pa, pl, ps. */
  private copy(exp: Ord, alpha: number, to: Ord | null, morph: number): void {
    const pen = this.pen;
    const S = this.os;
    const s = this.ps;
    const up = this.rise >= 1 ? 1 : ease(this.rise * 1.7 - (0.7 * this.pa) / Math.PI);
    const len = this.pl * S * up;
    alpha *= up;
    if (alpha <= 0.01 || len < 1 || s < TINY) return;
    const a = this.pa + SWAY * Math.sin(this.clock * 1.1 + this.pa * 9) * (0.4 + s);
    const x = this.ox + Math.cos(a) * len;
    const y = this.oy - Math.sin(a) * len;
    const fade = clamp((1 - s) * 1.15, 0, 1);
    const leaf = exp.length === 0 && this.bare < 0;
    pen.line(this.ox, this.oy, x, y, Math.max(0.7, NECK_W * S * s ** 0.85), NECK, fade, alpha);
    if (leaf) return pen.head(x, y, a, HEAD_SIZE * S * s, fade, alpha);
    const knot = Math.max(0.9, KNOT * S * s);
    if (this.hydria && s >= DETAIL) {
      const r = (BODY + 2) * S;
      pen.disc(this.ox + Math.cos(a) * r, this.oy - Math.sin(a) * r, knot * BEAD + S, WATER, 0, alpha);
    }
    if (s < DETAIL) return pen.disc(x, y, knot, NECK, fade, alpha);
    this.fade = fade;
    this.alpha = alpha;
    if (to !== null) this.shift(x, y, a, s, exp, to, 0);
    else this.crown(x, y, a, s, exp, 0);
    if (morph > 0) pen.head(x, y, a, HEAD_SIZE * S * s * (0.3 + 0.7 * morph), fade, alpha * morph);
    pen.disc(x, y, knot, NECK, fade, alpha * (1 - morph));
  }

  /** Draws the heads and necks that a knot of size s carries. */
  private crown(x: number, y: number, a: number, s: number, exp: Ord, depth: number): void {
    const n = exp.length;
    const extra = depth === 0 && this.bare >= 0;
    if (depth >= DEPTHS || n > RUNS) return;
    const base = depth * RUNS;
    const vb = this.cvb;
    for (let j = n - 1, prev = extra ? 0 : -1; j >= 0; j--) vb[base + j] = prev = Math.max(height(exp[j].exp), prev + 1);
    const lone = n === 1 && !extra;
    for (let j = 0; j < n; j++) {
      const t = exp[j];
      if (t.exp.length === 0) {
        this.tuft(x, y, a, s, t.coef, lone, lone, false, 1);
        continue;
      }
      const shown = Math.min(t.coef, STEMS);
      for (let u = shown - 1; u >= 0; u--) {
        this.cpose(vb[base + j], u, false, lone, t.coef);
        if (vb[base + j] > 3 && s * this.cs < FAR_MIN) continue;
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, t.coef > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
      }
    }
    if (extra) this.tuft(x, y, a, s, this.bare, n === 0, n === 0, this.f > 0, 1);
  }

  /** Draws a knot between the crowns of exp and to, one cut apart. */
  private shift(x: number, y: number, a: number, s: number, exp: Ord, to: Ord, depth: number): void {
    const n = exp.length;
    const m = to.length;
    if (depth >= DEPTHS) return;
    const base = depth * RUNS;
    const vb = this.cvb;
    const va = this.cva;
    for (let j = n - 1, prev = -1; j >= 0; j--) vb[base + j] = prev = Math.max(height(exp[j].exp), prev + 1);
    for (let j = m - 1, prev = -1; j >= 0; j--) va[base + j] = prev = Math.max(height(to[j].exp), prev + 1);
    const pb = exp[n - 1];
    const bare = pb.exp.length === 0;
    const loneB = n === 1;
    const loneA = m === 1;
    const step = bare ? ease(this.f * 1.6) : ease((this.g - 0.15) / 0.6);
    for (let j = 0; j < n - 1; j++) {
      const t = exp[j];
      const shown = Math.min(t.coef, STEMS);
      for (let u = shown - 1; u >= 0; u--) {
        this.blend(vb[base + j], u, false, t.coef, va[base + j], u, loneA, t.coef, false, step);
        if (vb[base + j] > 3 && s * this.cs < FAR_MIN) continue;
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, t.coef > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
      }
    }
    if (bare) return this.tuft(x, y, a, s, pb.coef, loneB, loneA, true, 1);
    const la = m > 0 ? to[m - 1] : null;
    const fresh = la !== null && cmp(la.exp, pb.exp) < 0;
    const kept = base + (fresh ? m - 2 : m - 1);
    const c = pb.coef;
    const vB = vb[base + n - 1];
    for (let u = Math.min(c, STEMS) - 1; u >= 1; u--) {
      this.blend(vB, u, loneB, c, va[kept], u - 1, loneA, c - 1, false, step);
      this.limb(x, y, a, s, pb.exp, null, this.co, this.cl, this.cs, c > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
    }
    const grow = ease((this.g - 0.3) / 0.65);
    if (fresh && la.exp.length > 0) {
      const r = la.coef;
      const vD = va[base + m - 1];
      const shown = Math.min(r, STEMS);
      for (let u = shown - 1; u >= 1; u--) {
        const gr = clamp(grow * (shown + 3) - u, 0, 1);
        if (gr <= 0) continue;
        this.cpose(vD, u, false, loneA, r);
        this.limb(x, y, a, s, la.exp, null, this.co, this.cl * gr, this.cs * gr, r > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
      }
      this.blend(vB, 0, loneB, c, vD, 0, loneA, r, false, step);
      return this.limb(x, y, a, s, pb.exp, la.exp, this.co, this.cl, this.cs, 1, depth);
    }
    if (fresh) this.tuft(x, y, a, s, la.coef, loneA, loneA, false, grow);
    const keep = 1 - ease((this.g - 0.15) / 0.3);
    const gone = fresh ? ZERO : this.lost;
    if (keep <= 0.02 || gone === null) return;
    this.cpose(vB, 0, false, loneB, c);
    const pen = this.pen;
    const S = this.os;
    const ang = a + this.co;
    const size = s * this.cs;
    const l = STEM * S * s * this.cl * keep;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const hold = this.alpha;
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * size ** 0.85), NECK, this.fade, hold);
    this.alpha = hold * keep;
    if (size * INNER >= DETAIL) this.shift(kx, ky, ang, size * INNER, pb.exp, gone, depth + 1);
    pen.disc(kx, ky, Math.max(0.9, KNOT * S * size), NECK, this.fade, this.alpha);
    this.alpha = hold;
  }

  /** Draws one neck with its crown on a knot. */
  private limb(x: number, y: number, a: number, s: number, exp: Ord, to: Ord | null, off: number, len: number, size: number, show: number, depth: number): void {
    const pen = this.pen;
    const S = this.os;
    const alpha = this.alpha * show;
    if (alpha <= 0.01 || len <= 0 || s * size < LIMB_MIN) return;
    const ang = a + off;
    const l = STEM * S * s * len;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const sub = s * size;
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * sub ** 0.85), NECK, this.fade, alpha);
    if (sub * INNER >= DETAIL) {
      const hold = this.alpha;
      this.alpha = alpha;
      if (to !== null) this.shift(kx, ky, ang, sub * INNER, exp, to, depth + 1);
      else this.crown(kx, ky, ang, sub * INNER, exp, depth + 1);
      this.alpha = hold;
    }
    pen.disc(kx, ky, Math.max(0.9, KNOT * S * sub), NECK, this.fade, alpha);
  }

  /** Draws c bare heads on a knot; fall drops the front one. */
  private tuft(x: number, y: number, a: number, s: number, c: number, lone: boolean, loneTo: boolean, fall: boolean, grow: number): void {
    const pen = this.pen;
    const S = this.os;
    const fade = this.fade;
    const shown = Math.min(c, CROWN_HEADS);
    const f = fall ? this.f : 0;
    const step = ease(f * 1.6);
    for (let i = shown - 1; i >= 0; i--) {
      if (fall && i > 0) this.blend(0, i, lone, c, 0, i - 1, loneTo, c - 1, true, step);
      else this.cpose(0, i, true, lone, c);
      const gr = clamp(grow * (shown + 3) - i, 0, 1);
      if (gr <= 0) continue;
      const far = c > SHOWN ? clamp((CROWN_HEADS - 2 - i) / 4, 0, 1) : 1;
      const ang = a + this.co;
      const l = STALK * S * s * this.cl * gr;
      const hx = x + Math.cos(ang) * l;
      const hy = y - Math.sin(ang) * l;
      const hs = CROWN_HEAD * S * s * this.cs * gr;
      if (hs < HEAD_MIN) continue;
      if (fall && i === 0 && f > 0 && !this.quiet) {
        pen.head(hx + f * FALL_X * S * s, hy + f * f * FALL_Y * S * s, ang - f * FALL_SPIN, hs, fade, this.alpha * (1 - f));
        continue;
      }
      const lose = fall && this.quiet && i === 0 ? 1 - f : 1;
      const ex = x + (hx - x) * lose;
      const ey = y + (hy - y) * lose;
      pen.line(x, y, ex, ey, Math.max(0.6, STALK_W * S * (s * this.cs) ** 0.85), NECK, fade, this.alpha * far * lose);
      pen.head(ex, ey, ang, hs * lose, fade, this.alpha * far);
    }
  }

  private cutting(m: number, v: number, t: number): void {
    const pen = this.pen;
    const S = this.os;
    const hit = this.hit;
    this.frond(ZERO, m, v, 1, ease((t - hit) / 0.7), 1, SHOWN);
    this.place(v, 0, true);
    if (t < hit) return this.copy(ZERO, 1, null, 0);
    const f = clamp((t - hit) / 0.45, 0, 1);
    const a = this.pa;
    const len = this.pl * S;
    pen.head(this.ox + Math.cos(a) * len + f * FALL_X * S, this.oy - Math.sin(a) * len + f * f * FALL_Y * S, a - f * FALL_SPIN, HEAD_SIZE * S, 0, 1 - f);
    const l = len * (1 - ease(f));
    if (l <= 2) return;
    const ex = this.ox + Math.cos(a) * l;
    const ey = this.oy - Math.sin(a) * l;
    pen.line(this.ox, this.oy, ex, ey, NECK_W * S, NECK, 0, 1);
    pen.disc(ex, ey, (NECK_W * S) / 2, NECK, 0, 1);
  }

  /** Draws the run that loses its front copy. */
  private leaving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    this.frond(exp, m, v, 1, ease((t - hit) / 0.75), 1, SHOWN);
    if (t >= hit && this.dst >= 0) return;
    this.place(this.vb[this.src], 0, false);
    if (t < hit) return this.copy(exp, 1, null, 0);
    this.f = clamp((t - hit) / 0.45, 0, 1);
    this.g = 0;
    this.pl *= 1 - ease(this.f);
    this.copy(exp, 1, this.gone, 0);
  }

  /** Draws the run the cut neck joins, the neck, and its copies. */
  private arriving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    const S = this.os;
    const had = Math.min(m, SHOWN);
    this.frond(exp, m, v, 0, 0, 1, SHOWN);
    if (t < hit) return;
    const leaf = exp.length === 0;
    const go = ease((t - hit) / 0.6);
    this.place(this.vb[this.src], 0, false);
    const fa = this.pa;
    const fl = this.pl;
    const fs = this.ps;
    this.place(v, had, leaf);
    const ta = fa + (this.pa - fa) * go;
    const tl = fl + (this.pl - fl) * go;
    const ts = fs + (this.ps - fs) * go;
    const made = num(this.ca[this.dst]);
    for (let i = Math.min(made, SHOWN + 2) - 1; i > had; i--) {
      const tt = ease((t - hit - 0.12 - 0.02 * (i - had)) / 0.5);
      if (tt <= 0) continue;
      this.place(v, i, leaf);
      this.pa = ta + (this.pa - ta) * tt;
      this.pl = tl + (this.pl - tl) * tt;
      this.ps = ts + (this.ps - ts) * tt;
      this.copy(exp, (made === Infinity ? clamp((SHOWN - i) / 5, 0, 1) : 1) * clamp(tt * 3, 0, 1), null, 0);
    }
    this.pa = ta;
    this.pl = tl;
    this.ps = ts;
    this.g = (t - hit) / (1 - hit);
    this.f = this.kind === MOVE ? clamp(this.g / 0.3, 0, 1) : clamp((t - hit) / 0.4, 0, 1);
    this.copy(this.exps[this.src], had >= SHOWN ? 1 - go : 1, exp, leaf ? go : 0);
    if (!this.torch || this.f >= 1) return;
    const f = this.f;
    this.pen.disc(this.ox + this.tx * S, this.oy + (this.ty - f * 14) * S, (7 - 4 * f) * S, FOE, 0, 1 - f);
  }

  /** Draws a run that drains from the front or grows at the tail. */
  private flowing(i: number, exp: Ord, v: number, t: number): void {
    const kind = this.kind;
    const mB = num(this.cb[i]);
    const mA = num(this.ca[i]);
    const late = kind === CLEAR ? 0.04 * clamp(this.vb[i] - 3, -1, 6) : 0;
    const drains = this.ca[i] < this.cb[i] || (kind === SWEEP && this.order[i] >= 0);
    if (kind === SWEEP && drains) t = (t * this.dur - this.order[i] * this.lag) / this.base;
    const run = kind === CLEAR ? ease((t - 0.05 - late) / 0.6) : ease((t - 0.08) / 0.8);
    const shrink = kind === CLEAR ? ease((t - 0.3 - late) / 0.45) : ease((t - 0.5) / 0.4);
    if (!drains) return this.frond(exp, Math.max(mB, mA), v, 0, 0, 1, limitOf(mB) + (limitOf(mA) - limitOf(mB)) * run);
    if (mB === Infinity) return this.frond(exp, mB, v, 0, ((kind === CLEAR ? 14 : 15) * run) % 1, 1, SHOWN + (Math.min(SHOWN, mA) - SHOWN) * shrink);
    const leaf = exp.length === 0;
    const p = Math.max(0, mB - mA) * run;
    for (let k = mB - 1; k >= Math.floor(p); k--) {
      const u = k - p;
      this.place(v, Math.max(0, u), leaf);
      if (u < 0) this.pl *= 1 + u * 0.6;
      this.copy(exp, u < 0 ? 1 + u : 1, null, 0);
    }
  }

  /** Draws a chain of cuts as one motion with every frond in place. */
  private rushing(t: number): void {
    const { n, exps, cb, vb, chain } = this;
    const from = this.rushFrom;
    const level = from + (this.rushTo - from) * this.chainShare(t);
    const back = this.rushVast ? Math.min(RUSH_FRONDS, from - level) : this.rushRest > 0 ? from - level : 0;
    const front = vb[this.src];
    const grown = this.rushVast ? ease(t / 0.22) : 1;
    for (let i = 0; i < n; i++) if (!chain[i] && cb[i] > 0) this.frond(exps[i], num(cb[i]), vb[i] + back, 0, 0, 1, SHOWN);
    this.quiet = true;
    for (let k = RUSH_FRONDS; k >= 0; k--) {
      const e = level + k;
      const show = clamp(from + 2 - e, 0, 1);
      if (show <= 0) continue;
      const heads = Math.ceil(e - 1e-6);
      const blur = e > RUSH_BLUR;
      this.bare = blur ? 64 : heads;
      this.f = blur || heads - e < 1e-3 ? 0 : heads - e;
      this.frond(this.stem, k ? this.rushRest : this.rushFront, front + k, 0, 0, k ? show * grown : show, 0.5 + (SHOWN - 0.5) * grown);
    }
    this.bare = -1;
    this.quiet = false;
    this.f = 0;
  }

  /** Draws the band over the bare root heads. */
  private shield(shift: number): void {
    const k = this.n - 1;
    if (k < 0 || this.exps[k].length > 0) return;
    const pen = this.pen;
    const S = this.os;
    const m = Math.max(1, Math.min(SHOWN, Math.max(this.cb[k], this.ca[k])));
    const v = this.vb[k] + (this.va[k] - this.vb[k]) * shift;
    this.place(v, m - 1, true);
    const a1 = this.pa + AEGIS_PAD;
    this.place(v, 0, true);
    const a0 = this.pa - AEGIS_PAD;
    const r = Math.max(AEGIS_MIN * BODY, this.pl + AEGIS_GAP * this.ps + HEAD_SIZE * 0.56 * this.ps) * S;
    const wide = Math.max(0, AEGIS_SPAN - (a1 - a0)) / 2;
    const width = AEGIS_W * S * Math.max(0.5, this.ps);
    let px = this.ox + Math.cos(a0 - wide) * r;
    let py = this.oy - Math.sin(a0 - wide) * r;
    for (let i = 1; i <= AEGIS_STEPS; i++) {
      const a = a0 - wide + ((a1 - a0 + 2 * wide) * i) / AEGIS_STEPS;
      const qx = this.ox + Math.cos(a) * r;
      const qy = this.oy - Math.sin(a) * r;
      pen.stroke(px, py, qx, qy, width, WATER, this.cover);
      px = qx;
      py = qy;
    }
  }
}
