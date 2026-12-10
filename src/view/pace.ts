import { BHO, realLog } from "../math/psi";

const UP = Math.log10(5);
const DOWN = Math.log10(3.2);
const DWELL = 0.3;
const GAP = 0.18;
const HOLD = 0.25;
const CYCLE = 1.5;
const STRETCH = 1.3;
const BUCKETS = 8;
const BUCKET_SECONDS = 0.125;
const FOLD_ON = 5;
const FOLD_OFF = 2.5;
const COUNT_ON = Math.log10(1.8);
const COUNT_OFF = Math.log10(2.4);
const PSI_RANK = 1e6;
const LEVEL = 1000;
const NEAR = 0.5;
const FLUSH = 0.3;

export const STEADY = 0;
export const TOUCHED = 1;
export const RESET = 2;
export type Manual = typeof STEADY | typeof TOUCHED | typeof RESET;

function addLog(a: number, b: number): number {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  const m = Math.max(a, b);
  return m + Math.log10(1 + Math.pow(10, Math.min(a, b) - m));
}

/** Returns log10 of the real distance between two stored ordinals. */
function distanceLog(a: number, b: number, psi: boolean): number {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (!(hi > lo)) return -Infinity;
  if (!psi || hi <= BHO) return Math.log10(hi - lo);
  const top = realLog(hi);
  return top + Math.log10(1 - Math.pow(10, (lo > 0 ? realLog(lo) : -Infinity) - top));
}

/** Orders shown ordinals across bases and the ψ scale: ψ first, then by nested logarithms. */
export function rank(ord: number, base: number, psi: boolean): number {
  if (psi) return PSI_RANK + realLog(Math.max(ord, 1));
  let v = ord;
  let k = 0;
  for (; v >= base; k++) v = Math.log(v) / Math.log(base);
  return k * LEVEL + v;
}

/** Returns the largest power of base that is at most ord. */
function leadPower(ord: number, base: number): number {
  if (ord < 1) return 0;
  const p = Math.pow(base, Math.floor(Math.log(ord) / Math.log(base) + 1e-9));
  return p > ord ? p / base : p;
}

/** Chooses the shown ordinal: holds brief drops and hides terms that change too fast. */
export class Pace {
  ord = 0;
  over = 0;
  base = 10;
  psi = false;
  /** log10 of the magnitude below which a ψ remainder is hidden. */
  floor = -Infinity;
  /** Exponent of the root run shown as one counted head, or -1 for none. */
  lump = -1;
  tier = 0;
  /** Whether the last change came from a player command, which shows without waiting for a beat. */
  urgent = false;
  /** Returns of the live ordinal to its peak after a reset: completed reset cycles. */
  cycles = 0;

  private eOrd = 0;
  private eOver = 0;
  private eBase = 10;
  private ePsi = false;
  private eRank = 0;
  private bOrd = 0;
  private bOver = 0;
  private bBase = 10;
  private bPsi = false;
  private bRank = 0;
  private waiting = false;
  private left = 0;
  private top = -Infinity;
  private away = false;
  private sincePeak = 0;
  private period = Infinity;
  private last = 0;
  private cycling = false;
  private lapsed = false;
  private rebased = false;
  private folding = false;
  private counting = false;
  private readonly grown = new Float64Array(BUCKETS).fill(-Infinity);
  private readonly loose = new Float64Array(BUCKETS);
  private bucket = 0;
  private bucketAge = 0;
  private sinceTier = 0;
  private sinceShown = Infinity;
  private flushLeft = 0;
  private fOrd = 0;
  private fOver = 0;
  private fBase = 10;
  private fPsi = false;
  private fRank = -Infinity;

  /** Drops the hold and shows the highest ordinal of the next 0.3 s, for a player change of the stage. */
  flush(): void {
    this.flushLeft = FLUSH;
    this.fRank = -Infinity;
    this.waiting = false;
  }

