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
  { text: "Decrementy growth ½ below ω^(ω3), ×2 above" },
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
} as const;

export interface FunctionSpec {
  id: number;
  cost: number;
  after: readonly number[];
  text: string;
  completions?: number;
  fbps?: number;
  locked?: boolean;
}

export const FUNCTIONS: readonly FunctionSpec[] = [
  { id: 11, cost: 0, after: [], text: "Singularity keeps Dark Manifolds" },
  { id: 21, cost: 24, after: [11], text: "ℵω scaling ×30" },
  { id: 22, cost: 15, after: [11], text: "Manifolds boost decrementy" },
  { id: 23, cost: 20, after: [11], text: "Dark Manifold scaling ×4" },
  { id: 31, cost: 6, after: [22], text: "Incrementy row 2 applies to Dark Manifolds" },
  { id: 32, cost: 10, after: [22], text: "Incrementy row 3 applies to decrementy" },
  { id: 41, cost: 0, after: [31], text: "The Portal", locked: true },
  { id: 42, cost: 2, after: [31, 32], text: "OP and decrementy ×4" },
  { id: 51, cost: 0, after: [42], text: "Baseless Milestones", completions: 34 },
  { id: 52, cost: 12, after: [42], text: "ℵ multipliers ×1.5" },
  { id: 61, cost: 17, after: [51], text: "Challenge 8 reaches ω^(ω4) in base 5" },
  { id: 62, cost: 15, after: [51], text: "Manifolds ^4" },
  { id: 63, cost: 42, after: [51], text: "ℵ₀ divides Challenge 8 goals" },
  { id: 71, cost: 0, after: [61], text: "Each unspent function: ℵ₂ +40%", completions: 36 },
  { id: 72, cost: 16, after: [62], text: "Singularity effect ^1.4" },
  { id: 73, cost: 0, after: [63], text: "Fourth Factor Shift cost √", fbps: 5e8 },
];
