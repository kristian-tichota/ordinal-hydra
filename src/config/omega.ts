export const OMEGA = {
  goals: [1e16, 1e55, 1e75, 1e93, 1e50, 1e85],
  secondSetFbps: 5e8,
  pairChallenge: 1,
  pairMax: 8,
  fourthShiftCosts: [5e106, 5e146, 1e250, 1e136, 1e135, 1e234, 1e250, 1.095e272, Infinity],
  alephStuck: 1e-4,
  firstReward: 1.4,
  eightFloor: 16,
  incrementyCap: 1.1,
  halfTickMs: 25,
} as const;

export const OMEGA_CHALLENGES: readonly { rule: string; reward: string; formula: string }[] = [
  { rule: "Two Challenges at once · no Factor effects or Factor Boosts", reward: "Challenges 1–7 complete, Challenge 8 completions", formula: `At n ≥ 1, Challenges 1–7 each get 3 completions. Challenge 8 gets ⌊3n^${OMEGA.firstReward}⌋ completions, capped at max(${OMEGA.eightFloor}, best Challenge 8 count).` },
  { rule: "Doublings ×1 · no even Challenges", reward: "Doublings", formula: "Each doubling multiplies by 2 + n, except in Omega Challenge 2, where it multiplies by 1." },
  { rule: "No Booster upgrades", reward: "Left-column upgrade costs", formula: "The left column of Booster upgrades costs round(base cost^(0.5^n))." },
  { rule: "Higher Factor Shift costs · Incrementy Doubler cost squared", reward: "Factor Shift costs", formula: "Factor Shift costs become base cost^(1/(1 + n)). Function 73 then takes the square root for Shift 4. Costs round to the nearest OP." },
  { rule: "ℵ multipliers fixed at ×0.0001", reward: "ℵ multipliers", formula: "Raise each ℵ Power multiplier to max(1, 2 − e^((1 − n)/2))." },
  { rule: "Singularity level 1 · only free Functions · no Challenges", reward: "Base Incrementy gain", formula: `Raise base Incrementy gain per ${OMEGA.halfTickMs} ms to max(1, √min(n, ${OMEGA.incrementyCap})).` },
];

export const BASELESS = {
  thresholds: [5 ** 75, 5 ** 90, 5 ** 115, 5 ** 120],
  base: 5,
  unlockFunction: 51,
  refundFunction: 11,
  freeFunctions: [11, 21, 22, 23],
  freeFunctionMax: 25,
  respecCost: 1,
  buyMaxCost: 100,
  pointMs: 1000,
  advancedShifts: 5,
} as const;

export const BASELESS_TEXT: readonly string[] = [
  "+1 Refund Point per second",
  "Singularity slider, Min and Max",
  "Keep Functions 11, 21, 22 and 23 for free · advanced autoshift",
  "Automatic Incrementy and Dark upgrades, Dark Manifolds, and Manifolds without spending",
];
