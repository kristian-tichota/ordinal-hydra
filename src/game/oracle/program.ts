import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../../config";
import { type X, cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { reach, redial, restartRun, topLabel } from "./machine";

/** Multipliers and switches the Program and Challenge rewards apply to the machine. */
export interface Effects {
  readonly cycles: number;
  readonly freqMult: number;
  readonly freqGrowth: number;
  readonly carryMove: number;
  readonly firstMove: number;
  readonly innerTape: number;
  readonly firstTape: number;
  readonly secondTape: number;
  readonly topTape: number;
  readonly haltBonus: number;
  readonly keepStart: boolean;
}

const HALTING = 1;
const TIED = 2;

export function effects(o: Oracle): Effects {
  const [w, m, q] = o.program;
  const done = o.challenge === HALTING ? [0, 0, 0] : o.completions;
  const rings = o.labels.length;
  const post = o.limit;
  const top = !post || q >= 2 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes;
  const inner = Math.max(1, ORACLE.innerTape + (post && m >= 3 ? 1 : 0) - (o.challenge === 0 ? done[0] : 0));
  const tied = o.challenge === TIED;
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? rings * rings : 1),
    freqMult: w >= 2 ? 1.7 : ORACLE.freqMult,
    freqGrowth: !post ? ORACLE.tutorialGrowth : w >= 4 ? 3.5 : ORACLE.freqCostGrowth,
    carryMove: (m >= 4 ? 2 : 1) * 2 ** done[1],
    firstMove: m >= 1 ? 2 : 1,
    innerTape: tied ? top : inner,
    firstTape: tied ? top : post && m >= 2 ? 1 : inner,
    secondTape: tied ? top : done[2] > 0 ? 1 : inner,
    topTape: top,
    haltBonus: (q >= 1 ? 1 : 0) + (q >= 3 ? 2 : 0),
    keepStart: q >= 4 && o.challenge === 0,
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

/** Returns the subscript the next Halt needs: a tape ceiling rising with the Halt count. */
export function haltNeed(o: Oracle): X {
  return ORACLE.marks[(ORACLE.haltNeeds[o.halts] ?? ORACLE.haltNeeds[ORACLE.haltNeeds.length - 1]) - 1];
}

/** Returns the States a Halt grants now: one per tape ceiling reached, plus the Program's bonus. */
export function haltGain(o: Oracle): number {
  return 1 + reach(o) + effects(o).haltBonus;
}

export function canHalt(o: Oracle): boolean {
  return o.active && o.limit && o.challenge === 0 && cmp(topLabel(o), haltNeed(o)) >= 0;
}

/** Halts the machine: grants States and restarts the run. */
export function halt(o: Oracle): boolean {
  if (!canHalt(o)) return false;
  o.states += haltGain(o);
  o.halts++;
  restartRun(o);
  return true;
}

/** Returns the top label a Challenge's next completion needs, or null when all are done. */
export function challengeGoal(o: Oracle, c: number): X | null {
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
  if (goal === null || cmp(topLabel(o), goal) < 0) return 0;
  o.completions[c - 1]++;
  o.challenge = 0;
  restartRun(o);
  return c;
}
