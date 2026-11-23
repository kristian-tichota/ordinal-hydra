import { MILESTONES, type MilestoneGoal, OPPONENTS, PUZZLES, type PuzzleSpec, TOYS, type ToyId } from "../config";
import { BHO, PSI_START } from "../math/psi";
import { base, psiMode } from "./rules";
import type { State } from "./state";

const POW: Readonly<Record<"2" | "3" | "w" | "w+1", (b: number) => number>> = { "2": () => 2, "3": () => 3, w: (b) => b, "w+1": (b) => b + 1 };

const group = (pick: (p: PuzzleSpec) => boolean): readonly string[] => PUZZLES.filter(pick).map((p) => p.id);
const CONTESTS = group((p) => p.kind === "contest");
const ARMED = group((p) => p.kind === "arms");
const CROWNED = group((p) => p.gate.psi === true);

const solved = (s: State, ids: readonly string[]): boolean => ids.length > 0 && ids.every((id) => s.puzzles.includes(id));

const FEATS: Readonly<Record<ToyId, (s: State) => boolean>> = {
  ball: (s) => solved(s, CONTESTS),
  bubbles: (s) => solved(s, ARMED),
  hoop: (s) => OPPONENTS.every((o) => s.arena.tiers[o.id] >= o.tiers.length),
  kite: (s) => solved(s, CROWNED),
  top: (s) => OPPONENTS.every((o) => s.arena.psiTiers[o.id] >= o.psiTiers.length),
};

const REACHABLE = MILESTONES.filter((m) => m.at !== null).length;

/** Tests whether the live ordinal has reached a milestone's first ordinal. */
export function goalMet(s: State, at: MilestoneGoal): boolean {
  const psi = psiMode(s);
  if ("pow" in at) {
    const b = base(s);
    return psi || s.ord >= b ** POW[at.pow](b);
  }
  if ("mark" in at) return psi && s.ord >= PSI_START * 3 ** at.mark;
  return psi && s.ord >= BHO;
}

export function toyEarned(s: State, id: ToyId): boolean {
  return FEATS[id](s);
}

/** Records newly reached milestones and newly earned toys. */
export function stepPlayground(s: State): void {
  const p = s.playground;
  if (p.milestones.length < REACHABLE) {
    for (const m of MILESTONES) if (m.at !== null && !p.milestones.includes(m.id) && goalMet(s, m.at)) p.milestones.push(m.id);
  }
  if (p.toys.length < TOYS.length) {
    for (const t of TOYS) if (!p.toys.includes(t.id) && FEATS[t.id](s)) p.toys.push(t.id);
  }
}
