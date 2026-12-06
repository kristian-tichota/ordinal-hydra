import { INSTRUCTIONS, LAST_HALTED, LAST_JUMP, ORACLE_CHALLENGES, ORACLE_RULES } from "../../config";
import { cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { nextLabel, topLabel } from "./machine";
import { challengeGoal } from "./program";

export const HALTING = 1;
export const RECURSION = 2;
export const BEAVER = 3;
export const JUMP = 4;
export const KOLMOGOROV = 5;
export const CHAITIN = 6;

export const RUNNING = 0;
export const BANNED = 1;
export const TIMED = 2;
export const UNPAID = 3;

/** Counts each column can hold, the empty one included. */
export const LEVELS = INSTRUCTIONS[0].length + 1;
const LIVE = [0, 0, 0];

/** Returns Challenge c's active goal index: its completion count, at most the last. */
export function stage(o: Oracle, c: number): number {
  return Math.min(o.completions[c - 1], ORACLE_CHALLENGES[c - 1].goals.length - 1);
}

/** Returns the Program the machine runs; Recursion Theorem adds instructions per subscript. */
export function liveProgram(o: Oracle, writes = o.runWrites): readonly number[] {
  const add = o.challenge === RECURSION ? ORACLE_RULES.recursionAdd[stage(o, RECURSION)] * writes : 0;
  for (let col = 0; col < 3; col++) LIVE[col] = (o.program[col] + add) % LEVELS;
  return LIVE;
}

/** Returns the ring places Turing Jump reads: the last, Turing Jump, or halted run. */
export function reference(o: Oracle): readonly number[] {
  const from = ORACLE_RULES.jumpFrom[stage(o, JUMP)];
  return from === LAST_JUMP ? o.jumpSeen : from === LAST_HALTED ? o.haltSeen : o.seen;
}

/** Returns the place Turing Jump bans ring i, or −1 for none. */
export function banned(o: Oracle, i: number): number {
  if (o.challenge !== JUMP || i >= o.labels.length - 1 || !ORACLE_RULES.jumpRings[stage(o, JUMP)].includes(i)) return -1;
  return reference(o)[i] ?? 0;
}

/** Counts a purchase the Halting Problem accepts before the next subscript. */
export function countMove(o: Oracle, kind: number): void {
  if (o.challenge === HALTING && ORACLE_RULES.haltingPays[stage(o, HALTING)].includes(kind)) o.moves++;
}

/** True when the Halting Problem halts the next subscript: no accepted purchase since the last. */
export function unpaid(o: Oracle): boolean {
  return o.challenge === HALTING && o.moves === 0;
}

/** Returns a Program's code for Chaitin's Ω records. */
export function programCode(p: readonly number[]): number {
  return (p[0] * LEVELS + p[1]) * LEVELS + p[2];
}

/** Returns a Program from its code. */
export function programOf(code: number): number[] {
  return [Math.floor(code / LEVELS / LEVELS), Math.floor(code / LEVELS) % LEVELS, code % LEVELS];
}

/** True when Program a is inside Program b: b owns every instruction of a. */
export function inside(a: number, b: number): boolean {
  for (let k = 0; k < 3; k++, a = Math.floor(a / LEVELS), b = Math.floor(b / LEVELS)) if (a % LEVELS > b % LEVELS) return false;
  return true;
}

/** Returns a collected Program the running one is inside or holds, or −1. */
export function clash(o: Oracle): number {
  const code = programCode(o.program);
  for (const c of o.counted) if (inside(c, code) || inside(code, c)) return c;
  return -1;
}

/** Collects the Program that wrote Chaitin's Ω subscript when none is inside another. */
export function collect(o: Oracle): void {
  if (clash(o) < 0) o.counted.push(programCode(o.program));
}

/** Returns the Programs Chaitin's Ω needs now. */
export function chaitinGoal(o: Oracle): number {
  return ORACLE_RULES.chaitinGoal[stage(o, CHAITIN)];
}

/** Returns a Challenge completion's fixed Ω₁ step budget, or Infinity. */
export function fixedStepBudget(c: number, k: number): number {
  if (c === RECURSION) return ORACLE_RULES.recursionSteps[k];
  if (c === CHAITIN) return ORACLE_RULES.chaitinSteps[k];
  return Infinity;
}

/** Returns a run's Ω₁ step budget: Kolmogorov's 2^(k−cells), Recursion's or Chaitin's cap, else Infinity. */
export function stepBudget(o: Oracle): number {
  if (o.challenge === 0) return Infinity;
  if (o.challenge === KOLMOGOROV) return 2 ** (ORACLE_RULES.kolmogorovSteps[stage(o, KOLMOGOROV)] - o.tape);
  return fixedStepBudget(o.challenge, stage(o, o.challenge));
}

/** Returns the Ω₁ steps left in the run's budget, or Infinity. */
export function stepsLeft(o: Oracle): number {
  return Math.max(0, stepBudget(o) - o.runCount);
}

/** Returns the seconds a Busy Beaver run starts with. */
export function startClock(o: Oracle): number {
  return o.challenge === BEAVER ? ORACLE_RULES.beaverStart[stage(o, BEAVER)] : 0;
}

/** Adds Busy Beaver's seconds for a subscript written. */
export function addClock(o: Oracle): void {
  if (o.challenge === BEAVER) o.clock += ORACLE_RULES.beaverAdd[stage(o, BEAVER)];
}

/** Returns the most instructions a Challenge allows: Busy Beaver's cap, else every one. */
export function instructionCap(o: Oracle, c: number): number {
  return c === BEAVER ? ORACLE_RULES.beaverInstructions[stage(o, BEAVER)] : Infinity;
}

/** Returns the subscripts a run may write: Kolmogorov's 2^cells, else Infinity. */
export function writeBudget(o: Oracle): number {
  return o.challenge === KOLMOGOROV && ORACLE_RULES.kolmogorovWrites[stage(o, KOLMOGOROV)] ? 2 ** o.tape : Infinity;
}

/** True when an entry follows α and the run may write it. */
export function writable(o: Oracle): boolean {
  return nextLabel(o) !== null && o.runWrites < writeBudget(o);
}

/** True when the active Challenge fixes the Program: Recursion Theorem. */
export function fixedProgram(o: Oracle): boolean {
  return o.challenge === RECURSION;
}

/** True while the active Challenge's goal stands, except where the run must end first. */
export function goalStands(o: Oracle): boolean {
  if (o.challenge === 0 || o.challenge === BEAVER) return false;
  if (o.challenge === CHAITIN) return o.counted.length >= chaitinGoal(o) && challengeGoal(o, CHAITIN) !== null;
  const goal = challengeGoal(o, o.challenge);
  return goal !== null && cmp(topLabel(o), goal) >= 0;
}

/** True when a Busy Beaver run ended at or past its goal. */
export function beaverDone(o: Oracle): boolean {
  const goal = challengeGoal(o, BEAVER);
  return o.challenge === BEAVER && o.halted === TIMED && goal !== null && cmp(topLabel(o), goal) >= 0;
}
