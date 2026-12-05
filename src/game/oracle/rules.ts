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
export const PREDICTED = 4;

/** A machine change the Halting Problem's Oracle may fail to foresee: Frequency bought, or an instruction changing speed or only carries and tapes. */
export const FREQUENCY = 0;
export const SPEED = 1;
export const SHAPE = 2;

const DEPTH = 5;

/** Returns Challenge c's active goal index: its completion count, at most the last. */
export function stage(o: Oracle, c: number): number {
  return Math.min(o.completions[c - 1], ORACLE_CHALLENGES[c - 1].goals.length - 1);
}

/** Returns the rank ring i may not rest on in Turing Jump: its oracle's last entry, 0 for every entry when the oracle's ring never stood on one, or −1. */
export function forbidden(o: Oracle, i: number): number {
  if (o.challenge !== JUMP || i >= o.labels.length - 1 || !ORACLE_RULES.jumpRings[stage(o, JUMP)].includes(i)) return -1;
  return o.seen[i] ?? 0;
}

/** Counts a machine change in the Halting Problem when its Oracle cannot foresee that kind. */
export function countMove(o: Oracle, kind: number): void {
  if (o.challenge === HALTING && ORACLE_RULES.haltingBlind[stage(o, HALTING)].includes(kind)) o.moves++;
}

/** True when the next subscript is the one the Halting Problem's Oracle predicted and no pass from Ω is left. */
export function predicted(o: Oracle): boolean {
  return o.challenge === HALTING && o.moves === 0 && o.passes >= o.completions[CHAITIN - 1];
}

/** Settles the Halting Problem's prediction at a write: a pass if needed, then a fresh prediction. */
export function predict(o: Oracle): void {
  if (o.challenge !== HALTING) return;
  if (o.moves === 0) o.passes++;
  o.moves = 0;
}

/** Returns a Program's code for Chaitin's Ω records. */
export function programCode(p: readonly number[]): number {
  return (p[0] * DEPTH + p[1]) * DEPTH + p[2];
}

/** True when one Program extends the other column by column, or they are equal. */
function comparable(a: number, b: number): boolean {
  let le = true;
  let ge = true;
  for (let k = 0; k < 3; k++, a = Math.floor(a / DEPTH), b = Math.floor(b / DEPTH)) {
    if (a % DEPTH > b % DEPTH) le = false;
    if (a % DEPTH < b % DEPTH) ge = false;
  }
  return le || ge;
}

/** Returns the weight Chaitin's Ω adds for the Program halting now: 2^−(n + 1), or 0 for one prefix-related to a counted Program. */
export function omegaWeight(o: Oracle): number {
  if (o.runCount > ORACLE_RULES.chaitinSteps[stage(o, CHAITIN)]) return 0;
  const code = programCode(o.program);
  for (const c of o.counted) if (comparable(c, code)) return 0;
  return 2 ** -(ORACLE_RULES.chaitinBits[stage(o, CHAITIN)] * instructionCount(o) + 1);
}

/** Adds the halting Program to Chaitin's Ω when its weight is new. */
export function countOmega(o: Oracle): void {
  const w = omegaWeight(o);
  if (w <= 0) return;
  o.omega += w;
  o.counted.push(programCode(o.program));
}

/** Returns the Ω₁ entries left: Busy Beaver fuel, Kolmogorov Complexity's time bound, else Infinity. */
export function fuelLeft(o: Oracle): number {
  if (o.challenge === BEAVER) return Math.max(0, o.fuel - o.runCount);
  if (o.challenge === KOLMOGOROV) return Math.max(0, 2 ** (ORACLE_RULES.kolmogorovTime[stage(o, KOLMOGOROV)] - o.tape) - o.runCount);
  return Infinity;
}

/** Adds Busy Beaver fuel per carry into the top or per subscript written. */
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

/** Returns the subscripts a Kolmogorov Complexity run may write on its tape. */
export function writeBudget(o: Oracle): number {
  return Math.floor(2 ** o.tape);
}

/** True when an entry follows α and Kolmogorov's budget allows writing it. */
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

/** True when the active Challenge fixes the Program for the run: Busy Beaver, and Kolmogorov Complexity at first. */
export function fixedProgram(o: Oracle): boolean {
  return o.challenge === BEAVER || (o.challenge === KOLMOGOROV && ORACLE_RULES.kolmogorovFixed[stage(o, KOLMOGOROV)]);
}

/** True when the next subscript step rewrites the Program and the rewrite changes the machine or erases from an empty column. */
export function rewritesHere(o: Oracle): boolean {
  if (o.runWrites >= rewriteSteps(o)) return false;
  const k = o.runWrites;
  return (erases(o) && o.program.some((d) => d <= k)) || moved(o, k);
}

/** Returns the Ω value Chaitin's Ω needs now. */
export function omegaGoal(o: Oracle): number {
  return ORACLE_RULES.chaitinGoal[stage(o, CHAITIN)];
}

/** True while the active Challenge's goal stands, except in Busy Beaver. */
export function goalStands(o: Oracle): boolean {
  if (o.challenge === 0 || o.challenge === BEAVER) return false;
  if (o.challenge === CHAITIN) return o.omega >= omegaGoal(o) && challengeGoal(o, CHAITIN) !== null;
  if (o.challenge === JUMP && o.jumps < jumpChain(o)) return false;
  const goal = challengeGoal(o, o.challenge);
  return goal !== null && cmp(topLabel(o), goal) >= 0;
}

/** Returns a Turing Jump run's tape length at its completion count. */
export function jumpTape(o: Oracle): number {
  return ORACLE_RULES.jumpTapes[stage(o, JUMP)];
}

/** Returns the Turing Jump runs in a row a Turing Jump completion needs just before it. */
export function jumpChain(o: Oracle): number {
  return ORACLE_RULES.jumpChain[stage(o, JUMP)];
}
