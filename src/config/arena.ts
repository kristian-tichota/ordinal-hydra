import type { EmblemId } from "./glyphs";
import type { AspectId, Regrowth, Rules } from "../math/battle";

export type Style = "heracles" | "orpheus" | "iolaus" | "medea" | "apollo" | "nemesis" | "hermes" | "philoctetes";

/** Main progress an Arena step requires. */
export type Gate = { shifts?: number; boosts?: number; markups?: number; psi?: boolean };

export interface AbilityStep<T> {
  value: T;
  label: string;
  cost: number;
  gate: Gate;
  text?: string;
}

export const STEADY: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "const", c: 2 }, label: "2", cost: 0, gate: {} },
  { value: { kind: "const", c: 3 }, label: "3", cost: 1, gate: { markups: 1 } },
  { value: { kind: "const", c: 5 }, label: "5", cost: 1, gate: { shifts: 1 } },
  { value: { kind: "const", c: 10 }, label: "10", cost: 2, gate: { shifts: 2 } },
  { value: { kind: "const", c: 100 }, label: "100", cost: 2, gate: { shifts: 4 } },
  { value: { kind: "const", c: 1e10 }, label: "10¹⁰", cost: 3, gate: { shifts: 5 } },
];

export const LAWS: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "lin" }, label: "n", text: "Copies the live counter", cost: 2, gate: { shifts: 2 } },
  { value: { kind: "chorus" }, label: "W", text: "Copies the surviving root necks", cost: 3, gate: { shifts: 3 } },
];

export const REGROWTH: readonly AbilityStep<Regrowth>[] = [...STEADY, ...LAWS];

export type RuleId = keyof Rules;

export const RULE_OWNER: Record<RuleId, Style> = { lull: "orpheus", torch: "iolaus", blood: "medea", volley: "apollo", hubris: "nemesis" };

export const PSI_NOTE = "On the ψ scale every opponent is a super-opponent";

export interface AspectSpec {
  id: Exclude<AspectId, "none">;
  name: string;
  glyph: EmblemId;
  text: string;
  cost: number;
  gate: Gate;
}

export const ASPECTS: readonly AspectSpec[] = [
  { id: "hydria", name: "Hydria", text: "Every cut raises the counter; regrowth halves", glyph: "hydria", cost: 2, gate: { shifts: 2 } },
  { id: "spire", name: "Spire", text: "Lifts the hydra onto one drowsy stem", glyph: "spire", cost: 3, gate: { shifts: 3 } },
  { id: "aegis", name: "Aegis", text: "Shields bare heads until every neck falls", glyph: "shield", cost: 3, gate: { shifts: 3 } },
  { id: "moly", name: "Moly", text: "Unfurls the largest neck before battle", glyph: "flower", cost: 3, gate: { shifts: 4 } },
];

export const REST_MS = 30000;
export const REFUND_REST_MS = 120000;

export type Ability = "steady" | "law" | "gift" | "brood" | "aspect";

export const GIFT: readonly AbilityStep<number>[] = [
  { value: 0, label: "+0", cost: 0, gate: {} },
  { value: 1, label: "+1", cost: 1, gate: { markups: 1 } },
  { value: 2, label: "+2", cost: 1, gate: { shifts: 1 } },
  { value: 4, label: "+4", cost: 2, gate: { shifts: 2 } },
  { value: 8, label: "+8", cost: 2, gate: { shifts: 4 } },
  { value: 16, label: "+16", cost: 3, gate: { shifts: 5 } },
  { value: 32, label: "+32", cost: 3, gate: { boosts: 2 } },
  { value: 64, label: "+64", cost: 4, gate: { psi: true } },
];

export const BROOD = { name: "Brood", text: "Starts as bare root heads", cost: 2, gate: { shifts: 2 } as Gate } as const;

