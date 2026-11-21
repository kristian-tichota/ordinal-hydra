import { CORE, INCREMENTY_UPGRADES, UPGRADES } from "../config";
import { BHO } from "../math/psi";
import { hasPerk } from "./arena";
import { autoCost, base, boostBulk, boosters, canMarkup, challengeGoal, completionSum, factorCost, has, inChal, incrementyCost, incrementyMult, manifoldGoal, markupGain, ordPoints, shiftAllowed, shiftCost } from "./rules";
import type { State } from "./state";

function limitsClicks(s: State): boolean {
  return inChal(s, 6) || s.challenge === 8;
}

export function successor(s: State, manual = false): boolean {
  if (manual) {
    if (s.clicksLeft < 0.5) return false;
    if (limitsClicks(s)) s.clicksLeft--;
  }
  const b = base(s);
  if (s.ord % b === b - 1) {
    s.over++;
    if (manual && s.settings.perkSmartMax && hasPerk(s, "smartMax")) maximize(s);
  } else {
    s.ord++;
  }
  return true;
}

export function canMaximize(s: State): boolean {
  const b = base(s);
  return s.ord % b === b - 1 && s.over >= 1;
}

/** Fuses the full last digit upward without changing the Hardy number. */
export function maximize(s: State): boolean {
  if (!canMaximize(s)) return false;
  const b = base(s);
  s.ord -= b - 1;
  s.over += b - 1;
  do {
    s.over -= Math.ceil((s.over + b) / 2 - 0.1);
    s.ord += b;
  } while (s.over + b >= b * 2 && s.ord % b ** 2 !== 0);
  if (s.ord % b ** 2 !== 0) s.ord += s.over;
  s.over = 0;
  return true;
}

function resetRun(s: State): void {
  s.ord = 0;
  s.over = 0;
  s.op = 0;
  s.succAuto = 0;
  s.limAuto = 0;
  s.acc.succ = 0;
  s.acc.lim = 0;
  s.acc.max = 0;
  s.acc.markup = 0;
  s.clicksLeft = CORE.manualClicks;
  s.dynamic = 1;
  s.decrementy = 0;
  s.run.ms = 0;
  s.run.bestRate = 0;
}

function resetBoost(s: State): void {
  resetRun(s);
  s.shifts = 0;
  s.factors = [];
  s.challenge = 0;
  s.incrementy = 0;
}

export function markup(s: State): boolean {
  if (!canMarkup(s)) return false;
  const pending = ordPoints(s.ord, base(s), s.over);
  if (pending >= CORE.overflowOp) {
    s.op = Math.max(s.op, pending);
  } else {
    if (limitsClicks(s)) s.op = 0;
    s.op += markupGain(s);
  }
  s.op = Math.min(s.op, BHO);
  s.ord = 0;
  s.over = 0;
  s.markupUnlocked = true;
  s.dynamic = 1;
  s.decrementy = 0;
  s.acc.succ = 0;
  s.acc.lim = 0;
  s.clicksLeft = CORE.manualClicks;
  s.run.ms = 0;
  s.run.bestRate = 0;
  s.best.markups++;
  return true;
}

function buyAuto(s: State, key: "succAuto" | "limAuto"): boolean {
  if (s.op > CORE.overflowOp && !inChal(s, 1)) {
    if (s[key] === s.op) return false;
    s[key] = s.op;
    return true;
  }
  const cost = autoCost(s, s[key]);
  if (s.op < cost) return false;
  s.op -= cost;
  s[key]++;
  return true;
}

export const buySucc = (s: State): boolean => buyAuto(s, "succAuto");
export const buyLim = (s: State): boolean => buyAuto(s, "limAuto");

function bulkAuto(s: State, key: "succAuto" | "limAuto"): void {
  const next = CORE.autoCost * Math.pow(2, s[key]);
  const n = Math.floor(Math.log2(1 + s.op / next));
  if (n <= 0) return;
  s.op = Math.max(0, s.op - (Math.pow(2, n) - 1) * next);
  s[key] += n;
}

export function buyFactor(s: State, i: number): boolean {
  if (inChal(s, 2) || i >= s.factors.length) return false;
  const cost = factorCost(i, s.factors[i]);
  if (s.op < cost) return false;
  if (s.op < CORE.overflowOp) s.op -= cost;
  s.factors[i]++;
  return true;
}

