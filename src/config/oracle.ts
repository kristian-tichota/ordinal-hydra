import { OMEGA_LABEL } from "../math/buchholz";

export const ORACLE = {
  dialNodes: 3,
  innerTape: 2,
  startLabels: [1, 2, 3] as readonly number[],
  finiteLabels: [4, 5, 6] as readonly number[],
  limitKeeps: 3,
  postLabels: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => OMEGA_LABEL + k) as readonly number[],
  baseSpeed: 5,
  speedRatio: 4,
  freqMult: 1.5,
  freqCost: 5,
  freqCostRing: 5,
  freqCostGrowth: 5,
  tutorialGrowth: 2.5,
  cycleRing: 3,
  haltNeeds: [1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4] as readonly number[],
  beaverCounts: [3e5, 1e3] as readonly number[],
  haltRatio: 200,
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
    { name: "W2", text: "Frequency ×1.5 → ×1.7" },
    { name: "W3", text: "Cycles × rings²" },
    { name: "W4", text: "Frequency cost ×5 → ×3.5" },
  ],
  [
    { name: "M1", text: "Ω₁ carries move 2 entries" },
    { name: "M2", text: "Ω₁ tape 1 cell" },
    { name: "M3", text: "Inner tapes +1 cell" },
    { name: "M4", text: "Every carry moves ×2" },
  ],
  [
    { name: "Q1", text: "Halts +1 State" },
    { name: "Q2", text: "Top tape 2 cells" },
    { name: "Q3", text: "Halts +2 States" },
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
  { name: "Halting Problem", rule: "The top ring turns 200× slower than Ω₁ at base speed · a carry into the top ring halts the run · no Challenge rewards", reward: "Inner tapes −1 cell outside Challenges", goals: [OMEGA_LABEL + 2, OMEGA_LABEL + 3] },
  { name: "Tied Tape", rule: "Every ring reads the top tape", reward: "Every carry moves ×2", goals: [OMEGA_LABEL + 5, OMEGA_LABEL + 7] },
  { name: "Busy Beaver", rule: "Ω₁ stops after 3·10⁵ entries, then 10³", reward: "Ω₂ tape 1 cell", goals: [OMEGA_LABEL + 3, OMEGA_LABEL + 3] },
];
