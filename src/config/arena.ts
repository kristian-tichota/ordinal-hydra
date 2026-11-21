import type { Regrowth, Style } from "../math/battle";

export type Gate = { shifts?: number; boosts?: number; markups?: number };

export interface AbilityStep<T> {
  value: T;
  label: string;
  cost: number;
  gate: Gate;
}

export const REGROWTH: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "const", c: 2 }, label: "2", cost: 0, gate: {} },
  { value: { kind: "const", c: 3 }, label: "3", cost: 1, gate: { markups: 1 } },
  { value: { kind: "const", c: 5 }, label: "5", cost: 2, gate: { shifts: 1 } },
  { value: { kind: "const", c: 10 }, label: "10", cost: 3, gate: { shifts: 2 } },
  { value: { kind: "lin" }, label: "n", cost: 5, gate: { shifts: 3 } },
  { value: { kind: "exp" }, label: "2ⁿ", cost: 8, gate: { boosts: 1 } },
];

export const RAGE: readonly AbilityStep<number>[] = [
  { value: 0, label: "+0", cost: 0, gate: {} },
  { value: 1, label: "+1", cost: 1, gate: { markups: 1 } },
  { value: 2, label: "+2", cost: 1, gate: { shifts: 1 } },
  { value: 4, label: "+4", cost: 2, gate: { shifts: 3 } },
  { value: 8, label: "+8", cost: 2, gate: { shifts: 5 } },
  { value: 16, label: "+16", cost: 3, gate: { shifts: 7 } },
  { value: 32, label: "+32", cost: 4, gate: { boosts: 2 } },
];

export const VIGOR = { max: 12, mult: 1.05 } as const;

export type PerkId =
  | "holdRepeat"
  | "smartMax"
  | "target"
  | "bar"
  | "eta"
  | "headStart"
  | "markupMeter"
  | "autoMarkup"
  | "autoShift"
  | "challengeTarget";

export const PERKS: Record<PerkId, { name: string; text: string }> = {
  holdRepeat: { name: "Steady hand", text: "Hold Successor or Maximize: 8 clicks/s" },
  smartMax: { name: "Reflex", text: "Manual Successor maximizes a full last digit" },
  target: { name: "Surveyor", text: "Next Factor Shift or Boost as an ordinal" },
  bar: { name: "Gauge", text: "Progress bar to the next Factor Shift or Boost" },
  eta: { name: "Almanac", text: "Time to the next Factor Shift or Boost" },
  headStart: { name: "Head start", text: "Factor Shift keeps 1 Successor and 1 Maximize autoclicker" },
  markupMeter: { name: "Scales", text: "OP/s of the run and its best" },
  autoMarkup: { name: "Tidy garden", text: "Below 1e265 OP: Markup every 5 s if it doubles OP" },
  autoShift: { name: "Second nature", text: "Factor Shift when affordable" },
  challengeTarget: { name: "Cartographer", text: "Challenge goals as ordinals" },
};

export type TierGoal = number | { tower: number } | { fgh: string } | { mark: number };

export interface TierSpec {
  goal: TierGoal;
  laurels: number;
  perk?: PerkId;
}

export interface OpponentSpec {
  id: Style;
  name: string;
  gate: Gate;
  tiers: readonly TierSpec[];
}

const LAUREL_CURVE = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5];

function tiers(goals: readonly TierGoal[], perks: Partial<Record<number, PerkId>>): TierSpec[] {
  return goals.map((goal, i) => {
    const perk = perks[i + 1];
    const laurels = LAUREL_CURVE[Math.min(i, LAUREL_CURVE.length - 1)];
    return perk ? { goal, laurels, perk } : { goal, laurels };
  });
}

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "hercules",
    name: "Hercules",
    gate: {},
    tiers: tiers(
      [20, 50, 200, 5000, 1e10, 1e100, { tower: 5 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w+1" }, { fgh: "w2" }, { fgh: "w^2" }, { mark: 0 }, { mark: 3 }, { mark: 12 }, { mark: 25 }, { mark: 38 }],
      { 1: "holdRepeat", 4: "target", 8: "autoMarkup", 13: "autoShift" },
    ),
  },
  {
    id: "orpheus",
    name: "Orpheus",
    gate: { markups: 1 },
    tiers: tiers([40, 240, 1000, 1e5, { tower: 4 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w2" }, { fgh: "w^2" }, { mark: 3 }], { 1: "smartMax", 3: "bar" }),
  },
  {
    id: "iolaus",
    name: "Iolaus",
    gate: { shifts: 1 },
    tiers: tiers([50, 400, 1e4, 1e9, 1e20, { tower: 3 }, { tower: 6 }, { mark: 0 }], { 1: "markupMeter", 3: "headStart" }),
  },
  {
    id: "medea",
    name: "Medea",
    gate: { shifts: 2 },
    tiers: tiers([25, 150, 5000, 1e12, 1e20, 1e100, { tower: 5 }, { fgh: "w" }, { fgh: "w^2" }, { mark: 0 }, { mark: 12 }], { 2: "challengeTarget" }),
  },
  {
    id: "apollo",
    name: "Apollo",
    gate: { shifts: 3 },
    tiers: tiers([2000, 1e6, 1e12, 1e21, 1e100, { tower: 4 }, { tower: 8 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w2" }, { fgh: "w^2" }], { 2: "eta" }),
  },
];
