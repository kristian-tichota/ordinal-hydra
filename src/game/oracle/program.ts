import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES, PAY_INSTRUCTION, type RewardKind } from "../../config";
import { type X, cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { reach, redial, topLabel } from "./machine";
import { BEAVER, CHAITIN, KOLMOGOROV, LEVELS, TIMED, beaverDone, chaitinGoal, countMove, fixedProgram, instructionCap, liveProgram, stepsLeft } from "./rules";
import { haltMark, programTape, record, restartRun } from "./run";

/** Multipliers, tape lengths, and switches the Program and Challenge rewards apply to the machine. */
export interface Effects {
  readonly cycles: number;
  readonly speed: number;
  readonly freqMult: number;
  readonly freqGrowth: number;
  /** Highest Frequency level that turns Ω₁ faster. */
  readonly freqCap: number;
  readonly carryMove: number;
  readonly firstMove: number;
  /** Tape lengths of Ω₁, Ω₂, the other inner rings, and the top ring. */
  readonly tapes: readonly number[];
  readonly haltBonus: number;
  readonly keepStart: boolean;
}

const CACHE = new Map<number, Effects>();
const GAINS: Record<RewardKind, number> = { states: 0, carries: 0, tape0: 0, inner: 0, freqCap: 0 };

/** Returns the running Program's effects with every reward matching the active run scope. */
export function effects(o: Oracle): Effects {
  const p = liveProgram(o);
  let done = 0;
  for (const n of o.completions) done = done * 4 + Math.min(3, n);
  const key = ((((p[0] * LEVELS + p[1]) * LEVELS + p[2]) * 4096 + done) * 8 + o.challenge) * 16 + o.labels.length * 2 + (o.limit ? 1 : 0);
  let fx = CACHE.get(key);
  if (!fx) CACHE.set(key, (fx = build(o, p[0], p[1], p[2])));
  return fx;
}

/** Totals earned rewards by kind, applying plain-only and Challenge-only scopes. */
function gains(o: Oracle): Record<RewardKind, number> {
  for (const k of Object.keys(GAINS) as RewardKind[]) GAINS[k] = 0;
  ORACLE_CHALLENGES.forEach((spec, i) => {
    for (let k = 0; k < Math.min(o.completions[i], spec.rewards.length); k++) {
      const r = spec.rewards[k];
      if (o.challenge !== 0 && r.scope === "plain") continue;
      if (o.challenge === 0 && r.scope === "challenge") continue;
      GAINS[r.kind] += r.n;
    }
  });
  return GAINS;
}

/** Computes a Program's effects with the rewards active in the current run. */
function build(o: Oracle, w: number, m: number, q: number): Effects {
  const post = o.limit;
  const g = gains(o);
  const inner = post && m >= 3 && g.inner === 0 ? ORACLE.innerTape + 1 : ORACLE.innerTape;
  const top = !post || q >= 2 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes;
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? o.labels.length ** 2 : 1),
    speed: post ? ORACLE.limitSpeed : 1,
    freqMult: post ? (w >= 2 ? ORACLE.limitMultW2 : ORACLE.limitMult) : ORACLE.freqMult,
    freqGrowth: post ? ORACLE.limitGrowth : ORACLE.tutorialGrowth,
    freqCap: post ? ORACLE.freqCap + (w >= 4 ? ORACLE.capStep : 0) + g.freqCap : Infinity,
    carryMove: m >= 4 ? 2 : 1,
    firstMove: post ? (m >= 1 ? 2 : 1) + g.carries : 1,
    tapes: [g.tape0 > 0 ? 0 : post && m >= 2 ? 1 : inner, inner, inner, top],
    haltBonus: (q >= 1 ? 1 : 0) + (q >= 3 ? 2 : 0) + g.states,
    keepStart: q >= 4,
  };
}

/** Returns the instructions the machine runs. */
export function instructionCount(o: Oracle): number {
  const p = liveProgram(o);
  return p[0] + p[1] + p[2];
}

export function instructionCost(o: Oracle, col: number): number {
  return INSTRUCTION_COSTS[o.program[col]] ?? Infinity;
}

