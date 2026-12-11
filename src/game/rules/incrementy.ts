import Decimal from "break_eternity.js";
import { CORE, DARK, INCREMENTY, INCREMENTY_UPGRADES, OMEGA } from "../../config";
import { log10Of, powBig } from "../../math/magnitude";
import { BHO, realLog } from "../../math/psi";
import type { State } from "../state";
import { ordPoints } from "./ordinal";
import { treeDynamicSpeed, treeIncrementyLog } from "./tree";
import { double, has, hasAleph, hasFunction, inChal, incrementyUnlocked, milestone, oddChallenge, omegaReward } from "./status";

/** Returns the Dark Manifolds that earlier Dark Manifold levels consumed. */
export function darkSacrifice(s: State): number {
  return hasFunction(s, 11) ? 0 : (Math.pow(DARK.sacrificeBase, s.sing.dm) - 1) * DARK.sacrificeScale;
}

const darkKey = { manifolds: NaN, dm: NaN, keep: false, boost: false, value: 1 };

export function darkManifoldEffect(s: State): number {
  const k = darkKey;
  const keep = hasFunction(s, 11);
  const boost = hasFunction(s, 31);
  if (s.dark.manifolds !== k.manifolds || s.sing.dm !== k.dm || keep !== k.keep || boost !== k.boost) {
    k.manifolds = s.dark.manifolds;
    k.dm = s.sing.dm;
    k.keep = keep;
    k.boost = boost;
    k.value = Math.pow(Math.max(1, s.dark.manifolds + 1 - darkSacrifice(s)), DARK.manifoldPower) * (boost ? DARK.manifoldBoost : 1);
  }
  return k.value;
}

function dynamicPower(s: State): number {
  return has(s, 13) && oddChallenge(s) ? 2 : 1;
}

export function manifoldEffect(s: State): number {
  const power = hasFunction(s, 62) ? 2 : INCREMENTY.manifoldPower;
  return Math.pow(Math.max(1, s.manifolds + 1 - s.sing.m), power) * (s.iups[3] ? 3 : 1) * (s.iups[4] ? 1.26 : 1);
}

/** Returns the Dynamic Factor's growth speed factor from the tree, Incrementy upgrade 7, and Function 32. */
export function dynamicSpeed(s: State): number {
  return treeDynamicSpeed(s) * (s.iups[6] ? INCREMENTY.dynamicSpeedup * (hasFunction(s, 32) ? INCREMENTY.dynamicSpeedup : 1) : 1);
}

/** Returns the shown Dynamic Factor's rise per game second, or NaN while it is squared. */
export function dynamicRise(s: State): number {
  return dynamicPower(s) === 1 ? 1000 * CORE.dynamicPerMs * dynamicSpeed(s) * manifoldEffect(s) : NaN;
}

/** Returns the Dynamic Factor's drop per game second in Challenges 6 and 7, NaN while squared, else 0. */
export function dynamicDrain(s: State): number {
  if (dynamicPower(s) !== 1) return inChal(s, 6) ? NaN : 0;
  return inChal(s, 6) ? (1000 * CORE.dynamicDrainPerMs) / (has(s, 14) ? CORE.dynamicDrainSlow : 1) : 0;
}

export function rawDynamicCap(s: State): number {
  return CORE.dynamicCap * darkManifoldEffect(s) * (hasAleph(s, 6) ? s.collapse.mult[1] : 1);
}

export function dynamicCap(s: State): number {
  return Math.pow(rawDynamicCap(s) * manifoldEffect(s), dynamicPower(s));
}

export function dynamicValue(s: State): number {
  return Math.pow(s.dynamic * manifoldEffect(s), dynamicPower(s));
}

const growthKey = { double: NaN, power: NaN, value: 1 };

/** Returns Dark Upgrade 2's factor on decrementy, keyed by the doubling and the signed level. */
function decrementyGrowth(twice: number, power: number): number {
  const k = growthKey;
  if (twice !== k.double || power !== k.power) {
    k.double = twice;
    k.power = power;
    k.value = Math.pow(twice, power);
  }
  return k.value;
}

