/** Booster upgrades that open a page or a layer. */
export const KEY_UPGRADES = { challenges: 4, incrementy: 8, extend: 12, collapse: 16, singularity: 20, omega: 24 } as const;

export const INCREMENTY_UPGRADES: readonly { cost: number; text: string; repeat?: boolean }[] = [
  { cost: 1e5, text: "Incrementy exponent ×1.05", repeat: true },
  { cost: 1e3, text: "Incrementy production ×2", repeat: true },
  { cost: 1e9, text: "Incrementy multiplier ×1.2", repeat: true },
  { cost: 5e15, text: "Manifold effect ×3 · Tier 2 +5e8/s" },
  { cost: 2e22, text: "Manifold effect ×1.26" },
  { cost: 4e23, text: "Manifold cost base $3 \\to 2$" },
  { cost: 1e19, text: "Dynamic Factor rises ×100" },
  { cost: 1e25, text: "Incrementy gain × Dynamic Factor cap" },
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
  { cost: 1, text: "Factors" },
  { cost: 1, text: "Max All autobuyer" },
  { cost: 1, text: "Markup autobuyer" },
  { cost: 12, text: "Unlock Challenges", free: true },
  { cost: 5, text: "OP ×5" },
  { cost: 4, text: "Unspent Boosters boost Tier 1 and 2" },
  { cost: 8, text: "+20 OP/s" },
  { cost: 36, text: "Unlock Incrementy", free: true },
  { cost: 72, text: "Base −4 if over 7 · resets the ordinal" },
  { cost: 73, text: "Base 5 at ≤1e270 OP · resets the ordinal" },
  { cost: 16, text: "Factors +3 free levels" },
  { cost: 108, text: "Unlock Manifolds and 6 Incrementy upgrades", free: true, completions: 7 },
  { cost: 53, text: "Dynamic Factor² in odd Challenges" },
  { cost: 74, text: "Dynamic Factor drop 1e300/s → 10/s" },
  { cost: 66, text: "Markup OP ×666,666 below base 6" },
  { cost: 324, text: "First Collapse · reset run", free: true, completions: 22 },
  { cost: Infinity, text: "Challenges past 3 completions", locked: true },
  { cost: Infinity, text: "?", locked: true },
  { cost: 8e8, text: "Passive OP ×666,666 below base 6" },
  { cost: 1e11, text: "Unlock Singularity", free: true, completions: 33 },
  { cost: Infinity, text: "?", locked: true },
  { cost: Infinity, text: "?", locked: true },
  { cost: 2e19, text: "Base 6 becomes 5" },
  { cost: 1e21, text: "Unlock Omega Challenges", free: true, completions: 37 },
];

/** Booster upgrade presets: slot count and name length. */
export const PRESETS = { limit: 6, nameLength: 16 } as const;

/** Booster upgrades a preset can hold: paid and not locked. */
export const PRESET_UPGRADES: ReadonlySet<number> = new Set(UPGRADES.flatMap((spec, i) => (spec.free || spec.locked ? [] : [i + 1])));

export const CHALLENGES: readonly { rule: string; reward: string }[] = [
  { rule: "1 autoclicker each at 1e6 OP · passive OP ×125 with OP ×5", reward: "Factor 1" },
  { rule: "Factors cannot be bought · no Challenge 1 reward", reward: "Factor 2" },
  { rule: "Base +5 · free Factor levels", reward: "Factor 3" },
  { rule: "Factor Shifts keep the base", reward: "Factor 4" },
  { rule: "At most 2 Factor Shifts", reward: "Factor 5" },
  {
    rule: "Markup keeps no OP · 1,000 Successor clicks per Markup · no Quadrupler",
    reward: "Factor 6",
  },
  { rule: "Challenges 1–6 at once · Challenge 6 completions multiply Markup OP", reward: "Factor 7" },
  {
    rule: "Challenge 6 without its drop · Booster upgrades refunded except autobuyers · right-column upgrades can be bought · rising decrementy divides Tier 1 · no Challenge rewards · Challenge 7 completions multiply OP",
    reward: "Dynamic Factor cap",
  },
];

export const CHALLENGE_REWARDS = "Rewards boost Tier 1 and 2";

export const CHALLENGE_NINE = { rule: "Time $\\times 10^{-15}$ · no goal · unavailable in Omega Challenges", reward: "" } as const;
