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
  /** Null until the hydra can climb past the BHO. */
  at: MilestoneGoal | null;
  /** Count under r(n) = n. */
  fast: string;
  /** Count under r(n) = c. */
  steady: string;
  /** Where r(n) = c reaches the size of r(n) = n here: "at" or "near" and a hydra; "" where both rules agree. */
  same: string;
}

const W2 = "Ω<sub>2</sub>";

export const NUMERALS: readonly string[] = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export const MILESTONES: readonly MilestoneSpec[] = [
  { id: "exponential", name: "Exponential", ord: "ω<sup>2</sup>", alias: "", at: { pow: "2" }, fast: "n·2<sup>n</sup>", steady: "n₀ + c<sup>2</sup>", same: "at ω<sup>ω</sup>" },
  { id: "tower", name: "Tower", ord: "ω<sup>3</sup>", alias: "", at: { pow: "3" }, fast: "≥ 2↑↑n", steady: "n₀ + c<sup>3</sup>", same: "at ε<sub>0</sub>" },
  { id: "ackermann", name: "Ackermann function", ord: "ω<sup>ω</sup>", alias: "", at: { pow: "w" }, fast: "≈ A(n, n)", steady: "n₀ + c<sup>c</sup>", same: "at ψ(Ω<sup>ω</sup>)" },
  { id: "graham", name: "Graham's number", ord: "ω<sup>ω+1</sup>", alias: "", at: { pow: "w+1" }, fast: "H(64) > g<sub>64</sub>", steady: "n₀ + c<sup>c+1</sup>", same: "at ψ(Ω<sup>Ω</sup>)" },
  { id: "kirby-paris", name: "Kirby–Paris hydra", ord: "ψ(Ω)", alias: "ε<sub>0</sub>", at: { mark: 0 }, fast: "Every Kirby–Paris hydra lies below; PA cannot prove they all die", steady: "≈ n₀ + c↑↑c", same: "at BHO" },
  { id: "feferman", name: "Feferman–Schütte", ord: "ψ(Ω<sup>Ω</sup>)", alias: "Γ<sub>0</sub>", at: { mark: 3 }, fast: "Limit of predicativity", steady: "≈ f<sub>ω+1</sub>(c), Graham-sized", same: `near ψ(${W2}<sup>${W2}</sup>)` },
  { id: "ackermann-ordinal", name: "Ackermann ordinal", ord: "ψ(Ω<sup>Ω<sup>2</sup></sup>)", alias: "φ(1, 0, 0, 0)", at: { mark: 12 }, fast: "Four-argument Veblen", steady: "≈ f<sub>ω<sup>2</sup>+1</sub>(c)", same: `near ψ(${W2}<sup>${W2}<sup>2</sup></sup>)` },
  { id: "tree", name: "TREE(3)", ord: "ψ(Ω<sup>Ω<sup>ω</sup></sup>)", alias: "Small Veblen", at: { mark: 39 }, fast: "Kruskal; TREE(n) grows at least near here", steady: "≈ f<sub>ω<sup>ω</sup>+1</sub>(c)", same: `near ψ(${W2}<sup>${W2}<sup>ω</sup></sup>)` },
  { id: "bho", name: "Bachmann–Howard", ord: "ψ(Ω<sub>2</sub>)", alias: "ψ(ε<sub>Ω+1</sub>)", at: { bho: true }, fast: "Past the large Veblen ordinal", steady: "≈ f<sub>ε<sub>0</sub></sub>(c)", same: "at ψ(Ω<sub>3</sub>)" },
  { id: "scg", name: "SCG(13)", ord: "ψ(Ω<sub>ω</sub>)", alias: "Buchholz's ordinal", at: null, fast: "Friedman's SCG(n) grows at least near here", steady: "≈ r(n) = n", same: "" },
  { id: "tfbo", name: "Buchholz hydra", ord: "ψ(ε<sub>Ω<sub>ω</sub>+1</sub>)", alias: "Takeuti–Feferman–Buchholz", at: null, fast: "Every Buchholz hydra lies below", steady: "≈ r(n) = n", same: "" },
  { id: "ebo", name: "Extended Buchholz", ord: "ψ(Ω<sub>Ω<sub>Ω<sub>…</sub></sub></sub>)", alias: "", at: null, fast: "A label equals its own Ω", steady: "≈ r(n) = n", same: "" },
];

/** A toy and the feat that unlocks it. */
export interface ToySpec {
  id: ToyId;
  name: string;
  feat: string;
}

export const TOYS: readonly ToySpec[] = [
  { id: "ball", name: "Ball", feat: "Solve a puzzle" },
  { id: "bubbles", name: "Bubbles", feat: "Solve every armed puzzle" },
  { id: "hoop", name: "Hoop", feat: "Solve every contest" },
  { id: "kite", name: "Kite", feat: "Win every Arena tier" },
  { id: "top", name: "Top", feat: "Win every Double exponential tier before Zeus trims the hydra" },
];
