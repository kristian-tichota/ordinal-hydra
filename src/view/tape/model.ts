import { type Landmark, NAMED } from "../../config";
import type { Oracle } from "../../game/state";
import { type X, ZERO, cmp } from "../../math/extended";
import { cells, ceiling, nextEntry, prevEntry } from "../../math/tape";

export { cells } from "../../math/tape";

/** What the label dial shows; tapeModel fills it from the Oracle state. */
export interface TapeModel {
  on: boolean;
  /** Tape length s in cells. */
  length: number;
  /** Entries in the shown window of the tape. */
  size: number;
  /** α's index in the window. */
  rank: number;
  alpha: X;
  ceiling: X;
  /** True once the tape closes and the top ring is Ω_Ω. */
  closed: boolean;
  entries: readonly X[];
}

/** Named landmarks in label priority order: fewest cells first. */
export const MARKS: readonly Landmark[] = [...NAMED].sort((a, b) => cells(a.term) - cells(b.term));

const WINDOW = 128;
const LEAD = 16;

export function blankTape(): TapeModel {
  return { on: false, length: 0, size: 0, rank: 0, alpha: ZERO, ceiling: ZERO, closed: false, entries: [] };
}

let shown: X[] = [];
let shownTape = -1;

/** Computes the window of entries around α: LEAD below it, the rest above. */
function frame(s: number, alpha: X): X[] {
  const below: X[] = [];
  for (let t = alpha; below.length < LEAD; ) {
    const p = prevEntry(s, t);
    if (!p) break;
    below.push(p);
    t = p;
  }
  const out = below.reverse();
  out.push(alpha);
  for (let t = alpha; out.length < WINDOW; ) {
    const n = nextEntry(s, t);
    if (!n) break;
    out.push(n);
    t = n;
  }
  return out;
}

/** Reads the label tape from the Oracle state: the one place the machine view touches it. */
export function tapeModel(o: Oracle, out: TapeModel): TapeModel {
  out.on = o.active && o.limit;
  if (!out.on) return out;
  let rank = o.tape === shownTape ? placeOn(shown, o.alpha) : -1;
  const nearEnd = shown.length > 0 && rank > shown.length - LEAD && cmp(shown[shown.length - 1], ceiling(o.tape)) < 0;
  if (!Number.isInteger(rank) || rank < 0 || nearEnd) {
    shown = frame(o.tape, o.alpha);
    shownTape = o.tape;
    rank = placeOn(shown, o.alpha);
  }
  out.length = o.tape;
  out.entries = shown;
  out.size = shown.length;
  out.rank = Math.max(0, rank);
  out.alpha = o.alpha;
  out.ceiling = ceiling(o.tape);
  out.closed = o.closed;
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
