import type { Regrowth, Style } from "./math/battle";
import { markValue } from "./math/psi";

export const SAVE_KEY = "hydra-garden-save";
export const SAVE_VERSION = 1;

export const CORE = {
  startBase: 10,
  markupNumber: 10240,
  autoCost: 100,
  challengeAutoCost: 1e6,
  overflowOp: 1e265,
  opCap: 1e258,
  epsilonOrd: 3 ** 27,
  manualClicks: 1000,
  dynamicPerMs: 2e-6,
  dynamicCap: 10,
  dynamicDrainPerMs: 1e297,
  dynamicDrainSlow: 1e299,
  quadrupler: 4,
  passiveOp: 20,
  decrementyPerMs: 0.000666 / 50,
  challengeEightCapOp: 1e30,
  shiftCosts: [200, 1000, 1e4, 3.5e5, 1e12, 1e21, 1e100, 1.095e272, Infinity],
  factorCostExp: [2, 2, 2, 3, 3, 6, 30, 100],
  factorMax: [9, 8, 7, 4, 4, 3, 2],
  challengeCurve: [0, 0.5, 0.75, 1],
  challengeGoals: [
    [1e32, 1e223, 5e270],
    [5e270, markValue(10) + 1e270, markValue(17) + 1e270],
    [1e200, 1e214, 1e256],
    [1e33, 5e113, 1.5e119],
    [1e122, 3.33e136, 1e219],
    [1.02e33, 1e44, 4.75e108],
    [1.05e13, 4.18e18, 1.02e20],
  ],
  challengeEightGoal: 3e10,
  endBoosts: 25,
  offlineSteps: 2000,
  offlineCapMs: 7 * 24 * 3600 * 1000,
} as const;

export interface UpgradeSpec {
  cost: number;
  text: string;
  free?: boolean;
  locked?: boolean;
  completions?: number;
}

export const UPGRADES: readonly UpgradeSpec[] = [
  { cost: 1, text: "Each Factor is twice as powerful" },
  { cost: 1, text: "Unlock the Max All autobuyer" },
  { cost: 1, text: "Unlock the Markup autobuyer" },
  { cost: 12, text: "Unlock Challenges", free: true },
  { cost: 5, text: "Gain 5× as much OP" },
  { cost: 4, text: "Boosters boost Tier 1 and Tier 2 automation" },
  { cost: 8, text: "Gain 20 OP per second" },
  { cost: 36, text: "Unlock Incrementy", free: true, locked: true },
  { cost: 72, text: "The base is reduced by 4 if it is over 7. Resets the ordinal" },
  { cost: 73, text: "The base is always 5 below 1e270 OP. Resets the ordinal" },
  { cost: 16, text: "Each Factor gets 3 free levels" },
  { cost: 108, text: "Extend Incrementy", free: true, locked: true, completions: 7 },
  { cost: 53, text: "In odd-numbered Challenges the Dynamic Factor is squared" },
  { cost: 74, text: "The Dynamic Factor decreases 1e299 times slower" },
  { cost: 66, text: "Markup gives 666666× OP if the base is below 6" },
  { cost: 324, text: "Unlock the next layer", free: true, locked: true, completions: 22 },
];

export const CHALLENGES: readonly { rule: string; reward: string }[] = [
  { rule: "Autoclicker costs scale far worse. With the 5× OP upgrade, passive OP is 125× higher.", reward: "Factor 1 boosts Tier 1 and 2" },
  { rule: "Factors cannot be bought. The Challenge 1 reward is disabled.", reward: "Factor 2 boosts Tier 1 and 2" },
  { rule: "The base is 5 higher. Free Factor levels are doubled.", reward: "Factor 3 boosts Tier 1 and 2" },
  { rule: "Factor Shifts do not reduce the base.", reward: "Factor 4 boosts Tier 1 and 2" },
  { rule: "At most 2 Factor Shifts.", reward: "Factor 5 boosts Tier 1 and 2" },
  {
    rule: "The Dynamic Factor drains rapidly, Markup keeps no OP, no Booster upgrades can be bought, at most 1000 manual Successor clicks per Markup, and the Quadrupler is disabled.",
    reward: "Factor 6 boosts Tier 1 and 2",
  },
  { rule: "All previous Challenges at once. Challenge 6 completions multiply Markup OP.", reward: "Factor 7 boosts Tier 1 and 2" },
  {
    rule: "Rising decrementy divides Tier 1, Booster upgrades are refunded, Challenge rewards are disabled, Challenge 7 completions multiply OP, Markup keeps no OP, at most 1000 manual Successor clicks per Markup, no Quadrupler, and the ordinal is capped at ω^(ω3).",
    reward: "The Dynamic Factor cap boosts Tier 1 and 2",
  },
];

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
  holdRepeat: { name: "Steady hand", text: "Holding Successor or Maximize repeats the click 8 times per second." },
  smartMax: { name: "Reflex", text: "A manual Successor click maximizes automatically when the last digit is full." },
  target: { name: "Surveyor", text: "Shows the ordinal that the next Factor Shift or Factor Boost requires." },
  bar: { name: "Gauge", text: "Shows a progress bar toward the next Factor Shift or Factor Boost." },
  eta: { name: "Almanac", text: "Shows an estimated time until the next Factor Shift or Factor Boost." },
  headStart: { name: "Head start", text: "A Factor Shift leaves one Successor and one Maximize autoclicker." },
  markupMeter: { name: "Scales", text: "Shows OP per second of the current run and the best rate seen in it." },
  autoMarkup: { name: "Tidy garden", text: "Below 1e265 OP, performs a Markup every 5 seconds when it at least doubles the OP." },
  autoShift: { name: "Second nature", text: "Performs a Factor Shift as soon as it is affordable." },
  challengeTarget: { name: "Cartographer", text: "Shows Challenge goals as ordinals in the current base." },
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
  style: string;
  math: string;
  gate: Gate;
  tiers: readonly TierSpec[];
}

