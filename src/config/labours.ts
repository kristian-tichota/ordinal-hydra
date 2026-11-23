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
}

export const LABOUR_KINDS: readonly { kind: LabourKind; name: string }[] = [
  { kind: "least", name: "At least" },
  { kind: "most", name: "At most" },
  { kind: "exact", name: "Exactly" },
  { kind: "contest", name: "Karkinos" },
  { kind: "arms", name: "Arms" },
];

export const GOAL_SIGN: Record<GoalKind, string> = { least: "≥", most: "≤", exact: "=" };

/** The most loose root heads drawn singly; more fold into one counted head. */
export const LOOSE_SHOWN = 6;

const PSI: Gate = { psi: true };

export const LABOURS: readonly LabourSpec[] = [
  { id: "least-1", kind: "least", hydra: "0(00)0(0)0(0)", n0: 1, goal: "least", count: 13, cuts: 8, gate: {} },
  { id: "least-b", kind: "least", hydra: "0(000)00", n0: 1, goal: "least", count: 14, cuts: 8, gate: {} },
  { id: "least-3", kind: "least", hydra: "0(0(0))0(0)0", n0: 2, goal: "least", count: 22, cuts: 9, gate: {} },
  { id: "least-z", kind: "least", hydra: "0(1(1))0(1)00", n0: 0, goal: "least", count: 9, cuts: 10, gate: PSI },
  { id: "most-1", kind: "most", hydra: "0(0(1)1)", n0: 1, goal: "most", count: 2, cuts: 7, byCuts: true, gate: PSI },
  { id: "exact-1", kind: "exact", hydra: "0(0)0(0)0(0)", n0: 2, goal: "exact", count: 11, cuts: 5, gate: { markups: 1 } },
  { id: "exact-b", kind: "exact", hydra: "0(0)0(0)0(0)0", n0: 0, goal: "exact", count: 3, cuts: 4, gate: { markups: 1 } },
  { id: "contest-1", kind: "contest", hydra: "0(00)0(00)", n0: 2, goal: "most", count: 13, cuts: 4, seat: "second", gate: { shifts: 2 } },
  { id: "contest-c", kind: "contest", hydra: "0(00)0(0(0))0", n0: 1, goal: "least", count: 13, cuts: 6, seat: "first", gate: { shifts: 2 } },
  { id: "contest-b", kind: "contest", hydra: "0(10)0(1(0))", n0: 1, goal: "exact", count: 4, cuts: 5, seat: "first", gate: PSI },
  { id: "arms-d", kind: "arms", hydra: "0(00)0(0)", n0: 4, goal: "most", count: 14, cuts: 3, brand: 1, gate: { shifts: 3 } },
  { id: "arms-e", kind: "arms", hydra: "0(00)0(00)", n0: 3, goal: "exact", count: 14, cuts: 8, note: 1, gate: { shifts: 3 } },
  { id: "arms-f", kind: "arms", hydra: "0(10(0))", n0: 3, goal: "least", count: 9, cuts: 10, brand: 1, note: 1, gate: PSI },
];
