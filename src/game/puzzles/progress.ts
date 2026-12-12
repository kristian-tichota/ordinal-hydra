import { PUZZLES, type PuzzleSpec } from "../../config";
import { gateMet } from "../arena";
import type { State } from "../state";

const PREVIEW = typeof location !== "undefined" && new URLSearchParams(location.search).has("puzzles");
const BY_ID = new Map(PUZZLES.map((p) => [p.id, p]));

/** Returns whether a puzzle is solved, or main progress shows it and every prerequisite on the map. */
export function puzzleShown(s: State, spec: PuzzleSpec): boolean {
  return PREVIEW || s.puzzles.includes(spec.id) || (gateMet(s, spec.gate) && spec.after.every((id) => puzzleShown(s, BY_ID.get(id)!)));
}

/** Returns whether a puzzle can be entered: it is shown and every prerequisite is solved. */
export function puzzleOpen(s: State, spec: PuzzleSpec): boolean {
  return PREVIEW || (puzzleShown(s, spec) && spec.after.every((id) => s.puzzles.includes(id)));
}

/** Returns the next open unsolved puzzle, preferring direct dependents of currentId. */
export function nextPuzzle(s: State, currentId?: string): PuzzleSpec | null {
  const open = PUZZLES.filter((p) => p.id !== currentId && !s.puzzles.includes(p.id) && puzzleOpen(s, p));
  return (currentId ? open.find((p) => p.after.includes(currentId)) : undefined) ?? open[0] ?? null;
}
