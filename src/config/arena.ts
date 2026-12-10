import type { EmblemId } from "./glyphs";
import type { AspectId, Regrowth, Rules } from "../math/battle";
import { OMEGA, type Ord, nat, omegaPow } from "../math/ordinal";

export type Style = "heracles" | "orpheus" | "iolaus" | "medea" | "apollo" | "nemesis" | "hermes" | "philoctetes";

/** Main progress an Arena step requires. */
export type Gate = { shifts?: number; boosts?: number; markups?: number; psi?: boolean };

/** A duel on a small fixed hydra that shows one rule and pays nothing. */
export interface Lesson {
  hydra: string;
  regrowth: Regrowth;
  start: number;
  brood?: number;
  aspect?: AspectId;
}

const lesson = (hydra: string, regrowth: number | Regrowth, start: number, more: Pick<Lesson, "brood" | "aspect"> = {}): Lesson => ({ hydra, regrowth: typeof regrowth === "number" ? { kind: "const", c: regrowth } : regrowth, start, ...more });

export interface AbilityStep<T> {
  value: T;
  label: string;
  cost: number;
  gate: Gate;
  lesson?: Lesson;
  tip?: string;
}

export const STEADY: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "const", c: 2 }, label: "2", cost: 0, gate: {} },
  { value: { kind: "const", c: 3 }, label: "3", cost: 1, gate: { markups: 1 } },
  { value: { kind: "const", c: 5 }, label: "5", cost: 1, gate: { shifts: 1 } },
  { value: { kind: "const", c: 10 }, label: "10", cost: 2, gate: { shifts: 2 } },
];

export const LAWS: readonly AbilityStep<Regrowth>[] = [
  { value: { kind: "lin" }, label: "= counter", cost: 4, gate: { shifts: 2 }, lesson: lesson("w*2+1", { kind: "lin" }, 2), tip: "Regrowth equals the live counter on each deeper cut" },
  { value: { kind: "chorus" }, label: "= root necks + root heads", cost: 5, gate: { shifts: 2 }, lesson: lesson("w^2+w*2", { kind: "chorus" }, 3), tip: "Regrowth equals the count of root necks plus bare root heads on the body" },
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
  lesson: Lesson;
}

export const ASPECTS: readonly AspectSpec[] = [
  { id: "hydria", name: "+1 per cut", text: "Every cut adds +1 to counter; regrowth ÷ 2, rounded\u00a0down", glyph: "perCut", cost: 3, gate: { shifts: 3 }, lesson: lesson("w^2+1", 2, 3, { aspect: "hydria" }) },
  { id: "spire", name: "One root neck", text: "Puts whole hydra on one root neck; counter starts at\u00a01", glyph: "oneNeck", cost: 5, gate: { shifts: 2 }, lesson: lesson("2", 2, 3, { aspect: "spire" }) },
  { id: "aegis", name: "Largest first", text: "Cuts largest root neck first, root heads last", glyph: "largest", cost: 5, gate: { shifts: 4 }, lesson: lesson("w^2+w+1", 2, 3, { aspect: "aegis" }) },
];

export const REST_MS = 15000;
export const REST_CAP_MS = 30000;
export const REFUND_REST_MS = 15000;

export type Ability = "steady" | "law" | "gift" | "brood" | "aspect";

export const GIFT: readonly AbilityStep<number>[] = [
  { value: 0, label: "+0", cost: 0, gate: {} },
  { value: 1, label: "+1", cost: 1, gate: { markups: 1 } },
  { value: 2, label: "+2", cost: 1, gate: { shifts: 1 } },
  { value: 4, label: "+4", cost: 1, gate: { shifts: 2 } },
  { value: 8, label: "+8", cost: 2, gate: { shifts: 3 } },
  { value: 16, label: "+16", cost: 2, gate: { shifts: 5 } },
];

