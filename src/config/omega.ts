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
  { rule: "Two Challenges at once · no Factor effects or Factor Boosts", reward: "Challenges 1–7 complete, Challenge 8 completions", formula: `At $n \\ge 1$, the completions return after each Collapse. Challenge 8 gets $\\lfloor 3n^{${OMEGA.firstReward}}\\rfloor$, up to ${OMEGA.eightFloor} or the best Challenge 8 count, whichever is higher.` },
  { rule: "Doublings ×1 · no even Challenges", reward: "Doublings", formula: "Outside this Challenge, each doubling multiplies by $2+n$. This includes Factors and Incrementy Doublers." },
  { rule: "No Booster upgrades", reward: "Left-column upgrade costs", formula: "Each completion halves the cost exponent. A base cost of $C$ becomes $C^{(1/2)^n}$, rounded to the nearest Booster." },
  { rule: "Higher Factor Shift costs · Incrementy Doubler cost squared", reward: "Factor Shift costs", formula: "A base cost of $C$ becomes $C^{1/(1+n)}$. The final cost rounds to the nearest OP." },
  { rule: "ℵ multipliers fixed at ×0.0001", reward: "ℵ multipliers", formula: "The exponent $\\max(1, 2-e^{(1-n)/2})$ applies after all other ℵ Power bonuses. It approaches 2 as completions increase." },
  { rule: "Singularity level 1 · only free Functions · no Challenges", reward: "Base Incrementy gain", formula: `The exponent $\\max(1,\\sqrt{\\min(n,${OMEGA.incrementyCap})})$ applies to each ${OMEGA.halfTickMs} ms of production before multipliers. The bonus stops growing at $n=${OMEGA.incrementyCap}$.` },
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
