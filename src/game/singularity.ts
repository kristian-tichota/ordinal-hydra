import Decimal from "break_eternity.js";
import { BASELESS, DARK, DARK_UPGRADES, FUNCTIONS, type FunctionSpec, KEY_ALEPHS, KEY_UPGRADES, SINGULARITY, VERSE } from "../config";
import { baselessLevel, completionSum, darkSacrifice, functionCount, hadFunction, has, hasAleph, hasFunction, inVerse, singLevel } from "./rules";
import type { State } from "./state";
import { functionPrice, hasVerseUpgrade, isVerseFunction, verseFunctionOpen, verseFunctions } from "./verse/rules";

export type Lever = "dm" | "m" | "nw";

const FIRST_FUNCTION = 11;

export function darkUnlocked(s: State): boolean {
  return hasAleph(s, KEY_ALEPHS.dark);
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

export function darkBase(s: State): number {
  return hasFunction(s, 31) ? DARK.manifoldBaseReduced : DARK.manifoldBase;
}

/** Returns the decrementy exponent the next Dark Manifold needs: to exceed it, or to reach it in Max Mode. */
export function darkManifoldNeed(s: State): number {
  return (s.dark.manifolds + (s.dark.max ? 1 : 0)) * Math.log10(darkBase(s));
}

/** Returns the Dark Manifolds Max Mode sets from the current decrementy. */
export function mostDarkManifolds(s: State): number {
  return Math.floor(s.decrementy / Math.log10(darkBase(s)));
}

/** Whether the Dark Manifold button gains one, or in Max Mode raises the count. */
export function canGetDarkManifolds(s: State): boolean {
  if (!darkUnlocked(s) || inVerse(s)) return false;
  return s.dark.max ? mostDarkManifolds(s) > s.dark.manifolds : s.decrementy > darkManifoldNeed(s);
}

export function getDarkManifolds(s: State): boolean {
  if (!canGetDarkManifolds(s)) return false;
  s.dark.manifolds = s.dark.max ? Math.max(s.dark.manifolds, mostDarkManifolds(s)) : s.dark.manifolds + 1;
  return true;
}

export function singularityUnlocked(s: State): boolean {
  return has(s, KEY_UPGRADES.singularity);
}

export function darkLevelCost(s: State, reduced = hasFunction(s, 23)): Decimal {
  return new Decimal(SINGULARITY.darkCost * Math.pow(reduced ? SINGULARITY.darkBaseReduced : SINGULARITY.darkBase, s.sing.dm));
}

export function omegaLevelCost(s: State, reduced = hasFunction(s, 21)): Decimal {
  return Decimal.pow(reduced ? SINGULARITY.omegaBaseReduced : SINGULARITY.omegaBase, s.sing.nw).mul(SINGULARITY.omegaCost);
}

export function singularityCost(s: State, lever: Lever): Decimal {
  if (lever === "m") return new Decimal(s.sing.m + 1);
  return lever === "dm" ? darkLevelCost(s) : omegaLevelCost(s);
}

/** Returns the Dark Manifolds not yet consumed by Singularity levels. */
export function darkHeld(s: State): number {
  return s.dark.manifolds - darkSacrifice(s);
}

export function canRaise(s: State, lever: Lever): boolean {
  if (!singularityUnlocked(s) || inVerse(s)) return false;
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

function functionSpec(id: number): FunctionSpec {
  return FUNCTIONS.find((f) => f.id === id)!;
}

/** Whether Function id is shown: once a prerequisite was owned, and inside only Functions 81 and up. */
export function functionVisible(s: State, id: number): boolean {
  const verse = inVerse(s);
  if (verse && !isVerseFunction(id)) return false;
  return id === FIRST_FUNCTION || (verse && id === VERSE.firstFunction) || functionSpec(id).after.some((p) => hadFunction(s, p));
}

export function freeFunction(s: State, id: number): boolean {
  return id === FIRST_FUNCTION || (id <= BASELESS.freeFunctionMax && baselessLevel(s) >= 3);
}

export function functionOpen(s: State, f: FunctionSpec): boolean {
  const { id } = f;
  if (!functionsUnlocked(s) || f.locked) return false;
  if (hasFunction(s, id)) return true;
  if (inVerse(s)) return isVerseFunction(id) && verseFunctionOpen(s, f);
  if (freeFunction(s, id)) return true;
  if (s.omega.active === 6) return false;
  if (id !== FIRST_FUNCTION && id !== VERSE.firstFunction && !f.after.some((p) => hasFunction(s, p))) return false;
  if (f.functions !== undefined && singLevel(s) < f.functions) return false;
  if (f.verseUpgrade !== undefined && !hasVerseUpgrade(s, f.verseUpgrade)) return false;
  if (f.fractalShifts !== undefined && s.verse.shifts < f.fractalShifts) return false;
  if (f.completions !== undefined && completionSum(s) < f.completions) return false;
  if (f.achievements !== undefined && s.records.achievements.length < f.achievements) return false;
  return f.fbps === undefined || s.collapse.bestFbps >= f.fbps;
}

export function canBuyFunction(s: State, id: number): boolean {
  const f = functionSpec(id);
  if (hasFunction(s, id) || !functionOpen(s, f)) return false;
  if (inVerse(s)) return verseFunctions(s).gte(functionPrice(id));
  return freeFunction(s, id) || functionCount(s) >= f.cost;
}

export function buyFunction(s: State, id: number): boolean {
  if (!canBuyFunction(s, id)) return false;
  if (!inVerse(s) && !freeFunction(s, id)) s.sing.spent += functionSpec(id).cost;
  s.sing.bought.push(id);
  if (!hadFunction(s, id)) s.sing.ever.push(id);
  return true;
}
