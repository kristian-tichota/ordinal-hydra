import type { Gate } from "./arena";

export type LabourKind = "least" | "most" | "exact" | "contest" | "arms";
export type GoalKind = "least" | "most" | "exact";
export type Seat = "first" | "second";

/** A hand-cut puzzle; hydra lists root children as label digits, children in parentheses. */
export interface LabourSpec {
  id: string;
  kind: LabourKind;
  hydra: string;
  n0: number;
  goal: GoalKind;
  count: number;
  cuts: number;
  seat?: Seat;
  brand?: number;
  note?: number;
  /** Shows the cut limit as the goal where the count cannot vary. */
  byCuts?: boolean;
  gate: Gate;
  /** Labours that MUST be solved first. */
  after: readonly string[];
  /** Column and row on the map; every prerequisite stands in an earlier column. */
  at: readonly [number, number];
}

export const GOAL_SIGN: Record<GoalKind, string> = { least: "≥", most: "≤", exact: "=" };

/** The most loose root heads drawn singly; more fold into one counted head. */
export const LOOSE_SHOWN = 6;

const PSI: Gate = { psi: true };

/** Every Labour, ordered by map column, then row. */
export const LABOURS: readonly LabourSpec[] = [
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
  { id: "contest-b", kind: "contest", hydra: "0(10)0(1(0))", n0: 1, goal: "exact", count: 4, cuts: 5, seat: "first", gate: PSI, after: ["contest-c", "most-1"], at: [4, 1] },
  { id: "least-z", kind: "least", hydra: "0(1(1))0(1)00", n0: 0, goal: "least", count: 9, cuts: 10, gate: PSI, after: ["least-3", "most-1"], at: [4, 2] },
  { id: "arms-f", kind: "arms", hydra: "0(10(0))", n0: 3, goal: "least", count: 9, cuts: 10, brand: 1, note: 1, gate: PSI, after: ["arms-e", "most-1"], at: [4, 3] },
  { id: "contest-e", kind: "contest", hydra: "0(000)0(0)", n0: 2, goal: "least", count: 25, cuts: 9, seat: "second", gate: {}, after: ["contest-b"], at: [5, 1] },
];
