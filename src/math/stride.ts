import { type Ord, cmp, isSucc, isZero, pred } from "./ordinal";

const FEW = 3;
const DRAWN = 18;
const LOOSE = 4;

interface Frame {
  readonly exp: Ord;
  readonly brief: boolean;
  shown: number;
}

interface Seen {
  readonly exp: Ord;
  readonly size: number;
}

function sizeOf(count: number): number {
  return count <= FEW ? 0 : count <= DRAWN ? 1 : 2;
}

/** Returns the number of bare heads on the knot of a neck with exponent exp. */
export function crown(exp: Ord): number {
  const t = exp[exp.length - 1];
  return t && isZero(t.exp) ? t.coef : 0;
}

/** Chooses each duel beat: one cut, or the whole run under the blade. */
export class Stride {
  /** Consecutive single cuts that each stepped one head down from the last. */
  chain = 0;
  private readonly frames: Frame[] = [];
  private readonly seen: Seen[] = [];
  private last: Ord | null = null;

  reset(): void {
    this.frames.length = 0;
    this.seen.length = 0;
    this.last = null;
    this.chain = 0;
  }

  /** Takes over the state of another stride. */
  copy(from: Stride): void {
    this.frames.length = 0;
    for (const f of from.frames) this.frames.push({ exp: f.exp, brief: f.brief, shown: f.shown });
    this.seen.length = 0;
    for (const s of from.seen) this.seen.push(s);
    this.last = from.last;
    this.chain = from.chain;
  }

  /** Returns true when the run under the blade drops whole instead of losing one copy. */
  whole(exp: Ord, count: number, largestFirst: boolean, hurried: boolean): boolean {
    const frames = this.frames;
    while (frames.length > 0 && cmp(frames[frames.length - 1].exp, exp) * (largestFirst ? -1 : 1) < 0) frames.pop();
    let top = frames[frames.length - 1];
    if (!top || cmp(top.exp, exp) !== 0) {
      const size = sizeOf(count);
      const known = this.seen.some((s) => s.size === size && cmp(s.exp, exp) === 0);
      const brief = known || (!largestFirst && top !== undefined && (top.brief || top.shown >= 2));
      if (!known) this.seen.push({ exp, size });
      top = { exp, brief, shown: 0 };
      frames.push(top);
    }
    const whole = hurried || (isZero(exp) ? count > LOOSE || (top.brief && count > 1) : top.brief || top.shown >= 2);
    if (whole || isZero(exp)) {
      this.chain = 0;
      this.last = null;
      return whole;
    }
    top.shown++;
    this.chain = this.last && isSucc(this.last) && cmp(pred(this.last), exp) === 0 ? this.chain + 1 : 1;
    this.last = exp;
    return false;
  }
}