  /** Advances by dt seconds with the live ordinal; returns true when the shown ordinal changed. */
  step(ord: number, over: number, base: number, psi: boolean, dt: number, manual: Manual): boolean {
    const r = rank(ord, base, psi);
    const continued = this.last >= this.eRank;
    this.last = r;
    this.visit(r, dt);
    this.rotate(dt);
    this.urgent = manual !== STEADY;
    if (this.flushLeft > 0 && manual !== RESET) return this.collect(ord, over, base, psi, r, dt);
    if (manual === RESET) {
      this.flushLeft = 0;
      this.period = Infinity;
      this.top = r;
      this.waiting = false;
      this.adopt(ord, over, base, psi, r, false);
    } else if (r >= this.eRank) {
      this.waiting = false;
      this.adopt(ord, over, base, psi, r, manual === STEADY && continued);
    } else {
      this.wait(ord, over, base, psi, r, dt);
    }
    this.retier(dt);
    return this.show(dt, manual !== STEADY);
  }

  /** Gathers the highest ordinal of a flush, then shows it at once. */
  private collect(ord: number, over: number, base: number, psi: boolean, r: number, dt: number): boolean {
    if (r >= this.fRank) {
      this.fOrd = ord;
      this.fOver = over;
      this.fBase = base;
      this.fPsi = psi;
      this.fRank = r;
    }
    this.flushLeft -= dt;
    this.retier(dt);
    if (this.flushLeft > 0) return false;
    this.flushLeft = 0;
    this.top = this.fRank;
    this.adopt(this.fOrd, this.fOver, this.fBase, this.fPsi, this.fRank, false);
    this.urgent = true;
    return this.show(dt, true);
  }

  /** Times the returns of the live rank to its last peak, or to the ψ scale, which measure a reset cycle. */
  private visit(r: number, dt: number): void {
    this.sincePeak += dt;
    this.lapsed = false;
    if (r >= this.top - NEAR || (r >= PSI_RANK && this.top >= PSI_RANK)) {
      if (this.away) {
        this.period = this.sincePeak;
        this.sincePeak = 0;
        this.cycles++;
      }
      this.top = r;
      this.away = false;
    } else if (this.sincePeak > CYCLE * STRETCH) {
      this.top = r;
      this.sincePeak = 0;
      this.away = false;
      this.lapsed = true;
    } else {
      this.away = true;
    }
  }

  /** Holds the shown ordinal above a lower live one, then drops to the highest since; a reset cycle holds until it lapses. */
  private wait(ord: number, over: number, base: number, psi: boolean, r: number, dt: number): void {
    if (!this.waiting || r >= this.bRank) {
      this.bOrd = ord;
      this.bOver = over;
      this.bBase = base;
      this.bPsi = psi;
      this.bRank = r;
    }
    if (!this.waiting) {
      this.waiting = true;
      this.cycling = this.period <= CYCLE && this.sincePeak <= CYCLE * STRETCH;
      this.left = this.cycling ? Infinity : HOLD;
    }
    if (this.lapsed && this.cycling) this.left = 0;
    this.left -= dt;
    if (this.left > 0) return;
    this.waiting = false;
    this.adopt(this.bOrd, this.bOver, this.bBase, this.bPsi, this.bRank, !this.cycling && this.bOrd >= this.eOrd * 0.5);
  }

  private adopt(ord: number, over: number, base: number, psi: boolean, r: number, measure: boolean): void {
    if (psi !== this.ePsi) {
      this.grown.fill(-Infinity);
      this.loose.fill(0);
      this.tier = 0;
    } else if (base !== this.eBase) {
      this.rebased = true;
    } else if (measure) {
      const moved = distanceLog(this.eOrd, ord, psi);
      if (moved <= (psi ? realLog(this.eOrd) : Math.log10(this.eOrd))) this.grown[this.bucket] = addLog(this.grown[this.bucket], moved);
      if (over > this.eOver) this.loose[this.bucket] += over - this.eOver;
    }
    this.eOrd = ord;
    this.eOver = over;
    this.eBase = base;
    this.ePsi = psi;
    this.eRank = r;
  }

