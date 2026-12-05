import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../../config";
import { type X, cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, reach, redial, topLabel } from "./machine";
import { programTape, restartRun } from "./run";

/** Multipliers and switches the Program and Challenge rewards apply to the machine. */
export interface Effects {
  readonly cycles: number;
  readonly speed: number;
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

const NONE: readonly number[] = ORACLE_CHALLENGES.map(() => 0);

/** Returns Challenge c's reward level: its completions, or 0 inside the Halting Problem. */
function level(o: Oracle, c: number): number {
  return o.challenge === HALTING ? NONE[c - 1] : o.completions[c - 1];
}

export function effects(o: Oracle): Effects {
  const [w, m, q] = o.program;
  const rings = o.labels.length;
  const post = o.limit;
  const top = !post || q >= 2 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes;
  const outside = o.challenge === 0;
  const halting = level(o, HALTING);
  const inner = Math.max(1, ORACLE.innerTape + (post && m >= 3 ? 1 : 0) - (outside && halting >= 1 ? 1 : 0));
  const beaver = level(o, BEAVER);
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? rings * rings : 1) * 10 ** level(o, CHAITIN),
    speed: 4 ** level(o, JUMP),
    freqMult: w >= 2 ? 1.7 : ORACLE.freqMult,
    freqGrowth: !post ? ORACLE.tutorialGrowth : w >= 4 ? 3.5 : ORACLE.freqCostGrowth,
    carryMove: (m >= 4 ? 2 : 1) * 2 ** level(o, RECURSION),
    firstMove: m >= 1 ? 2 : 1,
    innerTape: beaver >= 2 ? 1 : inner,
    firstTape: beaver >= 3 ? 0 : post && m >= 2 ? 1 : inner,
    secondTape: beaver >= 1 ? 1 : inner,
    topTape: top,
    haltBonus: (q >= 1 ? 1 : 0) + (q >= 3 ? 2 : 0) + (halting >= 2 ? 2 : 0) + level(o, KOLMOGOROV),
    keepStart: q >= 4 && outside,
  };
}

export function instructionCount(o: Oracle): number {
  return o.program.reduce((n, d) => n + d, 0);
}

export function instructionCost(o: Oracle, col: number): number {
  return INSTRUCTION_COSTS[o.program[col]] ?? Infinity;
}

export function canBuyInstruction(o: Oracle, col: number): boolean {
  return o.active && o.limit && !o.closed && o.program[col] < INSTRUCTIONS[col].length && o.states >= instructionCost(o, col);
}

/** Writes the next instruction of a column into the Program; in Kolmogorov Complexity the tape lengthens in place. */
export function buyInstruction(o: Oracle, col: number): boolean {
  if (!canBuyInstruction(o, col)) return false;
  o.states -= instructionCost(o, col);
  redial(o, () => {
    o.program[col]++;
    if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
  });
  return true;
}

export function spentStates(o: Oracle): number {
  let spent = 0;
  for (const depth of o.program) for (let r = 0; r < depth; r++) spent += INSTRUCTION_COSTS[r];
  return spent;
}

export function canRewrite(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && spentStates(o) > 0;
}

/** Clears the Program, returns its States, and restarts the run; a Challenge stays entered. */
export function rewrite(o: Oracle): boolean {
  if (!canRewrite(o)) return false;
  o.states += spentStates(o);
  o.program = o.program.map(() => 0);
  restartRun(o);
  if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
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
  return o.active && o.limit && !o.closed && o.challenge === 0 && cmp(topLabel(o), haltNeed(o)) >= 0;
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
  return o.active && o.limit && !o.closed && o.challenge === 0 && challengeGoal(o, c) !== null;
}

/** Restarts the run inside Challenge c; Kolmogorov Complexity sets the tape to the Program's length. */
export function enterChallenge(o: Oracle, c: number): boolean {
  if (!canEnterChallenge(o, c)) return false;
  o.challenge = c;
  restartRun(o);
  if (c === KOLMOGOROV) o.tape = programTape(o);
  return true;
}

/** Leaves the Challenge and restarts the run. */
export function exitChallenge(o: Oracle): boolean {
  if (!o.active || o.challenge === 0) return false;
  o.challenge = 0;
  restartRun(o);
  return true;
}

/** Completes the active Challenge once its goal stands; returns the completed Challenge or 0. */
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