export const BROOD = { name: "As root heads", text: "Adds start counter bonus as root heads instead", cost: 2, gate: { shifts: 2 } as Gate, lesson: lesson("w", 2, 3, { brood: 2 }) } as const;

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
  holdRepeat: { name: "Hold to repeat", text: "Hold Successor or Maximize: 8 clicks/s" },
  smartMax: { name: "Successor maximizes", text: "Manual Successor maximizes a full last digit" },
  target: { name: "Goal ordinal", text: "Next Factor Shift or Factor Boost as an ordinal" },
  bar: { name: "Progress bar", text: "Progress bar to the next Factor Shift or Factor Boost" },
  eta: { name: "Time to goal", text: "Time to the next Factor Shift or Factor Boost" },
  headStart: { name: "Keep autoclickers", text: "Factor Shift keeps 1 Successor and 1 Maximize autoclicker" },
  markupMeter: { name: "OP/s meter", text: "OP/s of the run and its best" },
  autoMarkup: { name: "Early Auto Markup", text: "Below 1e265 OP: Markup every 5 s if it doubles OP" },
  autoShift: { name: "Auto Factor Shift", text: "Factor Shift when affordable" },
  challengeTarget: { name: "Challenge goal ordinals", text: "Challenge goals as ordinals" },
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

export const DUEL_RULE = "Fights a copy of your hydra, smallest head first. Root head: +1 counter. Deeper head: copies parent neck\u00a0×\u00a0regrowth. Score\u00a0=\u00a0final counter.";

/** Base rule once a rule that lowers or resets the counter during a duel is revealed. */
export const DUEL_RULE_DROPS = "Fights a copy of your hydra, smallest head first. Root head: +1 counter. Deeper head: copies parent neck\u00a0×\u00a0regrowth. Score\u00a0=\u00a0start counter + all\u00a0+1s (drops and resets do not subtract).";
export const TRIM_RULE = "Hydras above the limit are trimmed to the largest below it, in that base.";

export type Prize = "laurels" | "apples" | "lemmas";

/** Singular and plural names of the side-game currencies. */
export const PRIZE_NAMES: Readonly<Record<Prize, readonly [string, string]>> = { laurels: ["Arena point", "Arena points"], apples: ["Trophy", "Trophies"], lemmas: ["Puzzle point", "Puzzle points"] };

/** A count goal: a number, 10^e, 10^10^ee, 10↑↑tower, or f_α(10). */
export type TierGoal = number | { e: number } | { ee: number } | { tower: number } | { fgh: string };

export interface TierSpec {
  goal: TierGoal;
  cls: ClassId;
  laurels: number;
  apples: number;
  perk?: PerkId;
  /** Opponents whose rules join this goal as extra rules. */
  allies?: readonly Style[];
  /** Main progress this tier requires beyond its opponent's gate. */
  gate?: Gate;
}

export interface OpponentSpec {
  id: Style;
  name: string;
  /** Sign of its rule; absent for an opponent that combines rules, which shows the signs of its parts. */
  glyph?: EmblemId;
  /** Rule text; an opponent with rules and no text combines the rules of others. */
  text?: string;
  rules: Rules;
  gate: Gate;
  /** Absent for an opponent that combines rules. */
  lesson?: Lesson;
  tiers: readonly TierSpec[];
}

