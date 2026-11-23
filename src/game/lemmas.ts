import { LEMMAS_BY_COLUMN, PUZZLES, THEOREMS } from "../config";
import type { State } from "./state";

/** Returns the Lemmas the solved puzzles pay, by map column. */
export function lemmasEarned(s: State): number {
  let sum = 0;
  for (const p of PUZZLES) if (s.puzzles.includes(p.id)) sum += LEMMAS_BY_COLUMN[Math.min(LEMMAS_BY_COLUMN.length - 1, Math.floor(p.at[0]))] ?? 0;
  return sum;
}

function held(i: number, level: number): number {
  let sum = 0;
  for (let k = 0; k < level; k++) sum += THEOREMS[i]?.costs[k] ?? 0;
  return sum;
}

/** Returns the Lemmas not held in Theorems. */
export function lemmas(s: State): number {
  let sum = 0;
  for (let i = 0; i < THEOREMS.length; i++) sum += held(i, s.theorems[i] ?? 0);
  return lemmasEarned(s) - sum;
}

export function raiseTheorem(s: State, i: number): boolean {
  const cost = THEOREMS[i]?.costs[s.theorems[i] ?? 0];
  if (cost === undefined || lemmas(s) < cost) return false;
  s.theorems[i]++;
  return true;
}

/** Lowers Theorem i by a level; its Lemmas return at once. */
export function lowerTheorem(s: State, i: number): boolean {
  if (!(s.theorems[i] > 0)) return false;
  s.theorems[i]--;
  return true;
}