  private rotate(dt: number): void {
    this.bucketAge += dt;
    if (this.bucketAge < BUCKET_SECONDS) return;
    this.bucketAge = 0;
    this.bucket = (this.bucket + 1) % BUCKETS;
    this.grown[this.bucket] = -Infinity;
    this.loose[this.bucket] = 0;
  }

  /** Sets the tier from recent growth: up at once, down halfway per dwell. */
  private retier(dt: number): void {
    const span = (BUCKETS - 1) * BUCKET_SECONDS + this.bucketAge;
    let sum = -Infinity;
    let loose = 0;
    for (let i = 0; i < BUCKETS; i++) {
      sum = addLog(sum, this.grown[i]);
      loose += this.loose[i];
    }
    const rate = sum - Math.log10(span);
    const step = Math.log10(this.eBase);
    const need = Math.max(0, Math.ceil((rate - UP) / step));
    this.sinceTier += dt;
    if (need > this.tier || this.rebased) {
      this.tier = need;
      this.sinceTier = 0;
      this.rebased = false;
    } else if (this.tier > 0 && this.sinceTier >= DWELL && rate - (this.tier - 1) * step < DOWN) {
      this.tier -= Math.max(1, Math.floor((this.tier - need) / 2));
      this.sinceTier = 0;
    }
    this.folding = !this.ePsi && this.tier === 0 && loose / span > (this.folding ? FOLD_OFF : FOLD_ON);
    this.counting = !this.ePsi && this.tier > 0 && rate - this.tier * step < (this.counting ? COUNT_OFF : COUNT_ON);
  }

  /** Shows the held ordinal without its fast terms, at most once per gap unless quick. */
  private show(dt: number, quick: boolean): boolean {
    let ord = this.eOrd;
    let over = this.eOver;
    let floor = -Infinity;
    let lump = this.folding ? 0 : -1;
    if (this.tier > 0 && this.ePsi) {
      floor = this.tier * Math.log10(this.eBase);
    } else if (this.tier > 0) {
      const fine = this.counting ? this.tier - 1 : this.tier;
      const q = Math.pow(this.eBase, fine);
      ord = q <= ord ? Math.floor(ord / q) * q : leadPower(ord, this.eBase);
      over = 0;
      lump = this.counting ? fine : -1;
      if (!this.psi && this.base === this.eBase && ord < this.ord && this.ord <= this.eOrd) {
        ord = this.ord;
        over = this.over;
      }
    }
    this.sinceShown += dt;
    if (ord === this.ord && over === this.over && this.eBase === this.base && this.ePsi === this.psi && floor === this.floor && lump === this.lump) return false;
    if (!quick && this.sinceShown < GAP) return false;
    this.ord = ord;
    this.over = over;
    this.base = this.eBase;
    this.psi = this.ePsi;
    this.floor = floor;
    this.lump = lump;
    this.sinceShown = 0;
    return true;
  }
}

const BEAT_RATE = 5;
const BEAT_MAX = 0.6;

/** Chooses which reset cycles play a beat: at most five a second, each as long as the last gap. */
export class Beats {
  private pending = 0;
  private since = Infinity;

  /** Whether cycles are waiting for a beat or one played recently. */
  get busy(): boolean {
    return this.pending > 0 || this.since < 2 * BEAT_MAX;
  }

  /** Takes one frame's completed cycles; returns the length in seconds of a beat to start now, or 0. */
  step(cycles: number, dt: number): number {
    this.since += dt;
    this.pending += cycles;
    if (this.pending === 0 || this.since < 1 / BEAT_RATE - 1e-6) return 0;
    const span = Math.min(BEAT_MAX, this.since);
    this.pending = 0;
    this.since = 0;
    return span;
  }
}
