import { PORTAL_ACHIEVEMENTS } from "./achievements";
import { VERSE } from "./verse";

export const DARK = {
  costBases: [5, 1000, 9],
  potency: 0.95,
  growth: 2,
  tierMult: 1.2,
  manifoldBase: 3,
  manifoldBaseReduced: 2,
  manifoldPower: 0.1,
  manifoldBoost: 3.78,
  sacrificeBase: 5,
  sacrificeScale: 250000,
} as const;

export const DARK_UPGRADES: readonly { text: string }[] = [
  { text: "Decrementy potency −5%" },
  { text: "Decrementy growth ×0.5 below ω^(ω3), ×2 above" },
  { text: "Tier 1 and 2 ×1.2" },
];

export const SINGULARITY = {
  darkCost: 1e6,
  darkBase: 5,
  darkBaseReduced: 4,
  omegaCost: 1e20,
  omegaBase: 100,
  omegaBaseReduced: 30,
  functionsAt: 20,
  boostPower: 1.4,
  alephBoost: 1.5,
  unspentBoost: 0.4,
  fourthShiftRoot: 0.5,
  fourthShiftFbps: 5e8,
  cappedEight: 5,
  wideEightOp: 1e10,
} as const;

export interface FunctionSpec {
  id: number;
  cost: number;
  after: readonly number[];
  text: string;
  tip: string;
  big?: string;
  completions?: number;
  fbps?: number;
  achievements?: number;
  functions?: number;
  verseUpgrade?: number;
  fractalShifts?: number;
  locked?: boolean;
}

