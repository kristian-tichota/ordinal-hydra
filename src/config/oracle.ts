import { type X, ONE, ZERO, big, nat, omega, psi } from "../math/extended";

/** Returns the largest entry of the label tape L(s): ω, ψ(Ω), then ψ(Ω_c(s−2)). */
const ceil = (s: number): X => (s <= 2 ? omega : [psi(ZERO, big(s === 3 ? ONE : ceil(s - 2)))]);
const MARKS: readonly X[] = [3, 4, 5, 6, 7, 8, 9, 10].map(ceil);
const omegaPow = (e: X): X => [psi(ZERO, e)];

export const ORACLE = {
  dialNodes: 3,
  innerTape: 2,
  startLabels: [1, 2, 3].map(nat) as readonly X[],
  finiteLabels: [4, 5, 6].map(nat) as readonly X[],
  limitKeeps: 3,
  topPlaceholder: nat(4) as X,
  tapeStart: 4,
  maxTape: 10,
  writeRate: 1.25,
  marks: MARKS,
  baseSpeed: 5,
  speedRatio: 4,
  freqMult: 1.5,
  freqCost: 5,
  freqCostRing: 5,
  freqCostGrowth: 5,
  tutorialGrowth: 2.5,
  cycleRing: 3,
  haltNeeds: [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6] as readonly number[],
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
    { name: "Q4", text: "Runs start at Ω_ψ(Ω)" },
  ],
];

export interface OracleChallenge {
  readonly name: string;
  readonly rule: string;
  readonly reward: string;
  readonly goals: readonly X[];
}

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  { name: "Halting Problem", rule: "The top ring turns 200× slower than Ω₁ at base speed · a carry into the top ring halts the run · no Challenge rewards", reward: "Inner tapes −1 cell outside Challenges", goals: [omegaPow(nat(2)), omegaPow(omega)] },
  { name: "Tied Tape", rule: "Every ring reads the top tape", reward: "Every carry moves ×2", goals: [MARKS[3], MARKS[5]] },
  { name: "Busy Beaver", rule: "Ω₁ stops after 3·10⁵ entries, then 10³", reward: "Ω₂ tape 1 cell", goals: [MARKS[3], MARKS[3]] },
];
