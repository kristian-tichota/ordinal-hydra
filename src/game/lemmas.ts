import { LEMMAS_BY_COLUMN, PUZZLES } from "../config";
import type { State } from "./state";

/** Returns the Lemmas the solved puzzles pay, by map column. */
export function lemmasEarned(s: State): number {
  let sum = 0;
  for (const p of PUZZLES) if (s.puzzles.includes(p.id)) sum += LEMMAS_BY_COLUMN[Math.min(LEMMAS_BY_COLUMN.length - 1, Math.floor(p.at[0]))] ?? 0;
  return sum;
}