export const CLOCK_BASE = 0.2;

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
      [{ fgh: "w2" }, 0, 3], [{ fgh: "w^2" }, 0, 3], [{ mark: 0 }, 0, 3, "autoShift"], [{ mark: 3 }, 0, 4], [{ mark: 12 }, 0, 4], [{ mark: 25 }, 0, 4], [{ mark: 38 }, 0, 4],
    ]),
    psiTiers: tiers([[{ bho: 1 }, 1, 0], [{ bho: 2 }, 0, 2], [{ bho: 10 }, 0, 3], [{ bho: 20 }, 0, 3], [{ bho: 44 }, 0, 3], [{ bho: 57 }, 0, 4]]),
  },
  {
    id: "orpheus",
    name: "Orpheus",
    glyph: "note",
    text: "Sings the counter to sleep",
    rules: { lull: true },
    gate: { markups: 1 },
    tiers: tiers([[15, 1, 1, "smartMax"], [100, 1, 0], [1e4, 2, 0, "bar"], [1e12, 1, 1], [{ tower: 4 }, 0, 2], [{ fgh: "w" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 7 }, 1, 0], [{ mark: 33 }, 0, 2], [{ bho: 6 }, 0, 2], [{ bho: 28 }, 0, 3]]),
  },
  {
    id: "iolaus",
    name: "Iolaus",
    glyph: "flame",
    text: "Sears the root stumps",
    rules: { torch: true },
    gate: { shifts: 1 },
    tiers: tiers([[16, 1, 0, "markupMeter"], [150, 1, 1], [{ fgh: "4" }, 1, 0, "headStart"], [{ fgh: "w" }, 1, 2], [{ fgh: "w2" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 16 }, 1, 0], [{ bho: 1 }, 0, 2], [{ bho: 15 }, 0, 2], [{ bho: 44 }, 0, 3]]),
  },
  {
    id: "medea",
    name: "Medea",
    glyph: "drop",
    text: "Regrowth drains the counter; zero ends the duel",
    rules: { blood: true },
    gate: { shifts: 2 },
    tiers: tiers([[100, 1, 0], [1e4, 1, 1, "challengeTarget"], [{ fgh: "4" }, 2, 0], [{ fgh: "w" }, 1, 2], [{ fgh: "w2" }, 0, 4], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 25 }, 1, 0], [{ bho: 3 }, 0, 2], [{ bho: 20 }, 0, 2], [{ bho: 57 }, 0, 3]]),
  },
  {
    id: "apollo",
    name: "Apollo",
    glyph: "arrow",
    text: "Shoots necks before bare heads",
    rules: { volley: true },
    gate: { shifts: 3 },
    tiers: tiers([[1e5, 2, 1], [{ tower: 4 }, 1, 1, "eta"], [{ fgh: "w" }, 1, 2], [{ fgh: "w+1" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 3 }, 1, 0], [{ mark: 39 }, 0, 2], [{ bho: 10 }, 0, 2], [{ bho: 28 }, 0, 2]]),
  },
  {
    id: "nemesis",
    name: "Nemesis",
    glyph: "scales",
    text: "Measures regrowth against your starting counter",
    rules: { hubris: true },
    gate: { shifts: 3 },
    tiers: tiers([[1e4, 1, 1], [{ fgh: "4" }, 2, 0], [{ fgh: "w" }, 1, 2], [{ fgh: "w2" }, 0, 3], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 10 }, 1, 0], [{ bho: 2 }, 0, 2], [{ bho: 15 }, 0, 2], [{ bho: 44 }, 0, 2]]),
  },
  {
    id: "hermes",
    name: "Hermes",
    glyph: "caduceus",
    text: "Lulls the counter, and measures your pride",
    rules: { lull: true, hubris: true },
    gate: { shifts: 4 },
    tiers: tiers([[1e100, 2, 0], [{ fgh: "w" }, 1, 3], [{ fgh: "w2" }, 0, 4], [{ fgh: "w^2" }, 0, 4]]),
    psiTiers: tiers([[{ mark: 18 }, 1, 0], [{ bho: 4 }, 0, 2], [{ bho: 44 }, 0, 3]]),
  },
  {
    id: "philoctetes",
    name: "Philoctetes",
    glyph: "bow",
    text: "Bleeds regrowth, then shoots from afar",
    rules: { blood: true, volley: true },
    gate: { shifts: 4 },
    tiers: tiers([[150, 2, 1], [1e4, 0, 4], [1e12, 0, 5]]),
    psiTiers: tiers([[{ mark: 20, slow: true }, 1, 0], [{ bho: 1, slow: true }, 0, 2], [{ bho: 6, slow: true }, 0, 2], [{ bho: 28, slow: true }, 0, 2]]),
  },
];
