import { type X, ONE, ZERO, big, nat, omega, psi } from "../math/extended";

const p0 = (a: X): X => [psi(ZERO, a)];
const p1 = (a: X): X => [psi(ONE, a)];
const W = big(ONE);

/** A named ordinal the subscript passes; tape ceilings join these as computed milestones. */
export interface Landmark {
  readonly name: string;
  readonly term: X;
}

/** Named ordinals below the tape ceilings, ascending except where a ceiling falls between. */
export const NAMED: readonly Landmark[] = [
  { name: "ω^ω", term: p0(omega) },
  { name: "ε₀", term: p0(W) },
  { name: "ζ₀", term: p0(p1(W)) },
  { name: "Γ₀", term: p0(p1(p1(W))) },
  { name: "Ackermann", term: p0(p1(p1([W[0], W[0]]))) },
  { name: "SVO", term: p0(p1(p1(p1(nat(1))))) },
  { name: "LVO", term: p0(p1(p1(p1(W)))) },
  { name: "BHO", term: p0(big(nat(2))) },
  { name: "TFBO", term: p0(big(omega)) },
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
  /** Tape whose ceiling a run from ω must reach to close the stage. */
  endTape: 20,
  /** Tape whose ceiling the first Halt needs; each two Halts add a cell. */
  haltTape: 3,
  baseSpeed: 5,
  limitSpeed: 0.6,
  freqMult: 1.5,
  limitMult: 1.35,
  limitMultW2: 1.55,
  freqCost: 5,
  tutorialGrowth: 2.5,
  limitGrowth: 2,
  limitGrowthW4: 1.6,
  limitStates: 4,
  cycleRing: 3,
  rules: 8,
  cap: 1e300,
} as const;

export const COLUMNS = ["Write", "Move", "Query", "Replay"] as const;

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
    { name: "W4", text: "Frequency costs ×2 → ×1.6" },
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
  [{ name: "R1", text: "Replay exponents stay in base 3" }],
];

/** A replay: a segment of the main game with one rule changed; completions speed up Ω₁. */
export interface Replay {
  readonly name: string;
  readonly rule: string;
  /** OP goal by completion. */
  readonly goals: readonly number[];
  /** Ω₁ speed factor each completion grants. */
  readonly speed: readonly number[];
}

export const REPLAYS: readonly Replay[] = [
  {
    name: "Base 3",
    rule: "Start at base 3. Each Factor Shift raises the base by 1 and multiplies Markup OP by 1,000.",
    goals: [1e111, 1e116, 1e120],
    speed: [2, 3, 5],
  },
];

/** Replay rule numbers: start base, Factor Shift costs, and the Markup OP factor per Factor Shift. */
export const REPLAY_RULES = {
  startBase: 3,
  shiftOp: 1000,
  shiftCosts: [10, 100, 1e4, 1e7, 1e11, 1e16, 1e22],
} as const;
