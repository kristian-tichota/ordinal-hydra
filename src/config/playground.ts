import type { ToyId } from "./glyphs";

/** The first ordinal of a milestone: ω to a power in the current base, a ψ mark index, or the BHO. */
export type MilestoneGoal = { pow: "2" | "3" | "w" | "w+1" } | { mark: number } | { bho: true };

/** A hydra milestone; sizes count from the starting counter n under r(n) = n and from n₀ under r(n) = c. */
export interface MilestoneSpec {
  id: string;
  name: string;
  /** Ordinal notation in HTML. */
  ord: string;
  /** Second name of the ordinal, or "". */
  alias: string;
  /** Root children in the label-digit notation of puzzles; null where a label exceeds a digit. */
  hydra: string | null;
  /** Null until the hydra can climb past the BHO. */
  at: MilestoneGoal | null;
  /** Count under r(n) = n. */
  fast: string;
  /** Count under r(n) = c. */
  steady: string;
  /** Hydra at which r(n) = c reaches the size of r(n) = n here; "" where both rules agree. */
  same: string;
}

const W2 = "Ω<sub>2</sub>";

export const MILESTONES: readonly MilestoneSpec[] = [
  { id: "exponential", name: "Exponential", ord: "ω<sup>2</sup>", alias: "", hydra: "0(00)", at: { pow: "2" }, fast: "n·2<sup>n</sup>", steady: "n₀ + c<sup>2</sup>", same: "ω<sup>ω</sup>" },
  { id: "tower", name: "Tower", ord: "ω<sup>3</sup>", alias: "", hydra: "0(000)", at: { pow: "3" }, fast: "≥ 2↑↑n", steady: "n₀ + c<sup>3</sup>", same: "ε<sub>0</sub>" },
  { id: "ackermann", name: "Ackermann function", ord: "ω<sup>ω</sup>", alias: "", hydra: "0(0(0))", at: { pow: "w" }, fast: "≈ A(n, n)", steady: "n₀ + c<sup>c</sup>", same: "ψ(Ω<sup>ω</sup>)" },
  { id: "graham", name: "Graham's number", ord: "ω<sup>ω+1</sup>", alias: "", hydra: "0(0(0)0)", at: { pow: "w+1" }, fast: "H(64) > G(64)", steady: "n₀ + c<sup>c+1</sup>", same: "ψ(Ω<sup>ω+1</sup>)" },
  { id: "kirby-paris", name: "Kirby–Paris hydra", ord: "ψ(Ω)", alias: "ε<sub>0</sub>", hydra: "0(1)", at: { mark: 0 }, fast: "Goodstein; PA cannot prove it dies", steady: "≈ n₀ + c↑↑c", same: "BHO" },
  { id: "feferman", name: "Feferman–Schütte", ord: "ψ(Ω<sup>Ω</sup>)", alias: "Γ<sub>0</sub>", hydra: "0(1(1(1)))", at: { mark: 3 }, fast: "Limit of predicativity", steady: "≈ A(c, c)", same: `ψ(${W2}<sup>${W2}</sup>)` },
  { id: "ackermann-ordinal", name: "Ackermann ordinal", ord: "ψ(Ω<sup>Ω<sup>2</sup></sup>)", alias: "φ(1, 0, 0, 0)", hydra: "0(1(1(11)))", at: { mark: 12 }, fast: "Four-argument Veblen", steady: "≈ f<sub>ω<sup>2</sup></sub>(c)", same: `ψ(${W2}<sup>${W2}<sup>2</sup></sup>)` },
  { id: "tree", name: "TREE(3)", ord: "ψ(Ω<sup>Ω<sup>ω</sup></sup>)", alias: "Small Veblen", hydra: "0(1(1(1(0))))", at: { mark: 39 }, fast: "Kruskal; TREE(n) grows near here", steady: "≈ f<sub>ω<sup>ω</sup></sub>(c)", same: `ψ(${W2}<sup>${W2}<sup>ω</sup></sup>)` },
  { id: "bho", name: "Bachmann–Howard", ord: "ψ(Ω<sub>2</sub>)", alias: "ψ(ε<sub>Ω+1</sub>)", hydra: "0(2)", at: { bho: true }, fast: "Past the large Veblen ordinal", steady: "≈ f<sub>ε<sub>0</sub></sub>(c)", same: "ψ(Ω<sub>3</sub>)" },
  { id: "scg", name: "SCG(13)", ord: "ψ(Ω<sub>ω</sub>)", alias: "Buchholz's ordinal", hydra: null, at: null, fast: "Friedman's SCG(n) grows near here", steady: "≈ r(n) = n", same: "" },
  { id: "tfbo", name: "Buchholz hydra", ord: "ψ(ε<sub>Ω<sub>ω</sub>+1</sub>)", alias: "Takeuti–Feferman–Buchholz", hydra: null, at: null, fast: "Every Buchholz hydra lies below", steady: "≈ r(n) = n", same: "" },
  { id: "ebo", name: "Extended Buchholz", ord: "ψ(Ω<sub>Ω<sub>Ω<sub>…</sub></sub></sub>)", alias: "", hydra: null, at: null, fast: "A label equals its own Ω", steady: "≈ r(n) = n", same: "" },
];

/** A toy and the feat that unlocks it. */
export interface ToySpec {
  id: ToyId;
  name: string;
  feat: string;
}

export const TOYS: readonly ToySpec[] = [
  { id: "ball", name: "Ball", feat: "Solve every contest" },
  { id: "bubbles", name: "Bubbles", feat: "Solve every armed puzzle" },
  { id: "hoop", name: "Hoop", feat: "Win every Arena tier" },
  { id: "kite", name: "Kite", feat: "Solve every ψ puzzle" },
  { id: "top", name: "Top", feat: "Win every super-opponent tier" },
];