export const FUNCTIONS: readonly FunctionSpec[] = [
  {
    id: 11, cost: 0, after: [], text: "Keep Dark Manifolds on level gain",
    tip: "Each Collapse grants one Refund Point, even after a refund. Dark Manifolds committed to earlier levels count toward the cap again.",
  },
  {
    id: 21, cost: 24, after: [11], text: `ℵω cost $\\times ${SINGULARITY.omegaBase} \\to \\times ${SINGULARITY.omegaBaseReduced}$`,
    tip: "The lower cost factor applies to every level already bought with ℵω. Past purchases receive no refund.",
  },
  {
    id: 22, cost: 15, after: [11], text: "Decrementy growth × Manifold effect",
    tip: "In Challenge 8 the multiplier applies to the rate of change of $\\log_{10}(\\text{decrementy})$.",
  },
  {
    id: 23, cost: 20, after: [11], text: `Dark Manifold cost $\\times ${SINGULARITY.darkBase} \\to \\times ${SINGULARITY.darkBaseReduced}$`,
    tip: "The lower cost factor applies to every previous Dark Manifold level. Other level sources do not affect the requirement.",
  },
  {
    id: 31, cost: 6, after: [22], text: "Dark Manifold cap bonus ×3.78 · cost base 3 → 2",
    tip: "With $n$ Dark Manifolds, a single purchase requires more than $2^n$ decrementy. Maximum purchases require at least $2^{n+1}$.",
  },
  {
    id: 32, cost: 10, after: [22], text: "Decrementy growth × Dynamic cap · repeat Incrementy 7 and 9",
    tip: "The cap affects the growth of $\\log_{10}(\\text{decrementy})$. The repeated bonuses apply to Dynamic Factor speed and Markup OP. The flat Tier 2 bonus applies once.",
  },
  {
    id: 41, cost: 0, after: [31], text: "Unlock the Portal", achievements: PORTAL_ACHIEVEMENTS,
    tip: `Entry requires ${VERSE.entryLevels} levels from Dark Manifolds and ℵω combined, plus a best Incrementy of $10^{540}$.`,
  },
  {
    id: 42, cost: 2, after: [31, 32], text: "OP and decrementy gain ×4",
    tip: "The bonus applies to passive OP, Markups that allow OP multipliers and the growth of $\\log_{10}(\\text{decrementy})$.",
  },
  {
    id: 51, cost: 0, after: [42], text: "Unlock Baseless Milestones", completions: 34,
    tip: "Completed Challenges reopen. Milestones depend on the highest ordinal reached in Challenge 4 at base 5. Both benefits persist after refunds.",
  },
  {
    id: 52, cost: 12, after: [42], text: `ℵ Power effects ×${SINGULARITY.alephBoost}`,
    tip: "All three multipliers increase together. Power production stays the same.",
  },
  {
    id: 61, cost: 17, after: [51], text: "Challenge 8 cap ω^(ω4) in base 5",
    tip: "The usual cap is $\\omega^{\\omega\\cdot3}$. The higher cap allows $10^{10}$ times as much pending OP before the ordinal stops growing.",
  },
  {
    id: 62, cost: 15, after: [51], text: "Base Manifold effect ^4",
    tip: "With $n$ free Manifolds, the base multiplier rises from $\\sqrt{n+1}$ to $(n+1)^2$. Incrementy upgrades multiply the result.",
  },
  {
    id: 63, cost: 42, after: [51], text: "ℵ₀ divides Challenge 8 goals",
    tip: "The divisor increases as Power grows, including during a Challenge.",
  },
  {
    id: 71, cost: 0, after: [61], text: `ℵ₂ +${SINGULARITY.unspentBoost * 100}% per unspent Function`, completions: 36,
    tip: "Spending Functions reduces this bonus. Moving free Manifolds into Singularity levels leaves it unchanged.",
  },
  {
    id: 72, cost: 16, after: [62], text: `Factor Boost gain ^${SINGULARITY.boostPower}`,
    tip: `At level $L$, each boost grants $(2L-1)^{${SINGULARITY.boostPower}}$ Factor Boosts, rounded to the nearest integer. The OP cap stays the same.`,
  },
  {
    id: 73, cost: 0, after: [63], text: `Fourth Factor Shift cost ^${SINGULARITY.fourthShiftRoot}`, fbps: SINGULARITY.fourthShiftFbps,
    tip: "The reduced cost rounds to the nearest OP after all discounts.",
  },
  {
    id: 81, cost: 1000, after: [71, 72, 73], text: "Unlock Incrementy autobuyer row",
    tip: "The three autobuyers also enable manual purchases in the Incrementyverse.",
  },
  {
    id: 91, cost: 1500, after: [81], text: "Incrementy Doubler autobuyer",
    tip: `Each Doubler level multiplies base Incrementy production by ${VERSE.doubleBase}.`,
  },
  {
    id: 92, cost: 2500, after: [81], text: "Incrementy Multiplier autobuyer", functions: 3250,
    tip: `Each Multiplier level multiplies base Tier 2 speed by ${VERSE.multBase}.`,
  },
  {
    id: 93, cost: 1e6, after: [81], text: "Incrementy Power autobuyer",
    tip: `At Power level $L$, the exponent on $\\log_{10}(\\text{Incrementy}+10)$ is $${VERSE.powerStep}^L$.`,
  },
  {
    id: 101, cost: 0, after: [91], text: "Per Doubler level ×⌊unspent ƒ/3⌋", functions: 20,
    tip: "The multiplier has a minimum of 1. Spending Functions reduces the bonus on every existing Doubler level.",
  },
  {
    id: 102, cost: 5000, after: [92], text: "Incrementy boosts each Multiplier level",
    tip: "With $I$ Incrementy, the extra factor per level is $\\bigl(\\log_{10}\\max(10,I)\\bigr)^{0.1}$.",
  },
  {
    id: 103, cost: Infinity, big: "ee6", after: [93], text: `Incrementy autobuyers ×${VERSE.autoBoosts[103]}`,
    tip: "The speed bonus applies to Power, Doubler and Multiplier purchases. Their costs stay the same.",
  },
  {
    id: 111, cost: 0, after: [101], text: `Doubler autobuyer +${VERSE.unspentSpeed * 100}% per unspent Function`, functions: 600,
    tip: "Spending Functions slows the Doubler autobuyer. Power and Multiplier purchase rates stay the same.",
  },
  {
    id: 112, cost: 40000, after: [102], text: "Square the Doubler speed bonus from 111",
    tip: "Only the bonus from unspent Functions changes. Other speed multipliers apply once.",
  },
  {
    id: 113, cost: 125, after: [101, 103], text: `Incrementy autobuyers ×${VERSE.autoBoosts[113]}`,
    tip: "The bonus multiplies the shared purchase rate before any Doubler bonus.",
  },
  {
    id: 114, cost: 2e5, after: [102], text: "Autobuyers from 113 ×5 → ×25",
    tip: "The bonus requires Function 113 to be active. It applies to all three Incrementy autobuyers.",
  },
  {
    id: 115, cost: Infinity, big: "ee8", after: [103], text: `Incrementy autobuyers ×${VERSE.autoBoosts[115]}`,
    tip: `Together with Function 103, the speed multiplier is ×${VERSE.autoBoosts[103] * VERSE.autoBoosts[115]}.`,
  },
  {
    id: 121, cost: 0, after: [115], text: "Unlock Fractal Functions · one purchase per row", verseUpgrade: 4,
    tip: "The limit also applies to earlier rows. Existing purchases stay active, even in rows with several purchases.",
  },
  {
    id: 131, cost: Infinity, big: "10^^100", after: [121], text: `Engine charge +${VERSE.orblessBoost * 100}% per orbless Fractal Shift`,
    tip: "The number of qualifying shifts is the total Fractal Shift count minus the number of Energy Orbs.",
  },
  {
    id: 132, cost: Infinity, big: "10^^^^100", after: [121], text: `Energy Orb effectiveness grows ×${VERSE.orbFunction} faster`,
    tip: "Each active target still slows growth. The maximum effectiveness stays at 100%.",
  },
  {
    id: 141, cost: 0, after: [131], text: "Fractal Shifts boost engine charge", fractalShifts: 5,
    tip: "At five Fractal Shifts, the multiplier is ×1.5. From the sixth shift onward, it equals half the shift count.",
  },
];
