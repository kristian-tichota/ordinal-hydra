export const COLLAPSE = {
  bhoBoosts: 25,
  cardOffset: 24,
  firstCardMin: 2,
  cardTimeMin: 1000,
  cardTimeLog: 5,
  passivePowerPerMs: 1 / 3000,
  passivePowerCap: 1200,
  powerPerMs: 0.001,
  autoCost: 500,
  autoBulkCost: 2000,
  autoBulkSpend: 1000,
  cardinalsPerMs: 3e-5,
  keepBoosts: 0.1,
  stepMs: 50,
  bulkWindow: 0.022,
  autoCollapseAfter: 10000,
  sluggish: [1e10, 20, 15, 12, 10, 1, -1],
  markupNumbers: { 15: 100, 1.5: 10 },
  passiveOp: 15,
  idleTier1: 0.01,
  boosterRoot: 9,
  alephOmegaRoot: 32,
  opBoostLog: 280,
} as const;

/** Aleph upgrades that open a page. */
export const KEY_ALEPHS = { dark: 3, nine: 10 } as const;

export const ALEPH_UPGRADES: readonly { cost: number; text: string; locked?: boolean; sluggish?: number }[] = [
  { cost: 1, text: "Manifolds boost Tier 2" },
  { cost: 2, text: "Successor ×√Maximize, Maximize ×√Successor" },
  { cost: 4, text: "Dark Upgrades" },
  { cost: 8, text: "Tier 1 and 2 ×log₁₀ log₁₀(OP + 1e10)" },
  { cost: 16, text: "ℵ₂ boosts Incrementy" },
  { cost: 256, text: "ℵ₁ boosts the Dynamic Factor cap" },
  { cost: 65536, text: "ℵ₁ multiplier ×³²√(ℵω + 1)" },
  { cost: 2 ** 32, text: "3% of the best Collapse per second" },
  { cost: 2 ** 64, text: "Keep 10% of Factor Boosts on Collapse", sluggish: 1.5 },
  { cost: 2 ** 128, text: "Challenge 9", sluggish: 1.5 },
];

export const SLUGGISH_TEXT: readonly string[] = [
  "Pending OP flows in at 1% per second",
  "Uncompleted Challenges give ^0.25 rewards",
  "+15 OP/s · Markup at 100 · bulk Challenge completion",
  "Tier 3 automation · Booster boost ≥ 10 + 9√B",
  "Distribute All · Tier 3 upgrades",
  "Keep Incrementy upgrades, Dark Upgrades, Manifolds, and Dark Manifolds on Collapse · Max All, Booster, and Collapse autobuyers · auto-complete · Markup at 10 · endless Challenge 8 · Booster upgrades in Challenge 6 · 4 more Booster and 2 more Aleph upgrades",
];

/** Hover details for Sluggish Milestones, by index. */
export const SLUGGISH_HINT: readonly string[] = ["", "", "", "", "", "The Markup autobuyer also fires when Tier 1 is ×0.01 or less, outside Challenge 8. Challenge 8's reward also boosts Incrementy."];
