import type { EmblemId } from "./glyphs";
import type { Regrowth, Rules } from "../math/battle";

export type Style = "heracles" | "orpheus" | "iolaus" | "medea" | "apollo" | "hermes" | "philoctetes";

/** Main progress an Arena step needs; psi asks for the super-opponents to be open. */
export type Gate = { shifts?: number; boosts?: number; markups?: number; psi?: boolean };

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

/** The opponent whose only rule is the given one; its color marks the rule and its charm. */
export const RULE_OWNER: Record<RuleId, Style> = { lull: "orpheus", torch: "iolaus", drain: "medea", volley: "apollo" };

export const PSI_NOTE = "On the ψ scale every opponent is a super-opponent";

export interface CharmSpec {
  name: string;
  glyph: EmblemId;
  text: string;
  cancels: RuleId;
  cost: number;
  gate: Gate;
}

export const CHARMS: readonly CharmSpec[] = [
  { name: "Hydria", text: "Quenches fire", glyph: "hydria", cancels: "torch", cost: 1, gate: { shifts: 1 } },
  { name: "Lyre", text: "Keeps the hydra awake", glyph: "lyre", cancels: "lull", cost: 2, gate: { shifts: 3 } },
  { name: "Aegis", text: "Protects the largest heads", glyph: "shield", cancels: "volley", cost: 2, gate: { shifts: 3 } },
  { name: "Moly", text: "Wards off witchcraft", glyph: "flower", cancels: "drain", cost: 3, gate: { psi: true } },
];

export const REST_MS = 30000;
export const REFUND_REST_MS = 120000;

export type Ability = "steady" | "growing" | "charm" | "rage";

export const RAGE: readonly AbilityStep<number>[] = [
  { value: 0, label: "+0", cost: 0, gate: {} },
  { value: 1, label: "+1", cost: 1, gate: { markups: 1 } },
  { value: 2, label: "+2", cost: 1, gate: { shifts: 1 } },
  { value: 4, label: "+4", cost: 1, gate: { shifts: 3 } },
  { value: 8, label: "+8", cost: 2, gate: { shifts: 5 } },
  { value: 16, label: "+16", cost: 2, gate: { shifts: 7 } },
  { value: 32, label: "+32", cost: 3, gate: { boosts: 2 } },
  { value: 64, label: "+64", cost: 4, gate: { psi: true } },
];

/** The main game clock before the Sandals, Chariot, and Thread boons, as a fraction of real time. */
export const CLOCK_BASE = 0.2;

export type BoonGate = "start" | "boosts" | "incrementy" | "challenges" | "collapse";

export interface BoonSpec {
  name: string;
  text: string;
  costs: readonly number[];
  gate: BoonGate;
}

/** Main-game bonuses held with Golden Apples; apples can be moved between boons at any time. */
export const BOON = { vigor: 0, horae: 1, ambrosia: 2, thread: 3, crown: 4, sandals: 5, chariot: 6 } as const;

export const BOON_EFFECT = { vigor: 1.05, horae: 1, ambrosia: 3, thread: 1.25, crown: 0.25, sandals: 1, chariot: 1.1 } as const;

export const BOONS: readonly BoonSpec[] = [
  { name: "Vigor", text: "Tier 1 and 2 ×1.05", costs: Array.from({ length: 12 }, (_, i) => i + 1), gate: "start" },
  { name: "Horae", text: "Dynamic Factor grows ×(level + 1)", costs: [4, 4, 4, 4], gate: "boosts" },
  { name: "Ambrosia", text: "Incrementy ×3", costs: [5, 5, 5], gate: "incrementy" },
  { name: "Thread", text: "Clock ×1.25 in Challenges before Collapse", costs: [5, 5, 5], gate: "challenges" },
  { name: "Crown", text: "Cardinals +25%", costs: [6, 6, 6, 6], gate: "collapse" },
  { name: "Sandals", text: "Clock ×(level + 1)", costs: [1, 1, 2, 2], gate: "start" },
  { name: "Chariot", text: "Clock ×1.1", costs: [2, 3, 4, 5, 6, 8, 10], gate: "start" },
];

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

/** A tier goal: a count, 10^e, 10↑↑tower, f_index(10), or H or G at a ψ mark. */
export type TierGoal = number | { e: number } | { tower: number } | { fgh: string } | { mark: number; slow?: true } | { bho: number; slow?: true };

export interface TierSpec {
  goal: TierGoal;
  laurels: number;
  apples: number;
  perk?: PerkId;
}

export interface OpponentSpec {
  id: Style;
  name: string;
  glyph: EmblemId;
  text: string;
  rules: Rules;
  gate: Gate;
  tiers: readonly TierSpec[];
  psiTiers: readonly TierSpec[];
}

