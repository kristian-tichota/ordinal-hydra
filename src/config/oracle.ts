import { type X, ONE, ZERO, add, big, nat, omega, psi } from "../math/extended";
import { dyadicText } from "../math/magnitude";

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
  freqCostRing: 5,
  freqCostGrowth: 5,
  tutorialGrowth: 2.5,
  limitGrowth: 2,
  freqCap: 3,
  capStep: 2,
  limitStates: 4,
  cycleRing: 3,
  haltNeeds: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6] as readonly number[],
  rules: 5,
  cap: 1e300,
} as const;

/** Challenge parameters by completion. */
export const ORACLE_RULES = {
  recursionSteps: [1, 1, 2] as readonly number[],
  recursionFrom: [[1, 2, 0], [2, 0, 1], [1, 2, 0]] as readonly (readonly number[])[],
  recursionAdd: [1, -1, 2] as readonly number[],
  beaverFuel: [16000, 2150, 8900] as readonly number[],
  beaverRefuel: [6000, 300, 2980] as readonly number[],
  beaverInstructions: [2, 4, 6] as readonly number[],
  kolmogorovFixed: [true, false, false] as readonly boolean[],
  kolmogorovTime: [Infinity, 18, 26] as readonly number[],
  kolmogorovBare: [false, false, true] as readonly boolean[],
  chaitinGoal: [3 / 4, 5 / 8, 1 / 4] as readonly number[],
  chaitinBits: [1, 1, 1] as readonly number[],
  chaitinSteps: [Infinity, Infinity, 4096] as readonly number[],
  chaitinBare: [false, false, true] as readonly boolean[],
  haltingBlind: [[0, 1, 2], [1, 2], [0, 1]] as readonly (readonly number[])[],
  jumpRings: [[1, 2], [1], [1, 2]] as readonly (readonly number[])[],
  jumpChain: [0, 1, 1] as readonly number[],
  jumpHalted: [false, false, true] as readonly boolean[],
  jumpTapes: [4, 4, 4] as readonly number[],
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

export interface OracleChallenge {
  readonly name: string;
  /** Rule text by completion. */
  readonly rules: readonly string[];
  readonly rewards: readonly string[];
  readonly goals: readonly X[];
}

const RECURSION_RULE = (steps: string, map: string): string => `The Program is fixed · ${steps}: each column takes ${map} (counts wrap past four) · a rewrite that changes the Program's own effect on Ω₁'s speed, a carry's moves, a tape, or where runs start halts the run; Challenge rewards never mask it`;
const HALTING_RULE = "The Oracle predicts each subscript from the machine at the last one: a subscript written with Ω₁'s speed, every carry's moves, and every tape unchanged since then halts the run · no Challenge rewards";
const CHAITIN_RULE = (k: number): string => `A Program halts at its first subscript and the run restarts · Ω gains 2^−(n+1), n = instructions, unless a counted Program is a prefix of it or extends it, or Ω would pass the goal · goal Ω = ${dyadicText(ORACLE_RULES.chaitinGoal[k])}`;
const KOLMOGOROV_RULE = "The tape holds a cell per instruction, 4 to 10; one written in the run lengthens it in place";
const FIXED_RULE = "The tape holds a cell per instruction, 4 to 10, and the Program is fixed for the run";
const BEAVER_RULE = (k: number): string => `Ω₁ burns a unit of fuel per entry: ${ORACLE_RULES.beaverFuel[k].toLocaleString("en-US")} to start, +${ORACLE_RULES.beaverRefuel[k].toLocaleString("en-US")} per subscript written · at most ${ORACLE_RULES.beaverInstructions[k]} instructions, fixed for the run · Ω₁ keeps its tutorial speed · completes once the fuel runs out · no Challenge rewards`;
const JUMP_RULE = (rings: string, they: string, chain: string): string => `Oracle: the previous run · ${rings} the run on the last place ${they} stood on in the oracle, or on any place if ${they} never stood on one${chain} · no Challenge rewards`;

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  {
    name: "Halting Problem",
    rules: [HALTING_RULE, `${HALTING_RULE} · it foresees Frequency`, `${HALTING_RULE} · it foresees carries and tapes`],
    rewards: ["Ω₁ carries move 2 entries", "Halts +1 State", "Halts +2 States"],
    goals: [p0(add(omega, ONE)), add(p0(omega), ONE), p0(add(omega, ONE))],
  },
  {
    name: "Recursion Theorem",
    rules: [RECURSION_RULE("the first subscript step rewrites it", "the next column's count plus one, Query takes Write's"), `${RECURSION_RULE("the first subscript step rewrites it", "the previous column's count minus one, Write takes Query's")} · taking from an empty column halts the run`, RECURSION_RULE("each of the first two subscript steps rewrites it", "the next column's count plus two, Query takes Write's")],
    rewards: ["Ω₁ carries move ×2 · Halts +1 State", "Halts +2 States", "Halts +2 States"],
    goals: [MARKS[3], MARKS[3], MARKS[4]],
  },
  {
    name: "Busy Beaver",
    rules: [0, 1, 2].map(BEAVER_RULE),
    rewards: ["Ω₁ tape 0 cells", "Inner tapes stay 2 cells", "Top tape 2 cells"],
    goals: [add(omega, ONE), p0(omega), MARKS[0]],
  },
  {
    name: "Turing Jump",
    rules: [JUMP_RULE("Ω₂ and Ω₃ halt", "they", ""), JUMP_RULE("Ω₂ halts", "it", " · completes only with a Turing Jump run as the oracle, not a completing one"), JUMP_RULE("Ω₂ and Ω₃ halt", "they", " · completes only with a Turing Jump run its own oracle halted as the oracle")],
    rewards: ["Halts +1 State", "Halts +1 State", "Halts +1 State"],
    goals: [p0(omega), MARKS[0], MARKS[1]],
  },
  {
    name: "Kolmogorov Complexity",
    rules: [`${FIXED_RULE} · at most 2ˢ subscripts, s = tape cells`, `${KOLMOGOROV_RULE} · at most 2ˢ subscripts · Ω₁ stops after 2¹⁸⁻ˢ entries in all`, `${KOLMOGOROV_RULE} · at most 2ˢ subscripts · Ω₁ stops after 2²⁶⁻ˢ entries in all · no Challenge rewards`],
    rewards: ["Halts +1 State", "Halts +2 States", "Halts +2 States"],
    goals: [MARKS[2], MARKS[5], MARKS[7]],
  },
  {
    name: "Chaitin's Ω",
    rules: [CHAITIN_RULE(0), CHAITIN_RULE(1), `${CHAITIN_RULE(2)} · only a Program halting within ${ORACLE_RULES.chaitinSteps[2].toLocaleString("en-US")} Ω₁ entries counts · no Challenge rewards`],
    rewards: ["Halting Problem: Ω's first bit passes one predicted subscript · Cycles ×10", "Halting Problem: two bits pass two · Cycles ×10", "Halting Problem: three bits pass three · Cycles ×10"],
    goals: [omega, omega, omega],
  },
];
