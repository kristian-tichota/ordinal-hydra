import { type X, ONE, ZERO, add, big, nat, omega, psi } from "../math/extended";

/** Returns the largest entry of the label tape L(s): ω, ψ(Ω), then ψ(Ω_c(s−2)). */
const ceil = (s: number): X => (s <= 2 ? omega : [psi(ZERO, big(s === 3 ? ONE : ceil(s - 2)))]);
const MARK_TAPES = [3, 4, 5, 6, 7, 8, 9, 10];
const MARKS: readonly X[] = MARK_TAPES.map(ceil);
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
  tapeEvery: 3,
  marks: MARKS,
  /** Tape length whose ceiling is the first mark. */
  firstMark: MARK_TAPES[0],
  baseSpeed: 5,
  limitSpeed: 0.6,
  freqMult: 1.5,
  limitMult: 1.35,
  limitMultW2: 1.55,
  freqCost: 5,
  freqCostGrowth: 5,
  tutorialGrowth: 2.5,
  limitGrowth: 2,
  freqCap: 3,
  capStep: 2,
  limitStates: 4,
  cycleRing: 3,
  haltNeeds: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6] as readonly number[],
  rules: 7,
  cap: 1e300,
} as const;

/** Turing Jump reference runs: the last run, Turing Jump run, or halted run. */
export const LAST_RUN = 0;
export const LAST_JUMP = 1;
export const LAST_HALTED = 2;

/** Halting Problem purchase kinds. */
export const PAY_INSTRUCTION = 0;
export const PAY_FREQUENCY = 1;

/** Challenge parameters by completion. */
export const ORACLE_RULES = {
  haltingPays: [[PAY_INSTRUCTION, PAY_FREQUENCY], [PAY_INSTRUCTION], [PAY_FREQUENCY]] as readonly (readonly number[])[],
  recursionAdd: [1, 2, 3] as readonly number[],
  recursionSteps: [34000, 53000, 53000] as readonly number[],
  beaverStart: [1200, 600, 900] as readonly number[],
  beaverAdd: [500, 120, 150] as readonly number[],
  beaverInstructions: [2, 4, 6] as readonly number[],
  jumpRings: [[1, 2], [1], [1, 2]] as readonly (readonly number[])[],
  jumpFrom: [LAST_RUN, LAST_JUMP, LAST_HALTED] as readonly number[],
  kolmogorovWrites: [true, false, false] as readonly boolean[],
  kolmogorovSteps: [Infinity, 20, 22] as readonly number[],
  chaitinGoal: [6, 10, 6] as readonly number[],
  chaitinSteps: [Infinity, Infinity, 2048] as readonly number[],
};

export const COLUMNS = ["Write", "Move", "Query"] as const;

export interface Instruction {
  readonly name: string;
  readonly text: string;
}

export const INSTRUCTION_COSTS: readonly number[] = [1, 2, 4, 8];

export const INSTRUCTIONS: readonly (readonly Instruction[])[] = [
  [
    { name: "W1", text: "Cycles ×5" },
    { name: "W2", text: "Frequency ×1.35 → ×1.55" },
    { name: "W3", text: "Cycles × rings²" },
    { name: "W4", text: "Frequency cap +2" },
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
    { name: "Q4", text: "Runs below 10 cells start at Ω_ψ(Ω), outside Challenges and in Kolmogorov Complexity" },
  ],
];

/** What a Challenge reward changes outside its Challenge; carries multiply, the rest add. */
export type RewardKind = "states" | "carries" | "tape0" | "inner" | "freqCap";

export interface OracleReward {
  readonly text: string;
  readonly kind: RewardKind;
  readonly n: number;
  /** True when it acts only outside Challenges. */
  readonly plain?: boolean;
}

export interface OracleChallenge {
  readonly name: string;
  /** Rule text by completion. */
  readonly rules: readonly string[];
  readonly rewards: readonly OracleReward[];
  readonly goals: readonly X[];
}

const R = ORACLE_RULES;
const states = (n: number): OracleReward => ({ text: `Halts +${n} State${n === 1 ? "" : "s"}`, kind: "states", n });
const PLAIN_CAP: OracleReward = { text: "Frequency cap +1 outside Challenges", kind: "freqCap", n: 1, plain: true };
const num = (n: number): string => n.toLocaleString("en-US");
const BEAVER_RULE = (k: number): string => `Run lasts ${num(R.beaverStart[k])} s, +${num(R.beaverAdd[k])} s per subscript · at most ${R.beaverInstructions[k]} instructions`;
const RECURSION_RULE = (k: number): string => `Each subscript adds ${R.recursionAdd[k]} instructions per column; past 4 starts over`;
const KOLMOGOROV_RULE = (k: number): string => `Tape = 1 cell per instruction · ${R.kolmogorovWrites[k] ? "at most 2^cells subscripts" : `Ω₁ gets 2^(${R.kolmogorovSteps[k]}−cells) steps`}`;
const CHAITIN_RULE = (k: number): string => `Runs end at ${Number.isFinite(R.chaitinSteps[k]) ? `${num(R.chaitinSteps[k])} Ω₁ steps` : "1 subscript"} · collect Programs, none inside another`;

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  {
    name: "Halting Problem",
    rules: ["Buy an instruction or Frequency level before each subscript", "Buy an instruction before each subscript", "Buy a Frequency level before each subscript"],
    rewards: [{ text: "Ω₁ carries move ×2 outside Challenges", kind: "carries", n: 2, plain: true }, PLAIN_CAP, { text: "Ω₁ carries move ×2 more outside Challenges", kind: "carries", n: 2, plain: true }],
    goals: [p0(add(W, ONE)), MARKS[0], p0(nat(3))],
  },
  {
    name: "Recursion Theorem",
    rules: ["Each subscript adds 1 instruction per column; full ones reset", RECURSION_RULE(1), RECURSION_RULE(2)],
    rewards: [states(1), states(2), states(2)],
    goals: [p0(nat(2)), add(p0(omega), ONE), add(p0(omega), ONE)],
  },
  {
    name: "Busy Beaver",
    rules: [0, 1, 2].map(BEAVER_RULE),
    rewards: [{ text: "Ω₁ tape 0 cells outside Challenges", kind: "tape0", n: 1, plain: true }, { text: "Inner tapes stay 2 cells outside Challenges", kind: "inner", n: 1, plain: true }, { text: "Frequency cap +1", kind: "freqCap", n: 1 }],
    goals: [p0(nat(2)), p0(omega), MARKS[0]],
  },
  {
    name: "Turing Jump",
    rules: ["Ω₂ and Ω₃ must avoid where they ended last run", "Ω₂ must avoid where it ended the last Turing Jump run", "Ω₂ and Ω₃ must avoid where they ended the last halted run"],
    rewards: [states(1), PLAIN_CAP, PLAIN_CAP],
    goals: [MARKS[2], MARKS[3], MARKS[3]],
  },
  {
    name: "Kolmogorov Complexity",
    rules: [0, 1, 2].map(KOLMOGOROV_RULE),
    rewards: [states(1), states(2), states(2)],
    goals: [MARKS[2], MARKS[3], MARKS[4]],
  },
  {
    name: "Chaitin's Ω",
    rules: [0, 1, 2].map(CHAITIN_RULE),
    rewards: [states(1), states(1), states(2)],
    goals: [omega, omega, omega],
  },
];
