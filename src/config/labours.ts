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
  { id: "least-d", kind: "least", hydra: "0(0(1)0)000", n0: 0, goal: "least", count: 16, cuts: 11, gate: PSI },
  { id: "least-5", kind: "least", hydra: "0(1)0(1)00", n0: 1, goal: "least", count: 22, cuts: 13, gate: PSI },
  { id: "most-1", kind: "most", hydra: "0(0(1)1)", n0: 1, goal: "most", count: 2, cuts: 7, byCuts: true, gate: PSI },
  { id: "most-b", kind: "most", hydra: "0(1(1)0(1))", n0: 1, goal: "most", count: 2, cuts: 13, byCuts: true, gate: PSI },
  { id: "most-4", kind: "most", hydra: "0(0(2)1)", n0: 1, goal: "most", count: 2, cuts: 14, byCuts: true, gate: PSI },
  { id: "exact-1", kind: "exact", hydra: "0(0)0(0)0(0)", n0: 2, goal: "exact", count: 11, cuts: 5, gate: { markups: 1 } },
  { id: "exact-b", kind: "exact", hydra: "0(0)0(0)0(0)0", n0: 0, goal: "exact", count: 3, cuts: 4, gate: { markups: 1 } },
  { id: "exact-3", kind: "exact", hydra: "0(00)0(0)0", n0: 1, goal: "exact", count: 15, cuts: 8, gate: { markups: 1 } },
  { id: "exact-d", kind: "exact", hydra: "0(0(0(0))0)000", n0: 0, goal: "exact", count: 8, cuts: 7, gate: { markups: 1 } },
  { id: "exact-e", kind: "exact", hydra: "0(20)000", n0: 0, goal: "exact", count: 11, cuts: 10, gate: PSI },
  { id: "contest-1", kind: "contest", hydra: "0(00)0(00)", n0: 2, goal: "most", count: 13, cuts: 4, seat: "second", gate: { shifts: 2 } },
  { id: "contest-b", kind: "contest", hydra: "0(10)0(1(0))", n0: 1, goal: "exact", count: 4, cuts: 5, seat: "first", gate: PSI },
  { id: "contest-c", kind: "contest", hydra: "0(00)0(0(0))0", n0: 1, goal: "least", count: 13, cuts: 6, seat: "first", gate: { shifts: 2 } },
  { id: "contest-4", kind: "contest", hydra: "0(0(1)0)0(0)", n0: 1, goal: "most", count: 13, cuts: 8, seat: "first", gate: PSI },
  { id: "contest-e", kind: "contest", hydra: "0(000)0(0)", n0: 2, goal: "least", count: 25, cuts: 9, seat: "second", gate: { shifts: 2 } },
  { id: "arms-1", kind: "arms", hydra: "0(00)0(0)", n0: 3, goal: "most", count: 11, cuts: 3, brand: 1, gate: { shifts: 3 } },
  { id: "arms-b", kind: "arms", hydra: "0(000)", n0: 2, goal: "exact", count: 7, cuts: 7, note: 1, gate: { shifts: 3 } },
  { id: "arms-3", kind: "arms", hydra: "0(000)0(1)", n0: 2, goal: "least", count: 13, cuts: 9, brand: 1, note: 1, gate: PSI },
];
