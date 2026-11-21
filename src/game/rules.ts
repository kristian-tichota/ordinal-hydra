import Decimal from "break_eternity.js";
import { BASELESS, COLLAPSE, CORE, DARK, INCREMENTY, INCREMENTY_UPGRADES, OMEGA, SINGULARITY, UPGRADES, VIGOR } from "../config";
import { log10Of, powBig } from "../math/magnitude";
import { BHO, BHO_MARK, PSI_UNIT, markValue, realLog } from "../math/psi";
import type { State } from "./state";

export function has(s: State, upgrade: number): boolean {
  return s.upgrades.includes(upgrade);
}

export const NINE = 9;

/** True inside the Incrementyverse, where the main game is frozen. */
export function inVerse(s: State): boolean {
  return s.verse.active;
}

export function hasAleph(s: State, upgrade: number): boolean {
  return s.collapse.aups.includes(upgrade);
}

export function hasFunction(s: State, id: number): boolean {
  return s.sing.bought.includes(id);
}

export function singLevel(s: State): number {
  return 1 + s.sing.dm + s.sing.m + s.sing.nw;
}

/** Returns the Factor Boosts each boost grants at the current Singularity level. */
export function boostMult(s: State): number {
  if (s.omega.active > 0) return 1;
  return Math.round(Math.pow(2 * singLevel(s) - 1, hasFunction(s, 72) ? SINGULARITY.boostPower : 1));
}

/** Returns the stored OP and ordinal cap, the BHO raised by the Singularity. */
export function ordCap(s: State): number {
  return BHO * singLevel(s);
}

export function functionCount(s: State): number {
  return 1 + s.sing.dm + s.sing.nw + s.manifolds - s.sing.spent;
}

function darkSacrifice(s: State): number {
  return hasFunction(s, 11) ? 0 : (Math.pow(DARK.sacrificeBase, s.sing.dm) - 1) * DARK.sacrificeScale;
}

export function darkManifoldEffect(s: State): number {
  return Math.pow(Math.max(1, s.dark.manifolds + 1 - darkSacrifice(s)), DARK.manifoldPower) * (hasFunction(s, 31) ? DARK.manifoldBoost : 1);
}

/** True when some Collapse happened with at most the given number of Factor Boosts. */
export function milestone(s: State, boosts: number): boolean {
  return s.collapse.least <= boosts;
}

export function sluggish(s: State): number {
  let k = 0;
  while (s.collapse.least <= COLLAPSE.sluggish[k]) k++;
  return k;
}

function picked(s: State, x: number): boolean {
  return s.challenge === x || (s.omega.active === 1 && (s.omega.pair[0] === x || s.omega.pair[1] === x));
}

export function inChal(s: State, x: number): boolean {
  return picked(s, x) || (x <= 6 && picked(s, 7));
}

/** True inside a Challenge or Omega Challenge 1, which blocks Factor Boosts. */
export function inAnyChal(s: State): boolean {
  return s.challenge > 0 || s.omega.active === 1;
}

/** Returns Omega Challenge n's completions: log of the best Incrementy over log of the goal, or 0 below one. */
export function omegaComp(s: State, n: number): number {
  const best = log10Of(s.omega.best[n - 1]);
  const goal = Math.log10(OMEGA.goals[n - 1]);
  return best >= goal ? best / goal : 0;
}

export function omegaSum(s: State): number {
  let sum = 0;
  for (let n = 1; n <= OMEGA.goals.length; n++) sum += omegaComp(s, n);
  return sum;
}

/** Returns the doubling factor: 1 in Omega Challenge 2, otherwise 2 plus its completions. */
export function double(s: State): number {
  return s.omega.active === 2 ? 1 : 2 + omegaComp(s, 2);
}

export function baselessLevel(s: State): number {
  if (!s.sing.ever.includes(51)) return 0;
  let k = 0;
  while (k < BASELESS.thresholds.length && s.baseless.mostChal4 > BASELESS.thresholds[k]) k++;
  return k;
}

/** Challenges 6 to 8 reset OP on Markup, cap clicks, and lock the Quadrupler and upgrades. */
export function austere(s: State): boolean {
  return inChal(s, 6) || inChal(s, 8);
}

function oddChallenge(s: State): boolean {
  return inChal(s, 1) || inChal(s, 3) || inChal(s, 5) || inChal(s, 7) || inChal(s, 9);
}

export function baseAt(s: State, shifts: number): number {
  let b = CORE.startBase - shifts + (inChal(s, 3) ? 5 : 0) + (inChal(s, 4) ? shifts : 0);
  if (b >= 8 && has(s, 9)) b -= 4;
  if (has(s, 10) && s.op <= PSI_UNIT) b = 5;
  if (has(s, 23) && b === 6) b = 5;
  return b;
}

