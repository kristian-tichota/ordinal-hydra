import { BASELESS, FUNCTIONS } from "../../src/config";
import { baselessLevel, hasFunction } from "../../src/game/rules";
import { buyFunction, canBuyFunction } from "../../src/game/singularity";
import type { State } from "../../src/game/state";

export type Build = readonly number[];

export const FREE_LEVEL = 3;
const BUDGET = 1e9;

/** Guide farm builds as [lowest top level, Functions in buying order]. */
export const FARM: readonly (readonly [number, Build])[] = [
  [20, [11, 22, 31]],
  [23, [11, 22, 31, 42]],
  [25, [11, 22, 32]],
  [27, [11, 22, 32, 42]],
  [31, [11, 22, 31, 32]],
  [33, [11, 22, 31, 32, 42]],
  [42, [11, 22, 32, 42, 51, 62]],
  [48, [11, 22, 31, 32, 42, 51, 52, 62]],
  [48, [11, 22, 31, 32, 42, 51, 62]],
  [59, [11, 22, 32, 42, 51, 61, 62, 71]],
];
/** Every run but a farm: everything except Function 32, which speeds the Challenge 8 drain. */
export const MAIN: Build = [11, 22, 31, 42, 51, 61, 62, 52, 71, 72, 63, 73, 23, 21, 41];
/** Markup OP at the Challenge 8 cap. */
export const OP_BUILDS: readonly Build[] = [
  [11, 22, 32, 42, 51, 52, 61, 71],
  [11, 22, 32, 42, 52],
  [11, 22, 32, 42],
];
/** Challenge 8 goal reduction. */
export const GOAL_BUILDS: readonly Build[] = [
  [11, 22, 31, 42, 51, 52, 63],
  [11, 22, 31, 42, 51, 63],
];
/** Cheaper Dark Manifold and ℵω levels. */
export const LEVELS: Build = [11, 23, 21];

/** Runs f, then restores the bought, ever, and spent Functions. */
function restoring<T>(s: State, f: () => T): T {
  const { bought, ever, spent } = s.sing;
  const out = f();
  s.sing.bought = bought;
  s.sing.ever = ever;
  s.sing.spent = spent;
  return out;
}

/** Whether only the Function budget keeps Function id from being bought. */
function onlyCost(s: State, id: number): boolean {
  const spent = s.sing.spent;
  s.sing.spent -= BUDGET;
  const ok = canBuyFunction(s, id);
  s.sing.spent = spent;
  return ok;
}

/** Buys a Function list in order, saving for the first cost-blocked entry. */
export function buyList(s: State, list: Build, save = true): number[] {
  const got: number[] = [];
  for (const id of list) {
    if (hasFunction(s, id)) continue;
    if (buyFunction(s, id)) got.push(id);
    else if (save && onlyCost(s, id)) break;
  }
  return got;
}

/** Returns the Functions a fresh respec would buy from the list. */
export function ideal(s: State, list: Build, save = true): number[] {
  return restoring(s, () => {
    s.sing.bought = baselessLevel(s) >= FREE_LEVEL ? [...BASELESS.freeFunctions] : [];
    s.sing.ever = [...s.sing.ever];
    s.sing.spent = 0;
    buyList(s, list, save);
    return s.sing.bought;
  });
}

/** Whether a fresh respec buys every Function of the build. */
export function fits(s: State, list: Build): boolean {
  const got = ideal(s, list);
  return list.every((id) => got.includes(id));
}

/** Returns the first build of the list that fits, else the last one. */
export function firstFit(s: State, builds: readonly Build[]): Build {
  return builds.find((b) => fits(s, b)) ?? builds[builds.length - 1];
}

/** Runs f with the Functions of a fresh respec into the build, then restores them. */
export function withBuild<T>(s: State, list: Build, f: () => T): T {
  return restoring(s, () => {
    const ever = s.sing.ever;
    s.sing.bought = ideal(s, list);
    s.sing.ever = [...ever, ...s.sing.bought.filter((id) => !ever.includes(id))];
    s.sing.spent = 0;
    for (const id of s.sing.bought) if (!(id === 11 || (id <= BASELESS.freeFunctionMax && baselessLevel(s) >= FREE_LEVEL))) s.sing.spent += FUNCTIONS.find((x) => x.id === id)!.cost;
    return f();
  });
}

/** Whether buying on from the current Functions also reaches every Function of the ideal set. */
export function reaches(s: State, list: Build, want: readonly number[]): boolean {
  return restoring(s, () => {
    s.sing.bought = [...s.sing.bought];
    s.sing.ever = [...s.sing.ever];
    buyList(s, list);
    return want.every((id) => s.sing.bought.includes(id));
  });
}
