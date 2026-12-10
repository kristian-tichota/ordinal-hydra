import { BHO, realLog } from "../math/psi";

const UP = Math.log10(5);
const DOWN = Math.log10(3.2);
const DWELL = 0.3;
const GAP = 0.18;
const HOLD = 0.25;
const CYCLE = 1.5;
const STRETCH = 1.3;
/** Seconds the window keeps while the run loops: a whole cycle of up to CYCLE seconds fits. A loop shows a lower peak only once it is lower by NEAR. */
const LOOP_HOLD = CYCLE * STRETCH;
/** Frames the window keeps at most. */
const SPAN = 1024;
const BUCKETS = 8;
const BUCKET_SECONDS = 0.125;
const FOLD_ON = 5;
const FOLD_OFF = 2.5;
const COUNT_ON = Math.log10(1.8);
const COUNT_OFF = Math.log10(2.4);
const PSI_RANK = 1e6;
const LEVEL = 1000;
const NEAR = 0.5;

export const STEADY = 0;
export const TOUCHED = 1;
export const RESET = 2;
/** The frame's ordinals still belong to the stretch a restage skips: the restaged peak stays as if just seen. */
export const HELD = 3;
export type Manual = typeof STEADY | typeof TOUCHED | typeof RESET | typeof HELD;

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


