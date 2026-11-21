import type { Regrowth, Rules } from "../math/battle";

export type Style = "hercules" | "orpheus" | "iolaus" | "medea" | "apollo" | "geryon" | "ladon";

export type Gate = { shifts?: number; boosts?: number; markups?: number };

export interface AbilityStep<T> {
  value: T;
  label: string;
  cost: number;
  gate: Gate;
}

export const STEADY: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "const", c: 2 }, label: "2", cost: 0, gate: {} },
  { value: { kind: "const", c: 3 }, label: "3", cost: 1, gate: { markups: 1 } },
  { value: { kind: "const", c: 5 }, label: "5", cost: 1, gate: { shifts: 1 } },
  { value: { kind: "const", c: 10 }, label: "10", cost: 2, gate: { shifts: 2 } },
  { value: { kind: "const", c: 100 }, label: "100", cost: 2, gate: { shifts: 4 } },
  { value: { kind: "const", c: 1e10 }, label: "10¹⁰", cost: 3, gate: { shifts: 5 } },
];

export const GROWING: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "lin" }, label: "n", cost: 2, gate: { shifts: 3 } },
  { value: { kind: "exp" }, label: "2ⁿ", cost: 3, gate: { shifts: 6 } },
];

/** Every regrowth rung, weakest first; Drain and charms step down this order. */
export const REGROWTH: readonly AbilityStep<Regrowth>[] = [...STEADY, ...GROWING];

export type RuleId = keyof Rules;

export const RULE_TEXT: Record<RuleId, string> = {
  lull: "Lull: the counter starts at 1 and returns to 1 after each root neck",
  torch: "Torch: root stumps never regrow",
  drain: "Drain: regrowth one rung weaker",
  volley: "Volley: largest head first",
};

export interface CharmSpec {
  name: string;
  cancels: RuleId;
  text: string;
  cost: number;
  gate: Gate;
}

export const CHARM_COST_TEXT = "regrowth −1 rung each";

export const CHARMS: readonly CharmSpec[] = [
  { name: "Pitch", cancels: "torch", text: "Ignores Torch", cost: 1, gate: { shifts: 1 } },
  { name: "Lyre", cancels: "lull", text: "Ignores Lull", cost: 2, gate: { shifts: 3 } },
  { name: "Aegis", cancels: "volley", text: "Ignores Volley", cost: 2, gate: { shifts: 3 } },
];

export const REST_MS = 30000;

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

export type TierGoal = number | { e: number } | { tower: number } | { fgh: string } | { mark: number };

export interface TierSpec {
  goal: TierGoal;
  laurels: number;
  perk?: PerkId;
}

export interface OpponentSpec {
  id: Style;
  name: string;
  rules: Rules;
  gate: Gate;
  tiers: readonly TierSpec[];
}

function tiers(list: readonly [TierGoal, number, PerkId?][]): TierSpec[] {
  return list.map(([goal, laurels, perk]) => (perk ? { goal, laurels, perk } : { goal, laurels }));
}

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "hercules",
    name: "Hercules",
    rules: {},
    gate: {},
    tiers: tiers([
      [20, 1, "holdRepeat"], [50, 1], [200, 1], [1000, 1, "target"], [{ fgh: "3" }, 2], [{ fgh: "w" }, 2, "autoMarkup"], [{ fgh: "w+1" }, 2],
      [{ fgh: "w2" }, 3], [{ fgh: "w^2" }, 3], [{ mark: 0 }, 4, "autoShift"], [{ mark: 3 }, 4], [{ mark: 12 }, 4], [{ mark: 25 }, 5], [{ mark: 38 }, 5],
    ]),
  },
  {
    id: "orpheus",
    name: "Orpheus",
    rules: { lull: true },
    gate: { markups: 1 },
    tiers: tiers([[20, 1, "smartMax"], [200, 1], [1e4, 2, "bar"], [1e6, 2], [1e15, 2], [1e300, 3], [{ e: 1e15 }, 3], [{ fgh: "w^2" }, 4]]),
  },
  {
    id: "iolaus",
    name: "Iolaus",
    rules: { torch: true },
    gate: { shifts: 1 },
    tiers: tiers([[50, 1, "markupMeter"], [500, 1], [1e5, 2, "headStart"], [1e15, 2], [{ e: 1000 }, 3], [{ fgh: "w+1" }, 3], [{ fgh: "w^2" }, 4]]),
  },
  {
    id: "medea",
    name: "Medea",
    rules: { drain: true },
    gate: { shifts: 2 },
    tiers: tiers([[100, 1], [1000, 1, "challengeTarget"], [1e6, 2], [1e15, 2], [{ e: 1000 }, 2], [{ fgh: "w" }, 3], [{ fgh: "w^2" }, 3]]),
  },
  {
    id: "apollo",
    name: "Apollo",
    rules: { volley: true },
    gate: { shifts: 3 },
    tiers: tiers([[1e4, 1], [1e6, 2, "eta"], [1e30, 2], [{ e: 1e10 }, 3], [{ fgh: "w+1" }, 3], [{ fgh: "w^2" }, 4]]),
  },
  {
    id: "geryon",
    name: "Geryon",
    rules: { lull: true, torch: true },
    gate: { shifts: 4 },
    tiers: tiers([[1e6, 2], [1e15, 3], [{ e: 1e10 }, 4], [{ e: 1e15 }, 5]]),
  },
  {
    id: "ladon",
    name: "Ladon",
    rules: { drain: true, volley: true },
    gate: { shifts: 4 },
    tiers: tiers([[1e100, 2], [{ e: 1e10 }, 4], [{ e: 1e15 }, 5]]),
  },
];
