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
  baseSpeed: 5,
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
  rules: 2,
  cap: 1e300,
} as const;

/** Challenge parameters by completion. */
export const ORACLE_RULES = {
  recursionSteps: [1, 1, Infinity] as readonly number[],
  recursionErase: [false, true, false] as readonly boolean[],
  beaverFuel: [354, 3600, 3430] as readonly number[],
  beaverRefuel: [255, 3583, 3391] as readonly number[],
  beaverPerWrite: [false, true, true] as readonly boolean[],
  beaverInstructions: [3, 3, 4] as readonly number[],
  kolmogorovBudget: [0, 0, 0] as readonly number[],
  kolmogorovTime: [Infinity, 18, 26] as readonly number[],
  kolmogorovBare: [false, false, true] as readonly boolean[],
  chaitinLife: [15, 13, 21] as readonly number[],
  chaitinBits: [1, 2, 1] as readonly number[],
  chaitinBare: [false, false, true] as readonly boolean[],
  decided: [0, 1, 2, 2] as readonly number[],
  diagonalRings: [2, 3, 4] as readonly number[],
  jumpTapes: [4, 6, 8, 10] as readonly number[],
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
    { name: "Q4", text: "Runs start at Ω_ψ(Ω)" },
  ],
];

export interface OracleChallenge {
  readonly name: string;
  /** Rule text by completion. */
  readonly rules: readonly string[];
  readonly rewards: readonly string[];
  readonly goals: readonly X[];
}

const RECURSION_RULE = (steps: string): string => `${steps} the next instruction of every column (a full column clears) · a step that changes the machine halts the run`;
const KOLMOGOROV_RULE = "The tape holds a cell per instruction, 4 to 10; one written in the run lengthens it in place";
const JUMP_RULE = "Oracle: the previous run, with j jumps · the tape holds 4 + 2j cells · Ω₁ to Ω_j halt the run on their own entry number · a Turing Jump run ending on its ceiling leaves j + 1";

export const ORACLE_CHALLENGES: readonly OracleChallenge[] = [
  {
    name: "Halting Problem",
    rules: ["Ω₁ and Ω₂ halt the run on their own entry number: Ω_k on its k-th entry", "Ω₁ to Ω₃ halt the run on their own entry number", "Ω₁ to Ω₃, and the top ring as Ω₄, halt the run on their own entry number"],
    rewards: ["Ω₁ carries move 2 entries", "Every carry moves ×2", "Halts +2 States"],
    goals: [MARKS[2], MARKS[4], MARKS[6]],
  },
  {
    name: "Recursion Theorem",
    rules: [RECURSION_RULE("The first subscript step writes"), "The first subscript step erases the last instruction of every column · a step that changes the machine, or an empty column, halts the run", RECURSION_RULE("Every subscript step writes")],
    rewards: ["Ω₁ carries move ×2 · Halts +1 State", "Halts +2 States", "Halts +2 States"],
    goals: [MARKS[2], MARKS[4], MARKS[4]],
  },
  {
    name: "Busy Beaver",
    rules: ["Ω₁ burns a unit of fuel per entry: 354 to start, +255 per carry into the top · at most 3 instructions, fixed for the run · completes once the fuel runs out", "Ω₁ burns a unit of fuel per entry: 3,600 to start, +3,583 per subscript written · at most 3 instructions, fixed for the run · completes once the fuel runs out", "Ω₁ burns a unit of fuel per entry: 3,430 to start, +3,391 per subscript written · at most 4 instructions, fixed for the run · completes once the fuel runs out"],
    rewards: ["Ω₁ tape 0 cells", "Inner tapes stay 2 cells", "Top tape 2 cells"],
    goals: [MARKS[0], p0(omega), MARKS[0]],
  },
  {
    name: "Turing Jump",
    rules: [JUMP_RULE, JUMP_RULE, JUMP_RULE],
    rewards: ["Halts +1 State", "Halts +1 State", "Halts +1 State"],
    goals: [MARKS[3], MARKS[5], MARKS[7]],
  },
  {
    name: "Kolmogorov Complexity",
    rules: [`${KOLMOGOROV_RULE} · at most 2ˢ subscripts, s = tape cells`, `${KOLMOGOROV_RULE} · at most 2ˢ subscripts · Ω₁ stops after 2¹⁸⁻ˢ entries in all`, `${KOLMOGOROV_RULE} · at most 2ˢ subscripts · Ω₁ stops after 2²⁶⁻ˢ entries in all · no Challenge rewards`],
    rewards: ["Turing Jump: a Kolmogorov run is an oracle with one jump", "Halts +2 States", "Halting Problem: top tape 1 cell · Halts +2 States"],
    goals: [MARKS[2], MARKS[5], MARKS[7]],
  },
  {
    name: "Chaitin's Ω",
    rules: ["Ω₁ stops after 2¹⁵⁻ⁿ entries, n = instructions", "Ω₁ stops after 2¹³⁻²ⁿ entries, n = instructions", "Ω₁ stops after 2²¹⁻ⁿ entries, n = instructions · no Challenge rewards"],
    rewards: ["Halting Problem: Ω decides Ω₁ · Cycles ×10", "Halting Problem: Ω decides Ω₂ · Cycles ×10", "Cycles ×10"],
    goals: [p0(big(nat(2))), MARKS[3], MARKS[3]],
  },
];
