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
  decrementyStepMs: 50,
  decrementyStepUntil: 10,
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

export const INCREMENTY = {
  startOrd: 1e270,
  multBase: 1.2,
  multCap: 1e120,
  powerStep: 1.05,
  dynamicSpeedup: 100,
  manifoldPower: 0.5,
  manifoldScale: 3,
  manifoldScaleReduced: 2,
  tier2Flat: [5e8, 1e15],
} as const;

export const INCREMENTY_UPGRADES: readonly { cost: number; text: string; repeat?: boolean }[] = [
  { cost: 1e5, text: "Incrementy multiplier ^1.05", repeat: true },
  { cost: 1e3, text: "Incrementy production ×2", repeat: true },
  { cost: 1e9, text: "Incrementy multiplier ×1.2", repeat: true },
  { cost: 5e15, text: "Manifold effect ×3 · Tier 2 +5e8/s" },
  { cost: 2e22, text: "Manifold effect ×1.26" },
  { cost: 4e23, text: "Manifold scaling 3 → 2" },
  { cost: 1e19, text: "Dynamic Factor rises ×100" },
  { cost: 1e25, text: "Dynamic Factor cap boosts Incrementy" },
  { cost: 1e27, text: "Markup OP ×2 · Tier 2 +1e15/s" },
];

export interface UpgradeSpec {
  cost: number;
  text: string;
  free?: boolean;
  locked?: boolean;
  completions?: number;
}

export const UPGRADES: readonly UpgradeSpec[] = [
  { cost: 1, text: "Factors ×2" },
  { cost: 1, text: "Max All autobuyer" },
  { cost: 1, text: "Markup autobuyer" },
  { cost: 12, text: "Challenges", free: true },
  { cost: 5, text: "OP ×5" },
  { cost: 4, text: "Boosters boost Tier 1 and 2" },
  { cost: 8, text: "+20 OP/s" },
  { cost: 36, text: "Incrementy", free: true },
  { cost: 72, text: "Base −4 if over 7 · resets the ordinal" },
  { cost: 73, text: "Base 5 below 1e270 OP · resets the ordinal" },
  { cost: 16, text: "Factors +3 free levels" },
  { cost: 108, text: "Extend Incrementy", free: true, completions: 7 },
  { cost: 53, text: "Dynamic Factor² in odd Challenges" },
  { cost: 74, text: "Dynamic Factor drain ÷1e299" },
  { cost: 66, text: "Markup OP ×666,666 below base 6" },
  { cost: 324, text: "Next layer", free: true, locked: true, completions: 22 },
];

export const CHALLENGES: readonly { rule: string; reward: string }[] = [
  { rule: "1 autoclicker each at 1e6 OP · passive OP ×125 with OP ×5", reward: "Factor 1 boosts Tier 1 and 2" },
  { rule: "No Factors · no Challenge 1 reward", reward: "Factor 2 boosts Tier 1 and 2" },
  { rule: "Base +5 · free Factor levels ×2", reward: "Factor 3 boosts Tier 1 and 2" },
  { rule: "Factor Shifts keep the base", reward: "Factor 4 boosts Tier 1 and 2" },
  { rule: "At most 2 Factor Shifts", reward: "Factor 5 boosts Tier 1 and 2" },
  {
    rule: "Dynamic Factor drains fast · Markup keeps no OP · no Booster upgrades · 1000 Successor clicks per Markup · no Quadrupler",
    reward: "Factor 6 boosts Tier 1 and 2",
  },
  { rule: "Challenges 1–6 at once · Challenge 6 completions multiply Markup OP", reward: "Factor 7 boosts Tier 1 and 2" },
  {
    rule: "Rising decrementy divides Tier 1 · Booster upgrades refunded · no Challenge rewards · Challenge 7 completions multiply OP · Markup keeps no OP · 1000 Successor clicks per Markup · no Quadrupler · ordinal ≤ ω^(ω3)",
    reward: "Dynamic Factor cap boosts Tier 1 and 2",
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
  return goals.map((goal, i) => ({ goal, laurels: LAUREL_CURVE[Math.min(i, LAUREL_CURVE.length - 1)], perk: perks[i + 1] }));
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
  headMin: 0.75,
  headShare: 1,
  staggerFrom: 6,
  staggerRows: 2,
  staggerStep: 2.3,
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
  duelDecay: 0.88,
  duelMinMs: 60,
  duelBudgetMs: [7000, 26000],
  duelLearnTiers: 12,
  duelRush: 0.4,
  duelBatchGrow: 1.3,
  duelWork: 500,
  duelHurryMs: 1200,
  duelFinishMs: 700,
  holdRepeatMs: 125,
} as const;