export function base(s: State): number {
  return baseAt(s, s.shifts);
}

/** Returns a Booster upgrade's cost, with the Omega Challenge 3 discount on the left column. */
export function upgradeCost(s: State, u: number): number {
  const cost = UPGRADES[u - 1].cost;
  return u % 4 === 1 ? Math.round(Math.pow(cost, Math.pow(0.5, omegaComp(s, 3)))) : cost;
}

export function spentBoosters(s: State): number {
  let sum = 0;
  for (const u of s.upgrades) if (!UPGRADES[u - 1].free) sum += upgradeCost(s, u);
  return sum;
}

export function boosters(s: State): number {
  return (s.boosts * (s.boosts + 1)) / 2 + Math.round(Math.max(omegaSum(s), 1) * (sluggish(s) + baselessLevel(s))) - spentBoosters(s);
}

export function completionSum(s: State): number {
  let sum = 0;
  for (const c of s.completions) sum += c;
  return sum;
}

function dynamicPower(s: State): number {
  return has(s, 13) && oddChallenge(s) ? 2 : 1;
}

export function manifoldEffect(s: State): number {
  const power = hasFunction(s, 62) ? 2 : INCREMENTY.manifoldPower;
  return Math.pow(Math.max(1, s.manifolds + 1 - s.sing.m), power) * (s.iups[3] ? 3 : 1) * (s.iups[4] ? 1.26 : 1);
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

/** Returns the Tier 2 multiplier for an Incrementy amount given as log10(amount + 10). */
export function incrementyMultAt(s: State, log: number): number {
  const m = Math.pow(log, Math.pow(INCREMENTY.powerStep, s.iups[0])) * Math.pow(1.2, s.iups[2]) * INCREMENTY.multBase;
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

/** Returns log10 of Incrementy gained per second, or -Infinity. */
export function incrementyRateLog(s: State): number {
  if (!has(s, 8) || s.ord < INCREMENTY.startOrd) return -Infinity;
  const ordLog = s.ord <= BHO ? Math.log10(s.ord / INCREMENTY.startOrd) : realLog(s.ord) - Math.log10(INCREMENTY.startOrd);
  const e = Math.max(1, Math.sqrt(Math.min(omegaComp(s, 6), OMEGA.incrementyCap)));
  const half = Math.log10(OMEGA.halfTickMs / 1000);
  let lg = e === 1 ? ordLog : Math.log10(2) - Math.log10(2 * OMEGA.halfTickMs / 1000) + e * (half + ordLog);
  lg += s.iups[1] * Math.LOG10E * Math.log(double(s));
  if (s.iups[7]) lg += Math.log10(dynamicCap(s));
  if (hasAleph(s, 5)) lg += Math.log10(s.collapse.mult[2]);
  if (milestone(s, 1.5)) lg += Math.log10(dynamicCap(s)) * eightIncrementyCurve(s);
  return lg;
}

export function incrementyRate(s: State): Decimal {
  const lg = incrementyRateLog(s);
  return lg === -Infinity ? new Decimal(0) : Decimal.pow10(lg);
}

export function incrementyCost(s: State, i: number): Decimal {
  const cost = INCREMENTY_UPGRADES[i].cost;
  const steep = i === 1 && s.omega.active === 4 ? 2 : 1;
  return INCREMENTY_UPGRADES[i].repeat ? powBig(cost, (s.iups[i] + 1) * steep) : new Decimal(cost);
}

export function manifoldGoal(s: State): number {
  const scale = s.iups[5] ? INCREMENTY.manifoldScaleReduced : INCREMENTY.manifoldScale;
  return INCREMENTY.multBase * Math.pow(scale, s.manifolds + 1);
}

function boosterBoost(s: State): number {
  if (!has(s, 6)) return 1;
  const b = Math.max(boosters(s), 0);
  return Math.max(milestone(s, 12) ? 10 + COLLAPSE.boosterRoot * Math.sqrt(b) : 0, 10 + Math.pow(b, 0.9));
}

export function quadrupler(s: State): number {
  return (s.boostUnlocked || s.shifts === 7) && !austere(s) ? CORE.quadrupler : 1;
}

export function factorLevelMult(s: State, i: number): number {
  const free = has(s, 11) ? 3 * (inChal(s, 3) ? double(s) : 1) : 0;
  return (1 + s.factors[i] + free) * (has(s, 1) ? double(s) : 1);
}

export function factorMult(s: State): number {
  if (s.omega.active === 1) return 1;
  let m = 1;
  for (let i = 0; i < s.factors.length; i++) m *= factorLevelMult(s, i);
  return m;
}

export function challengeReward(s: State, i: number): number {
  if (inChal(s, 8) || (i === 0 && inChal(s, 2))) return 1;
  if (i === 7) return Math.pow(dynamicCap(s), CORE.challengeCurve[Math.min(3, s.completions[7])]);
  const owned = i < s.factors.length;
  const level = 1 + (owned ? s.factors[i] + (has(s, 11) ? 3 : 0) : 0);
  const done = s.completions[i];
  const curve = milestone(s, 20) && done === 0 ? 0.25 : CORE.challengeCurve[done];
  return Math.pow(level * (owned && has(s, 1) ? double(s) : 1), curve);
}

export function challengeMult(s: State): number {
  let m = 1;
  for (let i = 0; i < 8; i++) m *= challengeReward(s, i);
  return m;
}

const VIGOR_MULTS = Array.from({ length: VIGOR.max + 1 }, (_, level) => Math.pow(VIGOR.mult, level));

export function vigorMult(s: State): number {
  return VIGOR_MULTS[s.arena.vigor];
}

function opBoost(s: State): number {
  return hasAleph(s, 4) ? Math.log10(Math.log10(1e10 + s.op)) : 1;
}

/** Returns the Tier 1 multiplier without Factors. */
function darkTier(s: State): number {
  return Math.pow(DARK.tierMult, s.dark.ups[2]);
}

export function tier1Base(s: State): number {
  const drain = inChal(s, 8) ? Math.pow(10, s.decrementy * Math.pow(DARK.potency, s.dark.ups[0])) : 1;
  return (boosterBoost(s) * challengeMult(s) * dynamicValue(s) * quadrupler(s) * vigorMult(s) * s.collapse.mult[0] * opBoost(s) * darkTier(s)) / drain;
}

export function tier1Mult(s: State): number {
  return factorMult(s) * tier1Base(s);
}

/** Returns the Tier 2 multiplier without Challenge rewards and Incrementy. */
export function tier2Base(s: State): number {
  return 2 * boosterBoost(s) * s.collapse.mult[1] * (hasAleph(s, 1) ? Math.max(manifoldEffect(s), 1) : 1) * darkTier(s);
}

export function tier2Speed(s: State): number {
  const flat = (s.iups[3] ? INCREMENTY.tier2Flat[0] : 0) + (s.iups[8] ? INCREMENTY.tier2Flat[1] : 0);
  return tier2Base(s) * incrementyMult(s) * challengeMult(s) * vigorMult(s) * opBoost(s) + flat;
}

const SCALE_SIZE = 1100;
const scales: Float64Array[] = [];
const heads = new Float64Array(4096);
let top = 0;

const powerTables: Float64Array[] = [];

function powers(b: number): Float64Array {
  let table = powerTables[b];
  if (!table) {
    table = powerTables[b] = new Float64Array(SCALE_SIZE);
    for (let e = 0; e < SCALE_SIZE; e++) table[e] = Math.pow(b, e);
  }
  return table;
}

function digitScale(e: number, b: number): number {
  if (e >= SCALE_SIZE) return Math.pow(10, ordPoints(e, b, 0));
  let table = scales[b];
  if (!table) table = scales[b] = new Float64Array(SCALE_SIZE).fill(NaN);
  if (Number.isNaN(table[e])) table[e] = Math.pow(10, ordPoints(e, b, 0));
  return table[e];
}

/** Returns the ordinal read in base 10, the Ordinal Points value of a hydra. */
export function ordPoints(ord: number, b: number, over: number): number {
  if (ord > CORE.epsilonOrd && b <= 3) return Math.round(ord / PSI_UNIT + 1) * PSI_UNIT;
  const start = top;
  if (ord >= b) {
    const pows = powers(b);
    for (let e = Math.floor(Math.log(ord + 0.1) / Math.log(b)); e > 0 && ord >= b; e--) {
      const p = e < SCALE_SIZE ? pows[e] : Math.pow(b, e);
      const c = Math.floor((ord + 0.1) / p);
      if (c < 1) continue;
      heads[top++] = digitScale(e, b) * c;
      ord -= p * c;
    }
  }
  let out = ord + over;
  while (top > start) out = Math.min(CORE.opCap, heads[--top] + out);
  return out;
}

export function markupMult(s: State): number {
  return (
    (has(s, 5) ? 5 : 1) *
    (has(s, 15) && base(s) < 6 ? 666666 : 1) *
    (inChal(s, 7) ? Math.max(s.completions[5], 1) : 1) *
    (inChal(s, 8) ? Math.max(s.completions[6], 1) : 1) *
    (s.iups[8] ? Math.pow(double(s), hasFunction(s, 32) ? 2 : 1) : 1) *
    Math.max(omegaSum(s), 1) *
    (hasFunction(s, 42) ? 4 : 1) *
    s.collapse.mult[2]
  );
}

export function markupGain(s: State): number {
  const pending = ordPoints(s.ord, base(s), s.over);
  if (pending >= 9e257 && pending <= 1.1e258) return CORE.opCap;
  return pending * (pending >= CORE.overflowOp ? 1 : markupMult(s));
}

function tetrate(times: number, on: number): number {
  if (times < 1) return on;
  return times < 5 ? tetrate(times - 1, Math.pow(2, on) * on) : Infinity;
}

/** Returns the Hardy number of an ordinal below omega cubed in closed form. */
export function smallNumber(ord: number, over: number, b: number): number {
  return tetrate(((ord % b ** 3) + 0.1) / b ** 2, Math.pow(2, Math.floor(((ord % b ** 2) + 0.1) / b)) * (b + over + (ord % b)));
}

export function markupNumber(s: State): number {
  if (milestone(s, 1.5)) return COLLAPSE.markupNumbers[1.5];
  return milestone(s, 15) ? COLLAPSE.markupNumbers[15] : CORE.markupNumber;
}

export function canMarkup(s: State): boolean {
  if (inVerse(s)) return false;
  const b = base(s);
  return s.ord >= b ** 3 || smallNumber(s.ord, s.over, b) >= markupNumber(s);
}

export function autoCost(s: State, owned: number): number {
  if (inChal(s, 1)) return owned === 0 ? CORE.challengeAutoCost : Infinity;
  return CORE.autoCost * Math.pow(2, owned);
}

const FACTOR_COSTS = CORE.factorCostExp.map((x, i) => Array.from({ length: 32 }, (_, level) => Math.pow(Math.pow(10, i + 1), Math.pow(x, level))));

export function factorCost(i: number, level: number): number {
  return level < 32 ? FACTOR_COSTS[i][level] : Infinity;
}

export function shiftCostAt(s: State, shifts: number): number {
  let cost = (s.omega.active === 4 ? OMEGA.fourthShiftCosts : CORE.shiftCosts)[shifts];
  cost = Math.pow(cost, 1 / (1 + omegaComp(s, 4)));
  if (shifts === 3 && hasFunction(s, 73)) cost = Math.pow(cost, SINGULARITY.fourthShiftRoot);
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

export function boostBulk(s: State): number {
  if (s.op < boostCost(s)) return 0;
  if (!s.settings.bulkBoost) return 1;
  let n = 1;
  while (s.boosts + 3 + n <= BHO_MARK && s.op >= markValue(s.boosts + 3 + n)) n++;
  return n;
}

export function challengeGoal(s: State, c = s.challenge): number {
  if (c === NINE) return Infinity;
  const done = s.completions[c - 1];
  if (c === 8) {
    if (done >= 3 && !milestone(s, 1.5)) return Infinity;
    return (Math.pow(2, (done * (done + 1)) / 2) * CORE.challengeEightGoal) / (hasFunction(s, 63) ? s.collapse.mult[0] : 1);
  }
  if (done >= 3) return Infinity;
  return CORE.challengeGoals[c - 1][done];
}

export function passiveOp(s: State, shifts = s.shifts): number {
  const flat = (has(s, 7) ? CORE.passiveOp : 0) + (milestone(s, 15) ? COLLAPSE.passiveOp : 0);
  if (flat === 0) return 0;
  const five = has(s, 5) ? Math.pow(5, inChal(s, 1) ? 4 : 1) : 1;
  return five * s.collapse.mult[2] * flat * (has(s, 19) && baseAt(s, shifts) <= 5.5 ? 666666 : 1) * (hasFunction(s, 42) ? 4 : 1) * Math.max(omegaSum(s), 1);
}

export function atPeak(s: State): boolean {
  return s.op >= BHO || s.ord >= BHO || s.boosts >= COLLAPSE.bhoBoosts;
}

function validInBase(x: number, b: number): boolean {
  for (const d of x.toString()) if (!(Number(d) < b - 0.5 || d === "e" || d === ".")) return false;
  return true;
}

/** Converts an OP amount to the ordinal that pays it in base b, as in Ordinal Markup. */
export function opToOrd(x: number, b: number, trim = 0): number {
  if (x <= 1e-12 || trim >= 12) return 0;
  if (x === 5e270 && b === 3) return 3 ** 27;
  if (x >= PSI_UNIT && b === 3) return x;
  const exp = Math.floor(Math.log10(x) + 1e-12);
  if (!validInBase(exp, b)) return b ** opToOrd(exp, b, trim + 1);
  const coef = Math.floor(x / 10 ** exp + 1e-12);
  if (coef >= b) return b ** (opToOrd(exp, b, trim + 1) + 1);
  return b ** opToOrd(exp, b, trim + 1) * coef + opToOrd(x - coef * 10 ** exp, b, trim + 1);
}

export function psiMode(s: State): boolean {
  return s.ord >= CORE.psiModeOrd && base(s) <= 3;
}
