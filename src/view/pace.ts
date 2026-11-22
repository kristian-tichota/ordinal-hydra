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

/** Returns the largest power of base that is at most ord. */
function leadPower(ord: number, base: number): number {
  if (ord < 1) return 0;
  const p = Math.pow(base, Math.floor(Math.log(ord) / Math.log(base) + 1e-9));
  return p > ord ? p / base : p;
}

/** Chooses the shown ordinal: holds it through brief drops and hides terms that change over five times a second. */
export class Pace {
  ord = 0;
  over = 0;
  base = 10;
  psi = false;
  /** log10 of the magnitude below which a ψ remainder is hidden. */
  floor = -Infinity;
  /** Exponent of the root run that shows as one counted head: 0 for loose heads, -1 for none. */
  lump = -1;
  tier = 0;

  private eOrd = 0;
  private eOver = 0;
  private eBase = 10;
  private ePsi = false;
  private eHeight = 0;
  private bOrd = 0;
  private bOver = 0;
  private bBase = 10;
  private bPsi = false;
  private bHeight = 0;
  private waiting = false;
  private left = 0;
  private rawOrd = 0;
  private sinceReset = Infinity;
  private period = Infinity;
  private rebased = false;
  private folding = false;
  private counting = false;
  private readonly grown = new Float64Array(BUCKETS).fill(-Infinity);
  private readonly loose = new Float64Array(BUCKETS);
  private bucket = 0;
  private bucketAge = 0;
  private sinceTier = 0;
  private sinceShown = Infinity;

  /** Advances by dt seconds with the live ordinal; returns true when the shown ordinal changed. */
  step(ord: number, over: number, base: number, psi: boolean, dt: number, manual: Manual): boolean {
    const height = Math.log(ord + 1) / Math.log(base);
    this.sinceReset += dt;
    if (ord < this.rawOrd * 0.5) {
      this.period = this.sinceReset;
      this.sinceReset = 0;
    }
    this.rawOrd = ord;
    this.rotate(dt);
    if (manual === RESET) {
      this.period = Infinity;
      this.waiting = false;
      this.adopt(ord, over, base, psi, height, false);
    } else if (height >= this.eHeight) {
      this.waiting = false;
      this.adopt(ord, over, base, psi, height, manual === STEADY);
    } else {
      this.wait(ord, over, base, psi, height, dt);
    }
    this.retier(dt);
    return this.show(dt, manual !== STEADY);
  }

  /** Holds the shown ordinal above a lower live one, then drops to the highest value seen since. */
  private wait(ord: number, over: number, base: number, psi: boolean, height: number, dt: number): void {
    if (!this.waiting || height >= this.bHeight) {
      this.bOrd = ord;
      this.bOver = over;
      this.bBase = base;
      this.bPsi = psi;
      this.bHeight = height;
    }
    if (!this.waiting) {
      this.waiting = true;
      const cycling = this.period <= CYCLE && this.sinceReset <= CYCLE * STRETCH;
      this.left = cycling ? Math.max(HOLD, STRETCH * this.period) : HOLD;
    }
    this.left -= dt;
    if (this.left > 0) return;
    this.waiting = false;
    this.adopt(this.bOrd, this.bOver, this.bBase, this.bPsi, this.bHeight, this.bOrd >= this.eOrd * 0.5);
  }

  private adopt(ord: number, over: number, base: number, psi: boolean, height: number, measure: boolean): void {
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
    this.eHeight = height;
  }

  private rotate(dt: number): void {
    this.bucketAge += dt;
    if (this.bucketAge < BUCKET_SECONDS) return;
    this.bucketAge = 0;
    this.bucket = (this.bucket + 1) % BUCKETS;
    this.grown[this.bucket] = -Infinity;
    this.loose[this.bucket] = 0;
  }

  /** Raises the tier at once and lowers it halfway per dwell, from the growth of the last second. */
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

  /** Shows the held ordinal without its fast terms, at most once per gap unless quick; a slow tier counts up in one head of the tier below. */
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