/**
 * Chooses the shown ordinal: the highest of a sliding window over the per-frame peaks, which hides brief drops
 * and holds the peak of a fast reset loop, and hides terms that change too fast. While the run loops, only a rise
 * past its highest shown peak is growth.
 */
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

  /** Window of peaks, newest last, ranks falling from the front: time, rank, and the ordinal. */
  private readonly wTime = new Float64Array(SPAN);
  private readonly wRank = new Float64Array(SPAN);
  private readonly wOrd = new Float64Array(SPAN);
  private readonly wOver = new Float64Array(SPAN);
  private readonly wBase = new Float64Array(SPAN);
  private readonly wPsi = new Uint8Array(SPAN);
  private front = 0;
  private size = 0;
  private now = 0;
  private eOrd = 0;
  private eOver = 0;
  private eBase = 10;
  private ePsi = false;
  private eRank = 0;
  private top = -Infinity;
  /** Highest rank shown while the run loops, and its ordinal: a loop grows only past it. */
  private crest = -Infinity;
  private crestOrd = 0;
  private away = false;
  private sincePeak = 0;
  private period = Infinity;
  private last = 0;
  private rebased = false;
  private folding = false;
  private counting = false;
  private readonly grown = new Float64Array(BUCKETS).fill(-Infinity);
  private readonly loose = new Float64Array(BUCKETS);
  private bucket = 0;
  private bucketAge = 0;
  private sinceTier = 0;
  private sinceShown = Infinity;
  private staged = false;
  private sOrd = NaN;
  private sOver = 0;
  private sBase = 10;
  private sPsi = false;
  private sPeriod = Infinity;

  /**
   * Starts over after a player change of what the run reaches: the next step shows the given peak at once and treats
   * the run as a loop of the given period in seconds, or shows the live ordinal at once when no peak is given.
   */
  restage(ord = NaN, over = 0, base = 10, psi = false, period = Infinity): void {
    this.staged = true;
    this.sOrd = ord;
    this.sOver = over;
    this.sBase = base;
    this.sPsi = psi;
    this.sPeriod = period;
  }

  /** Advances by dt seconds with the frame's highest ordinal, whose overflow the ψ scale ignores; returns true when the shown ordinal changed. */
  step(ord: number, over: number, base: number, psi: boolean, dt: number, manual: Manual): boolean {
    if (psi) over = 0;
    this.now += dt;
    this.rotate(dt);
    if (this.staged) return this.start(ord, over, base, psi, dt);
    if (manual === HELD) {
      this.wTime[this.newest()] = this.now;
      this.sincePeak = 0;
      this.last = -Infinity;
      this.retier(dt);
      return this.show(dt, false);
    }
    const r = rank(ord, base, psi);
    const continued = this.last >= this.eRank;
    this.last = r;
    this.visit(r, dt);
    if (manual === RESET) {
      this.size = 0;
      this.period = Infinity;
      this.top = r;
    }
    this.push(r, ord, over, base, psi);
    const cycling = this.period <= CYCLE && this.sincePeak <= LOOP_HOLD;
    this.evict(cycling ? LOOP_HOLD : HOLD);
    const f = this.front;
    const fr = this.wRank[f];
    if (fr >= this.eRank && f === this.newest()) {
      const grows = manual === STEADY && continued && (!cycling || r > this.crest);
      this.adopt(ord, over, base, psi, r, grows, cycling ? this.crestOrd : this.eOrd);
    } else if (fr < (cycling && manual !== RESET ? this.eRank - NEAR : this.eRank)) {
      const o = this.wOrd[f];
      this.wTime[f] = this.now;
      this.adopt(o, this.wOver[f], this.wBase[f], this.wPsi[f] === 1, fr, manual !== RESET && !cycling && o >= this.eOrd * 0.5);
    }
    if (!cycling || this.eRank > this.crest) {
      this.crest = this.eRank;
      this.crestOrd = this.eOrd;
    }
    this.retier(dt);
    return this.show(dt, manual !== STEADY);
  }

  /** Empties the window for a restage, and the growth record when the run loops, and shows its peak, or the live ordinal, at once. */
  private start(ord: number, over: number, base: number, psi: boolean, dt: number): boolean {
    this.staged = false;
    const seeded = !Number.isNaN(this.sOrd);
    if (seeded) {
      ord = this.sOrd;
      over = this.sPsi ? 0 : this.sOver;
      base = this.sBase;
      psi = this.sPsi;
    }
    const r = rank(ord, base, psi);
    this.size = 0;
    this.push(r, ord, over, base, psi);
    this.top = r;
    this.last = -Infinity;
    this.away = false;
    this.sincePeak = 0;
    this.period = seeded ? this.sPeriod : Infinity;
    if (this.period <= CYCLE) {
      this.grown.fill(-Infinity);
      this.loose.fill(0);
      this.tier = 0;
    }
    this.adopt(ord, over, base, psi, r, false);
    this.crest = r;
    this.crestOrd = ord;
    this.retier(dt);
    return this.show(dt, true);
  }

  private newest(): number {
    return (this.front + this.size - 1) % SPAN;
  }

  /** Adds a peak behind every higher one, dropping the lower ones it outlasts. */
  private push(r: number, ord: number, over: number, base: number, psi: boolean): void {
    while (this.size > 0 && this.wRank[this.newest()] <= r) this.size--;
    if (this.size === SPAN) {
      this.front = (this.front + 1) % SPAN;
      this.size--;
    }
    this.size++;
    const i = this.newest();
    this.wTime[i] = this.now;
    this.wRank[i] = r;
    this.wOrd[i] = ord;
    this.wOver[i] = over;
    this.wBase[i] = base;
    this.wPsi[i] = psi ? 1 : 0;
  }

  /** Drops peaks older than the window; the newest always stays. */
  private evict(span: number): void {
    while (this.size > 1 && this.now - this.wTime[this.front] > span + 1e-9) {
      this.front = (this.front + 1) % SPAN;
      this.size--;
    }
  }

  /** Times the returns of the live rank to its last peak, or to the ψ scale, which measure a reset cycle. */
  private visit(r: number, dt: number): void {
    this.sincePeak += dt;
    if (r >= this.top - NEAR || (r >= PSI_RANK && this.top >= PSI_RANK)) {
      if (this.away) {
        this.period = this.sincePeak;
        this.sincePeak = 0;
      }
      this.top = r;
      this.away = false;
    } else if (this.sincePeak > LOOP_HOLD) {
      this.top = r;
      this.sincePeak = 0;
      this.away = false;
    } else {
      this.away = true;
    }
  }

  /** Shows an ordinal; a measured change counts as growth from the ordinal from. */
  private adopt(ord: number, over: number, base: number, psi: boolean, r: number, measure: boolean, from = this.eOrd): void {
    if (psi !== this.ePsi) {
      this.grown.fill(-Infinity);
      this.loose.fill(0);
      this.tier = 0;
    } else if (base !== this.eBase) {
      this.rebased = true;
    } else if (measure) {
      const moved = distanceLog(from, ord, psi);
      if (moved <= (psi ? realLog(from) : Math.log10(from))) this.grown[this.bucket] = addLog(this.grown[this.bucket], moved);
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

  /** Sets the tier from recent growth: up at once, down halfway per dwell, on the ψ scale down to the need at once. */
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
      this.tier = this.ePsi ? need : this.tier - Math.max(1, Math.floor((this.tier - need) / 2));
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