type TierOpts = Pick<TierSpec, "perk" | "allies" | "gate">;
const tier = (cls: ClassId, goal: TierGoal, laurels: number, apples: number, opts: TierOpts = {}): TierSpec => ({ cls, goal, laurels, apples, ...opts });

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "heracles",
    name: "Standard",
    glyph: "standard",
    text: "Uses base rule",
    rules: {},
    gate: {},
    lesson: lesson("w^2+w+1", 2, 3),
    tiers: [
      tier("linear", 20, 2, 1, { perk: "holdRepeat" }),
      tier("polynomial", 1000, 0, 3),
      tier("polynomial", { fgh: "3" }, 0, 4, { perk: "target" }),
      tier("exponential", { fgh: "w" }, 0, 8, { perk: "autoMarkup" }),
      tier("doubleExponential", { fgh: "w^2" }, 0, 12, { perk: "autoShift" }),
    ],
  },
  {
    id: "orpheus",
    name: "Drop to 1",
    glyph: "drop",
    text: "Counter starts at\u00a01 and resets to\u00a01 after clearing each original root head or neck",
    rules: { lull: true },
    gate: { markups: 1 },
    lesson: lesson("w^2+w+1", 2, 5),
    tiers: [
      tier("linear", 30, 3, 2, { perk: "smartMax" }),
      tier("polynomial", { e: 30 }, 2, 5, { gate: { shifts: 2 }, perk: "bar" }),
      tier("exponential", { tower: 10 }, 0, 8, { gate: { shifts: 4 } }),
    ],
  },
  {
    id: "iolaus",
    name: "Root neck +1",
    glyph: "rootNeck",
    text: "Heads directly on a root neck add\u00a0+1 to counter with no regrowth",
    rules: { torch: true },
    gate: { shifts: 2 },
    lesson: lesson("w^w+w^2", 2, 3),
    tiers: [
      tier("polynomial", 10000, 2, 5, { perk: "markupMeter" }),
      tier("exponential", { fgh: "w" }, 0, 9, { gate: { shifts: 4 } }),
      tier("doubleExponential", { fgh: "w+2" }, 1, 18, { allies: ["orpheus", "nemesis"], gate: { shifts: 6 } }),
    ],
  },
  {
    id: "medea",
    name: "Costly regrowth",
    glyph: "costly",
    text: "Regrowth lowers counter by\u00a0⅓ of regrowth (rounded\u00a0up); 0\u00a0ends\u00a0duel",
    rules: { blood: true },
    gate: { shifts: 4 },
    lesson: lesson("w^w+1", 2, 2),
    tiers: [
      tier("exponential", { fgh: "w" }, 1, 8, { perk: "challengeTarget" }),
      tier("doubleExponential", { fgh: "w" }, 1, 17, { allies: ["nemesis"], gate: { shifts: 6 } }),
    ],
  },
  {
    id: "apollo",
    name: "Largest first",
    glyph: "largest",
    text: "Cuts largest root neck first, root heads last",
    rules: { volley: true },
    gate: { shifts: 2 },
    lesson: lesson("w^2+w+1", 2, 3),
    tiers: [
      tier("polynomial", { ee: 10 }, 2, 5, { perk: "eta" }),
      tier("exponential", { tower: 10 }, 1, 10, { allies: ["nemesis"], gate: { shifts: 5 } }),
    ],
  },
  {
    id: "nemesis",
    name: "Divided regrowth",
    glyph: "divided",
    text: "Divides regrowth by starting counter (before drops to\u00a01), rounded\u00a0down",
    rules: { hubris: true },
    gate: { shifts: 3 },
    lesson: lesson("w^2+w+2", 2, 3),
    tiers: [tier("polynomial", { e: 12 }, 1, 6, { perk: "headStart" })],
  },
  {
    id: "hermes",
    name: "Drop to 1 + Divided regrowth",
    rules: { lull: true, hubris: true },
    gate: { shifts: 5 },
    tiers: [
      tier("exponential", { e: 15 }, 1, 8),
      tier("doubleExponential", { fgh: "3" }, 0, 15, { gate: { shifts: 6 } }),
    ],
  },
  {
    id: "philoctetes",
    name: "Costly regrowth + Largest first",
    rules: { blood: true, volley: true },
    gate: { shifts: 5 },
    tiers: [
      tier("exponential", 1000000, 1, 7),
      tier("doubleExponential", 10000000, 1, 11, { gate: { shifts: 6 } }),
    ],
  },
];

const ruleIds = (rules: Rules): RuleId[] => (Object.keys(rules) as RuleId[]).filter((r) => rules[r]);

/** Rule signs of each opponent, in the order of OPPONENTS: its own, or those of the opponents whose rules it combines. */
const SIGNS: readonly (readonly EmblemId[])[] = OPPONENTS.map((o) =>
  o.glyph ? [o.glyph] : OPPONENTS.flatMap((p) => (p.glyph && ruleIds(p.rules).length > 0 && ruleIds(p.rules).every((r) => o.rules[r]) ? [p.glyph] : [])),
);

/** Returns the rule signs an opponent shows: one, or one per part of a combined opponent. */
export const opponentSigns = (spec: OpponentSpec): readonly EmblemId[] => SIGNS[OPPONENTS.indexOf(spec)] ?? [];
