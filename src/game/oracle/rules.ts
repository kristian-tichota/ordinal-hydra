import { ORACLE_CHALLENGES, ORACLE_RULES } from "../../config";
import { cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { nextLabel, topLabel } from "./machine";
import { challengeGoal, instructionCount, moved } from "./program";

export const HALTING = 1;
export const RECURSION = 2;
export const BEAVER = 3;
export const JUMP = 4;
export const KOLMOGOROV = 5;
export const CHAITIN = 6;

export const RUNNING = 0;
export const DIAGONAL = 1;
export const CHANGED = 2;
export const EMPTY = 3;

/** Returns Challenge c's active goal index: its completion count, at most the last. */
export function stage(o: Oracle, c: number): number {
  return Math.min(o.completions[c - 1], ORACLE_CHALLENGES[c - 1].goals.length - 1);
}

/** True when ring i halts the run on its diagonal entry: the Halting Problem's rings outside those Ω decides, or Turing Jump's j inner rings relative to its oracle. */
export function diagonalRing(o: Oracle, i: number): boolean {
  if (o.challenge === JUMP) return i < o.jumps && i < o.labels.length - 1;
  return o.challenge === HALTING && i < ORACLE_RULES.diagonalRings[stage(o, HALTING)] && i >= ORACLE_RULES.decided[o.completions[CHAITIN - 1]];
}

/** Returns the Ω₁ entries left in the run: Busy Beaver's fuel, Chaitin's Ω lifetime, else Infinity. */
export function fuelLeft(o: Oracle): number {
  if (o.challenge === BEAVER) return Math.max(0, o.fuel - o.runCount);
  if (o.challenge === CHAITIN) return Math.max(0, 2 ** (ORACLE_RULES.chaitinLife[stage(o, CHAITIN)] - ORACLE_RULES.chaitinBits[stage(o, CHAITIN)] * instructionCount(o)) - o.runCount);
  return Infinity;
}

/** Adds Busy Beaver fuel for carries reaching the top ring, or for subscripts written, as the rule counts. */
export function refuel(o: Oracle, carries: number, writes: number): void {
  if (o.challenge !== BEAVER) return;
  const k = stage(o, BEAVER);
  o.fuel += (ORACLE_RULES.beaverPerWrite[k] ? writes : carries) * ORACLE_RULES.beaverRefuel[k];
}

/** Returns the fuel a Busy Beaver run starts with. */
export function startFuel(o: Oracle): number {
  return o.challenge === BEAVER ? ORACLE_RULES.beaverFuel[stage(o, BEAVER)] : 0;
}

/** Returns the most instructions a Challenge allows: Busy Beaver's cap, else every one. */
export function instructionCap(o: Oracle, c: number): number {
  return c === BEAVER ? ORACLE_RULES.beaverInstructions[stage(o, BEAVER)] : Infinity;
}

/** Returns the subscripts a Kolmogorov Complexity run may write with n instructions. */
export function writeBudget(o: Oracle, n: number = instructionCount(o)): number {
  return Math.floor(2 ** (n - ORACLE_RULES.kolmogorovBudget[stage(o, KOLMOGOROV)]));
}

/** True when the run may write its next subscript: an entry follows α and Kolmogorov's budget allows it. */
export function writable(o: Oracle): boolean {
  return nextLabel(o) !== null && (o.challenge !== KOLMOGOROV || o.runWrites < writeBudget(o));
}

/** Returns how many subscript steps rewrite the Program in Recursion Theorem. */
export function rewriteSteps(o: Oracle): number {
  return o.challenge === RECURSION ? ORACLE_RULES.recursionSteps[stage(o, RECURSION)] : 0;
}

/** True when Recursion Theorem's rewrite erases each column's last instruction instead of writing its next. */
export function erases(o: Oracle): boolean {
  return ORACLE_RULES.recursionErase[stage(o, RECURSION)];
}

/** True when the next subscript step rewrites the Program and the rewrite changes the machine. */
export function rewritesHere(o: Oracle): boolean {
  if (o.runWrites >= rewriteSteps(o)) return false;
  return (erases(o) && o.program.some((d) => d === 0)) || moved(o, o.runWrites);
}

/** True while the active Challenge's goal stands; Busy Beaver completes only once its fuel runs out. */
export function goalStands(o: Oracle): boolean {
  if (o.challenge === 0 || o.challenge === BEAVER) return false;
  const goal = challengeGoal(o, o.challenge);
  return goal !== null && cmp(topLabel(o), goal) >= 0;
}

/** Returns the label tape length a Turing Jump run walks: two more cells per jump of its oracle. */
export function jumpTape(jumps: number): number {
  return ORACLE_RULES.jumpTapes[Math.min(jumps, ORACLE_RULES.jumpTapes.length - 1)];
}
