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
  { cost: 1, text: "Tier 2 × Manifold bonus" },
  { cost: 2, text: "Successor $\\times\\sqrt{\\text{Maximize}}$, Maximize $\\times\\sqrt{\\text{Successor}}$" },
  { cost: 4, text: "Unlock Dark Upgrades" },
  { cost: 8, text: "Tier 1 and 2 $\\times\\log_{10}\\log_{10}$ $(\\text{OP} + 10^{10})$" },
  { cost: 16, text: "Incrementy gain × ℵ₂ bonus" },
  { cost: 256, text: "Dynamic Factor cap × ℵ₁ bonus" },
  { cost: 65536, text: "ℵ₁ multiplier $\\times\\sqrt[\\scriptstyle 32]{\\aleph_\\omega + 1}$" },
  { cost: 2 ** 32, text: "3% of peak Cardinal gain per second" },
  { cost: 2 ** 64, text: "Keep 10% of Factor Boosts on Collapse", sluggish: 1.5 },
  { cost: 2 ** 128, text: "Unlock Challenge 9", sluggish: 1.5 },
];

export const SLUGGISH_TEXT: readonly string[] = [
  "Pending OP flows in at 1% per second",
  "Uncompleted Challenges 1–7 grant Factor bonuses ^0.25",
  "+15 OP/s · Markup at 100 · bulk Challenge completion",
  "Tier 3 automation · Booster boost $\\geq 10 + 9\\sqrt{B}$",
  "Distribute Cardinals · Tier 3 upgrades",
  "Keep Incrementy upgrades, Dark Upgrades, Manifolds, and Dark Manifolds on Collapse · Max All, Booster, and Collapse autobuyers · auto-complete · Markup at 10 · endless Challenge 8 · Booster upgrades in Challenge 6 · 4 more Booster and 2 more Aleph upgrades",
];

export const SLUGGISH_HINT: readonly string[] = [
  "OP rises toward the pending Markup gain and stops there. At 10²⁷⁰ pending OP or above it catches up instantly.",
  "Challenges 1–7 with no completions grant the fourth root of their Factor bonus.",
  "Completing a Challenge grants every completion whose OP goal is met.",
  "For B unspent Boosters, the Tier 1 and 2 multiplier becomes 10 + max(B^0.9, 9√B).",
  "Distribute divides Cardinals equally among the three ℵ types. Tier 3 upgrades increase automation speed.",
  "The Markup autobuyer also fires when Tier 1 is ×0.01 or less, outside Challenge 8. Challenge 8's reward also boosts Incrementy.",
];
