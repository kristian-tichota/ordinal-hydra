import type { State } from "../../../src/game/state";

/** A condition a forked player plays until, as plain data a worker thread can receive. */
export type Goal = { kind: "boost"; boosts: number; capped: boolean } | { kind: "complete"; c: number; done: number };

/** Whether the state meets the goal: a Factor Boost past a count (or the peak when capped), or a completion past a count. */
export function reached(g: Goal, s: State): boolean {
  return g.kind === "boost" ? s.boosts > g.boosts || (g.capped && s.collapse.peak) : s.completions[g.c - 1] > g.done;
}
