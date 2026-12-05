import { tapeRank } from "../../game/oracle";
import type { Oracle } from "../../game/state";
import { type X, ONE, ZERO, big, cmp, nat, omega, psi } from "../../math/extended";
import { ceiling, tape } from "../../math/tape";

export { cells } from "../../math/tape";

/** What the label dial shows; tapeModel fills it from the Oracle state. */
export interface TapeModel {
  on: boolean;
  /** Tape length s in cells. */
  length: number;
  /** Entries on the tape, |L(s)|. */
  size: number;
  /** α's index on the tape. */
  rank: number;
  alpha: X;
  ceiling: X;
  /** True once the tape closes and the top ring is Ω_Ω. */
  closed: boolean;
  entries: readonly X[];
}

/** A named ordinal marked on the label dial. */
export interface Landmark {
  readonly name: string;
  readonly term: X;
}

const collapse = (a: X): X => [psi(ZERO, a)];
const high = (a: X): X => [psi(ONE, a)];
const OMEGA = big(ONE);

/** Named ordinals on the dial, in label priority order. */
export const LANDMARKS: readonly Landmark[] = [
  { name: "ε₀", term: collapse(OMEGA) },
  { name: "BHO", term: collapse(big(nat(2))) },
  { name: "ψ(Ω<sub>ω</sub>)", term: collapse(big(omega)) },
  { name: "Γ₀", term: collapse(high(high(OMEGA))) },
  { name: "ψ(Ω<sub>ψ(Ω)</sub>)", term: collapse(big(collapse(OMEGA))) },
  { name: "LVO", term: collapse(high(high(high(OMEGA)))) },
  { name: "SVO", term: collapse(high(high(high(ONE)))) },
];

export function blankTape(): TapeModel {
  return { on: false, length: 0, size: 0, rank: 0, alpha: ZERO, ceiling: ZERO, closed: false, entries: [] };
}

let rankAlpha: X | null = null;
let rankTape = 0;
let rankAt = 0;

/** Reads the label tape from the Oracle state: the one place the machine view touches it. */
export function tapeModel(o: Oracle, out: TapeModel): TapeModel {
  out.on = o.active && o.limit;
  if (!out.on) return out;
  if (o.alpha !== rankAlpha || o.tape !== rankTape) {
    rankAlpha = o.alpha;
    rankTape = o.tape;
    rankAt = tapeRank(o);
  }
  out.length = o.tape;
  out.entries = tape(o.tape);
  out.size = out.entries.length;
  out.rank = rankAt;
  out.alpha = o.alpha;
  out.ceiling = ceiling(o.tape);
  out.closed = false;
  return out;
}

/** Returns a term's place on a tape: its index when listed, else halfway past the entry below; −1 past the ceiling or below the first entry. */
export function placeOn(entries: readonly X[], t: X): number {
  let lo = 0;
  let hi = entries.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(entries[mid], t) <= 0) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (best < 0) return -1;
  if (cmp(entries[best], t) === 0) return best;
  return best === entries.length - 1 ? -1 : best + 0.5;
}
