import Decimal from "break_eternity.js";
import { ALEPH_UPGRADES, BASELESS, COLLAPSE, CORE, OMEGA, SINGULARITY, UPGRADES } from "../config";
import { addInPlace, log10Of } from "../math/magnitude";
import { BHO, PSI_UNIT } from "../math/psi";
import { buyUpgrade, collapse, completeChallenge, factorBoost, factorShift, ratchetCardinals } from "./actions";
import { NINE, type PassiveParts, atPeak, baseAt, double, eightGoal, boostMult, dynamicCap, functionCount, has, hasAleph, hasFunction, inAnyChal, inChal, inVerse, incrementyMultAt, omegaComp, omegaReward, omegaSum, milestone, opToOrd, passiveFrom, passiveParts, shiftCostAt, singLevel, tier1Base, tier2Base } from "./rules";
import type { State } from "./state";

/** Whether ℵ i takes Cardinals: the first assignment ever goes to ℵ₁. */
export function canAssign(s: State, i: number): boolean {
  const c = s.collapse;
  return !inVerse(s) && c.cardinals.gte(1) && (c.assigned || i === 1);
}

export function assign(s: State, i: number, all: boolean): boolean {
  if (!canAssign(s, i)) return false;
  const c = s.collapse;
  const bulk = all ? c.cardinals.floor() : new Decimal(1);
  c.cardinals = c.cardinals.sub(bulk);
  c.points[i] = c.points[i].add(bulk);
  c.assigned = true;
  return true;
}

export function canDistribute(s: State): boolean {
  return !inVerse(s) && milestone(s, 10) && s.collapse.cardinals.gte(3);
}

export function distribute(s: State): boolean {
  if (!canDistribute(s)) return false;
  const c = s.collapse;
  const bulk = c.cardinals.div(3).floor();
  c.cardinals = c.cardinals.sub(bulk.mul(3));
  for (let i = 0; i < 3; i++) c.points[i] = c.points[i].add(bulk);
  return true;
}

/** Converts one of each assigned Cardinal, or half of the most possible, into ℵω. */
export function buyOmega(s: State, half: boolean): boolean {
  if (inVerse(s)) return false;
  const c = s.collapse;
  const least = Decimal.min(Decimal.min(c.points[0], c.points[1]), c.points[2]);
  const bulk = half ? least.div(2).floor() : least.gte(1) ? new Decimal(1) : new Decimal(0);
  if (bulk.lt(1)) return false;
  for (let i = 0; i < 3; i++) c.points[i] = c.points[i].sub(bulk);
  c.omega = c.omega.add(bulk);
  return true;
}

export function alephVisible(s: State, n: number): boolean {
  const spec = ALEPH_UPGRADES[n - 1];
  return spec.sluggish === undefined || milestone(s, spec.sluggish);
}

export function alephAvailable(s: State, n: number): boolean {
  const spec = ALEPH_UPGRADES[n - 1];
  return !inVerse(s) && !hasAleph(s, n) && !spec.locked && alephVisible(s, n) && s.collapse.omega.gte(spec.cost);
}

export function buyAleph(s: State, n: number): boolean {
  if (!alephAvailable(s, n)) return false;
  s.collapse.omega = s.collapse.omega.sub(ALEPH_UPGRADES[n - 1].cost);
  s.collapse.aups.push(n);
  return true;
}

export function buyAutoprestiger(s: State, kind: "shiftAuto" | "boostAuto"): boolean {
  const c = s.collapse;
  if (inVerse(s) || !milestone(s, 10) || c.omega.lt(COLLAPSE.autoCost)) return false;
  c.omega = c.omega.sub(COLLAPSE.autoCost);
  c[kind]++;
  return true;
}

export function maxAutoprestigers(s: State): boolean {
  const c = s.collapse;
  const bulk = c.omega.div(COLLAPSE.autoBulkCost).floor();
  if (inVerse(s) || !milestone(s, 10) || bulk.lt(1)) return false;
  c.omega = c.omega.sub(bulk.mul(COLLAPSE.autoBulkSpend));
  c.shiftAuto += bulk.toNumber();
  c.boostAuto += bulk.toNumber();
  return true;
}

