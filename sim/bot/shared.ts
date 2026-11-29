import type { State } from "../../src/game/state";

export const EIGHT = 8;
export const NINE = 9;
export const CHEAP_BOOSTS = 24;
export const WIDE_SHIFTS = 5;
export const DEEP_SHIFTS = 7;
export const WIDE_FUNCTION = 61;
export const GROWTH = 1;
export const KEEP_ALEPH = 9;
export const BURST_MS = 2000;
export const MIN_GAIN = 100;
export const TIER_3 = 12;

/** Returns the highest level the Singularity can be set to. */
export function topLevel(s: State): number {
  return 1 + s.sing.dm + s.sing.nw + s.manifolds;
}

/** Returns the Challenge 8 ordinal cap at base b, one power of b wider when wide. */
export function eightCapOrd(b: number, wide: boolean): number {
  return b ** (3 * b + (wide ? b : 0));
}