const LAUREL_CURVE = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5];

function tiers(goals: readonly TierGoal[], perks: Partial<Record<number, PerkId>>): TierSpec[] {
  return goals.map((goal, i) => ({ goal, laurels: LAUREL_CURVE[Math.min(i, LAUREL_CURVE.length - 1)], perk: perks[i + 1] }));
}

export const OPPONENTS: readonly OpponentSpec[] = [
  {
    id: "hercules",
    name: "Hercules",
    style: "Cuts the smallest head first. Every head cut at the root raises the regrowth counter.",
    math: "With regrowth n the count is the Hardy function H_α(n₀), the number shown above the hydra.",
    gate: {},
    tiers: tiers(
      [20, 50, 200, 5000, 1e10, 1e100, { tower: 5 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w+1" }, { fgh: "w2" }, { fgh: "w^2" }, { mark: 0 }, { mark: 3 }, { mark: 12 }, { mark: 25 }, { mark: 38 }],
      { 1: "holdRepeat", 4: "target", 8: "autoMarkup", 13: "autoShift" },
    ),
  },
  {
    id: "orpheus",
    name: "Orpheus",
    style: "A lullaby resets the regrowth counter after every root neck.",
    math: "Composition becomes a sum: Σ kᵢ·(H_{ω^γᵢ}(n₀) − n₀). Only the leading neck matters.",
    gate: { markups: 1 },
    tiers: tiers([40, 240, 1000, 1e5, { tower: 4 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w2" }, { fgh: "w^2" }, { mark: 3 }], { 1: "smartMax", 3: "bar" }),
  },
  {
    id: "iolaus",
    name: "Iolaus",
    style: "A torch cauterizes every stump at the root, so root necks never regrow.",
    math: "One tower level is stripped: a neck ω^γ withstands H_γ(n) + 1 blows.",
    gate: { shifts: 1 },
    tiers: tiers([50, 400, 1e4, 1e9, 1e20, { tower: 3 }, { tower: 6 }, { mark: 0 }], { 1: "markupMeter", 3: "headStart" }),
  },
  {
    id: "medea",
    name: "Medea",
    style: "A potion pushes the chosen regrowth one rung down its ladder.",
    math: "The duel is fought with the previous regrowth function: 2ⁿ becomes n, n becomes 10, 2 becomes 1.",
    gate: { shifts: 2 },
    tiers: tiers([25, 150, 5000, 1e12, 1e20, 1e100, { tower: 5 }, { fgh: "w" }, { fgh: "w^2" }, { mark: 0 }, { mark: 12 }], { 2: "challengeTarget" }),
  },
  {
    id: "apollo",
    name: "Apollo",
    style: "Shoots the largest neck first, so the counter never rises while necks unfold.",
    math: "The fast-growing count collapses to the slow-growing G_α(r(n₀)); with regrowth 10 it equals the OP value.",
    gate: { shifts: 3 },
    tiers: tiers([2000, 1e6, 1e12, 1e21, 1e100, { tower: 4 }, { tower: 8 }, { fgh: "4" }, { fgh: "w" }, { fgh: "w2" }, { fgh: "w^2" }], { 2: "eta" }),
  },
];

export const SOLARIZED = {
  base03: 0x002b36,
  base02: 0x073642,
  base01: 0x586e75,
  base00: 0x657b83,
  base0: 0x839496,
  base1: 0x93a1a1,
  base2: 0xeee8d5,
  base3: 0xfdf6e3,
  yellow: 0xb58900,
  orange: 0xcb4b16,
  red: 0xdc322f,
  magenta: 0xd33682,
  violet: 0x6c71c4,
  blue: 0x268bd2,
  cyan: 0x2aa198,
  green: 0x859900,
} as const;

export const VIEW = {
  maxNodes: 300,
  headCap: 28,
  simHz: 60,
  hudHz: 12,
  rebuildHz: 30,
  ring: 92,
  ringShrink: 0.86,
  ringMin: 0.5,
  fan: 1.32,
  loose: 1.35,
  looseRoot: 1.9,
  gap: 12,
  headRadius: 15,
  knotRadius: 5,
  neckWidth: 3,
  bodyRadius: 26,
  spring: 70,
  wander: 3.2,
  waveAmp: 4,
  waveHz: 0.45,
  beatPeriod: 2.4,
  beatLag: 0.1,
  beatAmp: 0.06,
  curiosity: 110,
  blinkEvery: 3.6,
  sparkles: 320,
  duelStepMs: 420,
  duelSteps: 3,
  duelFinishMs: 700,
  holdRepeatMs: 125,
} as const;