function factorDouble(s: State): number {
  return has(s, 1) ? double(s) : 1;
}

const neededKey = Array.from({ length: 9 }, () => ({ cost: NaN, b: NaN, value: 0 }));

function neededOrd(n: number, cost: number, b: number): number {
  const k = neededKey[n];
  if (k.cost !== cost || k.b !== b) {
    k.cost = cost;
    k.b = b;
    k.value = b === 3 ? CORE.epsilonOrd : opToOrd(cost, b);
  }
  return k.value;
}

interface ShiftPart extends PassiveParts {
  cost: number;
  needed: number;
  growth: number;
}

const CYCLE_SHIFTS = 8;
const shiftParts: ShiftPart[] = Array.from({ length: CYCLE_SHIFTS }, () => ({ five: 1, flat: 0, base: 1, fn: 1, omega: 1, cost: 0, needed: 0, growth: 1 }));
const shiftKey = new Float64Array(12).fill(NaN);

function upgradeMask(s: State): number {
  let m = 0;
  for (const u of s.upgrades) m |= 1 << u;
  return m;
}

/** Returns the per-shift parts of a Tier 3 cycle that ℵ and Tier 1 leave alone, recomputed only when what they read changes. */
function cycleShifts(s: State): readonly ShiftPart[] {
  const k = shiftKey;
  const o = s.omega;
  const mask = upgradeMask(s);
  const low = s.op <= PSI_UNIT ? 1 : 0;
  const f73 = hasFunction(s, 73) ? 1 : 0;
  const f42 = hasFunction(s, 42) ? 1 : 0;
  const sum = omegaSum(s);
  const fourth = omegaComp(s, 4);
  const twice = factorDouble(s);
  if (k[0] === mask && k[1] === s.collapse.least && k[2] === s.challenge && k[3] === o.active && k[4] === o.pair[0] && k[5] === o.pair[1] && k[6] === low && k[7] === f73 && k[8] === f42 && k[9] === sum && k[10] === fourth && k[11] === twice) return shiftParts;
  k[0] = mask;
  k[1] = s.collapse.least;
  k[2] = s.challenge;
  k[3] = o.active;
  k[4] = o.pair[0];
  k[5] = o.pair[1];
  k[6] = low;
  k[7] = f73;
  k[8] = f42;
  k[9] = sum;
  k[10] = fourth;
  k[11] = twice;
  for (let n = 1; n <= CYCLE_SHIFTS; n++) {
    const p = shiftParts[n - 1];
    passiveParts(s, n - 1, p);
    p.cost = shiftCostAt(s, n - 1);
    p.needed = neededOrd(n, p.cost, baseAt(s, n - 1));
    p.growth = Math.pow(twice * (1 + (has(s, 11) ? 3 : 0)), n - 1);
  }
  return shiftParts;
}

const rewardKey = new Float64Array(9).fill(NaN);
const reward = { value: 1 };

/** Returns the product of the first seven Challenge rewards a Tier 3 cycle assumes, recomputed only when its inputs change. */
function factorRewards(s: State, free: number, twice: number): number {
  const k = rewardKey;
  const done = s.completions;
  if (k[0] === free && k[1] === twice && k[2] === done[0] && k[3] === done[1] && k[4] === done[2] && k[5] === done[3] && k[6] === done[4] && k[7] === done[5] && k[8] === done[6]) return reward.value;
  k[0] = free;
  k[1] = twice;
  for (let i = 0; i < 7; i++) k[i + 2] = done[i];
  let rewards = 1;
  for (let i = 0; i < 7; i++) rewards *= Math.pow((CORE.factorMax[i] + 1 + free) * twice, CORE.challengeCurve[Math.min(3, done[i])]);
  reward.value = rewards;
  return rewards;
}

