import type { EmblemId } from "./glyphs";
import type { AspectId, Regrowth, Rules } from "../math/battle";
import { OMEGA, type Ord, nat, omegaPow } from "../math/ordinal";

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
];

export const LAWS: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "lin" }, label: "n", text: "Copies the live counter", cost: 2, gate: { shifts: 2 } },
  { value: { kind: "chorus" }, label: "W", text: "Copies the surviving root necks", cost: 3, gate: { shifts: 3 } },
];

export const REGROWTH: readonly AbilityStep<Regrowth>[] = [...STEADY, ...LAWS];

export type RuleId = keyof Rules;

export interface AspectSpec {
  id: AspectId;
  name: string;
  glyph: EmblemId;
  text: string;
  cost: number;
  gate: Gate;
  /** Worn beside one other Aspect instead of replacing it. */
  form?: true;
}

export const ASPECTS: readonly AspectSpec[] = [
  { id: "hydria", name: "Hydria", text: "Every cut raises the counter; regrowth halves", glyph: "hydria", cost: 2, gate: { shifts: 2 } },
  { id: "spire", name: "Spire", text: "Lifts the hydra onto one drowsy stem", glyph: "spire", cost: 3, gate: { shifts: 3 }, form: true },
  { id: "aegis", name: "Aegis", text: "Shields bare heads until every neck falls", glyph: "shield", cost: 3, gate: { shifts: 3 } },
];

export const REST_MS = 30000;
export const REST_CAP_MS = 480000;
export const REFUND_REST_MS = 120000;

export type Ability = "steady" | "law" | "gift" | "brood" | "aspect";

