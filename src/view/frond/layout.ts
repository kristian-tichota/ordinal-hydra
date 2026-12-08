import { type Ord, type Term, ZERO, cmp, finiteValue, isSucc, pred } from "../../math/ordinal";
import { type Pen } from "../duel/pen";
import { clamp, smooth } from "../num";
import { A_MIN, BACK, BARE_LEN, BODY, CROWN_BACK, CROWN_EVEN, CROWN_HEAD, CROWN_PITCH, CROWN_QUEUE, CROWN_SPAN, DEG, DEPTHS, DUR, FILL, FLIP, HEAD_SIZE, HIT, IDLE, INNER, LIFT, NECK_LEN, PITCH, QUEUE, RUNS, RUSH_FRONDS, SHOWN, SOLE_LEN, SOLE_SEAT, SOLE_SIZE, STAGGER, STALK, STEM, SWAY, SWEEP, SWEEP_BASE, TIPS, TOWER_BEND, TRUNK, WAIT_A0, WAIT_LEN, WAIT_SCALE, WAIT_SPAN } from "./consts";
import { depthOf, drawnCount, height, sameStem, slotOf, sweepEase } from "./runs";

/** State, seating, poses, and live bounds of a frond hydra. */
export class FrondLayout {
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
  /** Screen position of the head under the blade. */
  cutX = 0;
  cutY = 0;
  /** Whether the largest run is cut first. */
  canopy = false;
  /** Whether water beads the base of each root neck. */
  hydria = false;
  /** Whether a band shields the bare root heads while a root neck stands. */
  aegis = false;
  /** Whether the opponent holds a blade at the hydra. */
  armed = false;
  /** Whether the hydra faces an opponent; false draws no blade on any beat. */
  foe = true;
  /** Share of the attack that holds at the cutting edge instead of swinging. */
  hold = 0;
  /** Whether the runs stand on one active Spire trunk above the body. */
  lift = false;
  /** Whether the live bounds hold any neck. */
  spread = false;
  /** Whether a lone root neck shows as a short stem with a large crown. */
  stemmed = false;
  /** Whether the trunk stands before and after the beat: 0 or 1. */
  trunkFrom = 0;
  trunkTo = 0;
  /** Live frond-unit bounds around the body. */
  boxMinX = -220;
  boxMaxX = 220;
  boxMinY = -280;
  boxMaxY = 30;

  protected pen!: Pen;
  protected ox = 0;
  protected oy = 0;
  protected os = 1;
  protected stand = 0;
  protected loose = 1;
  protected clock = 0;
  protected n = 0;
  protected src = -1;
  protected dst = -1;
  protected torch = false;
  protected readonly exps: Ord[] = [];
  protected readonly cb = new Float64Array(RUNS);
  protected readonly ca = new Float64Array(RUNS);
  protected readonly vb = new Float64Array(RUNS);
  protected readonly va = new Float64Array(RUNS);
  protected readonly chain = new Uint8Array(RUNS);
  protected readonly order = new Int8Array(RUNS);
  /** Places of the runs in a staggered sweep, packed forward as rows in front drain. */
  protected readonly packed = new Float64Array(RUNS);
  protected readonly tipRun = new Int16Array(TIPS);
  protected readonly tipX = new Float64Array(TIPS);
  protected readonly tipY = new Float64Array(TIPS);
  private readonly tipA = new Float64Array(TIPS);
  private readonly tipS = new Float64Array(TIPS);
  protected tipCount = 0;
  protected base = SWEEP_BASE;
  protected lag = STAGGER;
  protected readonly cvb = new Float64Array(RUNS * DEPTHS);
  protected readonly cva = new Float64Array(RUNS * DEPTHS);
  protected gone: Ord | null = null;
  protected lost: Ord | null = null;
  protected readonly ghosts: Ord[] = [];
  protected ghostCount = 0;
  protected ghostTop = 0;
  protected ghostVast = false;
  protected stem: Ord = ZERO;
  protected rushFrom = 0;
  protected rushTo = 0;
  protected rushFront = 0;
  protected rushFrontTo = 0;
  protected rushRest = 0;
  protected rushRestFrom = 0;
  protected rushLimit = RUSH_FRONDS;
  protected rushVast = false;
  protected bare = -1;
  protected quiet = false;
  protected f = 0;
  protected g = 0;
  protected fade = 0;
  protected alpha = 1;
  protected pa = 0;
  protected pl = 0;
  protected ps = 0;
  protected co = 0;
  protected cl = 0;
  protected cs = 0;
  protected tx = 0;
  protected ty = 0;
  protected ta = 0;
  protected ts = 1;
  protected ax = 0;
  protected ay = 0;
  protected aa = 0;
  protected as = 1;
  protected cover = 0;
  protected waitExp: Ord = ZERO;
  protected waitB = 0;
  protected waitA = 0;
  protected waitNew = false;
  protected dead = false;
  protected heart = 1;
  protected droop = 0;
  protected slack = 1;
  protected sole = 0;
  protected seedX = 0;
  protected seedY = 0;
  protected seedStep = 0;
  protected seeds = 0;