/** Returns the seconds one full Factor Boost cycle takes under Tier 3 automation. */
export function boostTime(s: State): number {
  let cycle = 0;
  const tier1 = tier1Base(s);
  const parts = cycleShifts(s);
  const c = s.collapse;
  for (let n = 0; n < CYCLE_SHIFTS; n++) {
    const p = parts[n];
    const opps = passiveFrom(p, c.mult[2]);
    cycle += Math.max(1 / c.shiftAuto, Math.min(100 / opps + p.needed / (tier1 * p.growth), p.cost / opps));
  }
  const free = has(s, 11) ? 3 : 0;
  const twice = factorDouble(s);
  let rewards = factorRewards(s, free, twice);
  rewards *= Math.pow(dynamicCap(s), CORE.challengeCurve[Math.min(3, s.completions[7])]);
  const rateLog = 0.9 * log10Of(s.maxIncrementyRate);
  const incLog = rateLog < 15 ? Math.log10(Math.pow(10, rateLog) + 10) : rateLog;
  const speed = tier2Base(s) * rewards * incrementyMultAt(s, incLog) * (hasAleph(s, 4) ? Math.log10(COLLAPSE.opBoostLog) : 1);
  const lift = Math.pow(3, singLevel(s) - 1);
  return Math.max(1 / s.collapse.boostAuto, cycle + (BHO / PSI_UNIT / speed) * lift) / boostMult(s);
}

export function boostRate(s: State): number {
  const c = s.collapse;
  const on = !inAnyChal(s) && !has(s, 10) && c.autoShift && c.autoBoost && s.autoMax && milestone(s, 12);
  return on ? 1 / boostTime(s) : 0;
}

function nextMilestone(s: State): number {
  for (const m of COLLAPSE.sluggish) if (m < s.collapse.least) return m;
  return -Infinity;
}

function tierThree(s: State, ms: number): void {
  const c = s.collapse;
  if (!milestone(s, 12)) return;
  if (c.autoShift) c.acc.shift += (ms / 1000) * c.shiftAuto;
  if (c.acc.shift >= 1) {
    if (!(s.baseless.advancedShift && s.shifts === BASELESS.advancedShifts && inChal(s, 8))) factorShift(s);
    c.acc.shift %= 1;
  }
  if (c.autoBoost) c.acc.boost += (ms / 1000) * c.boostAuto;
  if (c.acc.boost >= 1) {
    if (s.op >= BHO && !inAnyChal(s) && s.boosts > nextMilestone(s)) factorBoost(s);
    c.acc.boost %= 1;
  }
  const rate = boostRate(s);
  c.bestFbps = Math.max(c.bestFbps, rate);
  const window = ms * COLLAPSE.bulkWindow;
  if (rate > 0 && boostMult(s) / rate <= window) {
    c.acc.bulk += ((rate - 1 / window) * ms) / 1000;
    s.boosts += Math.floor(c.acc.bulk);
    c.acc.bulk %= 1;
  }
}

const rootKey = { sign: NaN, layer: NaN, mag: NaN, value: 1 };

/** Returns Aleph upgrade 7's factor on ℵ₁, the 32nd root of ℵω + 1. */
/** Returns the 32nd root of ℵω + 1, Aleph upgrade 7's factor on the ℵ₁ multiplier once owned. */
export function omegaRoot(omega: Decimal): number {
  const k = rootKey;
  if (omega.mag !== k.mag || omega.layer !== k.layer || omega.sign !== k.sign) {
    k.sign = omega.sign;
    k.layer = omega.layer;
    k.mag = omega.mag;
    k.value = Math.pow(10, log10Of(omega.add(1)) / COLLAPSE.alephOmegaRoot);
  }
  return k.value;
}

/** Returns log10 of the ℵ Power per second from an assigned count of 10^p. */
export function alephPowerLog(p: number): number {
  return p * Math.max(2, Math.sqrt(p));
}

