import type { Gate } from "./arena";

export type LabourKind = "least" | "most" | "exact" | "contest" | "arms";
export type GoalKind = "least" | "most" | "exact";
export type Seat = "first" | "second";

/** A hand-cut puzzle; hydra lists root children as label digits with children in parentheses. */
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
  { id: "least-2", kind: "least", hydra: "0(00)00000", n0: 1, goal: "least", count: 26, cuts: 9, gate: {} },
  { id: "least-3", kind: "least", hydra: "0(0(0))0(0)0", n0: 2, goal: "least", count: 22, cuts: 9, gate: {} },
  { id: "least-4", kind: "least", hydra: "0(1)000", n0: 1, goal: "least", count: 20, cuts: 10, gate: PSI },
  { id: "least-5", kind: "least", hydra: "0(1)0(1)00", n0: 1, goal: "least", count: 22, cuts: 13, gate: PSI },
  { id: "most-1", kind: "most", hydra: "0(0(1)1)", n0: 1, goal: "most", count: 2, cuts: 7, gate: PSI },
  { id: "most-2", kind: "most", hydra: "0(11)", n0: 1, goal: "most", count: 2, cuts: 9, gate: PSI },
  { id: "most-3", kind: "most", hydra: "0(0(11)1)", n0: 1, goal: "most", count: 2, cuts: 13, gate: PSI },
  { id: "most-4", kind: "most", hydra: "0(0(2)1)", n0: 1, goal: "most", count: 2, cuts: 14, gate: PSI },
  { id: "most-5", kind: "most", hydra: "0(21)", n0: 1, goal: "most", count: 2, cuts: 23, gate: PSI },
  { id: "exact-1", kind: "exact", hydra: "0(0)0(0)0(0)", n0: 2, goal: "exact", count: 11, cuts: 5, gate: { markups: 1 } },
  { id: "exact-2", kind: "exact", hydra: "0(00)0(0)0", n0: 1, goal: "exact", count: 6, cuts: 4, gate: { markups: 1 } },
  { id: "exact-3", kind: "exact", hydra: "0(00)0(0)0", n0: 1, goal: "exact", count: 15, cuts: 8, gate: { markups: 1 } },
  { id: "exact-4", kind: "exact", hydra: "0(1)0(0)0", n0: 1, goal: "exact", count: 7, cuts: 6, gate: PSI },
  { id: "exact-5", kind: "exact", hydra: "0(11)0(0)0", n0: 1, goal: "exact", count: 7, cuts: 12, gate: PSI },
  { id: "contest-1", kind: "contest", hydra: "0(00)0(00)", n0: 2, goal: "most", count: 13, cuts: 4, seat: "second", gate: { shifts: 2 } },
  { id: "contest-2", kind: "contest", hydra: "0(0(0))0(0)0", n0: 2, goal: "most", count: 18, cuts: 5, seat: "first", gate: { shifts: 2 } },
  { id: "contest-3", kind: "contest", hydra: "0(000)0(0(0))", n0: 2, goal: "most", count: 29, cuts: 8, seat: "second", gate: { shifts: 2 } },
  { id: "contest-4", kind: "contest", hydra: "0(0(1)0)0(0)", n0: 1, goal: "most", count: 13, cuts: 8, seat: "first", gate: PSI },
  { id: "contest-5", kind: "contest", hydra: "0(0(0)0)0(00)", n0: 2, goal: "most", count: 43, cuts: 10, seat: "first", gate: { shifts: 2 } },
  { id: "arms-1", kind: "arms", hydra: "0(00)0(0)", n0: 3, goal: "most", count: 11, cuts: 3, brand: 1, gate: { shifts: 3 } },
  { id: "arms-2", kind: "arms", hydra: "0(0(0))0(1)", n0: 2, goal: "least", count: 7, cuts: 8, note: 1, gate: PSI },
  { id: "arms-3", kind: "arms", hydra: "0(000)0(1)", n0: 2, goal: "least", count: 13, cuts: 9, brand: 1, note: 1, gate: PSI },
];
