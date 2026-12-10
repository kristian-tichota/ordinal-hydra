import { MILESTONES, type MilestoneGoal, OPPONENTS, PUZZLES, type PuzzleSpec, TOYS, type ToyId } from "../config";
import { BHO, PSI_START } from "../math/psi";
import { base, psiMode } from "./rules";
import type { State } from "./state";

/** Factor Shifts after which the Playground opens. */
const OPEN_SHIFTS = 2;

const POW: Readonly<Record<"2" | "3" | "w" | "w+1", (b: number) => number>> = { "2": () => 2, "3": () => 3, w: (b) => b, "w+1": (b) => b + 1 };

const ROW = 10;

/** First-row achievement proving a milestone and all before it in an earlier session. */
const RECORDED: Readonly<Record<string, number>> = { exponential: 3, tower: 4, ackermann: 4, graham: 5, "kirby-paris": 5, feferman: 6, "ackermann-ordinal": 6, tree: 8, bho: 8 };

const group = (pick: (p: PuzzleSpec) => boolean): readonly string[] => PUZZLES.filter(pick).map((p) => p.id);
const CONTESTS = group((p) => p.kind === "contest");
const ARMED = group((p) => p.kind === "arms");

const solved = (s: State, ids: readonly string[]): boolean => ids.length > 0 && ids.every((id) => s.puzzles.includes(id));

const FEATS: Readonly<Record<ToyId, (s: State) => boolean>> = {
  ball: (s) => s.puzzles.length > 0,
  bubbles: (s) => solved(s, ARMED),
  hoop: (s) => solved(s, CONTESTS),
  kite: (s) => OPPONENTS.every((o) => s.arena.tiers[o.id] >= o.tiers.length),
  top: (s) => s.collapse.unlocked,
};

const REACHABLE = MILESTONES.filter((m) => m.at !== null).length;

/** Whether the hydra has passed ψ(Ω), the Kirby–Paris limit, which opens the slow-growing counter. */
export function slowCounterOpen(s: State): boolean {
  return s.playground.milestones.includes("kirby-paris");
}

export function playgroundOpen(s: State): boolean {
  return s.best.shifts >= OPEN_SHIFTS;
}

/** Returns a milestone's stored first ordinal: base 10 below the ψ jump, else ψ scale. */
export function firstOrd(at: MilestoneGoal): number {
  if ("pow" in at) return 10 ** POW[at.pow](10);
  return "mark" in at ? PSI_START * 3 ** at.mark : BHO;
}

/** Tests whether the live ordinal has reached a milestone's first ordinal. */
function goalMet(s: State, at: MilestoneGoal): boolean {
  const psi = psiMode(s);
  if ("pow" in at) {
    const b = base(s);
    return psi || s.ord >= b ** POW[at.pow](b);
  }
  return psi && s.ord >= firstOrd(at);
}

/** Records newly reached milestones, from the live ordinal or from achievements, and newly earned toys. */
export function stepPlayground(s: State): void {
  const p = s.playground;
  if (p.milestones.length < REACHABLE) {
    let record = 0;
    for (const a of s.records.achievements) if (a <= ROW && a > record) record = a;
    for (const m of MILESTONES) {
      if (m.at === null || p.milestones.includes(m.id)) continue;
      if (goalMet(s, m.at) || record >= (RECORDED[m.id] ?? Infinity)) p.milestones.push(m.id);
    }
  }
  if (p.toys.length < TOYS.length) {
    for (const t of TOYS) if (!p.toys.includes(t.id) && FEATS[t.id](s)) p.toys.push(t.id);
  }
}
