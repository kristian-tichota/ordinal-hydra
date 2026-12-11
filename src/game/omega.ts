import { BASELESS, DARK_UPGRADES, FUNCTIONS, INCREMENTY_UPGRADES, KEY_UPGRADES, OMEGA } from "../config";
import { buyIncrementy, collapse, manifold, resetCollapse } from "./actions";
import { base, baselessLevel, has, hasFunction, inChal, inVerse, incrementyMult, manifoldGoal, omegaComp, singLevel } from "./rules";
import { buyDark, buyFunction, getDarkManifolds, raiseSingularity } from "./singularity";
import type { State } from "./state";

export function omegaUnlocked(s: State): boolean {
  return has(s, KEY_UPGRADES.omega);
}

/** Whether Omega Challenge n opens; 4 to 6 need a best of 5e8 Factor Boosts/s. */
export function omegaOpen(s: State, n: number): boolean {
  return omegaUnlocked(s) && n >= 1 && n <= OMEGA.goals.length && (n <= 3 || s.collapse.bestFbps >= OMEGA.secondSetFbps);
}

/** Enters Omega Challenge n; Omega Challenge 1 takes two distinct Challenges from 1 to 8. */
export function canEnterOmega(s: State, n: number, pair: readonly number[] = [0, 0]): boolean {
  if (inVerse(s) || s.omega.active !== 0 || !omegaOpen(s, n)) return false;
  return n !== OMEGA.pairChallenge || (pair[0] >= 1 && pair[0] <= OMEGA.pairMax && pair[1] >= 1 && pair[1] <= OMEGA.pairMax && pair[0] !== pair[1]);
}

export function enterOmega(s: State, n: number, pair: readonly number[] = [0, 0]): boolean {
  if (!canEnterOmega(s, n, pair)) return false;
  if (s.omega.collapseFirst) collapse(s);
  s.omega.stash = s.iups[1];
  s.iups[1] = 0;
  s.sing.bought = [];
  s.sing.spent = 0;
  resetCollapse(s);
  s.boosts = 0;
  s.omega.active = n;
  s.omega.pair = n === OMEGA.pairChallenge ? [pair[0], pair[1]] : [0, 0];
  return true;
}

export function exitOmega(s: State): boolean {
  if (inVerse(s) || s.omega.active === 0) return false;
  resetCollapse(s);
  s.boosts = 0;
  s.omega.active = 0;
  s.omega.pair = [0, 0];
  s.iups[1] = s.omega.stash;
  return true;
}

export function respecFunctions(s: State): boolean {
  if (s.baseless.points < BASELESS.respecCost) return false;
  s.baseless.points -= BASELESS.respecCost;
  s.sing.bought = baselessLevel(s) >= 3 ? [...BASELESS.freeFunctions] : [];
  s.sing.spent = 0;
  return true;
}

/** Buys every affordable Singularity Function in list order. */
export function buyMaxFunctions(s: State): boolean {
  if (s.baseless.points < BASELESS.buyMaxCost) return false;
  s.baseless.points -= BASELESS.buyMaxCost;
  for (const f of FUNCTIONS) buyFunction(s, f.id);
  return true;
}

/** Raises Dark Manifold and ℵω levels fully and moves every Manifold into the level. */
export function maximizeSingularity(s: State): boolean {
  if (baselessLevel(s) < 2 || inVerse(s)) return false;
  while (raiseSingularity(s, "dm"));
  while (raiseSingularity(s, "nw"));
  s.sing.m = s.manifolds;
  return true;
}

/** Sets the Manifold share of the Singularity, between −(dm + nw) and the Manifold count. */
export function setManifoldLevel(s: State, m: number): boolean {
  if (baselessLevel(s) < 2 || inVerse(s)) return false;
  s.sing.m = Math.max(-(s.sing.dm + s.sing.nw), Math.min(s.manifolds, Math.round(m)));
  return true;
}

function pinLevelOne(s: State): void {
  s.sing.m -= singLevel(s) - 1;
}

export function singularityToOne(s: State): boolean {
  if (baselessLevel(s) < 2 || inVerse(s)) return false;
  pinLevelOne(s);
  return true;
}

/** Returns Omega Challenge n's live reward: Challenge 8 completions, the doubling, or an exponent. */
export function omegaReward(s: State, n: number): number {
  const c = omegaComp(s, n);
  if (n === 1) return c < 1 ? 0 : Math.min(Math.max(s.baseless.mostEight, s.completions[7], OMEGA.eightFloor), Math.floor(Math.pow(c, OMEGA.firstReward) * 3));
  if (n === 2) return 2 + c;
  if (n === 3) return Math.pow(0.5, c);
  if (n === 4) return 1 / (1 + c);
  if (n === 5) return Math.max(1, 2 - Math.exp(0.5 - 0.5 * c));
  return Math.max(1, Math.sqrt(Math.min(c, OMEGA.incrementyCap)));
}

function firstReward(s: State): void {
  if (omegaComp(s, 1) < 1) return;
  for (let i = 0; i < 7; i++) s.completions[i] = 3;
  s.baseless.mostEight = Math.max(s.baseless.mostEight, s.completions[7]);
  s.completions[7] = Math.max(s.completions[7], omegaReward(s, 1));
}

function autobuy(s: State): void {
  for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) while (buyIncrementy(s, i));
  for (let i = 0; i < DARK_UPGRADES.length; i++) while (buyDark(s, i));
  if (s.decrementy > 0) {
    const max = s.dark.max;
    s.dark.max = true;
    getDarkManifolds(s);
    s.dark.max = max;
  }
  while (incrementyMult(s) >= manifoldGoal(s) && manifold(s));
}

/** Pays one Refund Point per elapsed second. */
export function earnRefundPoints(s: State, ms: number): void {
  const b = s.baseless;
  b.pointMs += ms;
  if (b.pointMs >= BASELESS.pointMs) {
    b.points += Math.floor(b.pointMs / BASELESS.pointMs);
    b.pointMs %= BASELESS.pointMs;
  }
}

/** Advances Omega Challenge records and rewards, Refund Points, Challenge 4 records, and Baseless automation. */
export function stepOmega(s: State, ms: number): void {
  const o = s.omega;
  const level = baselessLevel(s);
  if (level >= 1) earnRefundPoints(s, ms);
  if (level >= 3) for (const id of BASELESS.freeFunctions) if (!hasFunction(s, id)) s.sing.bought.push(id);
  firstReward(s);
  if (o.active === 6) pinLevelOne(s);
  if (o.active > 0 && s.incrementy.gt(o.best[o.active - 1])) o.best[o.active - 1].fromDecimal(s.incrementy);
  if (base(s) === BASELESS.base && inChal(s, 4) && s.ord > s.baseless.mostChal4) s.baseless.mostChal4 = s.ord;
  if (level >= 4) autobuy(s);
}