export function unspentAlephMult(s: State): number {
  return 1 + functionCount(s) * SINGULARITY.unspentBoost;
}

function growAleph(s: State, ms: number): void {
  const c = s.collapse;
  const stuck = s.omega.active === 5;
  const root = hasAleph(s, 7) ? omegaRoot(c.omega) : 1;
  const alephPower = omegaReward(s, 5);
  const step = Math.log10(COLLAPSE.powerPerMs * ms);
  const unspent = hasFunction(s, 71) ? unspentAlephMult(s) : 1;
  const boost = hasFunction(s, 52) ? SINGULARITY.alephBoost : 1;
  for (let i = 0; i < 3; i++) {
    const now = c.power[i];
    if (now.layer === 0 && now.mag < COLLAPSE.passivePowerCap) now.fromNumber(Math.min(now.mag + ms * COLLAPSE.passivePowerPerMs, COLLAPSE.passivePowerCap));
    const p = log10Of(c.points[i]);
    if (p >= 0) {
      const lg = alephPowerLog(p) + step;
      c.power[i] = lg < 300 ? addInPlace(c.power[i], Math.pow(10, lg)) : c.power[i].add(Decimal.pow10(lg));
    }
    if (stuck) {
      c.mult[i] = OMEGA.alephStuck;
      continue;
    }
    const pw = c.power[i];
    const log = pw.layer === 0 ? Math.log10(pw.mag + 10) : log10Of(pw);
    c.mult[i] = Math.pow(log * (i === 1 ? root : 1) * (i === 2 ? unspent : 1) * boost, alephPower);
  }
}

function earnCardinals(s: State, ms: number): void {
  const c = s.collapse;
  if (hasAleph(s, 8)) {
    const most = c.mostOnce.toNumber();
    if (Number.isFinite(most)) {
      c.acc.cards += most * ms * COLLAPSE.cardinalsPerMs;
      if (c.acc.cards >= 1) {
        c.cardinals = addInPlace(c.cardinals, Math.floor(c.acc.cards));
        c.acc.cards %= 1;
      }
    } else c.cardinals = c.cardinals.add(c.mostOnce.mul(ms * COLLAPSE.cardinalsPerMs));
  }
  if (c.peak) ratchetCardinals(s);
}

/** Returns the OP at which auto-complete finishes the current Challenge. */
function autoGoal(s: State): number {
  const { completeAt, eightAt } = s.collapse.qol;
  if (s.challenge === 8) return eightGoal(s, eightAt - 1);
  return s.challenge !== NINE && completeAt > 0 ? CORE.challengeGoals[s.challenge - 1][completeAt - 1] : Infinity;
}

function quality(s: State, offline: boolean): void {
  const c = s.collapse;
  if (!milestone(s, 1.5)) return;
  if (c.qol.autoBuy && !(c.qol.ignoreEight && inChal(s, 8))) {
    const skipTen = c.qol.ignoreTen && !(inChal(s, 4) || inChal(s, 6) || s.challenge === 7);
    for (let u = 1; u <= UPGRADES.length; u++) if (u !== 10 || !skipTen) buyUpgrade(s, u);
  }
  if (c.qol.autoComplete && s.challenge > 0 && s.op >= autoGoal(s)) completeChallenge(s);
  if (c.qol.autoCollapse && !offline && c.seconds >= c.qol.collapseAfter) collapse(s);
}

/** Advances Collapse timers, Cardinals, ℵ power, Tier 3 automation, and Collapse autobuyers. */
export function stepCollapse(s: State, ms: number, offline: boolean): void {
  const c = s.collapse;
  if (!c.unlocked) return;
  c.seconds += ms / 1000;
  growAleph(s, ms);
  earnCardinals(s, ms);
  c.acc.window += ms;
  if (c.acc.window >= COLLAPSE.stepMs) {
    tierThree(s, c.acc.window);
    c.acc.window = 0;
  }
  quality(s, offline);
  if (!c.peak && atPeak(s)) c.peak = true;
}
