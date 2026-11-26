import { type Ord, type Term, ZERO, cmp, finiteValue, isSucc, nat, pred } from "../math/ordinal";
import { crown } from "../math/stride";

export const NECK = 0;
export const HEAD = 1;
export const FOE = 2;
export const WATER = 3;
export const BG = 4;

/** Draws frond parts; fade 0 is the full color of a role, 1 its far tone. */
export interface Pen {
  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number, depth?: number): void;
  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number, depth?: number): void;
  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number, depth?: number): void;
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
export const SWAP = 9;

const DUR = [0, 0.62, 1.05, 0.85, 1.25, 1.15, 2.5, 0.75, 1.85, 1.05];
const HIT = [0.28, 0.28, 0.24, 0.24, 0.22, 0.25, 0.25, 0.25, 0.25, 0.24];
const FLIP = [0, 0.28, 0.24, 0.24, 0.22, 0.55, 0.96, 0.55, 0.6, 0.5];
const BARE_SWEEP = 1;
const SWEEP_BASE = 1.15;
const STAGGER = 0.36;
const SWEEP_MAX = 2.6;
const TIPS = 16;

const DEG = Math.PI / 180;
const RUNS = 96;
const OUTER_MAX = 32;
const OUTER_SHOWN = 10;
const DEPTHS = 8;
const SHOWN = 18;
const A_MIN = 4;
const PITCH = 32;
const BACK = 0.68;
const QUEUE = 0.76;
const FILL = 0.84;
const NECK_LEN = 228;
const BARE_LEN = 176;
const NECK_W = 5.4;
const HEAD_SIZE = 27;
const KNOT = 5.8;
const BODY = 21;
const CORE = 8;
const STALK = 32;
const STALK_W = 3;
const CROWN_HEAD = 14.5;
const CROWN_HEADS = 14;
const STEM = 60;
const STEM_W = 3.8;
const STEMS = 12;
const INNER = 0.72;
const CROWN_QUEUE = 0.76;
const CROWN_BACK = 0.75;
const CROWN_PITCH = 0.54;
const CROWN_SPAN = 1.22;
const CROWN_EVEN = 0.36;
const TOWER_BEND = 0.22;
const DETAIL = 0.1;
const ROOT_FOLD = 0.036;
const CROWN_DETAIL = 0.24;
const CROWN_FOLD = 0.06;
const TINY = 0.012;
const SWAY = 0.012;
const FALL_X = 10;
const FALL_Y = 44;
const FALL_SPIN = 1.25;
const GHOST = 0.28;
const RUSH_FRONDS = 9;
const RUSH_BLUR = 16.5;
const SLASH_ARC = 1.02;
const SLASH_R = 35;
const SLASH_W = 4.2;
const SLASH_SEGS = 8;
const SWEEP_PASS_HZ = 1.45;
const AEGIS_GAP = 18;
const AEGIS_W = 4;
const AEGIS_PAD = 0.1;
const AEGIS_STEPS = 14;
const SHOW_W = 9;
const BEAD = 0.6;
const HEAD_MIN = 0.9;
const TRUNK = 104;
const TRUNK_W = 1.3;
const LIFT = 0.84;
const BASE_LOOSE = 0.7;
const SPIRE_A0 = 128;
const SPIRE_SPAN = 42;
const SPIRE_DECAY = 0.72;
const SPIRE_LEN = 76;
const SPIRE_SCALE = 0.58;
const AEGIS_MIN = 2.4;
const AEGIS_SPAN = 0.5;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function ease(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function smoother(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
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

function slotOf(exp: Ord): number {
  if (exp.length === 0) return 0;
  const n = finiteValue(exp);
  return n !== null ? Math.min(3, n) : Math.min(3, crown(exp) + 1);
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

function hasStems(exp: Ord): boolean {
  for (let i = 0; i < exp.length; i++) if (exp[i].exp.length > 0) return true;
  return false;
}

/** Returns a smooth scroll integral from 0 to turns with zero velocity at both ends. */
function smoothScroll(t: number, turns: number): number {
  const c = clamp(t, 0, 1);
  return turns * (c * c * (3 - 2 * c));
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
  /** Whether the runs stand on one active Spire trunk above the body. */
  lift = false;
  /** Trunk load before and after the beat: 0 none, 1 runs, 2 one bare head. */
  trunkFrom = 0;
  trunkTo = 0;
  /** Live frond-unit bounds around the body. */
  boxMinX = -220;
  boxMaxX = 220;
  boxMinY = -280;
  boxMaxY = 30;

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
  private readonly tipRun = new Int16Array(TIPS);
  private readonly tipX = new Float64Array(TIPS);
  private readonly tipY = new Float64Array(TIPS);
  private readonly tipA = new Float64Array(TIPS);
  private readonly tipS = new Float64Array(TIPS);
  private tipCount = 0;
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
  private rushFrontTo = 0;
  private rushRest = 0;
  private rushRestFrom = 0;
  private rushLimit = RUSH_FRONDS;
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
  private ts = 1;
  private cover = 0;
  private readonly outerExps: Ord[] = [];
  private readonly ob = new Float64Array(OUTER_MAX);
  private readonly oa = new Float64Array(OUTER_MAX);
  private readonly ovb = new Float64Array(OUTER_MAX);
  private readonly ova = new Float64Array(OUTER_MAX);
  private outerN = 0;
  private looseB = 0;
  private looseA = 0;
  private activeBase = false;
  private spawnTrunk = false;
  private readonly swapOldExps: Ord[] = [];
  private readonly swapOldC = new Float64Array(RUNS);
  private readonly swapOldV = new Float64Array(RUNS);
  private swapOldN = 0;

  /** Sets sibling spires and loose base heads for a lifted Spire beat. */
  setBase(outerBefore: readonly Term[], outerAfter: readonly Term[], looseBefore: number, looseAfter: number, activeBase = false, spawnFromTrunk = false): void {
    const { outerExps, ob, oa, ovb, ova } = this;
    let i = 0;
    let j = 0;
    let n = 0;
    while ((i < outerBefore.length || j < outerAfter.length) && n < OUTER_MAX) {
      const c = i >= outerBefore.length ? -1 : j >= outerAfter.length ? 1 : cmp(outerBefore[i].exp, outerAfter[j].exp);
      outerExps[n] = c >= 0 ? outerBefore[i].exp : outerAfter[j].exp;
      ob[n] = c >= 0 ? outerBefore[i++].coef : 0;
      oa[n] = c <= 0 ? outerAfter[j++].coef : 0;
      n++;
    }
    outerExps.length = n;
    this.outerN = n;
    let pb = 0;
    let pa = 0;
    for (let k = n - 1; k >= 0; k--) {
      if (ob[k] > 0) ovb[k] = pb++;
      if (oa[k] > 0) ova[k] = pa++;
    }
    for (let k = 0; k < n; k++) {
      if (ob[k] === 0) ovb[k] = ova[k];
      if (oa[k] === 0) ova[k] = ovb[k];
    }
    this.looseB = looseBefore;
    this.looseA = looseAfter;
    this.activeBase = activeBase;
    this.spawnTrunk = spawnFromTrunk;
    this.computeBounds();
  }

  /** Shows a hydra at rest. */
  rest(terms: readonly Term[]): void {
    this.load(terms, terms);
    this.set(IDLE);
  }

  /** Plays one cut of the copy under the blade; torch sears the stump. */
  cut(before: readonly Term[], after: readonly Term[], torch = false): void {
    this.load(before, after);
    if (this.activeBase) return this.set(CUT);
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
    if (this.activeBase) {
      this.tipCount = 0;
      this.ghosts.length = 0;
      this.ghostCount = 0;
      this.set(SWEEP);
      this.base = BARE_SWEEP;
      this.lag = 0;
      this.dur = BARE_SWEEP;
      return;
    }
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
    this.base = from.length === 0 ? BARE_SWEEP : SWEEP_BASE;
    this.lag = drains > 1 ? Math.min(STAGGER, (SWEEP_MAX - this.base) / (drains - 1)) : 0;
    this.dur = this.base + this.lag * Math.max(0, drains - 1);
    let tips = 0;
    for (let idx = 0; idx < drains && tips < TIPS; idx++) {
      for (let k = 0; k < n; k++) {
        if (order[k] === idx) {
          this.tipRun[tips++] = k;
          break;
        }
      }
    }
    this.tipCount = tips;
  }

  /** Drains the open Spire trunk fan and opens the next promoted Spire trunk. */
  swapTrunk(before: readonly Term[], after: readonly Term[]): void {
    this.load(before, before);
    this.swapOldN = this.n;
    this.swapOldExps.length = this.n;
    for (let i = 0; i < this.n; i++) {
      this.swapOldExps[i] = this.exps[i];
      this.swapOldC[i] = this.cb[i];
      this.swapOldV[i] = this.vb[i];
    }
    this.load(after, after);
    this.set(SWAP);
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
    const { exps, cb, ca, src, n, chain } = this;
    if (src < 0 || crown(exps[src]) !== from || to >= from) return this.set(MORPH);
    const top = exps[src];
    this.stem = top.slice(0, -1);
    this.rushFrom = from;
    this.rushTo = to;
    this.rushFront = num(cb[src]);
    this.rushFrontTo = this.rushFront;
    this.rushRestFrom = 0;
    this.rushRest = 0;
    let maxAfter = to;
    chain.fill(0, 0, n);
    chain[src] = 1;
    for (let k = 0; k < n; k++) {
      if (!sameStem(exps[k], top)) continue;
      const c = crown(exps[k]);
      if (c === to && ca[k] > 0) this.rushFrontTo = num(ca[k]);
      if (c > to && c <= from + 1) {
        if (cb[k] > 0 && c === from + 1) this.rushRestFrom = num(cb[k]);
        if (ca[k] > 0) {
          chain[k] = 1;
          if (c === to + 1) this.rushRest = num(ca[k]);
          if (c > maxAfter) maxAfter = c;
        }
      }
    }
    if (this.rushRest === 0) this.rushRest = this.rushRestFrom;
    this.rushLimit = Math.min(RUSH_FRONDS, Math.max(0, maxAfter - to));
    this.rushVast = vast;
    if (vast) {
      this.rushFront = this.rushFrontTo = this.rushRest = Infinity;
      this.rushLimit = RUSH_FRONDS;
    }
    this.set(RUSH);
  }

  /** Returns the share of a chain of cuts that is done at beat share t. */
  chainShare(t: number): number {
    return smoother((t - 0.04) / 0.9);
  }

  /** Advances the sway, trunk stand, and charms by dt at beat share t. */
  step(dt: number, t: number): void {
    this.clock += dt;
    const kind = this.kind;
    const slow = 1 - Math.exp(-dt * SHOW_W);
    const trunk = !this.lift ? 0 : t < (kind >= SWEEP ? 0.85 : this.hit) ? this.trunkFrom : this.trunkTo;
    this.stand += ((trunk > 0 ? 1 : 0) - this.stand) * slow;
    this.bud += ((trunk === 2 ? 1 : 0) - this.bud) * slow;
    this.ox = this.x;
    this.oy = this.y - (this.lift ? TRUNK * this.scale * this.stand : 0);
    this.os = this.scale * (this.lift ? LIFT : 1);
    this.updateAim(t);
    let necks = 0;
    const counts = t < this.flip ? this.cb : this.ca;
    for (let k = 0; k < this.n; k++) if (this.exps[k].length > 0 && counts[k] > 0) necks = 1;
    this.cover += ((this.aegis ? necks : 0) - this.cover) * slow;
  }

  /** Resets transient animation state between duels. */
  reset(): void {
    this.cover = 0;
    this.clock = 0;
    this.stand = this.lift ? 1 : 0;
    this.bud = 0;
    this.outerN = 0;
    this.outerExps.length = 0;
    this.looseB = 0;
    this.looseA = 0;
    this.activeBase = false;
    this.spawnTrunk = false;
  }

  /** Draws the hydra at share t of the beat. */
  draw(pen: Pen, t: number): void {
    this.pen = pen;
    const { kind, n, exps, cb, vb, va, src, dst } = this;
    const S = this.os;
    const hit = this.hit;
    const shift = kind === IDLE ? 0 : ease((t - hit) / (0.94 - hit));
    if (this.lift) this.drawBase(t, shift);
    if (kind === RUSH) this.rushing(t);
    else if (kind === SWAP) this.swapping(t);
    else if (this.lift && this.activeBase) {
      for (let i = 0; i < n; i++) {
        const m = num(cb[i]);
        if (m > 0) this.frond(exps[i], m, vb[i], 0, 0, 1, SHOWN);
      }
    } else {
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
      pen.disc(this.ox, this.oy, BODY * S, NECK, 0, 1, 0);
      pen.disc(this.ox, this.oy, CORE * S, HEAD, 0, 1, 2);
    } else if (this.stand > 0.02) {
      const B = this.scale;
      if (this.bud > 0.02) pen.head(this.ox, this.oy, Math.PI / 2, HEAD_SIZE * B * this.bud, 0, this.stand * this.bud, 0);
      const knotAlpha = this.stand * (1 - this.bud);
      if (knotAlpha > 0.02) {
        const r = KNOT * TRUNK_W * B * this.stand;
        pen.disc(this.ox, this.oy, r, NECK, 0, knotAlpha, 0);
        pen.disc(this.ox, this.oy, r * 0.44, BG, 0, knotAlpha);
      }
    }
    if (this.cover > 0.02) this.shield(shift);
    if (this.armed && kind !== IDLE) this.drawSlash(t);
  }

  private sway(pa: number, s: number): number {
    return SWAY * Math.sin(this.clock * 1.1 + pa * 9) * (0.4 + s);
  }

  /** Draws the Spire trunk, compact sibling spires, and any loose base heads. */
  private drawBase(t: number, shift: number): void {
    const pen = this.pen;
    const B = this.scale;
    const hit = this.hit;
    const clearFade = this.kind === CLEAR ? 1 - ease((t - 0.1) / 0.7) : 1;
    if (this.outerN > 0 && clearFade > 0.01) {
      for (let k = 0; k < this.outerN; k++) {
        const exp = this.outerExps[k];
        const mB = Math.min(this.ob[k], OUTER_SHOWN + 1);
        const mA = Math.min(this.oa[k], OUTER_SHOWN + 1);
        const v = this.ovb[k] + (this.ova[k] - this.ovb[k]) * shift;
        const endlessB = this.ob[k] > OUTER_SHOWN;
        const endlessA = this.oa[k] > OUTER_SHOWN;
        if (this.spawnTrunk && this.ova[k] === 0 && this.oa[k] > this.ob[k]) {
          const had = Math.min(this.ob[k], OUTER_SHOWN);
          this.drawSpireSlot(exp, had, endlessB, v, clearFade, 0, 1);
          if (t >= hit) {
            const added = Math.min(this.oa[k], OUTER_SHOWN) - had;
            const span = Math.max(0.1, 1 - hit);
            for (let u = Math.min(this.oa[k], OUTER_SHOWN) - 1; u >= had; u--) {
              const idx = u - had;
              const delay = added > 1 ? 0.22 * span * (idx / (added - 1)) : 0;
              const travel = 0.68 * span;
              const p = ease((t - hit - delay) / travel);
              if (p <= 0.01) continue;
              const targetA = this.spireAngle(v, u);
              const targetL = this.spireLen(v, u);
              const targetS = this.spireScale(v, u);
              const ang = Math.PI / 2 + (targetA - Math.PI / 2) * p;
              const len = TRUNK + (targetL - TRUNK) * p;
              const sc = 0.78 + (targetS - 0.78) * p;
              const fade = endlessA ? clamp((OUTER_SHOWN - u) / 4, 0, 1) : 1;
              this.drawMiniSpire(exp, ang, len, sc, clearFade * fade * clamp(p * 3, 0, 1));
            }
          }
        } else if (this.kind === SWAP && this.oa[k] < this.ob[k]) {
          const drain = ease(t / 0.52);
          const rem = mB + (mA - mB) * drain;
          this.drawSpireSlot(exp, Math.ceil(rem), endlessB || endlessA, v, clearFade, (mB - mA) * drain, 1);
        } else if (this.oa[k] < this.ob[k]) {
          const run = ease((t - 0.08) / 0.8);
          this.drawSpireSlot(exp, mB, endlessB, v, clearFade, (mB - mA) * run, 1);
        } else {
          const run = ease((t - 0.08) / 0.8);
          const count = mB + (mA - mB) * run;
          this.drawSpireSlot(exp, Math.ceil(count), endlessA, v, clearFade, 0, count);
        }
      }
    }
    if (this.looseB > 0 || this.looseA > 0) this.drawLooseBase(t, clearFade);
    if (this.stand > 0.02) {
      pen.line(this.x, this.y, this.ox, this.oy, NECK_W * TRUNK_W * B, NECK, 0, this.stand, 0);
    }
    pen.disc(this.x, this.y, BODY * B, NECK, 0, 1, 0);
    pen.disc(this.x, this.y, CORE * B, HEAD, 0, 1, 2);
  }

  private spireAngle(v: number, u: number): number {
    const a0 = SPIRE_A0 + SPIRE_SPAN * (1 - SPIRE_DECAY ** v);
    const step = SPIRE_SPAN * (1 - SPIRE_DECAY) * SPIRE_DECAY ** v * 0.82;
    return (a0 + step * (1 - 0.78 ** u)) * DEG;
  }

  private spireLen(v: number, u: number): number {
    const sc = SPIRE_DECAY ** v;
    const q = 0.78 ** u;
    return SPIRE_LEN * sc * (0.62 + 0.38 * q);
  }

  private spireScale(v: number, u: number): number {
    return SPIRE_SCALE * SPIRE_DECAY ** v * 0.78 ** u;
  }

  private drawSpireSlot(exp: Ord, count: number, endless: boolean, v: number, alpha: number, advance: number, limit: number): void {
    const last = Math.min(count - 1, OUTER_SHOWN - 1);
    for (let i = last; i >= 0; i--) {
      const u = i - advance;
      if (u < -0.95 || u > limit) continue;
      const a = this.spireAngle(v, Math.max(0, u));
      let len = this.spireLen(v, Math.max(0, u));
      if (u < 0) len *= 1 + u * 0.45;
      const sc = this.spireScale(v, Math.max(0, u));
      const endFade = u < 0 ? 1 + u : endless ? clamp((OUTER_SHOWN - u) / 4, 0, 1) : 1;
      const limFade = clamp((limit - u) * 2, 0, 1);
      this.drawMiniSpire(exp, a, len, sc, alpha * endFade * limFade);
    }
  }

  /** Draws one compact sibling Spire silhouette at angle a and frond length len. */
  private drawMiniSpire(exp: Ord, a: number, len: number, sc: number, alpha: number): void {
    if (alpha <= 0.01 || len < 4 || sc < 0.04) return;
    const pen = this.pen;
    const B = this.scale;
    const ang = a + this.sway(a, sc);
    const l = len * B * this.rise;
    const kx = this.x + Math.cos(ang) * l;
    const ky = this.y - Math.sin(ang) * l;
    const fade = clamp((1 - sc) * 1.1, 0, 1);
    pen.line(this.x, this.y, kx, ky, Math.max(0.8, NECK_W * B * sc ** 0.85), NECK, fade, alpha, 0);
    const buds = Math.min(4, Math.max(1, exp.length));
    const deep = depthOf(exp) >= 2;
    const span = buds > 1 ? 0.82 : 0;
    const twig = 22 * B * sc * this.rise;
    const hs = 10.5 * B * sc * this.rise;
    for (let j = 0; j < buds; j++) {
      const off = buds === 1 ? 0 : -span / 2 + (span * j) / (buds - 1);
      const ta = ang + off;
      const tx = kx + Math.cos(ta) * twig;
      const ty = ky - Math.sin(ta) * twig;
      pen.line(kx, ky, tx, ty, Math.max(0.6, 2.4 * B * sc), NECK, fade, alpha, 1);
      if (deep && j === buds - 1) {
        pen.disc(tx, ty, Math.max(1, 2.5 * B * sc), NECK, fade, alpha, 2);
        const hx = tx + Math.cos(ta + 0.18) * twig * 0.55;
        const hy = ty - Math.sin(ta + 0.18) * twig * 0.55;
        pen.line(tx, ty, hx, hy, Math.max(0.5, 1.8 * B * sc), NECK, fade, alpha, 2);
        pen.head(hx, hy, ta + 0.18, hs * 0.82, fade, alpha, 2);
      } else {
        pen.head(tx, ty, ta, hs, fade, alpha, 1);
      }
    }
    const kr = Math.max(1.2, KNOT * 0.85 * B * sc);
    pen.disc(kx, ky, kr, NECK, fade, alpha, 0);
    if (deep && kr > 2.2) pen.disc(kx, ky, kr * 0.42, BG, 0, alpha);
  }

  /** Draws loose bare root heads at the Spire base. */
  private drawLooseBase(t: number, clearFade: number): void {
    const pen = this.pen;
    const B = this.scale * BASE_LOOSE;
    const mB = num(this.looseB);
    const mA = num(this.looseA);
    const hit = this.hit;
    if (this.activeBase && this.kind === CUT) {
      const p = ease((t - hit) / 0.7);
      this.drawBaseHeads(mB, 1, p, clearFade, SHOWN);
      const a0 = A_MIN * DEG + this.sway(A_MIN * DEG, 1);
      const len = BARE_LEN * B * this.rise;
      if (t < hit) {
        const hx = this.x + Math.cos(a0) * len;
        const hy = this.y - Math.sin(a0) * len;
        pen.line(this.x, this.y, hx, hy, NECK_W * B, NECK, 0, clearFade, 0);
        pen.head(hx, hy, a0, HEAD_SIZE * B, 0, clearFade, 0);
        return;
      }
      const f = clamp((t - hit) / 0.46, 0, 1);
      const ef = ease(f);
      const hx = this.x + Math.cos(a0) * len;
      const hy = this.y - Math.sin(a0) * len;
      pen.head(hx + ef * FALL_X * B, hy + f * f * FALL_Y * B, a0 - ef * FALL_SPIN, HEAD_SIZE * B, 0, clearFade * (1 - ef), 0);
      const l = len * (1 - ef);
      if (l > 2) {
        const ex = this.x + Math.cos(a0) * l;
        const ey = this.y - Math.sin(a0) * l;
        pen.line(this.x, this.y, ex, ey, NECK_W * B, NECK, 0, clearFade, 0);
        pen.disc(ex, ey, (NECK_W * B) / 2, NECK, 0, clearFade, 0);
      }
      return;
    }
    if (this.activeBase && this.kind === SWEEP) {
      const run = ease((t - 0.08) / 0.8);
      if (mB === Infinity) {
        const shrink = ease((t - 0.5) / 0.4);
        this.drawBaseHeads(mB, 0, smoothScroll(t, 6) % 1, clearFade, SHOWN + (Math.min(SHOWN, mA) - SHOWN) * shrink);
      } else {
        this.drawBaseHeads(mB, 0, Math.max(0, mB - mA) * run, clearFade, SHOWN);
      }
      return;
    }
    const grow = ease((t - 0.08) / 0.8);
    const lim = limitOf(mB) + (limitOf(mA) - limitOf(mB)) * grow;
    this.drawBaseHeads(Math.max(mB, mA), 0, 0, clearFade, lim);
  }

  private drawBaseHeads(m: number, from: number, p: number, alpha: number, limit: number): void {
    const pen = this.pen;
    const B = this.scale * BASE_LOOSE;
    const last = Math.min(m - 1, Math.floor(limit + p) + 1, SHOWN + 2);
    for (let i = last; i >= from; i--) {
      const u = i - p;
      if (u < -0.95 || u > limit) continue;
      const q = QUEUE ** Math.max(0, u);
      const pa = (A_MIN + FILL * PITCH * (1 - q)) * DEG;
      const a = pa + this.sway(pa, q);
      let len = BARE_LEN * (0.6 + 0.4 * q) * B * this.rise;
      if (u < 0) len *= 1 + u * 0.45;
      const fade = clamp((1 - q) * 1.15, 0, 1);
      const aFade = (u < 0 ? 1 + u : m === Infinity ? clamp((SHOWN - u) / 5, 0, 1) : 1) * clamp((limit - u) * 2, 0, 1) * alpha;
      if (aFade <= 0.01) continue;
      const hx = this.x + Math.cos(a) * len;
      const hy = this.y - Math.sin(a) * len;
      pen.line(this.x, this.y, hx, hy, Math.max(0.7, NECK_W * B * q ** 0.85), NECK, fade, aFade, 0);
      pen.head(hx, hy, a, HEAD_SIZE * B * q, fade, aFade, 0);
    }
  }

  /** Merges two run lists into one seated table and computes live bounds. */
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
    this.computeBounds();
  }

  /** Assigns a bounded place to each occupied run without leaving center gaps. */
  private seat(counts: Float64Array, out: Float64Array): void {
    let prev = -1;
    let front: Ord | null = null;
    let frontSlot = 0;
    for (let k = this.n - 1; k >= 0; k--) {
      if (counts[k] <= 0) continue;
      if (front === null) {
        front = this.exps[k];
        frontSlot = slotOf(front);
        prev = frontSlot;
      } else {
        const s = sameStem(this.exps[k], front) ? slotOf(this.exps[k]) : Math.max(2, frontSlot + 1);
        prev = Math.max(s, prev + 1);
      }
      out[k] = prev;
    }
    if (!this.canopy || prev <= 3) return;
    for (let k = 0; k < this.n; k++) if (counts[k] > 0) out[k] -= prev - 3;
  }

  /** Updates live frond-unit bounds from the resting after-state and base elements. */
  private computeBounds(): void {
    let minX = -BODY - 16;
    let maxX = BODY + 16;
    let minY = -BODY - 16;
    let maxY = BODY + 12;
    const baseY = this.lift ? -TRUNK : 0;
    const sc = this.lift ? LIFT : 1;
    const include = (x: number, y: number, pad: number): void => {
      if (x - pad < minX) minX = x - pad;
      if (x + pad > maxX) maxX = x + pad;
      if (y - pad < minY) minY = y - pad;
      if (y + pad > maxY) maxY = y + pad;
    };
    const counts = this.kind === IDLE ? this.cb : this.ca;
    const seats = this.kind === IDLE ? this.vb : this.va;
    for (let k = 0; k < this.n; k++) {
      const m = counts[k] > 0 ? num(counts[k]) : num(this.cb[k]);
      if (m <= 0) continue;
      const v = counts[k] > 0 ? seats[k] : this.vb[k];
      const exp = this.exps[k];
      const leaf = exp.length === 0;
      const d = depthOf(exp);
      let extra = leaf ? HEAD_SIZE * 0.7 : STALK + CROWN_HEAD;
      for (let e = 0; e < d - 1; e++) extra += STEM * INNER ** e;
      const lastU = m === Infinity ? SHOWN - 1 : Math.min(m - 1, SHOWN - 1);
      for (let pass = 0; pass < 2; pass++) {
        this.place(v, pass === 0 ? 0 : lastU, leaf);
        const r = (this.pl + extra * this.ps) * sc;
        include(Math.cos(this.pa) * r, baseY - Math.sin(this.pa) * r, 14);
      }
    }
    if (this.lift) {
      include(0, baseY, 18);
      for (let k = 0; k < this.outerN; k++) {
        if (this.oa[k] <= 0 && this.ob[k] <= 0) continue;
        const v = this.oa[k] > 0 ? this.ova[k] : this.ovb[k];
        const a = this.spireAngle(v, 0);
        const r = this.spireLen(v, 0) + 28 * this.spireScale(v, 0);
        include(Math.cos(a) * r, -Math.sin(a) * r, 12);
      }
      if (this.looseA > 0 || this.looseB > 0) {
        const r = (BARE_LEN + HEAD_SIZE) * BASE_LOOSE;
        include(Math.cos(A_MIN * DEG) * r, -Math.sin(A_MIN * DEG) * r, 12);
      }
    }
    this.boxMinX = minX;
    this.boxMaxX = maxX;
    this.boxMinY = minY;
    this.boxMaxY = maxY;
  }

  private set(kind: number): void {
    this.kind = kind;
    this.dur = DUR[kind];
    this.hit = HIT[kind];
    this.flip = FLIP[kind];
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

  /** Computes the live swayed tip coordinates of the active cutting target. */
  private updateAim(t: number): void {
    const kind = this.kind;
    if (this.lift && this.activeBase) {
      const B = this.scale * BASE_LOOSE;
      const a0 = A_MIN * DEG + this.sway(A_MIN * DEG, 1);
      const len = BARE_LEN * B * this.rise;
      this.tx = this.x + Math.cos(a0) * len;
      this.ty = this.y - Math.sin(a0) * len;
      this.ta = a0;
      this.ts = BASE_LOOSE;
      this.cutX = this.tx;
      return;
    }
    if (kind === SWAP && this.swapOldN > 0) {
      const k = this.swapOldN - 1;
      this.aimExp(this.swapOldExps[k], this.swapOldV[k]);
      this.cutX = this.tx;
      return;
    }
    if (kind === SWEEP && this.tipCount > 1) {
      for (let j = 0; j < this.tipCount; j++) {
        const k = this.tipRun[j];
        this.aimExp(this.exps[k], this.vb[k]);
        this.tipX[j] = this.tx;
        this.tipY[j] = this.ty;
        this.tipA[j] = this.ta;
        this.tipS[j] = this.ts;
      }
      const f = this.lag > 0 ? clamp((t * this.dur - 0.25 * this.base) / this.lag, 0, this.tipCount - 1) : 0;
      const i0 = Math.floor(f);
      const i1 = Math.min(this.tipCount - 1, i0 + 1);
      const frac = ease(f - i0);
      this.tx = this.tipX[i0] + (this.tipX[i1] - this.tipX[i0]) * frac;
      this.ty = this.tipY[i0] + (this.tipY[i1] - this.tipY[i0]) * frac;
      this.ta = this.tipA[i0] + (this.tipA[i1] - this.tipA[i0]) * frac;
      this.ts = this.tipS[i0] + (this.tipS[i1] - this.tipS[i0]) * frac;
      this.cutX = this.tx;
      return;
    }
    const target = this.src >= 0 ? this.src : this.n > 0 ? (this.canopy ? 0 : this.n - 1) : -1;
    if (target < 0) return;
    this.aimExp(this.exps[target], this.vb[target]);
    this.cutX = this.tx;
  }

  /** Sets live swayed tip coordinates for the first cut head at place v. */
  private aimExp(exp: Ord, v: number): void {
    const S = this.os;
    const leafRoot = exp.length === 0;
    this.place(v, 0, leafRoot);
    const up = this.rise >= 1 ? 1 : ease(this.rise * 1.7 - (0.7 * this.pa) / Math.PI);
    let a = this.pa + this.sway(this.pa, this.ps);
    let s = this.ps;
    let x = this.ox + Math.cos(a) * this.pl * S * up;
    let y = this.oy - Math.sin(a) * this.pl * S * up;
    let cur = exp;
    for (let depth = 0; cur.length > 0 && depth < DEPTHS; depth++) {
      const t = cur[cur.length - 1];
      const leaf = t.exp.length === 0;
      this.cpose(height(t.exp), 0, leaf, cur.length === 1, t.coef, depth);
      a += this.co;
      const l = (leaf ? STALK : STEM) * S * s * this.cl;
      x += Math.cos(a) * l;
      y -= Math.sin(a) * l;
      s *= this.cs;
      if (leaf) break;
      s *= INNER;
      cur = t.exp;
    }
    this.tx = x;
    this.ty = y;
    this.ta = a;
    this.ts = clamp(s, 0.62, 1.12);
  }

  /** Draws one eased follow-through crescent arc or a continuous sweep across the active edge. */
  private drawSlash(t: number): void {
    const kind = this.kind;
    if (kind >= CUT && kind <= MOVE) {
      const p = clamp((t - (this.hit - 0.16)) / 0.38, 0, 1);
      if (p <= 0 || p >= 1) return;
      this.drawCrescent(this.tx, this.ty, this.ta, this.ts, p, 1);
      return;
    }
    const env = clamp(t / 0.1, 0, 1) * clamp((0.96 - t) / 0.14, 0, 1);
    if (env <= 0.01) return;
    if (kind === SWEEP && this.tipCount > 1 && !(this.lift && this.activeBase)) {
      this.drawMultiSweep(t, env);
      return;
    }
    const phase = (t * this.dur * SWEEP_PASS_HZ) % 1;
    this.drawCrescent(this.tx, this.ty, this.ta, this.ts, phase, env * 0.9);
  }

  /** Draws one tapered curved arc sweeping smoothly across (cx, cy) perpendicular to ang. */
  private drawCrescent(cx: number, cy: number, ang: number, sc: number, p: number, gain: number): void {
    const alpha = Math.sin(p * Math.PI) ** 0.72 * 0.92 * gain;
    if (alpha <= 0.01) return;
    const S = this.os;
    const r = SLASH_R * S * sc;
    const back = r * 0.85 + 4 * S * sc;
    const ox = cx - Math.cos(ang) * back;
    const oy = cy + Math.sin(ang) * back;
    const lead = 1 - (1 - p) * (1 - p);
    const tail = p * p;
    const a0 = ang + (-SLASH_ARC + 2 * SLASH_ARC * tail);
    const a1 = ang + (-SLASH_ARC + 2 * SLASH_ARC * lead);
    if (Math.abs(a1 - a0) < 0.02) return;
    const wMax = SLASH_W * S * clamp(sc, 0.6, 1.1) + 0.6;
    let px = ox + Math.cos(a0) * r;
    let py = oy - Math.sin(a0) * r;
    for (let i = 1; i <= SLASH_SEGS; i++) {
      const f = i / SLASH_SEGS;
      const a = a0 + (a1 - a0) * f;
      const qx = ox + Math.cos(a) * r;
      const qy = oy - Math.sin(a) * r;
      const w = wMax * (0.28 + 0.72 * Math.sin(((i - 0.5) / SLASH_SEGS) * Math.PI));
      this.pen.stroke(px, py, qx, qy, w, FOE, alpha);
      px = qx;
      py = qy;
    }
  }

  /** Draws one continuous curved glide interpolating smoothly across multiple draining runs. */
  private drawMultiSweep(t: number, env: number): void {
    const n = this.tipCount;
    const progress = clamp((t - 0.06) / 0.86, 0, 1);
    const headF = ease(progress) * (n - 1);
    const span = Math.min(1.25, Math.max(0.45, (n - 1) * 0.48));
    const tailF = Math.max(0, headF - span);
    const S = this.os;
    const wMax = SLASH_W * S + 0.8;
    const sampleX = (f: number): number => {
      const i0 = Math.floor(f);
      const i1 = Math.min(n - 1, i0 + 1);
      return this.tipX[i0] + (this.tipX[i1] - this.tipX[i0]) * ease(f - i0);
    };
    const sampleY = (f: number): number => {
      const i0 = Math.floor(f);
      const i1 = Math.min(n - 1, i0 + 1);
      return this.tipY[i0] + (this.tipY[i1] - this.tipY[i0]) * ease(f - i0);
    };
    const leadX = sampleX(headF);
    const leadY = sampleY(headF);
    if (headF - tailF <= 0.04) {
      this.drawCrescent(leadX, leadY, this.ta, this.ts, clamp(progress * 2.5, 0.1, 0.9), env * 0.88);
      return;
    }
    let px = sampleX(tailF);
    let py = sampleY(tailF);
    for (let i = 1; i <= SLASH_SEGS; i++) {
      const frac = i / SLASH_SEGS;
      const f = tailF + (headF - tailF) * frac;
      const qx = sampleX(f);
      const qy = sampleY(f);
      const taper = Math.sin(frac * Math.PI * 0.85);
      this.pen.stroke(px, py, qx, qy, wMax * (0.28 + 0.72 * taper), FOE, env * 0.9 * (0.3 + 0.7 * frac));
      px = qx;
      py = qy;
    }
  }

  /** Sets bounded upper-arc pose of copy u at place v. */
  private place(v: number, u: number, leaf: boolean): void {
    const q = QUEUE ** u;
    if (this.canopy && v < 1) {
      const low = 1 - v;
      const sc = BACK ** low;
      const a0 = A_MIN + PITCH * sc;
      const ext = FILL * PITCH * (BACK ** (low - 1) - sc);
      this.pa = (a0 + ext * (1 - q)) * DEG;
      this.pl = (leaf ? BARE_LEN : NECK_LEN) * sc * (0.6 + 0.4 * q);
      this.ps = sc * q;
      return;
    }
    const k = Math.max(0, v - 3);
    const sc = BACK ** k;
    let a0 = A_MIN + PITCH * Math.min(Math.max(v, 0), 3);
    if (k > 0) a0 += (PITCH * BACK * (1 - sc)) / (1 - BACK);
    const ext = FILL * PITCH * BACK ** Math.max(0, v - 2);
    this.pa = (a0 + ext * (1 - q)) * DEG;
    this.pl = (leaf ? BARE_LEN : NECK_LEN) * sc * (0.6 + 0.4 * q);
    this.ps = sc * q;
  }

  /** Sets pose of copy u at place v on a knot. */
  private cpose(v: number, u: number, leaf: boolean, lone: boolean, count: number, depth = 0): void {
    if (leaf && lone && count <= 4) {
      this.co = (u - (count - 1) / 2) * CROWN_EVEN;
      this.cl = 1;
      this.cs = 1;
      return;
    }
    const k = Math.max(0, v - 3);
    const back = CROWN_BACK ** k;
    const q = CROWN_QUEUE ** u;
    const bend = lone && !leaf ? (depth % 2 === 0 ? TOWER_BEND : -TOWER_BEND) : 0;
    const front = lone ? (leaf ? -CROWN_PITCH : bend) : CROWN_PITCH * (Math.min(v, 3) - 1) + (k > 0 ? (CROWN_PITCH * CROWN_BACK * (1 - back)) / (1 - CROWN_BACK) : 0);
    const room = lone ? (leaf ? CROWN_SPAN : Math.min(CROWN_SPAN, 0.95)) : FILL * CROWN_PITCH * CROWN_BACK ** Math.max(0, v - 2);
    this.co = front + room * (1 - q);
    this.cs = back * q;
    this.cl = back * (0.66 + 0.34 * q);
  }

  /** Sets co, cl, cs to share k of the way between two knot poses. */
  private blend(v0: number, u0: number, lone0: boolean, n0: number, v1: number, u1: number, lone1: boolean, n1: number, leaf: boolean, k: number, depth = 0): void {
    this.cpose(v0, u0, leaf, lone0, n0, depth);
    const o = this.co;
    const l = this.cl;
    const s = this.cs;
    this.cpose(v1, u1, leaf, lone1, n1, depth);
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
    const a = this.pa + this.sway(this.pa, s);
    const x = this.ox + Math.cos(a) * len;
    const y = this.oy - Math.sin(a) * len;
    const fade = clamp((1 - s) * 1.15, 0, 1);
    const leaf = exp.length === 0 && this.bare < 0;
    pen.line(this.ox, this.oy, x, y, Math.max(0.7, NECK_W * S * s ** 0.85), NECK, fade, alpha, 0);
    if (leaf) return pen.head(x, y, a, HEAD_SIZE * S * s, fade, alpha, 0);
    const knot = Math.max(0.9, KNOT * S * s);
    if (this.hydria && s >= DETAIL) {
      const r = (BODY + 2) * S;
      pen.disc(this.ox + Math.cos(a) * r, this.oy - Math.sin(a) * r, knot * BEAD + S, WATER, 0, alpha);
    }
    if (s < DETAIL) {
      if (s >= ROOT_FOLD) this.foldedBud(x, y, a, s, exp, 0, fade, alpha);
      else pen.disc(x, y, knot, NECK, fade, alpha, 0);
      return;
    }
    this.fade = fade;
    this.alpha = alpha;
    if (to !== null) this.shift(x, y, a, s, exp, to, 0);
    else this.crown(x, y, a, s, exp, 0);
    if (morph > 0) pen.head(x, y, a, HEAD_SIZE * S * s * (0.3 + 0.7 * morph), fade, alpha * morph, 0);
    const kAlpha = alpha * (1 - morph);
    pen.disc(x, y, knot, NECK, fade, kAlpha, 0);
    if (hasStems(exp) && knot > 2.4) pen.disc(x, y, knot * 0.42, BG, 0, kAlpha);
  }

  /** Draws a compact folded crown silhouette for deep or far branches. */
  private foldedBud(x: number, y: number, a: number, s: number, exp: Ord, depth: number, fade: number, alpha: number): void {
    const pen = this.pen;
    const S = this.os;
    const tone = Math.min(4, depth + 1);
    const maxBuds = s >= 0.14 ? 3 : s >= 0.08 ? 2 : 1;
    const buds = Math.min(maxBuds, Math.max(1, exp.length));
    const twig = 22 * S * s;
    const hs = 10.5 * S * s;
    const span = buds > 1 ? 0.68 : 0;
    for (let j = 0; j < buds; j++) {
      const ta = a + (buds === 1 ? 0 : -span / 2 + (span * j) / (buds - 1));
      const tx = x + Math.cos(ta) * twig;
      const ty = y - Math.sin(ta) * twig;
      if (twig > 1.5) pen.line(x, y, tx, ty, Math.max(0.55, 2.1 * S * s), NECK, fade, alpha, tone);
      if (hs >= HEAD_MIN) pen.head(tx, ty, ta, hs, fade, alpha, tone);
    }
    const kr = Math.max(0.9, KNOT * 0.8 * S * s);
    pen.disc(x, y, kr, NECK, fade, alpha, depth);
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
        this.tuft(x, y, a, s, t.coef, lone, lone, false, 1, depth);
        continue;
      }
      const v = vb[base + j];
      const tailFade = v > 8 ? clamp((12 - v) / 4, 0, 1) : 1;
      if (tailFade <= 0.01) continue;
      const cap = depth === 0 ? (v > 5 ? 1 : v > 3 ? 3 : STEMS) : v > 3 ? 1 : 6;
      const shown = Math.min(t.coef, cap);
      for (let u = shown - 1; u >= 0; u--) {
        this.cpose(v, u, false, lone, t.coef, depth);
        const sub = s * this.cs;
        if (sub < CROWN_FOLD) continue;
        const copyFade = t.coef > SHOWN ? clamp((cap - 2 - u) / 4, 0, 1) : 1;
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, copyFade * tailFade, depth);
      }
    }
    if (extra) this.tuft(x, y, a, s, this.bare, n === 0, n === 0, this.f > 0, 1, depth);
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
      const v = vb[base + j];
      const tailFade = v > 8 ? clamp((12 - v) / 4, 0, 1) : 1;
      if (tailFade <= 0.01) continue;
      const cap = depth === 0 ? (v > 5 ? 1 : v > 3 ? 3 : STEMS) : v > 3 ? 1 : 6;
      const shown = Math.min(t.coef, cap);
      for (let u = shown - 1; u >= 0; u--) {
        this.blend(v, u, false, t.coef, va[base + j], u, loneA, t.coef, false, step, depth);
        if (s * this.cs < CROWN_FOLD) continue;
        const copyFade = t.coef > SHOWN ? clamp((cap - 2 - u) / 4, 0, 1) : 1;
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, copyFade * tailFade, depth);
      }
    }
    if (bare) return this.tuft(x, y, a, s, pb.coef, loneB, loneA, true, 1, depth);
    const la = m > 0 ? to[m - 1] : null;
    const fresh = la !== null && cmp(la.exp, pb.exp) < 0;
    const kept = base + (fresh ? m - 2 : m - 1);
    const c = pb.coef;
    const vB = vb[base + n - 1];
    for (let u = Math.min(c, STEMS) - 1; u >= 1; u--) {
      this.blend(vB, u, loneB, c, va[kept], u - 1, loneA, c - 1, false, step, depth);
      this.limb(x, y, a, s, pb.exp, null, this.co, this.cl, this.cs, c > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
    }
    const grow = ease((this.g - 0.28) / 0.64);
    if (fresh && la.exp.length > 0) {
      const r = la.coef;
      const vD = va[base + m - 1];
      const shown = Math.min(r, STEMS);
      for (let u = shown - 1; u >= 1; u--) {
        const gr = clamp(grow * (shown + 2) - u, 0, 1);
        if (gr <= 0) continue;
        this.cpose(vD, u, false, loneA, r, depth);
        this.limb(x, y, a, s, la.exp, null, this.co, this.cl * gr, this.cs * gr, r > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
      }
      this.blend(vB, 0, loneB, c, vD, 0, loneA, r, false, step, depth);
      return this.limb(x, y, a, s, pb.exp, la.exp, this.co, this.cl, this.cs, 1, depth);
    }
    if (fresh) this.tuft(x, y, a, s, la.coef, loneA, loneA, false, grow, depth);
    const keep = 1 - ease((this.g - 0.14) / 0.32);
    const gone = fresh ? ZERO : this.lost;
    if (keep <= 0.02 || gone === null) return;
    this.cpose(vB, 0, false, loneB, c, depth);
    const pen = this.pen;
    const S = this.os;
    const ang = a + this.co;
    const size = s * this.cs;
    const l = STEM * S * s * this.cl * keep;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const hold = this.alpha;
    const tone = Math.min(4, depth + 1);
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * size ** 0.85), NECK, this.fade, hold, tone);
    this.alpha = hold * keep;
    if (size * INNER >= CROWN_DETAIL) this.shift(kx, ky, ang, size * INNER, pb.exp, gone, depth + 1);
    pen.disc(kx, ky, Math.max(0.9, KNOT * S * size), NECK, this.fade, this.alpha, tone);
    this.alpha = hold;
  }

  /** Draws one neck with its crown or folded bud on a knot. */
  private limb(x: number, y: number, a: number, s: number, exp: Ord, to: Ord | null, off: number, len: number, size: number, show: number, depth: number): void {
    const pen = this.pen;
    const S = this.os;
    const alpha = this.alpha * show;
    const sub = s * size;
    if (alpha <= 0.01 || len <= 0 || sub < CROWN_FOLD) return;
    const ang = a + off;
    const l = STEM * S * s * len;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const tone = Math.min(4, depth + 1);
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * sub ** 0.85), NECK, this.fade, alpha, tone);
    if (sub * INNER >= CROWN_DETAIL) {
      const hold = this.alpha;
      this.alpha = alpha;
      if (to !== null) this.shift(kx, ky, ang, sub * INNER, exp, to, depth + 1);
      else this.crown(kx, ky, ang, sub * INNER, exp, depth + 1);
      this.alpha = hold;
      const kr = Math.max(0.9, KNOT * S * sub);
      pen.disc(kx, ky, kr, NECK, this.fade, alpha, tone);
      if (hasStems(exp) && kr > 2.4) pen.disc(kx, ky, kr * 0.42, BG, 0, alpha);
    } else {
      this.foldedBud(kx, ky, ang, sub * INNER, exp, tone, this.fade, alpha);
    }
  }

  /** Draws c bare heads on a knot; fall drops the front one smoothly. */
  private tuft(x: number, y: number, a: number, s: number, c: number, lone: boolean, loneTo: boolean, fall: boolean, grow: number, depth: number): void {
    const pen = this.pen;
    const S = this.os;
    const fade = this.fade;
    const tone = Math.min(4, depth + 1);
    const shown = Math.min(c, CROWN_HEADS);
    const f = fall ? this.f : 0;
    const step = ease(f * 1.55);
    for (let i = shown - 1; i >= 0; i--) {
      if (fall && i > 0) this.blend(0, i, lone, c, 0, i - 1, loneTo, c - 1, true, step, depth);
      else this.cpose(0, i, true, lone, c, depth);
      const gr = clamp(grow * (shown + 2) - i, 0, 1);
      if (gr <= 0) continue;
      const far = c > SHOWN ? clamp((CROWN_HEADS - 2 - i) / 4, 0, 1) : 1;
      const ang = a + this.co;
      const l = STALK * S * s * this.cl * gr;
      const hx = x + Math.cos(ang) * l;
      const hy = y - Math.sin(ang) * l;
      const hs = CROWN_HEAD * S * s * this.cs * gr;
      if (hs < HEAD_MIN) continue;
      if (fall && i === 0 && f > 0 && !this.quiet) {
        if (f >= 0.99) continue;
        const ef = ease(f);
        pen.head(hx + ef * FALL_X * S * s, hy + f * f * FALL_Y * S * s, ang - ef * FALL_SPIN, hs, fade, this.alpha * (1 - ef), tone);
        continue;
      }
      const lose = fall && this.quiet && i === 0 ? 1 - f : 1;
      if (lose <= 0.01) continue;
      const ex = x + (hx - x) * lose;
      const ey = y + (hy - y) * lose;
      pen.line(x, y, ex, ey, Math.max(0.6, STALK_W * S * (s * this.cs) ** 0.85), NECK, fade, this.alpha * far * lose, tone);
      pen.head(ex, ey, ang, hs * lose, fade, this.alpha * far, tone);
    }
  }

  private cutting(m: number, v: number, t: number): void {
    const pen = this.pen;
    const S = this.os;
    const hit = this.hit;
    this.frond(ZERO, m, v, 1, ease((t - hit) / 0.68), 1, SHOWN);
    this.place(v, 0, true);
    if (t < hit) return this.copy(ZERO, 1, null, 0);
    const f = clamp((t - hit) / 0.48, 0, 1);
    const ef = ease(f);
    const a = this.pa + this.sway(this.pa, this.ps);
    const len = this.pl * S;
    if (f < 0.99) {
      pen.head(this.ox + Math.cos(a) * len + ef * FALL_X * S, this.oy - Math.sin(a) * len + f * f * FALL_Y * S, a - ef * FALL_SPIN, HEAD_SIZE * S, 0, 1 - ef, 0);
    }
    const l = len * (1 - ef);
    if (l <= 2) return;
    const ex = this.ox + Math.cos(a) * l;
    const ey = this.oy - Math.sin(a) * l;
    pen.line(this.ox, this.oy, ex, ey, NECK_W * S, NECK, 0, 1, 0);
    pen.disc(ex, ey, (NECK_W * S) / 2, NECK, 0, 1, 0);
  }

  /** Draws the run that loses its front copy. */
  private leaving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    this.frond(exp, m, v, 1, ease((t - hit) / 0.72), 1, SHOWN);
    if (t >= hit && this.dst >= 0) return;
    this.place(this.vb[this.src], 0, false);
    if (t < hit) return this.copy(exp, 1, null, 0);
    this.f = clamp((t - hit) / 0.46, 0, 1);
    this.g = 0;
    this.pl *= 1 - ease(this.f);
    this.copy(exp, 1, this.gone, 0);
  }

  /** Draws the joined run, cut neck, and regrown copies. */
  private arriving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    const S = this.os;
    const had = Math.min(m, SHOWN);
    this.frond(exp, m, v, 0, 0, 1, SHOWN);
    if (t < hit) return;
    const leaf = exp.length === 0;
    const span = Math.max(0.1, 1 - hit);
    const go = ease((t - hit) / (0.64 * span));
    this.place(this.vb[this.src], 0, false);
    const fa = this.pa;
    const fl = this.pl;
    const fs = this.ps;
    this.place(v, had, leaf);
    const ta = fa + (this.pa - fa) * go;
    const tl = fl + (this.pl - fl) * go;
    const ts = fs + (this.ps - fs) * go;
    const made = num(this.ca[this.dst]);
    const cap = Math.min(made, SHOWN + 2);
    const extra = Math.max(1, cap - 1 - had);
    for (let i = cap - 1; i > had; i--) {
      const idx = i - had - 1;
      const delay = 0.1 * span + (extra > 1 ? 0.24 * span * (idx / (extra - 1)) : 0);
      const travel = 0.6 * span;
      const tt = ease((t - hit - delay) / travel);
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
    this.g = (t - hit) / span;
    this.f = this.kind === MOVE ? clamp(this.g / 0.34, 0, 1) : clamp((t - hit) / (0.44 * span), 0, 1);
    this.copy(this.exps[this.src], had >= SHOWN ? 1 - go : 1, exp, leaf ? go : 0);
    if (!this.torch || this.f >= 1) return;
    const f = this.f;
    this.pen.disc(this.tx, this.ty - ease(f) * 14 * S, (7 - 4 * f) * S, FOE, 0, 1 - ease(f));
  }

  /** Draws a run that drains from the front or grows at the tail. */
  private flowing(i: number, exp: Ord, v: number, t: number): void {
    const kind = this.kind;
    const mB = num(this.cb[i]);
    const mA = num(this.ca[i]);
    const late = kind === CLEAR ? 0.04 * clamp(this.vb[i] - 3, -1, 6) : 0;
    const drains = this.ca[i] < this.cb[i] || (kind === SWEEP && this.order[i] >= 0);
    if (kind === SWEEP && drains) t = (t * this.dur - this.order[i] * this.lag) / this.base;
    const run = kind === CLEAR ? ease((t - 0.05 - late) / 0.62) : ease((t - 0.06) / 0.84);
    const shrink = kind === CLEAR ? ease((t - 0.3 - late) / 0.45) : ease((t - 0.5) / 0.42);
    if (!drains) return this.frond(exp, Math.max(mB, mA), v, 0, 0, 1, limitOf(mB) + (limitOf(mA) - limitOf(mB)) * run);
    if (mB === Infinity) return this.frond(exp, mB, v, 0, smoothScroll(clamp(t, 0, 1), kind === CLEAR ? 5 : 6) % 1, 1, SHOWN + (Math.min(SHOWN, mA) - SHOWN) * shrink);
    const leaf = exp.length === 0;
    const p = Math.max(0, mB - mA) * run;
    for (let k = mB - 1; k >= Math.floor(p); k--) {
      const u = k - p;
      this.place(v, Math.max(0, u), leaf);
      if (u < 0) this.pl *= 1 + u * 0.55;
      this.copy(exp, u < 0 ? 1 + u : 1, null, 0);
    }
  }

  /** Drains the old Spire fan while opening the newly promoted Spire fan smoothly. */
  private swapping(t: number): void {
    const drain = ease(t / 0.54);
    if (drain < 0.99) {
      const holdRise = this.rise;
      this.rise = holdRise * (1 - drain * 0.35);
      for (let i = 0; i < this.swapOldN; i++) {
        const m = num(this.swapOldC[i]);
        if (m <= 0) continue;
        this.frond(this.swapOldExps[i], m, this.swapOldV[i], 0, m === Infinity ? smoothScroll(drain, 3) % 1 : m * drain, 1 - drain, SHOWN);
      }
      this.rise = holdRise;
    }
    const open = ease((t - 0.42) / 0.58);
    if (open > 0.01) {
      const holdRise = this.rise;
      this.rise = holdRise * open;
      for (let i = 0; i < this.n; i++) {
        const m = num(this.ca[i]);
        if (m <= 0) continue;
        this.frond(this.exps[i], m, this.va[i], 0, 0, open, SHOWN);
      }
      this.rise = holdRise;
    }
  }

  /** Draws a cut chain ending cleanly on the final crown. */
  private rushing(t: number): void {
    const { n, exps, cb, vb, va, chain } = this;
    const share = this.chainShare(t);
    const from = this.rushFrom;
    const level = from + (this.rushTo - from) * share;
    const front = vb[this.src];
    const grown = this.rushVast ? ease(t / 0.24) : 1;
    for (let i = 0; i < n; i++) {
      if (chain[i] || cb[i] <= 0) continue;
      const v = vb[i] + (va[i] - vb[i]) * share;
      this.frond(exps[i], num(cb[i]), v, 0, 0, 1, SHOWN);
    }
    this.quiet = true;
    const restCount = this.rushRestFrom > 0 ? this.rushRestFrom : this.rushRest;
    const restFade = this.rushRestFrom > 0 ? 1 : ease(t / 0.28);
    for (let k = this.rushLimit; k >= 0; k--) {
      const e = level + k;
      const show = clamp(from + 2 - e, 0, 1);
      if (show <= 0) continue;
      const heads = Math.ceil(e - 1e-6);
      const blur = e > RUSH_BLUR;
      this.bare = blur ? 64 : heads;
      this.f = blur || heads - e < 1e-3 ? 0 : heads - e;
      const count = k === 0 ? (share > 0.5 ? this.rushFrontTo : this.rushFront) : restCount;
      if (count <= 0) continue;
      const a = k > 0 ? show * grown * restFade : show;
      const lim = k === 0 ? limitOf(this.rushFront) + (limitOf(this.rushFrontTo) - limitOf(this.rushFront)) * share : this.rushVast ? 0.5 + (SHOWN - 0.5) * grown : limitOf(count);
      this.frond(this.stem, count, front + k, 0, 0, a, lim);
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