export const GIFT: readonly AbilityStep<number>[] = [
  { value: 0, label: "+0", cost: 0, gate: {} },
  { value: 1, label: "+1", cost: 1, gate: { markups: 1 } },
  { value: 2, label: "+2", cost: 1, gate: { shifts: 1 } },
  { value: 4, label: "+4", cost: 2, gate: { shifts: 2 } },
  { value: 8, label: "+8", cost: 2, gate: { shifts: 4 } },
  { value: 16, label: "+16", cost: 3, gate: { shifts: 5 } },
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

export type ClassId = "linear" | "polynomial" | "exponential" | "doubleExponential";

export interface WeightClass {
  name: string;
  /** Base of the class limit and its starting counter. */
  base: number;
  /** The limit is the largest hydra written in the base below ω^bound. */
  bound: Ord;
}

export const CLASSES: Readonly<Record<ClassId, WeightClass>> = {
  linear: { name: "Linear", base: 10, bound: nat(2) },
  polynomial: { name: "Polynomial", base: 6, bound: OMEGA },
  exponential: { name: "Exponential", base: 4, bound: omegaPow(nat(2)) },
  doubleExponential: { name: "Double exponential", base: 3, bound: omegaPow(OMEGA) },
};

export const WEIGH_IN = "Zeus trims the hydra to the class limit";

/** A count goal: a number, 10^e, 10^10^ee, 10↑↑tower, or f at a CNF index applied to 10. */
export type TierGoal = number | { e: number } | { ee: number } | { tower: number } | { fgh: string };

export interface TierSpec {
  goal: TierGoal;
  cls: ClassId;
  laurels: number;
  apples: number;
  perk?: PerkId;
  /** Opponents whose rules join this tier. */
  allies?: readonly Style[];
  /** Main progress this tier requires beyond its opponent's gate. */
  gate?: Gate;
}

export interface OpponentSpec {
  id: Style;
  name: string;
  glyph: EmblemId;
  text: string;
  rules: Rules;
  gate: Gate;
  tiers: readonly TierSpec[];
}

type TierOpts = Pick<TierSpec, "perk" | "allies" | "gate">;
const tier = (cls: ClassId, goal: TierGoal, laurels: number, apples: number, opts: TierOpts = {}): TierSpec => ({ cls, goal, laurels, apples, ...opts });

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "heracles",
    name: "Heracles",
    glyph: "club",
    text: "Cuts, nothing more",
    rules: {},
    gate: {},
    tiers: [
      tier("linear", 20, 1, 1, { perk: "holdRepeat" }),
      tier("polynomial", 1000, 2, 2),
      tier("polynomial", { fgh: "3" }, 2, 3, { perk: "target" }),
      tier("exponential", { fgh: "w" }, 2, 8, { perk: "autoMarkup" }),
      tier("doubleExponential", { fgh: "w+2" }, 1, 10, { perk: "autoShift" }),
    ],
  },
  {
    id: "orpheus",
    name: "Orpheus",
    glyph: "note",
    text: "Sings the counter to sleep",
    rules: { lull: true },
    gate: { markups: 1 },
    tiers: [
      tier("linear", 30, 1, 1, { perk: "smartMax" }),
      tier("polynomial", 1000, 1, 2),
      tier("exponential", { ee: 33 }, 2, 6, { perk: "bar", gate: { shifts: 3 } }),
      tier("doubleExponential", 100000, 1, 10, { allies: ["medea"], gate: { shifts: 5 } }),
    ],
  },
  {
    id: "iolaus",
    name: "Iolaus",
    glyph: "flame",
    text: "Sears the root stumps",
    rules: { torch: true },
    gate: { shifts: 1 },
    tiers: [
      tier("polynomial", 25, 1, 1, { perk: "markupMeter" }),
      tier("exponential", { e: 33 }, 2, 6, { perk: "headStart", gate: { shifts: 3 } }),
      tier("doubleExponential", { ee: 13 }, 1, 12, { allies: ["orpheus", "medea"], gate: { shifts: 7 } }),
    ],
  },
  {
    id: "medea",
    name: "Medea",
    glyph: "drop",
    text: "Regrowth drains the counter; zero ends the duel",
    rules: { blood: true },
    gate: { shifts: 2 },
    tiers: [
      tier("polynomial", { tower: 20 }, 2, 4),
      tier("exponential", { fgh: "w+1" }, 1, 8, { perk: "challengeTarget", allies: ["nemesis"], gate: { shifts: 4 } }),
      tier("doubleExponential", 397, 1, 12, { allies: ["apollo", "nemesis"], gate: { shifts: 6 } }),
    ],
  },
  {
    id: "apollo",
    name: "Apollo",
    glyph: "arrow",
    text: "Shoots necks before bare heads",
    rules: { volley: true },
    gate: { shifts: 2 },
    tiers: [
      tier("polynomial", 5000, 1, 3),
      tier("exponential", { tower: 1100 }, 1, 8, { perk: "eta", gate: { shifts: 3 } }),
      tier("doubleExponential", { ee: 222 }, 0, 12, { allies: ["orpheus"], gate: { shifts: 6 } }),
    ],
  },
  {
    id: "nemesis",
    name: "Nemesis",
    glyph: "scales",
    text: "Measures regrowth against your starting counter",
    rules: { hubris: true },
    gate: { shifts: 2 },
    tiers: [
      tier("polynomial", { tower: 100 }, 1, 3),
      tier("exponential", { tower: 4 }, 1, 10, { allies: ["apollo"], gate: { shifts: 5 } }),
    ],
  },
  {
    id: "hermes",
    name: "Hermes",
    glyph: "caduceus",
    text: "Lulls the counter, and measures your pride",
    rules: { lull: true, hubris: true },
    gate: { shifts: 4 },
    tiers: [
      tier("exponential", { ee: 33 }, 1, 8),
      tier("doubleExponential", 4000, 1, 12, { allies: ["medea"], gate: { shifts: 6 } }),
    ],
  },
  {
    id: "philoctetes",
    name: "Philoctetes",
    glyph: "bow",
    text: "Bleeds regrowth, then shoots from afar",
    rules: { blood: true, volley: true },
    gate: { shifts: 4 },
    tiers: [
      tier("exponential", 9000000, 1, 8),
      tier("doubleExponential", { tower: 4 }, 0, 12, { allies: ["iolaus"], gate: { shifts: 7 } }),
    ],
  },
];
