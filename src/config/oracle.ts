import { type X, ONE, ZERO, big, nat, omega, psi } from "../math/extended";

/** Returns the largest entry of the label tape L(s): ω, ψ(Ω), then ψ(Ω_c(s−2)). */
const ceil = (s: number): X => (s <= 2 ? omega : [psi(ZERO, big(s === 3 ? ONE : ceil(s - 2)))]);
const MARKS: readonly X[] = [3, 4, 5, 6, 7, 8, 9, 10].map(ceil);
const p0 = (a: X): X => [psi(ZERO, a)];
const p1 = (a: X): X => [psi(ONE, a)];
const W = big(ONE);

/** A named ordinal on the label tape: its term and the fewest cells that write it. */
export interface Landmark {
  readonly name: string;
  readonly term: X;
  readonly cells: number;
}

/** Landmarks the subscript passes on the way to Ω_Ω, ascending; every one lies on the longest tape. */
export const LANDMARKS: readonly Landmark[] = [
  { name: "ω^ω", term: p0(omega), cells: 3 },
  { name: "ε₀", term: MARKS[0], cells: 3 },
  { name: "ζ₀", term: p0(p1(W)), cells: 5 },
  { name: "Γ₀", term: p0(p1(p1(W))), cells: 7 },
  { name: "Ackermann", term: p0(p1(p1([W[0], W[0]]))), cells: 9 },
  { name: "SVO", term: p0(p1(p1(p1(nat(1))))), cells: 8 },
  { name: "LVO", term: p0(p1(p1(p1(W)))), cells: 9 },
  { name: "BHO", term: p0(big(nat(2))), cells: 4 },
  { name: "TFBO", term: MARKS[1], cells: 4 },
  { name: "ψ(Ω_ε₀)", term: MARKS[2], cells: 5 },
  { name: "ψ(Ω_TFBO)", term: MARKS[3], cells: 6 },
  { name: "ψ(Ω_ψ(Ω_ε₀))", term: MARKS[4], cells: 7 },
  { name: "ψ(Ω_ψ(Ω_TFBO))", term: MARKS[5], cells: 8 },
  { name: "ψ(Ω_ψ(Ω_ψ(Ω_ε₀)))", term: MARKS[6], cells: 9 },
  { name: "ψ(Ω_ψ(Ω_ψ(Ω_TFBO)))", term: MARKS[7], cells: 10 },
];

const mark = (name: string): X => LANDMARKS.find((l) => l.name === name)?.term ?? omega;

export const ORACLE = {
  dialNodes: 3,
  innerTape: 2,
  startLabels: [1, 2, 3].map(nat) as readonly X[],
  finiteLabels: [4, 5, 6].map(nat) as readonly X[],
  limitKeeps: 3,
  topPlaceholder: nat(4) as X,
  closedLabel: W,
  tapeStart: 4,
  maxTape: 10,
  writeRate: 0.08,
  roundRate: 3,
  marks: MARKS,
  baseSpeed: 5,
  speedRatio: 4,
  freqMult: 1.5,
  freqCost: 5,
  freqCostRing: 5,
  freqCostGrowth: 5,
  tutorialGrowth: 2.5,
  cycleRing: 3,
  haltNeeds: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6] as readonly number[],
  beaverCounts: [1.2e5, 1.5e4, 1.8e4] as readonly number[],
  haltRatio: 200,
  jumpScale: 1 / 3600,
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
  readonly rewards: readonly string[];
  readonly goals: readonly X[];
}

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  {
    name: "Halting Problem",
    rule: "A carry into the top ring halts the run · the top ring turns by itself, 200× slower than Ω₁ at base speed · no Challenge rewards",
    rewards: ["Inner tapes −1 cell outside Challenges", "Halts +2 States", "Q4 runs start at Ω_ψ(Ω_ω)"],
    goals: [p0(nat(2)), p0(omega), mark("ε₀")],
  },
  {
    name: "Recursion Theorem",
    rule: "Each subscript step adds an instruction to every written column · a Program this changes halts the run",
    rewards: ["Every carry moves ×2", "Every carry moves ×2", "Every carry moves ×2"],
    goals: [MARKS[3], MARKS[4], MARKS[5]],
  },
  {
    name: "Busy Beaver",
    rule: "Ω₁ stops after 1.2·10⁵ entries, then 1.5·10⁴, then 1.8·10⁴",
    rewards: ["Ω₂ tape 1 cell", "Ω₃ tape 1 cell", "Ω₁ carries every entry"],
    goals: [MARKS[3], MARKS[4], MARKS[5]],
  },
  {
    name: "Turing Jump",
    rule: "Ω₁ stands still · the top ring turns at the previous run's tape rank per hour",
    rewards: ["Ω₁ base speed ×4 outside Challenges", "Ω₁ base speed ×4 outside Challenges", "Ω₁ base speed ×4 outside Challenges"],
    goals: [MARKS[3], MARKS[4], MARKS[5]],
  },
  {
    name: "Kolmogorov Complexity",
    rule: "The tape holds a cell per instruction · an instruction written in the run lengthens it in place · no Frequency",
    rewards: ["Halts +1 State", "Halts +1 State", "Halts +1 State"],
    goals: [MARKS[5], MARKS[6], MARKS[7]],
  },
  {
    name: "Chaitin's Ω",
    rule: "A carry into the top ring halts the run and writes the next subscript for 2^instructions States · no Frequency",
    rewards: ["Cycles ×10 outside Challenges", "Cycles ×10 outside Challenges", "Cycles ×10 outside Challenges"],
    goals: [mark("ε₀"), MARKS[1], MARKS[2]],
  },
];