  /** Returns the run that is the one root neck of a stemmed hydra, or -1. */
  protected alone(counts: Float64Array): number {
    let at = -1;
    if (!this.stemmed) return -1;
    for (let k = 0; k < this.n; k++) {
      if (counts[k] <= 0) continue;
      if (at >= 0 || counts[k] !== 1 || this.exps[k].length === 0) return -1;
      at = k;
    }
    return at;
  }

  protected sway(pa: number, s: number): number {
    return SWAY * Math.sin(this.clock * 1.1 + pa * 9) * (0.4 + s);
  }

  /** Merges two run lists into one seated table and computes live bounds. */
  protected load(before: readonly Term[], after: readonly Term[]): void {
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
    const sole = this.alone(counts);
    if (sole >= 0) {
      out[sole] = SOLE_SEAT;
      return;
    }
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
  protected computeBounds(): void {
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
    let necks = this.lift;
    for (let k = 0; k < this.n; k++) {
      const m = counts[k] > 0 ? drawnCount(counts[k]) : drawnCount(this.cb[k]);
      if (m <= 0) continue;
      necks = true;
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
      if (this.waitA > 0 || this.waitB > 0) {
        const a = (WAIT_A0 + WAIT_SPAN) * DEG;
        const r = TRUNK * WAIT_LEN + 28 * WAIT_SCALE;
        include(Math.cos(a) * r, -Math.sin(a) * r, 12);
        include(Math.cos(WAIT_A0 * DEG) * r, -Math.sin(WAIT_A0 * DEG) * r, 12);
      }
    }
    this.boxMinX = minX;
    this.boxMaxX = maxX;
    this.boxMinY = minY;
    this.boxMaxY = maxY;
    this.spread = necks;
  }

  protected set(kind: number): void {
    this.kind = kind;
    this.dur = DUR[kind];
    this.hit = HIT[kind];
    this.flip = FLIP[kind];
  }

  /** Checks that to follows exp by one cut and notes the limb that regrows nothing. */
  protected trace(exp: Ord, to: Ord): boolean {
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
  protected updateAim(t: number): void {
    const kind = this.kind;
    if (kind === SWEEP && this.tipCount > 1) {
      this.pack(t, 0);
      for (let j = 0; j < this.tipCount; j++) {
        const k = this.tipRun[j];
        this.aimExp(this.exps[k], this.packed[k]);
        this.tipX[j] = this.tx;
        this.tipY[j] = this.ty;
        this.tipA[j] = this.ta;
        this.tipS[j] = this.ts;
      }
      const f = this.lag > 0 ? clamp((t * this.dur - 0.25 * this.base) / this.lag, 0, this.tipCount - 1) : 0;
      const i0 = Math.floor(f);
      const i1 = Math.min(this.tipCount - 1, i0 + 1);
      const frac = smooth(f - i0);
      this.tx = this.tipX[i0] + (this.tipX[i1] - this.tipX[i0]) * frac;
      this.ty = this.tipY[i0] + (this.tipY[i1] - this.tipY[i0]) * frac;
      this.ta = this.tipA[i0] + (this.tipA[i1] - this.tipA[i0]) * frac;
      this.ts = this.tipS[i0] + (this.tipS[i1] - this.tipS[i0]) * frac;
      this.cutX = this.tx;
      this.cutY = this.ty;
      return;
    }
    const target = this.src >= 0 ? this.src : this.n > 0 ? (this.canopy ? 0 : this.n - 1) : -1;
    if (target < 0) return;
    this.aimExp(this.exps[target], this.vb[target]);
    this.cutX = this.tx;
    this.cutY = this.ty;
  }

  /** Sets live swayed tip coordinates for the first cut head at place v. */
  private aimExp(exp: Ord, v: number): void {
    const S = this.os;
    const leafRoot = exp.length === 0;
    this.place(v, 0, leafRoot);
    let a = this.pa + this.sway(this.pa, this.ps);
    let s = this.ps;
    let x = this.ox + Math.cos(a) * this.pl * S;
    let y = this.oy - Math.sin(a) * this.pl * S;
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

  /** Packs the emptying rows of a staggered sweep forward into the gaps that rows in front leave; returns the share of the way the runs behind have moved. */
  protected pack(t: number, shift: number): number {
    const { n, vb, va, ca, order, packed } = this;
    for (let k = 0; k < n; k++) packed[k] = vb[k];
    if (this.kind !== SWEEP || this.lag <= 0 || this.canopy) return shift;
    for (let k = 0; k < n; k++) if (order[k] >= 0 && ca[k] > 0) return shift;
    let pull = 0;
    let last = -1;
    let gone = 0;
    for (let o = 0; ; o++) {
      let k = 0;
      while (k < n && order[k] !== o) k++;
      if (k === n) break;
      if (last >= 0) pull += (vb[k] - vb[last]) * gone;
      packed[k] = vb[k] - pull;
      gone = sweepEase(clamp(((t * this.dur - o * this.lag) / this.base - 0.02) / 0.94, 0, 1));
      last = k;
    }
    let f = -1;
    for (let k = 0; k < n; k++) if (order[k] < 0 && va[k] < vb[k] && vb[k] > vb[last] && (f < 0 || vb[k] < vb[f])) f = k;
    if (f < 0) return shift;
    const follow = packed[last] + vb[f] - vb[last];
    const v = follow + (va[f] - follow) * smooth((gone - 0.5) / 0.5);
    return clamp((vb[f] - v) / (vb[f] - va[f]), 0, 1);
  }

  /** Sets bounded upper-arc pose of copy u at place v. */
  protected place(v: number, u: number, leaf: boolean): void {
    const q = QUEUE ** u;
    if (this.canopy && v < 1) {
      const low = 1 - v;
      const sc = BACK ** low;
      const a0 = A_MIN + PITCH * sc;
      const ext = FILL * PITCH * (BACK ** (low - 1) - sc);
      this.pa = (a0 + ext * (1 - q)) * DEG;
      this.pl = (leaf ? BARE_LEN : NECK_LEN) * sc * (0.6 + 0.4 * q);
      this.ps = sc * q;
      return this.shorten(leaf);
    }
    const k = Math.max(0, v - 3);
    const sc = BACK ** k;
    let a0 = A_MIN + PITCH * Math.min(Math.max(v, 0), 3);
    if (k > 0) a0 += (PITCH * BACK * (1 - sc)) / (1 - BACK);
    const ext = FILL * PITCH * BACK ** Math.max(0, v - 2);
    this.pa = (a0 + ext * (1 - q)) * DEG;
    this.pl = (leaf ? BARE_LEN : NECK_LEN) * sc * (0.6 + 0.4 * q);
    this.ps = sc * q;
    this.shorten(leaf);
  }

  /** Shortens the neck in pa, pl, ps and enlarges its crown by the stem share. */
  private shorten(leaf: boolean): void {
    if (leaf || this.sole <= 0) return;
    this.pl += (SOLE_LEN - this.pl) * this.sole;
    this.ps += (SOLE_SIZE - this.ps) * this.sole;
  }

  /** Sets pose of copy u at place v on a knot. */
  protected cpose(v: number, u: number, leaf: boolean, lone: boolean, count: number, depth = 0): void {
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
  protected blend(v0: number, u0: number, lone0: boolean, n0: number, v1: number, u1: number, lone1: boolean, n1: number, leaf: boolean, k: number, depth = 0): void {
    this.cpose(v0, u0, leaf, lone0, n0, depth);
    const o = this.co;
    const l = this.cl;
    const s = this.cs;
    this.cpose(v1, u1, leaf, lone1, n1, depth);
    this.co = o + (this.co - o) * k;
    this.cl = l + (this.cl - l) * k;
    this.cs = s + (this.cs - s) * k;
  }
}