/** Builds a tier ladder from goals, Laurels, Golden Apples, and optional perks. */
function tiers(list: readonly [TierGoal, number, number, PerkId?][]): TierSpec[] {
  return list.map(([goal, laurels, apples, perk]) => (perk ? { goal, laurels, apples, perk } : { goal, laurels, apples }));
}

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "heracles",
    name: "Heracles",
    glyph: "club",
    text: "Cuts, nothing more",
    rules: {},
    gate: {},
    tiers: tiers([
      [20, 1, 1, "holdRepeat"], [50, 1, 0], [200, 1, 1], [1000, 1, 0, "target"], [{ fgh: "3" }, 2, 0], [{ fgh: "w" }, 2, 0, "autoMarkup"], [{ fgh: "w+1" }, 0, 2],
      [{ fgh: "w2" }, 0, 3], [{ fgh: "w^2" }, 0, 3], [{ mark: 0 }, 0, 4, "autoShift"], [{ mark: 3 }, 0, 4], [{ mark: 12 }, 0, 4], [{ mark: 25 }, 0, 5], [{ mark: 38 }, 0, 5],
    ]),
    psiTiers: tiers([[{ bho: 1 }, 1, 0], [{ bho: 2 }, 0, 3], [{ bho: 10 }, 0, 3], [{ bho: 20 }, 0, 3], [{ bho: 44 }, 0, 4], [{ bho: 57 }, 0, 4]]),
  },
  {
    id: "orpheus",
    name: "Orpheus",
    glyph: "note",
    text: "Sings the count to sleep",
    rules: { lull: true },
    gate: { markups: 1 },
    tiers: tiers([[20, 1, 1, "smartMax"], [200, 1, 0], [1e4, 2, 0, "bar"], [1e6, 2, 0], [1e15, 0, 2], [1e300, 0, 3], [{ e: 1e15 }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 7 }, 1, 0], [{ mark: 33 }, 0, 2], [{ bho: 6 }, 0, 2], [{ bho: 28 }, 0, 3]]),
  },
  {
    id: "iolaus",
    name: "Iolaus",
    glyph: "flame",
    text: "Sears the root stumps",
    rules: { torch: true },
    gate: { shifts: 1 },
    tiers: tiers([[50, 1, 0, "markupMeter"], [500, 1, 1], [1e5, 2, 0, "headStart"], [1e15, 0, 2], [{ e: 1000 }, 0, 3], [{ fgh: "w+1" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 16 }, 1, 0], [{ bho: 1 }, 0, 2], [{ bho: 15 }, 0, 2], [{ bho: 44 }, 0, 3]]),
  },
  {
    id: "medea",
    name: "Medea",
    glyph: "drop",
    text: "Weakens regrowth",
    rules: { drain: true },
    gate: { shifts: 2 },
    tiers: tiers([[100, 1, 0], [1000, 1, 1, "challengeTarget"], [1e6, 2, 0], [1e15, 0, 2], [{ e: 1000 }, 0, 2], [{ fgh: "w" }, 0, 3], [{ fgh: "w^2" }, 0, 3]]),
    psiTiers: tiers([[{ mark: 25 }, 1, 0], [{ bho: 3 }, 0, 2], [{ bho: 20 }, 0, 3], [{ bho: 57 }, 0, 3]]),
  },
  {
    id: "apollo",
    name: "Apollo",
    glyph: "arrow",
    text: "Shoots the largest neck first",
    rules: { volley: true },
    gate: { shifts: 3 },
    tiers: tiers([[1e4, 1, 1], [1e6, 2, 0, "eta"], [1e30, 0, 2], [{ e: 1e10 }, 0, 3], [{ fgh: "w+1" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 3 }, 1, 0], [{ mark: 39 }, 0, 2], [{ bho: 10 }, 0, 2], [{ bho: 28 }, 0, 3]]),
  },
  {
    id: "hermes",
    name: "Hermes",
    glyph: "caduceus",
    text: "Lulls, then sears",
    rules: { lull: true, torch: true },
    gate: { shifts: 4 },
    tiers: tiers([[1e6, 2, 0], [1e15, 0, 3], [{ e: 1e10 }, 0, 4], [{ e: 1e15 }, 0, 5]]),
    psiTiers: tiers([[{ mark: 12 }, 1, 0], [{ bho: 2 }, 0, 2], [{ bho: 44 }, 0, 3]]),
  },
  {
    id: "philoctetes",
    name: "Philoctetes",
    glyph: "bow",
    text: "Poisons, then shoots from afar",
    rules: { drain: true, volley: true },
    gate: { shifts: 4 },
    tiers: tiers([[1e100, 2, 0], [{ e: 1e10 }, 0, 4], [{ e: 1e15 }, 0, 5]]),
    psiTiers: tiers([[{ mark: 20, slow: true }, 1, 0], [{ bho: 1, slow: true }, 0, 2], [{ bho: 6, slow: true }, 0, 3], [{ bho: 28, slow: true }, 0, 3]]),
  },
];
