import type { Gate } from "./arena";

export type PuzzleKind = "least" | "most" | "exact" | "contest" | "arms" | "shape";
export type GoalKind = "least" | "most" | "exact" | "shape";
export type Seat = "first" | "second";

/** Hand-cut puzzle specification using label digits, `<`/`>` portals, and parenthesized children. */
export interface PuzzleSpec {
  id: string;
  kind: PuzzleKind;
  hydra: string;
  hydra2?: string;
  n0: number;
  goal: GoalKind;
  count: number;
  target?: string;
  target2?: string;
  cuts: number;
  seat?: Seat;
  brand?: number;
  note?: number;
  drain?: number;
  freeze?: number;
  /** Displays the cut limit as the goal when count cannot vary. */
  byCuts?: boolean;
  gate: Gate;
  /** Puzzles that MUST be solved first. */
  after: readonly string[];
  /** Column and row on the map; prerequisites stand in earlier columns. */
  at: readonly [number, number];
}

export const GOAL_SIGN: Record<GoalKind, string> = { least: "≥", most: "≤", exact: "=", shape: "◈" };

/** Lemmas a solved puzzle pays, by its map column. */
export const LEMMAS_BY_COLUMN: readonly number[] = [1, 1, 1, 2, 2, 2, 3, 3];

export const THEOREM = { hardy: 0, ackermann: 1 } as const;
export const THEOREM_EFFECT = { hardy: 1.08, ackermann: 1.15 } as const;

/** A main-game speed-up that holds Lemmas; each level holds the Lemmas of its cost. */
export interface TheoremSpec {
  name: string;
  text: string;
  costs: readonly number[];
}

export const THEOREMS: readonly TheoremSpec[] = [
  { name: "Hardy", text: "Clock ×1.08", costs: [1, 2, 3, 3, 4, 5] },
  { name: "Ackermann", text: "Clock ×1.15 in Challenges", costs: [2, 3, 5, 6] },
];

/** Maximum loose root heads drawn singly before folding into one counted head. */
export const LOOSE_SHOWN = 6;

const PSI: Gate = { psi: true };

/** Every puzzle, ordered by map column, then row. */
export const PUZZLES: readonly PuzzleSpec[] = [
  { id: "exact-1", kind: "exact", hydra: "0(0)0(0)0(0)", n0: 2, goal: "exact", count: 11, cuts: 5, gate: {}, after: [], at: [0, 1.5] },
  { id: "least-1", kind: "least", hydra: "0(00)0(0)0(0)", n0: 1, goal: "least", count: 13, cuts: 8, gate: {}, after: ["exact-1"], at: [1, 0.5] },
  { id: "exact-b", kind: "exact", hydra: "0(0)0(0)0(0)0", n0: 0, goal: "exact", count: 3, cuts: 4, gate: {}, after: ["exact-1"], at: [1, 2] },
  { id: "arms-d", kind: "arms", hydra: "0(00)0(0)", n0: 4, goal: "most", count: 14, cuts: 3, brand: 1, gate: { shifts: 1 }, after: ["exact-1"], at: [1, 3] },
  { id: "least-b", kind: "least", hydra: "0(000)00", n0: 1, goal: "least", count: 14, cuts: 8, gate: {}, after: ["least-1"], at: [2, 0] },
  { id: "contest-1", kind: "contest", hydra: "0(00)0(00)", n0: 2, goal: "most", count: 13, cuts: 4, seat: "second", gate: {}, after: ["least-1"], at: [2, 1] },
  { id: "arms-e", kind: "arms", hydra: "0(00)0(00)", n0: 3, goal: "exact", count: 14, cuts: 8, note: 1, gate: { shifts: 1 }, after: ["arms-d"], at: [2, 3] },
  { id: "least-3", kind: "least", hydra: "0(0(0))0(0)0", n0: 2, goal: "least", count: 22, cuts: 9, gate: {}, after: ["least-b"], at: [3, 0] },
  { id: "contest-c", kind: "contest", hydra: "0(00)0(0(0))0", n0: 1, goal: "least", count: 13, cuts: 6, seat: "first", gate: {}, after: ["contest-1"], at: [3, 1] },
  { id: "most-1", kind: "most", hydra: "0(0(1)1)", n0: 1, goal: "most", count: 2, cuts: 7, byCuts: true, gate: PSI, after: ["exact-b"], at: [3, 2] },
  { id: "least-z", kind: "least", hydra: "0(1(1))0(1)00", n0: 0, goal: "least", count: 9, cuts: 10, gate: PSI, after: ["least-3", "most-1"], at: [4, 0] },
  { id: "contest-e", kind: "contest", hydra: "0(000)0(0)", n0: 2, goal: "least", count: 25, cuts: 9, seat: "second", gate: {}, after: ["contest-c"], at: [4, 1] },
  { id: "contest-b", kind: "contest", hydra: "0(10)0(1(0))", n0: 1, goal: "exact", count: 4, cuts: 5, seat: "first", gate: PSI, after: ["contest-c", "most-1"], at: [4, 2] },
  { id: "arms-f", kind: "arms", hydra: "0(10(0))", n0: 3, goal: "least", count: 9, cuts: 10, brand: 1, note: 1, gate: PSI, after: ["arms-e", "most-1"], at: [4, 3] },
  { id: "portal-1", kind: "least", hydra: "0<(0(00))0>(1)0(0)", n0: 1, goal: "least", count: 10, cuts: 10, gate: PSI, after: ["least-z"], at: [5, 0.5] },
  { id: "tools-1", kind: "arms", hydra: "0(1(2))0(0)0(0)", n0: 1, goal: "exact", count: 8, cuts: 12, drain: 1, brand: 1, gate: PSI, after: ["least-z", "arms-f"], at: [5, 2] },
  { id: "freeze-1", kind: "shape", hydra: "0(1)0(00)00", n0: 1, goal: "shape", count: 0, target: "0(0(0))0(0(0))0(00)0", cuts: 8, brand: 1, freeze: 1, gate: PSI, after: ["arms-f"], at: [5, 3] },
  { id: "shape-1", kind: "shape", hydra: "0<(0(1)0)0(2>)0", n0: 1, goal: "shape", count: 0, target: "0(2(0)2(0)1(0))", cuts: 8, drain: 1, gate: PSI, after: ["portal-1", "tools-1"], at: [6, 0.5] },
  { id: "dual-1", kind: "least", hydra: "0(2(0))0(0)", hydra2: "0(0)", n0: 2, goal: "least", count: 4, cuts: 10, gate: PSI, after: ["tools-1", "freeze-1"], at: [6, 2.5] },
  { id: "crown-1", kind: "shape", hydra: "0(2>)0(0)", hydra2: "0<(20(0))0(0)", n0: 2, goal: "shape", count: 0, target: "0(2(1)1(1))", target2: "", cuts: 10, drain: 1, brand: 1, gate: PSI, after: ["shape-1", "dual-1"], at: [7, 1.5] },
];
