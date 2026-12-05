import { OMEGA_LABEL } from "../math/buchholz";

export const ORACLE = {
  dialNodes: 3,
  startLabels: [1, 2, 3] as readonly number[],
  finiteLabels: [4, 5, 6] as readonly number[],
  limitKeeps: 3,
  postLabels: [OMEGA_LABEL + 1, OMEGA_LABEL + 2, OMEGA_LABEL + 3, OMEGA_LABEL + 4] as readonly number[],
  jumpCosts: [8, 60, 400] as readonly number[],
  limitCost: 1500,
  haltNeeds: [0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4] as readonly number[],
  postCosts: [3e4, 3e7, 3e11, 3e14] as readonly number[],
  baseSpeed: 2,
  speedRatio: 4,
  freqMult: 1.5,
  freqCost: 5,
  freqCostRing: 5,
  freqCostGrowth: 2.5,
  cycleRing: 3,
  silentPay: 1000,
  cap: 1e300,
} as const;

export const COLUMNS = ["Write", "Move", "Query"] as const;

export interface Instruction {
  readonly name: string;
  readonly text: string;
}

export const INSTRUCTION_COSTS: readonly number[] = [1, 2, 4, 8];

export const INSTRUCTIONS: readonly (readonly Instruction[])[] = [
  [
    { name: "W1", text: "Cycles ×5" },
    { name: "W2", text: "Frequency ×1.5 → ×1.6" },
    { name: "W3", text: "Cycles × rings²" },
    { name: "W4", text: "Frequency cost ×2.5 → ×2.2" },
  ],
  [
    { name: "M1", text: "Carries move 2 entries" },
    { name: "M2", text: "Ω₁ tape 2 cells" },
    { name: "M3", text: "Inner rings ×4 speed" },
    { name: "M4", text: "Top tape 4 cells" },
  ],
  [
    { name: "Q1", text: "Witnesses ×3" },
    { name: "Q2", text: "Hyperjumps past ω ÷10" },
    { name: "Q3", text: "Witnesses × rings" },
    { name: "Q4", text: "Halts keep Ω_(ω+1)" },
  ],
];

export interface OracleChallenge {
  readonly name: string;
  readonly rule: string;
  readonly reward: string;
  readonly goals: readonly number[];
}

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  { name: "Silent Oracle", rule: "Only carries into the top ring pay Witnesses, ×1000", reward: "Witnesses ×4", goals: [OMEGA_LABEL + 2, OMEGA_LABEL + 3] },
  { name: "Fixed Clock", rule: "No Frequency", reward: "+3 free Frequency on every ring", goals: [OMEGA_LABEL + 1, OMEGA_LABEL + 2] },
  { name: "One State", rule: "Only the deepest column runs", reward: "Hyperjumps past ω ÷10", goals: [OMEGA_LABEL + 2, OMEGA_LABEL + 3] },
];
