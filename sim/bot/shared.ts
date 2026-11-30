import Decimal from "break_eternity.js";
import { SINGULARITY, VERSE } from "../../src/config";
import { clockSpeed } from "../../src/game/rules";
import type { State } from "../../src/game/state";

export const CHEAP_BOOSTS = 24;
export const WIDE_SHIFTS = 5;
export const DEEP_SHIFTS = 7;
export const WIDE_FUNCTION = 61;
export const GROWTH = 1;
export const KEEP_ALEPH = 9;
export const BURST_MS = 2000;
export const MIN_GAIN = 100;
export const TIER_3 = 12;

/** Game clock the late-game durations were tuned at. */
const TUNED_CLOCK = 5;

/** Returns played ms covering the game time that ms covers at the tuned clock, for clocks down to ×1. */
export function span(s: State, ms: number): number {
  return (ms * TUNED_CLOCK) / Math.max(1, clockSpeed(s));
}

/** Singularity level of the last level achievement, where only Dark Manifold and ℵω levels still grow. */
const ENDGAME_LEVEL = 616;

/** Whether the bot is in the endgame before the Incrementyverse. */
export function endgame(s: State): boolean {
  return topLevel(s) >= ENDGAME_LEVEL;
}

/** Returns the ℵω levels the held ℵω buys at the Function 21 price. */
export function nwAffordable(s: State): number {
  let left = s.collapse.omega;
  let cost = Decimal.pow(SINGULARITY.omegaBaseReduced, s.sing.nw).mul(SINGULARITY.omegaCost);
  let n = 0;
  for (; left.gte(cost); n++) {
    left = left.sub(cost);
    cost = cost.mul(SINGULARITY.omegaBaseReduced);
  }
  return n;
}

/** Whether the held ℵω lifts the Dark Manifold and ℵω levels to the Incrementyverse entry level. */
export function gateReached(s: State): boolean {
  return s.sing.dm + s.sing.nw + nwAffordable(s) >= VERSE.entryLevels;
}

/** Returns the highest level the Singularity can be set to. */
export function topLevel(s: State): number {
  return 1 + s.sing.dm + s.sing.nw + s.manifolds;
}
