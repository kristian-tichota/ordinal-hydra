import { BASELESS, CORE, DARK, KEY_UPGRADES, OMEGA, SINGULARITY, UPGRADES } from "../../src/config";
import { base, canMarkup, clockSpeed, completionSum, double, dynamicCap, eightGoal, functionCount, has, hasFunction, manifoldEffect, markupGain, milestone, omegaComp, ordPoints, shiftCostAt } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { log10Of } from "../../src/math/magnitude";
import { type Build, FARM, GOAL_BUILDS, OP_BUILDS, fits, withBuild } from "./functions";
import { DEEP_SHIFTS, EIGHT, GROWTH, WIDE_FUNCTION, WIDE_SHIFTS, eightCapOrd, topLevel } from "./shared";

export const NARROW_SHIFTS = 6;

/** Returns the guide's farm build for the top level that gains Dark Manifolds fastest. */
export function farmBuild(s: State): Build {
  const top = topLevel(s);
  let best: Build = FARM[0][1];
  let rate = 0;
  for (const [from, list] of FARM) {
    if (top < from || !fits(s, list)) continue;
    const r = withBuild(s, list, () => capRate(s, NARROW_SHIFTS) / darkLog(s));
    if (r > rate) {
      rate = r;
      best = list;
    }
  }
  return best;
}

/** Whether Challenge 8 ×16 is done and only Factor Boosts stand before the Omega Challenges. */
export function boostingForOmega(s: State): boolean {
  return !has(s, KEY_UPGRADES.omega) && completionSum(s) >= (UPGRADES[KEY_UPGRADES.omega - 1].completions ?? Infinity);
}

/** Returns an ℵ multiplier for the Functions now bought. */
function alephMult(s: State, i: number): number {
  if (s.omega.active === 5) return OMEGA.alephStuck;
  const pw = s.collapse.power[i];
  const log = pw.layer === 0 ? Math.log10(pw.mag + 10) : log10Of(pw);
  const unspent = i === 2 && hasFunction(s, 71) ? 1 + functionCount(s) * SINGULARITY.unspentBoost : 1;
  const boost = hasFunction(s, 52) ? SINGULARITY.alephBoost : 1;
  return Math.pow(log * unspent * boost, Math.max(1, 2 - Math.exp(0.5 - 0.5 * omegaComp(s, 5))));
}

/** Whether Challenge 8 completions alone keep the Singularity locked. */
export function eightBlocks(s: State): boolean {
  const need = (UPGRADES[KEY_UPGRADES.singularity - 1].completions ?? 0) - 7 * CORE.completions;
  return milestone(s, 1.5) && s.completions.slice(0, 7).every((n) => n >= CORE.completions) && s.completions[7] < need;
}

/** Returns the Challenge 8 ordinal cap at base b, wider with Function 61. */
export function eightCap(s: State, b: number): number {
  const wide = b === WIDE_SHIFTS && hasFunction(s, WIDE_FUNCTION);
  return eightCapOrd(b, wide);
}

/** Returns the Markup OP at the Challenge 8 cap after the given Factor Shifts. */
function capOp(s: State, shifts: number): number {
  const { challenge, upgrades, ord, over } = s;
  const was = s.shifts;
  const mult = s.collapse.mult[2];
  s.challenge = EIGHT;
  s.upgrades = upgrades.filter((u) => UPGRADES[u - 1].free);
  s.shifts = shifts;
  const b = base(s);
  s.ord = eightCapOrd(b, shifts === WIDE_SHIFTS);
  s.over = 0;
  s.collapse.mult[2] = alephMult(s, 2);
  const gain = markupGain(s);
  s.challenge = challenge;
  s.upgrades = upgrades;
  s.shifts = was;
  s.ord = ord;
  s.over = over;
  s.collapse.mult[2] = mult;
  return gain;
}

/** Returns the Markup OP now with the Functions now bought. */
export function gainNow(s: State): number {
  if (!canMarkup(s)) return 0;
  const mult = s.collapse.mult[2];
  s.collapse.mult[2] = alephMult(s, 2);
  const gain = markupGain(s);
  s.collapse.mult[2] = mult;
  return gain;
}

/** Returns the Challenge 8 goal after the given completions with the Functions now bought. */
export function goalNow(s: State, done: number): number {
  const mult = s.collapse.mult[0];
  s.collapse.mult[0] = alephMult(s, 0);
  const goal = eightGoal(s, done);
  s.collapse.mult[0] = mult;
  return goal;
}

/** Returns the best OP at the cap over the OP builds and the current Functions. */
export function bestCapOp(s: State, shifts: number): number {
  let best = capOp(s, shifts);
  if (s.baseless.points < BASELESS.respecCost) return best;
  for (const b of OP_BUILDS) best = Math.max(best, withBuild(s, b, () => capOp(s, shifts)));
  return best;
}

/** Returns the lowest next Challenge 8 goal over the goal builds and current Functions. */
export function bestGoal(s: State): number {
  const done = s.completions[EIGHT - 1];
  let low = goalNow(s, done);
  if (s.baseless.points < BASELESS.respecCost) return low;
  for (const b of GOAL_BUILDS) low = Math.min(low, withBuild(s, b, () => goalNow(s, done)));
  return low;
}

/** Returns decrementy per played millisecond at the Challenge 8 cap and level 1. */
export function capRate(s: State, shifts: number): number {
  const m = s.sing.m;
  const was = s.shifts;
  s.sing.m = -(s.sing.dm + s.sing.nw);
  s.shifts = shifts;
  const b = base(s);
  const pending = ordPoints(eightCapOrd(b, shifts === WIDE_SHIFTS), b, 0);
  const lift = (hasFunction(s, 22) ? manifoldEffect(s) : 1) * (hasFunction(s, 32) ? dynamicCap(s) : 1) * (hasFunction(s, 42) ? 4 : 1);
  s.sing.m = m;
  s.shifts = was;
  return CORE.decrementyPerMs * Math.pow(pending, 0.2) * Math.pow(double(s), s.dark.ups[GROWTH]) * lift * clockSpeed(s);
}

/** Returns the Factor Shifts a Challenge 8 climb ends at. */
export function eightTarget(s: State, wide: boolean): number {
  if (capOp(s, NARROW_SHIFTS) >= shiftCostAt(s, NARROW_SHIFTS)) return DEEP_SHIFTS;
  return wide ? WIDE_SHIFTS : NARROW_SHIFTS;
}

export function darkLog(s: State): number {
  return Math.log10(hasFunction(s, 31) ? DARK.manifoldBaseReduced : DARK.manifoldBase);
}
