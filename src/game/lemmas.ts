import { PUZZLES, lemmasOf } from "../config";
import type { State } from "./state";

/** Returns the Puzzle points the solved puzzles pay, by map column. */
export function lemmasEarned(s: State): number {
  let sum = 0;
  for (const p of PUZZLES) if (s.puzzles.includes(p.id)) sum += lemmasOf(p);
  return sum;
}
