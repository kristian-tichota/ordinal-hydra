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
  /** Replay Tier 1 factor per tape ceiling the subscript has reached, up to replayBoost. */
  replayStep: 2,
  replayBoost: 1000,
  baseSpeed: 5,
  limitSpeed: 0.6,
  freqMult: 1.5,
  limitMult: 1.35,
  freqCost: 5,
  tutorialGrowth: 2.5,
  limitGrowth: 2,
  limitStates: 4,
  cycleRing: 3,
  rules: 9,
  cap: 1e300,
} as const;

/** Upgrades bought with States; each changes one rule of the replays. */
export const ORACLE_UPGRADES: readonly { readonly text: string; readonly cost: number }[] = [
  { text: "Replay exponents stay in base 3", cost: 1 },
  { text: "Replay Markup reads ω as 10 + Factor Shifts", cost: 2 },
];

/** A replay: a segment of the main game with one rule changed; completions speed up Ω₁. */
export interface Replay {
  readonly name: string;
  readonly rule: string;
  /** Target hydra by completion, in Cantor normal form with w for ω. */
  readonly goals: readonly string[];
  /** Ω₁ speed factor each completion grants. */
  readonly speed: readonly number[];
}

export const REPLAYS: readonly Replay[] = [
  {
    name: "Base 3",
    rule: "Start at base 3. Each Factor Shift raises the base by 1.",
    goals: ["w^(w^2)*7", "w^9*9", "w^(w^2*2)"],
    speed: [2, 3, 5],
  },
];

/** Replay rule numbers: start base, Factor Shift costs, and the Markup reading step per Factor Shift with the second upgrade. */
export const REPLAY_RULES: { startBase: number; readStep: number; shiftCosts: number[] } = {
  startBase: 3,
  readStep: 1,
  shiftCosts: [10, 100, 1e4, 1e7, 1e11, 1e16, 1e22],
};
