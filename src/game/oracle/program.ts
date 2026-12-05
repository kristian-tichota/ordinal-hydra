import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../../config";
import { OMEGA_LABEL } from "../../math/buchholz";
import type { Oracle } from "../state";
import { atEnd, redial, restartRun, topLabel } from "./machine";

/** Multipliers and switches the Program, Challenge rules, and Challenge rewards apply to the machine. */
export interface Effects {
  readonly cycles: number;
  readonly freqMult: number;
  readonly freqGrowth: number;
  readonly freeFreq: number;
  readonly carryMove: number;
  readonly innerSpeed: number;
  readonly firstTape: number;
  readonly topTape: number;
  readonly witnesses: number;
  readonly silentPay: number;
  readonly jumpDiv: number;
  readonly keepJump: boolean;
}

const ONE_STATE = 3;

/** Returns the instructions in force per column under the active Challenge. */
export function running(o: Oracle): number[] {
  if (o.challenge !== ONE_STATE) return o.program.slice();
  const deepest = Math.max(...o.program);
  const at = o.program.indexOf(deepest);
  return o.program.map((d, c) => (c === at && o.program.lastIndexOf(deepest) === at ? d : 0));
}

export function effects(o: Oracle): Effects {
  const [w, m, q] = running(o);
  const rings = o.labels.length;
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? rings * rings : 1),
    freqMult: w >= 2 ? 1.6 : ORACLE.freqMult,
    freqGrowth: w >= 4 ? 2.2 : ORACLE.freqCostGrowth,
    freeFreq: 3 * o.completions[1],
    carryMove: m >= 1 ? 2 : 1,
    innerSpeed: m >= 3 ? 4 : 1,
    firstTape: m >= 2 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes,
    topTape: m >= 4 ? ORACLE.dialNodes + 1 : ORACLE.dialNodes,
    witnesses: (q >= 1 ? 3 : 1) * (q >= 3 ? rings : 1) * 4 ** o.completions[0],
    silentPay: ORACLE.silentPay,
    jumpDiv: (q >= 2 ? 10 : 1) * 10 ** o.completions[2],
    keepJump: q >= 4,
  };
}

export function instructionCost(o: Oracle, col: number): number {
  return INSTRUCTION_COSTS[o.program[col]] ?? Infinity;
}

export function canBuyInstruction(o: Oracle, col: number): boolean {
  return o.active && o.limit && o.program[col] < INSTRUCTIONS[col].length && o.states >= instructionCost(o, col);
}

/** Writes the next instruction of a column into the Program. */
export function buyInstruction(o: Oracle, col: number): boolean {
  if (!canBuyInstruction(o, col)) return false;
  o.states -= instructionCost(o, col);
  redial(o, () => o.program[col]++);
  return true;
}

export function spentStates(o: Oracle): number {
  let spent = 0;
  for (const depth of o.program) for (let r = 0; r < depth; r++) spent += INSTRUCTION_COSTS[r];
  return spent;
}

export function canRewrite(o: Oracle): boolean {
  return o.active && o.limit && spentStates(o) > 0;
}

/** Clears the Program, returns its States, and restarts the run; a Challenge stays entered. */
export function rewrite(o: Oracle): boolean {
  if (!canRewrite(o)) return false;
  o.states += spentStates(o);
  o.program = o.program.map(() => 0);
  restartRun(o);
  return true;
}

/** Returns the States a Halt grants now. */
export function haltGain(o: Oracle): number {
  return 1 + o.labels.filter((l) => l > OMEGA_LABEL).length;
}

/** Returns the label the next Halt needs as the top ring. */
export function haltNeed(o: Oracle): number {
  return OMEGA_LABEL + (ORACLE.haltNeeds[o.halts] ?? ORACLE.haltNeeds[ORACLE.haltNeeds.length - 1]);
}

export function canHalt(o: Oracle): boolean {
  return o.active && o.limit && o.challenge === 0 && topLabel(o) >= haltNeed(o) && atEnd(o);
}

/** Halts the machine on its last entry: grants States and restarts the run. */
export function halt(o: Oracle): boolean {
  if (!canHalt(o)) return false;
  o.states += haltGain(o);
  o.halts++;
  restartRun(o);
  return true;
}

/** Returns the top label a Challenge's next completion needs, or null when all are done. */
export function challengeGoal(o: Oracle, c: number): number | null {
  return ORACLE_CHALLENGES[c - 1]?.goals[o.completions[c - 1]] ?? null;
}

export function canEnterChallenge(o: Oracle, c: number): boolean {
  return o.active && o.limit && o.challenge === 0 && challengeGoal(o, c) !== null;
}

/** Restarts the run inside Challenge c. */
export function enterChallenge(o: Oracle, c: number): boolean {
  if (!canEnterChallenge(o, c)) return false;
  o.challenge = c;
  restartRun(o);
  return true;
}

/** Leaves the Challenge and restarts the run. */
export function exitChallenge(o: Oracle): boolean {
  if (!o.active || o.challenge === 0) return false;
  o.challenge = 0;
  restartRun(o);
  return true;
}

/** Completes the active Challenge once its goal ring stands; returns the completed Challenge or 0. */
export function checkChallenge(o: Oracle): number {
  const c = o.challenge;
  if (c === 0) return 0;
  const goal = challengeGoal(o, c);
  if (goal === null || topLabel(o) < goal) return 0;
  o.completions[c - 1]++;
  o.challenge = 0;
  restartRun(o);
  return c;
}
