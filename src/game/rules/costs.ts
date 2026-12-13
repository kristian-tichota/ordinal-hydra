import { COLLAPSE, CORE, OMEGA, SINGULARITY, UPGRADES } from "../../config";
import { BHO, BHO_MARK, markValue } from "../../math/psi";
import type { State } from "../state";
import { treeCardinalMult } from "./tree";
import { NINE, baselessLevel, hasFunction, inChal, milestone, omegaComp, omegaReward, omegaSum, ordCap, sluggish } from "./status";

const leftCosts = { done: NaN, costs: new Float64Array(UPGRADES.length + 1) };

/** Returns a Booster upgrade's cost, with the Omega Challenge 3 discount on the left column. */
export function upgradeCost(s: State, u: number): number {
  const cost = UPGRADES[u - 1].cost;
  if (u % 4 !== 1) return cost;
  const done = omegaComp(s, 3);
  if (done !== leftCosts.done) {
    leftCosts.done = done;
    leftCosts.costs.fill(NaN);
  }
  const c = leftCosts.costs;
  if (Number.isNaN(c[u])) c[u] = Math.round(Math.pow(cost, omegaReward(s, 3)));
  return c[u];
}

export function spentBoosters(s: State): number {
  let sum = 0;
  for (const u of s.upgrades) if (!UPGRADES[u - 1].free) sum += upgradeCost(s, u);
  return sum;
}

/** Returns the Boosters that reached Sluggish and Baseless Milestones give. */
export function milestoneBoosters(s: State): number {
  return Math.round(Math.max(omegaSum(s), 1) * (sluggish(s) + baselessLevel(s)));
}

/** Returns every Booster earned, spent or not. */
export function totalBoosters(s: State): number {
  return (s.boosts * (s.boosts + 1)) / 2 + milestoneBoosters(s);
}

export function boosters(s: State): number {
  return totalBoosters(s) - spentBoosters(s);
}

export function autoCost(s: State, owned: number): number {
  if (inChal(s, 1)) return owned === 0 ? CORE.challengeAutoCost : Infinity;
  return CORE.autoCost * Math.pow(2, owned);
}

const FACTOR_COSTS = CORE.factorCostExp.map((x, i) => Array.from({ length: 32 }, (_, level) => Math.pow(Math.pow(10, i + 1), Math.pow(x, level))));

export function factorCost(i: number, level: number): number {
  return level < 32 ? FACTOR_COSTS[i][level] : Infinity;
}

export function shiftCostAt(s: State, shifts: number, reduced = hasFunction(s, 73)): number {
  let cost = (s.omega.active === 4 ? OMEGA.fourthShiftCosts : CORE.shiftCosts)[shifts];
  cost = Math.pow(cost, omegaReward(s, 4));
  if (shifts === 3 && reduced) cost = Math.pow(cost, SINGULARITY.fourthShiftRoot);
  return Math.round(cost);
}

export function shiftCost(s: State): number {
  return shiftCostAt(s, s.shifts);
}

export function shiftAllowed(s: State): boolean {
  if (inChal(s, 5) && s.shifts >= 2) return false;
  return s.shifts < 7 || !s.boostUnlocked;
}

const LIFTED_BOOSTS = 24;

export function boostCost(s: State): number {
  if (s.boosts + 3 < BHO_MARK) return markValue(s.boosts + 3);
  return s.boosts >= LIFTED_BOOSTS ? ordCap(s) : BHO;
}

/** Returns the OP for a 0-based bulk Factor Boost stage, Infinity past the last. */
export function boostStageCost(s: State, stage: number): number {
  if (stage === 0) return boostCost(s);
  const mark = s.boosts + 3 + stage;
  return s.settings.bulkBoost && mark <= BHO_MARK ? markValue(mark) : Infinity;
}

export function boostBulk(s: State): number {
  if (s.op < boostCost(s)) return 0;
  let n = 1;
  let cost = boostStageCost(s, 1);
  while (Number.isFinite(cost) && s.op >= cost) cost = boostStageCost(s, ++n);
  return n;
}

const capKey = { b: NaN, wide: false, value: 0 };

/** Returns the Challenge 8 ordinal cap at base b, b times higher when wide. */
export function eightCapOrd(b: number, wide: boolean): number {
  const k = capKey;
  if (b !== k.b || wide !== k.wide) {
    k.b = b;
    k.wide = wide;
    k.value = b ** (3 * b + (wide ? b : 0));
  }
  return k.value;
}

/** Returns the Challenge 8 goal after the given completions. */
export function eightGoal(s: State, done: number): number {
  return (Math.pow(2, (done * (done + 1)) / 2) * CORE.challengeEightGoal) / (hasFunction(s, 63) ? s.collapse.mult[0] : 1);
}

/** Returns Challenge c's goal after the given completions. */
export function challengeGoal(s: State, c = s.challenge, done = s.completions[c - 1]): number {
  if (c === NINE) return Infinity;
  if (c === 8) {
    if (done >= CORE.completions && !milestone(s, 1.5)) return Infinity;
    return eightGoal(s, done);
  }
  if (done >= CORE.completions) return Infinity;
  return CORE.challengeGoals[c - 1][done];
}

/** Returns the completions OP meets in the current Challenge, 0 outside one. */
export function challengeBulk(s: State): number {
  if (s.challenge === 0) return 0;
  const done = s.completions[s.challenge - 1];
  let n = 0;
  while (s.op >= challengeGoal(s, s.challenge, done + n)) n++;
  return n;
}

export function cardExponent(seconds: number): number {
  const lg = Math.min(Math.log10(Math.max(COLLAPSE.cardTimeMin, seconds)), COLLAPSE.cardTimeLog);
  return 0.5 + 0.8 * Math.pow(COLLAPSE.cardTimeLog - lg, 1.5);
}

export function firstCardinalGain(s: State): number {
  return Math.floor(Math.sqrt(Math.max(s.boosts - COLLAPSE.cardOffset, COLLAPSE.firstCardMin)));
}

/** Returns the Cardinals the current boosts and Collapse time are worth now. */
export function cardinalGain(s: State): number {
  return Math.floor(Math.pow(Math.max(s.boosts - COLLAPSE.cardOffset, 1), cardExponent(s.collapse.seconds)) * treeCardinalMult(s));
}

/** Returns the Factor Boosts that raise the best Cardinal value of this Collapse by one now, at least 1. */
export function nextCardinalBoosts(s: State): number {
  const need = Math.pow((s.collapse.maxCard.toNumber() + 1) / treeCardinalMult(s), 1 / cardExponent(s.collapse.seconds));
  return Math.max(Math.ceil(need + COLLAPSE.cardOffset - s.boosts), 1);
}