/** Returns the rise of decrementy's base-10 exponent per game millisecond in Challenge 8 at base b. */
export function decrementyRate(s: State, b: number): number {
  const pending = ordPoints(s.ord, b, s.over);
  const growth = decrementyGrowth(double(s), pending < CORE.challengeEightCapOp ? -s.dark.ups[1] : s.dark.ups[1]);
  const boosts = (hasFunction(s, 22) ? manifoldEffect(s) : 1) * (hasFunction(s, 32) ? dynamicCap(s) : 1) * (hasFunction(s, 42) ? 4 : 1);
  return CORE.decrementyPerMs * Math.pow(pending, 0.2) * growth * boosts;
}

const multKey = { power: NaN, scale: NaN, exponent: 1, factor: 1 };

/** Returns the Tier 2 multiplier for an Incrementy amount given as log10(amount + 10). */
export function incrementyMultAt(s: State, log: number): number {
  const k = multKey;
  if (s.iups[0] !== k.power) {
    k.power = s.iups[0];
    k.exponent = Math.pow(INCREMENTY.powerStep, k.power);
  }
  if (s.iups[2] !== k.scale) {
    k.scale = s.iups[2];
    k.factor = Math.pow(1.2, k.scale);
  }
  const m = Math.pow(log, k.exponent) * k.factor * INCREMENTY.multBase;
  return Math.min(INCREMENTY.multCap, m);
}

export function incrementyMult(s: State): number {
  const x = s.incrementy;
  return incrementyMultAt(s, x.layer === 0 ? Math.log10(x.mag + 10) : log10Of(x));
}

function eightIncrementyCurve(s: State): number {
  const n = s.completions[7];
  if (n <= 3 || inChal(s, 8)) return 0;
  return Math.min(0.5 * n, 0.25 + 0.25 * n, 0.625 + 0.125 * n, 1.0625 + 0.0625 * n, 1.53125 + 0.03125 * n) - 1;
}

/** Returns Challenge 8's factor on Incrementy, which applies from Sluggish Milestone 1.5. */
export function eightIncrementyMult(s: State): number {
  return Math.pow(dynamicCap(s), eightIncrementyCurve(s));
}

/** Returns log10 of Incrementy gained per second, or -Infinity. */
export function incrementyRateLog(s: State): number {
  if (!incrementyUnlocked(s) || s.ord < INCREMENTY.startOrd) return -Infinity;
  const ordLog = s.ord <= BHO ? Math.log10(s.ord / INCREMENTY.startOrd) : realLog(s.ord) - Math.log10(INCREMENTY.startOrd);
  const e = omegaReward(s, 6);
  const half = Math.log10(OMEGA.halfTickMs / 1000);
  let lg = e === 1 ? ordLog : Math.log10(2) - Math.log10(2 * OMEGA.halfTickMs / 1000) + e * (half + ordLog);
  lg += s.iups[1] * Math.LOG10E * Math.log(double(s));
  if (s.iups[7]) lg += Math.log10(dynamicCap(s));
  if (hasAleph(s, 5)) lg += Math.log10(s.collapse.mult[2]);
  if (milestone(s, 1.5)) lg += Math.log10(dynamicCap(s)) * eightIncrementyCurve(s);
  return lg + treeIncrementyLog(s);
}

export function incrementyRate(s: State): Decimal {
  const lg = incrementyRateLog(s);
  return lg === -Infinity ? new Decimal(0) : Decimal.pow10(lg);
}

const costKeys = INCREMENTY_UPGRADES.map(() => ({ level: NaN, steep: NaN, value: new Decimal(0) }));

/** Returns Incrementy upgrade i's price; the shared result must not be changed in place. */
export function incrementyCost(s: State, i: number): Decimal {
  const steep = i === 1 && s.omega.active === 4 ? 2 : 1;
  const k = costKeys[i];
  if (s.iups[i] !== k.level || steep !== k.steep) {
    const cost = INCREMENTY_UPGRADES[i].cost;
    k.level = s.iups[i];
    k.steep = steep;
    k.value = INCREMENTY_UPGRADES[i].repeat ? powBig(cost, (s.iups[i] + 1) * steep) : new Decimal(cost);
  }
  return k.value;
}

export function manifoldGoal(s: State): number {
  const scale = s.iups[5] ? INCREMENTY.manifoldScaleReduced : INCREMENTY.manifoldScale;
  return INCREMENTY.multBase * Math.pow(scale, s.manifolds + 1);
}