/** True when column col's next instruction is affordable and the active Challenge allows it. */
export function canBuyInstruction(o: Oracle, col: number): boolean {
  return o.active && o.limit && !o.closed && (o.halted === 0 || o.challenge === CHAITIN) && !fixedProgram(o) && o.program[col] < INSTRUCTIONS[col].length && o.states >= instructionCost(o, col) && instructionCount(o) < instructionCap(o, o.challenge);
}

/** Writes a column's next instruction; Kolmogorov lengthens in place, Chaitin's Ω restarts the run. */
export function buyInstruction(o: Oracle, col: number): boolean {
  if (!canBuyInstruction(o, col)) return false;
  o.states -= instructionCost(o, col);
  if (o.challenge === CHAITIN) {
    record(o);
    o.program[col]++;
    restartRun(o);
    return true;
  }
  redial(o, () => {
    o.program[col]++;
    if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
  });
  countMove(o, PAY_INSTRUCTION);
  if (o.challenge === KOLMOGOROV && stepsLeft(o) <= 0) o.halted = TIMED;
  return true;
}

export function spentStates(o: Oracle): number {
  let spent = 0;
  for (const d of o.program) for (let r = 0; r < d; r++) spent += INSTRUCTION_COSTS[r];
  return spent;
}

/** True when the Program holds an instruction and the active Challenge does not fix it. */
export function canRewrite(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && !fixedProgram(o) && spentStates(o) > 0;
}

/** Clears the Program, returns its States, and restarts the run; a Challenge stays entered. */
export function rewrite(o: Oracle): boolean {
  if (!canRewrite(o)) return false;
  record(o);
  o.states += spentStates(o);
  o.program = o.program.map(() => 0);
  restartRun(o);
  return true;
}

/** Returns the subscript the next Halt needs: a tape ceiling rising with the Halt count. */
export function haltNeed(o: Oracle): X {
  return ORACLE.marks[haltMark(o.halts)];
}

/** Returns the States a Halt grants: one per ceiling reached plus bonuses. */
export function haltGain(o: Oracle): number {
  return 1 + reach(o) + effects(o).haltBonus;
}

export function canHalt(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.challenge === 0 && cmp(topLabel(o), haltNeed(o)) >= 0;
}

/** Halts the machine: grants States and restarts the run, recorded as a halted run. */
export function halt(o: Oracle): boolean {
  if (!canHalt(o)) return false;
  o.states += haltGain(o);
  o.halts++;
  record(o, true);
  restartRun(o);
  return true;
}

/** Returns the top label a Challenge's next completion needs, or null when all are done. */
export function challengeGoal(o: Oracle, c: number): X | null {
  return ORACLE_CHALLENGES[c - 1]?.goals[o.completions[c - 1]] ?? null;
}

/** True when Challenge c may be entered; a completed one runs its last rule and completes nothing. */
export function canEnterChallenge(o: Oracle, c: number): boolean {
  return o.active && o.limit && !o.closed && o.challenge === 0 && c >= 1 && c <= ORACLE_CHALLENGES.length && instructionCount(o) <= instructionCap(o, c);
}

/** Restarts the run inside Challenge c; Chaitin's Ω starts a new collection. */
export function enterChallenge(o: Oracle, c: number): boolean {
  if (!canEnterChallenge(o, c)) return false;
  record(o);
  o.challenge = c;
  if (c === CHAITIN) o.counted = [];
  restartRun(o);
  return true;
}

/** Leaves the Challenge and restarts the run. */
export function exitChallenge(o: Oracle): boolean {
  if (!o.active || o.challenge === 0) return false;
  record(o);
  o.challenge = 0;
  restartRun(o);
  return true;
}

/** True when the active Challenge's goal is met; Busy Beaver's once its run ends. */
function met(o: Oracle, c: number, goal: X): boolean {
  if (c === CHAITIN) return o.counted.length >= chaitinGoal(o);
  if (c === BEAVER) return beaverDone(o);
  return cmp(topLabel(o), goal) >= 0;
}

/** Completes the active Challenge at its goal; returns it or 0. */
export function checkChallenge(o: Oracle): number {
  const c = o.challenge;
  if (c === 0) return 0;
  const goal = challengeGoal(o, c);
  if (goal === null || !met(o, c, goal)) return 0;
  record(o);
  o.completions[c - 1]++;
  o.challenge = 0;
  restartRun(o);
  return c;
}
