import Decimal from "break_eternity.js";
import { BASELESS, DARK, DARK_UPGRADES, FUNCTIONS, FunctionSpec, SINGULARITY, VERSE } from "../config";
import { baselessLevel, completionSum, functionCount, has, hasAleph, hasFunction, inVerse, singLevel } from "./rules";
import type { State } from "./state";
import { canBuyVerseFunction, isVerseFunction } from "./verse/rules";

export type Lever = "dm" | "m" | "nw";

const DARK_ALEPH = 3;
const SINGULARITY_UPGRADE = 20;
const FIRST_FUNCTION = 11;

export function darkUnlocked(s: State): boolean {
  return hasAleph(s, DARK_ALEPH);
}

/** Returns the decrementy exponent the next level of a Dark Upgrade needs. */
export function darkCost(s: State, i: number): number {
  return Math.pow(DARK.costBases[i], s.dark.ups[i] + 1);
}

export function canBuyDark(s: State, i: number): boolean {
  return darkUnlocked(s) && !inVerse(s) && i < DARK_UPGRADES.length && s.decrementy >= darkCost(s, i);
}

/** Raises a Dark Upgrade; decrementy is a threshold and is not spent. */
export function buyDark(s: State, i: number): boolean {
  if (!canBuyDark(s, i)) return false;
  s.dark.ups[i]++;
  return true;
}

function darkBase(s: State): number {
  return hasFunction(s, 31) ? DARK.manifoldBaseReduced : DARK.manifoldBase;
}

/** Returns the decrementy exponent that the next Dark Manifold must exceed. */
export function darkManifoldNeed(s: State): number {
  return s.dark.manifolds * Math.log10(darkBase(s));
}

export function canGetDarkManifolds(s: State): boolean {
  return darkUnlocked(s) && !inVerse(s) && s.decrementy > darkManifoldNeed(s);
}

export function getDarkManifolds(s: State): boolean {
  if (!canGetDarkManifolds(s)) return false;
  const most = Math.floor(s.decrementy / Math.log10(darkBase(s)));
  s.dark.manifolds = s.dark.max ? Math.max(s.dark.manifolds, most) : s.dark.manifolds + 1;
  return true;
}

export function singularityUnlocked(s: State): boolean {
  return has(s, SINGULARITY_UPGRADE);
}

/** Returns what the next level costs: Dark Manifolds to hold, Manifolds to hold, or ℵω to spend. */
export function singularityCost(s: State, lever: Lever): Decimal {
  if (lever === "m") return new Decimal(s.sing.m + 1);
  if (lever === "dm") return new Decimal(SINGULARITY.darkCost * Math.pow(hasFunction(s, 23) ? SINGULARITY.darkBaseReduced : SINGULARITY.darkBase, s.sing.dm));
  return Decimal.pow(hasFunction(s, 21) ? SINGULARITY.omegaBaseReduced : SINGULARITY.omegaBase, s.sing.nw).mul(SINGULARITY.omegaCost);
}

/** Returns the Dark Manifolds not yet consumed by Singularity levels. */
export function darkHeld(s: State): number {
  return hasFunction(s, 11) ? s.dark.manifolds : s.dark.manifolds - (Math.pow(DARK.sacrificeBase, s.sing.dm) - 1) * DARK.sacrificeScale;
}

export function canRaise(s: State, lever: Lever): boolean {
  if (!singularityUnlocked(s) || (lever === "m" && inVerse(s))) return false;
  const cost = singularityCost(s, lever);
  if (lever === "dm") return cost.lte(darkHeld(s));
  if (lever === "m") return cost.lte(s.manifolds);
  return s.collapse.omega.gte(cost);
}

export function raiseSingularity(s: State, lever: Lever): boolean {
  if (!canRaise(s, lever)) return false;
  if (lever === "nw") s.collapse.omega = s.collapse.omega.sub(singularityCost(s, lever));
  s.sing[lever]++;
  return true;
}

/** Lowers the level by one in exchange for a Manifold. */
export function lowerSingularity(s: State): boolean {
  if (!singularityUnlocked(s) || singLevel(s) < 2 || inVerse(s)) return false;
  s.sing.m--;
  return true;
}

export function functionsUnlocked(s: State): boolean {
  return s.sing.most >= SINGULARITY.functionsAt;
}

export function functionSpec(id: number): FunctionSpec {
  return FUNCTIONS.find((f) => f.id === id)!;
}

/** Whether Function id is shown: main Functions outside the Incrementyverse, Functions 81 and up inside. */
export function functionVisible(s: State, id: number): boolean {
  if (isVerseFunction(id) !== inVerse(s)) return false;
  return id === FIRST_FUNCTION || id === VERSE.firstFunction || functionSpec(id).after.some((p) => s.sing.ever.includes(p));
}

function freeFunction(s: State, id: number): boolean {
  return id === FIRST_FUNCTION || (id <= BASELESS.freeFunctionMax && baselessLevel(s) >= 3);
}

export function canBuyFunction(s: State, id: number): boolean {
  const f = functionSpec(id);
  if (!functionsUnlocked(s) || f.locked || hasFunction(s, id) || isVerseFunction(id) !== inVerse(s)) return false;
  if (inVerse(s)) return canBuyVerseFunction(s, f);
  if (freeFunction(s, id)) return true;
  if (s.omega.active === 6 || functionCount(s) < f.cost) return false;
  if (id !== FIRST_FUNCTION && !f.after.some((p) => hasFunction(s, p))) return false;
  if (f.completions !== undefined && completionSum(s) < f.completions) return false;
  if (f.achievements !== undefined && s.records.achievements.length < f.achievements) return false;
  return f.fbps === undefined || s.collapse.bestFbps >= f.fbps;
}

export function buyFunction(s: State, id: number): boolean {
  if (!canBuyFunction(s, id)) return false;
  if (!inVerse(s) && !(id <= BASELESS.freeFunctionMax && baselessLevel(s) >= 3)) s.sing.spent += functionSpec(id).cost;
  s.sing.bought.push(id);
  if (!s.sing.ever.includes(id)) s.sing.ever.push(id);
  return true;
}