export function maxFactors(s: State): void {
  if (inChal(s, 2)) return;
  if (s.factors.length >= 7 && s.op >= 1e257) {
    s.factors = [...CORE.factorMax];
    return;
  }
  for (let i = 0; i < s.factors.length; i++) while (buyFactor(s, i));
}

export function maxAll(s: State): void {
  if (s.succAuto === 0) buySucc(s);
  if (s.limAuto === 0) buyLim(s);
  maxFactors(s);
  buySucc(s);
  buyLim(s);
  if (inChal(s, 1) || s.op >= CORE.overflowOp) return;
  bulkAuto(s, "succAuto");
  bulkAuto(s, "limAuto");
}

function headStart(s: State): void {
  if (!hasPerk(s, "headStart")) return;
  s.succAuto = 1;
  s.limAuto = 1;
}

export function factorShift(s: State): boolean {
  if (s.op < shiftCost(s) || !shiftAllowed(s)) return false;
  if (s.shifts < 7) {
    resetRun(s);
    s.shifts++;
    s.factors = new Array<number>(s.shifts).fill(0);
    s.best.shifts = Math.max(s.best.shifts, s.shifts);
    headStart(s);
    return true;
  }
  s.boostUnlocked = true;
  s.boosts++;
  resetBoost(s);
  return true;
}

export function canBoost(s: State): boolean {
  return s.boostUnlocked && s.challenge === 0 && boostBulk(s) > 0;
}

export function factorBoost(s: State): boolean {
  if (!canBoost(s)) return false;
  s.boosts += boostBulk(s);
  resetBoost(s);
  return true;
}

function stripUpgrades(s: State): void {
  s.upgrades = s.upgrades.filter((u) => UPGRADES[u - 1].free);
}

export function refund(s: State): void {
  stripUpgrades(s);
  resetBoost(s);
}

export function upgradeAvailable(s: State, u: number): boolean {
  const spec = UPGRADES[u - 1];
  if (has(s, u) || spec.locked || boosters(s) < spec.cost) return false;
  if (inChal(s, 6) || s.challenge === 8) return false;
  if (spec.completions && completionSum(s) < spec.completions) return false;
  return u <= 4 || has(s, u - 4);
}

export function buyUpgrade(s: State, u: number): boolean {
  if (!upgradeAvailable(s, u)) return false;
  s.upgrades.push(u);
  if (u === 9 || u === 10) {
    s.ord = 0;
    s.over = 0;
  }
  return true;
}

export function canEnter(s: State, c: number): boolean {
  return has(s, 4) && s.challenge === 0 && s.completions[c - 1] < 3;
}

export function enterChallenge(s: State, c: number): boolean {
  if (!canEnter(s, c)) return false;
  if (c === 8) stripUpgrades(s);
  resetBoost(s);
  s.challenge = c;
  return true;
}

export function exitChallenge(s: State): boolean {
  if (s.challenge === 0) return false;
  resetBoost(s);
  return true;
}

export function canComplete(s: State): boolean {
  return s.challenge > 0 && s.op >= challengeGoal(s);
}

export function completeChallenge(s: State): boolean {
  if (!canComplete(s)) return false;
  s.completions[s.challenge - 1]++;
  resetBoost(s);
  return true;
}

export function incrementyAvailable(s: State, i: number): boolean {
  if (!has(s, i < 3 ? 8 : 12)) return false;
  if (!INCREMENTY_UPGRADES[i].repeat && s.iups[i] > 0) return false;
  return s.incrementy >= incrementyCost(s, i);
}

export function buyIncrementy(s: State, i: number): boolean {
  if (!incrementyAvailable(s, i)) return false;
  s.incrementy -= incrementyCost(s, i);
  s.iups[i]++;
  return true;
}

export function maxIncrementy(s: State): void {
  let bought = true;
  while (bought) {
    bought = false;
    for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) bought = buyIncrementy(s, i) || bought;
  }
}

export function canManifold(s: State): boolean {
  return has(s, 12) && incrementyMult(s) >= manifoldGoal(s);
}

export function manifold(s: State): boolean {
  if (!canManifold(s)) return false;
  s.incrementy = 0;
  s.manifolds++;
  return true;
}
