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

/** Omega Challenge rules and rewards; the formula, with n its completions, shows on hover. */
export const OMEGA_CHALLENGES: readonly { rule: string; reward: string; formula: string }[] = [
  { rule: "Two Challenges at once · Factors are useless · no Factor Boosts", reward: "Challenges 1–7 complete, Challenge 8 completions", formula: "Challenge 8 completions ⌊3n^1.4⌋, up to max(16, most ever)" },
  { rule: "Doublings ×1 · no even Challenges", reward: "Doublings", formula: "Doublings ×(2 + n)" },
  { rule: "No Booster upgrades", reward: "Left-column upgrade costs", formula: "Left-column upgrade costs ^0.5ⁿ" },
  { rule: "Factor Shifts and Incrementy production cost far more", reward: "Factor Shift costs", formula: "Factor Shift costs ^1/(1 + n)" },
  { rule: "ℵ multipliers ×0.0001", reward: "ℵ\u00a0multipliers", formula: "ℵ multipliers ^(2 − e^(0.5 − 0.5n))" },
  { rule: "Singularity level 1 · no Functions · no Challenges", reward: "Incrementy base", formula: "Incrementy base ^√min(n, 1.1)" },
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
  "Singularity slider, maximize, and level 1",
  "Functions 11, 21, 22, 23 free · advanced autoshift",
  "Automatic Incrementy and Dark upgrades, Dark Manifolds, and Manifolds without spending",
];
