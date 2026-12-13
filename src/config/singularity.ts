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
    tip: "Dark Manifold levels only check the requirement. Each Collapse also grants one Refund Point, even after a refund.",
  },
  {
    id: 21, cost: 24, after: [11], text: `ℵω cost $\\times ${SINGULARITY.omegaBase} \\to \\times ${SINGULARITY.omegaBaseReduced}$`,
    tip: `The next ℵω level costs 10²⁰ × ${SINGULARITY.omegaBaseReduced}ⁿ. Here n counts levels bought with ℵω.`,
  },
  {
    id: 22, cost: 15, after: [11], text: "Decrementy growth × Manifold effect",
    tip: "Multiply the growth of log₁₀(decrementy) in Challenge 8 by the Manifold effect.",
  },
  {
    id: 23, cost: 20, after: [11], text: `Dark Manifold cost $\\times ${SINGULARITY.darkBase} \\to \\times ${SINGULARITY.darkBaseReduced}$`,
    tip: `The next Dark Manifold level requires 10⁶ × ${SINGULARITY.darkBaseReduced}ⁿ. Here n counts Dark Manifold levels.`,
  },
  {
    id: 31, cost: 6, after: [22], text: "Dark Manifold cap bonus ×3.78 · cost base 3 → 2",
    tip: `The decrementy requirement changes from 3ⁿ to 2ⁿ. Use the current Dark Manifold count for n, plus one in Max mode. Their cap bonus gains a factor of ${DARK.manifoldBoost}.`,
  },
  {
    id: 32, cost: 10, after: [22], text: "Decrementy growth × Dynamic cap · repeat Incrementy 7 and 9",
    tip: "The Dynamic Factor cap multiplies the growth of log₁₀(decrementy). Incrementy upgrades 7 and 9 apply their Dynamic Factor speed and Markup OP bonuses twice.",
  },
  {
    id: 41, cost: 0, after: [31], text: "Unlock the Portal", achievements: PORTAL_ACHIEVEMENTS,
    tip: `Unlock the Incrementyverse Portal. Entry needs ${VERSE.entryLevels} levels from Dark Manifolds and ℵω combined, plus a best Incrementy of 10⁵⁴⁰.`,
  },
  {
    id: 42, cost: 2, after: [31, 32], text: "OP and decrementy gain ×4",
    tip: "Quadruple passive OP, Markup OP where multipliers apply, and the growth of log₁₀(decrementy).",
  },
  {
    id: 51, cost: 0, after: [42], text: "Unlock Baseless Milestones", completions: 34,
    tip: "Completed Challenges reopen. The highest ordinal in Challenge 4 at base 5 unlocks milestones.",
  },
  {
    id: 52, cost: 12, after: [42], text: `ℵ Power effects ×${SINGULARITY.alephBoost}`,
    tip: `Multiply all three Aleph Power multipliers by ${SINGULARITY.alephBoost} before the Omega Challenge 5 reward.`,
  },
  {
    id: 61, cost: 17, after: [51], text: "Challenge 8 cap ω^(ω4) in base 5",
    tip: "In base 5 only, raise the Challenge 8 ordinal cap from ω^(ω·3) to ω^(ω·4).",
  },
  {
    id: 62, cost: 15, after: [51], text: "Base Manifold effect ^4",
    tip: "For n free Manifolds, the base multiplier for the Dynamic Factor and its cap rises from √(n + 1) to (n + 1)².",
  },
  {
    id: 63, cost: 42, after: [51], text: "ℵ₀ divides Challenge 8 goals",
    tip: "Divide each Challenge 8 OP goal by the ℵ₀ Power multiplier.",
  },
  {
    id: 71, cost: 0, after: [61], text: `ℵ₂ +${SINGULARITY.unspentBoost * 100}% per unspent Function`, completions: 36,
    tip: `Multiply ℵ₂ Power’s effect by 1 + ${SINGULARITY.unspentBoost} × unspent Functions before the Omega Challenge 5 reward.`,
  },
  {
    id: 72, cost: 16, after: [62], text: `Factor Boost gain ^${SINGULARITY.boostPower}`,
    tip: `Factor Boosts per boost = round((2 × level − 1)^${SINGULARITY.boostPower}). The OP and ordinal cap stays the same.`,
  },
  {
    id: 73, cost: 0, after: [63], text: `Fourth Factor Shift cost ^${SINGULARITY.fourthShiftRoot}`, fbps: SINGULARITY.fourthShiftFbps,
    tip: "The fourth Factor Shift costs √(usual OP cost), rounded to the nearest OP.",
  },
  {
    id: 81, cost: 1000, after: [71, 72, 73], text: "Unlock Incrementy autobuyer row",
    tip: "Unlock the three Incrementy autobuyer Functions. Their effects apply in the Incrementyverse.",
  },
  {
    id: 91, cost: 1500, after: [81], text: "Incrementy Doubler autobuyer",
    tip: "Enable manual and automatic Doubler purchases. Each level doubles Incrementy production before Function 101.",
  },
  {
    id: 92, cost: 2500, after: [81], text: "Incrementy Multiplier autobuyer", functions: 3250,
    tip: `Enable manual and automatic Multiplier purchases. Each level multiplies Tier 2 by ${VERSE.multBase} before Function 102.`,
  },
  {
    id: 93, cost: 1e6, after: [81], text: "Incrementy Power autobuyer",
    tip: `Enable manual and automatic Power purchases. The exponent on log₁₀(Incrementy + 10) is ${VERSE.powerStep}^level.`,
  },
  {
    id: 101, cost: 0, after: [91], text: "Per Doubler level ×⌊unspent ƒ/3⌋", functions: 20,
    tip: "Each Doubler level gains a production multiplier of max(1, ⌊unspent Functions / 3⌋).",
  },
  {
    id: 102, cost: 5000, after: [92], text: "Incrementy boosts each Multiplier level",
    tip: "Each Multiplier level gains an extra factor of log₁₀(max(10, Incrementy))^0.1.",
  },
  {
    id: 103, cost: Infinity, big: "ee6", after: [93], text: `Incrementy autobuyers ×${VERSE.autoBoosts[103]}`,
    tip: `Multiply the speed of all three Incrementy autobuyers by ${VERSE.autoBoosts[103]}.`,
  },
  {
    id: 111, cost: 0, after: [101], text: `Doubler autobuyer +${VERSE.unspentSpeed * 100}% per unspent Function`, functions: 600,
    tip: `Multiply Doubler autobuyer speed by 1 + ${VERSE.unspentSpeed} × unspent Functions. Function 112 squares this factor.`,
  },
  {
    id: 112, cost: 40000, after: [102], text: "Square the Doubler speed bonus from 111",
    tip: "Square the speed bonus from Function 111 while it is active.",
  },
  {
    id: 113, cost: 125, after: [101, 103], text: `Incrementy autobuyers ×${VERSE.autoBoosts[113]}`,
    tip: `Multiply all three Incrementy autobuyer speeds by ${VERSE.autoBoosts[113]}, or by ${VERSE.autoBoosts[113] * VERSE.autoBoosts[114]} with Function 114.`,
  },
  {
    id: 114, cost: 2e5, after: [102], text: "Autobuyers from 113 ×5 → ×25",
    tip: "Square the bonus from Function 113 while it is active. All three autobuyers get ×25 in place of ×5.",
  },
  {
    id: 115, cost: Infinity, big: "ee8", after: [103], text: `Incrementy autobuyers ×${VERSE.autoBoosts[115]}`,
    tip: `Multiply all three Incrementy autobuyer speeds by another ${VERSE.autoBoosts[115]}. With Function 103 the combined bonus is ×100.`,
  },
  {
    id: 121, cost: 0, after: [115], text: "Unlock Fractal Functions · one purchase per row", verseUpgrade: 4,
    tip: "Unlock Fractal Functions. A row with a purchased Function blocks further purchases in that row. Existing purchases stay active.",
  },
  {
    id: 131, cost: Infinity, big: "10^^100", after: [121], text: `Engine charge +${VERSE.orblessBoost * 100}% per orbless Fractal Shift`,
    tip: `Multiply all engine charge rates by 1 + ${VERSE.orblessBoost} × (Fractal Shifts − Energy Orbs).`,
  },
  {
    id: 132, cost: Infinity, big: "10^^^^100", after: [121], text: `Energy Orb effectiveness grows ×${VERSE.orbFunction} faster`,
    tip: `Multiply the growth rate of Energy Orb effectiveness by ${VERSE.orbFunction}. Active target penalties still apply.`,
  },
  {
    id: 141, cost: 0, after: [131], text: "Fractal Shifts boost engine charge", fractalShifts: 5,
    tip: "Multiply engine charge rates by 1.5 at five Fractal Shifts. From six shifts onward the factor is shifts / 2.",
  },
];
