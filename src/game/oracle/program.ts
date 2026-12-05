import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES, ORACLE_RULES } from "../../config";
import { type X, cmp } from "../../math/extended";
import type { Oracle } from "../state";
import { reach, redial, topLabel } from "./machine";
import { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, erases, instructionCap, rewriteSteps, stage } from "./rules";
import { programTape, record, restartRun } from "./run";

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

const DEPTH = INSTRUCTIONS[0].length + 1;
const CACHE = new Map<number, Effects>();

/** Returns the Program shift Recursion Theorem has applied: one per rewriting subscript step so far. */
export function shiftOf(o: Oracle): number {
  return Math.min(o.runWrites, rewriteSteps(o));
}

/** Returns column col's depth after k Recursion Theorem rewrites. */
function depth(o: Oracle, col: number, k: number): number {
  if (k === 0) return o.program[col];
  return erases(o) ? Math.max(0, o.program[col] - k) : (o.program[col] + k) % DEPTH;
}

/** Returns the effects of the Program after k rewrites, cached by Program, completions, and Challenge. */
export function effects(o: Oracle, k: number = shiftOf(o)): Effects {
  const w = depth(o, 0, k);
  const m = depth(o, 1, k);
  const q = depth(o, 2, k);
  let done = 0;
  for (const n of o.completions) done = done * 4 + Math.min(3, n);
  const key = ((((w * DEPTH + m) * DEPTH + q) * 4096 + done) * 8 + o.challenge) * 16 + o.labels.length * 2 + (o.limit ? 1 : 0);
  let fx = CACHE.get(key);
  if (!fx) CACHE.set(key, (fx = build(o, w, m, q)));
  return fx;
}

/** Computes a Program's effects; rewards act outside their Challenge, none on a bare machine. */
function build(o: Oracle, w: number, m: number, q: number): Effects {
  const post = o.limit;
  const bare = o.challenge === BEAVER || (o.challenge === CHAITIN && ORACLE_RULES.chaitinBare[stage(o, CHAITIN)]) || (o.challenge === KOLMOGOROV && ORACLE_RULES.kolmogorovBare[stage(o, KOLMOGOROV)]);
  const won = (x: number): number => (o.challenge === x || bare ? 0 : o.completions[x - 1]);
  const halting = won(HALTING);
  const beaver = won(BEAVER);
  const kolmogorov = won(KOLMOGOROV);
  const recursion = won(RECURSION);
  const inner = post && m >= 3 && beaver < 2 ? ORACLE.innerTape + 1 : ORACLE.innerTape;
  const top = post && kolmogorov >= 3 && o.challenge === HALTING ? 1 : !post || q >= 2 || beaver >= 3 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes;
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? o.labels.length ** 2 : 1) * 10 ** won(CHAITIN),
    speed: 1,
    freqMult: post ? (w >= 2 ? ORACLE.limitMultW2 : ORACLE.limitMult) : ORACLE.freqMult,
    freqGrowth: post ? ORACLE.limitGrowth : ORACLE.tutorialGrowth,
    freqCap: post ? ORACLE.freqCap + (w >= 4 ? ORACLE.capStep : 0) : Infinity,
    carryMove: m >= 4 || halting >= 2 ? 2 : 1,
    firstMove: (post && (m >= 1 || halting >= 1) ? 2 : 1) * (recursion >= 1 ? 2 : 1),
    tapes: [beaver >= 1 ? 0 : post && m >= 2 ? 1 : inner, inner, inner, top],
    haltBonus: (q >= 1 ? 1 : 0) + (q >= 3 ? 2 : 0) + (recursion >= 1 ? 1 : 0) + (recursion >= 2 ? 2 : 0) + (recursion >= 3 ? 2 : 0) + won(JUMP) + (halting >= 3 ? 2 : 0) + (kolmogorov >= 2 ? 2 : 0) + (kolmogorov >= 3 ? 2 : 0),
    keepStart: q >= 4 && o.challenge === 0,
  };
}

/** Returns Ω₁'s speed factor under some effects at the run's Frequency. */
function speedOf(o: Oracle, fx: Effects): number {
  return fx.speed * fx.freqMult ** Math.min(o.freq[0], fx.freqCap);
}

/** True when the k-th rewrite changes Ω₁'s speed, a carry's moves, or a tape. */
export function moved(o: Oracle, k: number): boolean {
  const a = effects(o, k);
  const b = effects(o, k + 1);
  if (speedOf(o, a) !== speedOf(o, b) || a.carryMove !== b.carryMove || a.firstMove !== b.firstMove) return true;
  for (let i = 0; i < a.tapes.length; i++) if (a.tapes[i] !== b.tapes[i]) return true;
  return false;
}

export function instructionCount(o: Oracle): number {
  let n = 0;
  for (let col = 0; col < o.program.length; col++) n += depth(o, col, shiftOf(o));
  return n;
}

export function instructionCost(o: Oracle, col: number): number {
  return INSTRUCTION_COSTS[o.program[col]] ?? Infinity;
}

/** True when column col's next instruction is affordable; a Busy Beaver machine is fixed for its run. */
export function canBuyInstruction(o: Oracle, col: number): boolean {
  return o.active && o.limit && !o.closed && o.halted === 0 && o.challenge !== BEAVER && o.program[col] < INSTRUCTIONS[col].length && o.states >= instructionCost(o, col);
}

/** Writes a column's next instruction; in Kolmogorov Complexity the tape lengthens in place. */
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
  for (const d of o.program) for (let r = 0; r < d; r++) spent += INSTRUCTION_COSTS[r];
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
  return true;
}

/** Returns the subscript the next Halt needs: a tape ceiling rising with the Halt count. */
export function haltNeed(o: Oracle): X {
  return ORACLE.marks[(ORACLE.haltNeeds[o.halts] ?? ORACLE.haltNeeds[ORACLE.haltNeeds.length - 1]) - 1];
}

/** Returns the States a Halt grants: one per ceiling reached plus bonuses. */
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
  return o.active && o.limit && !o.closed && o.challenge === 0 && challengeGoal(o, c) !== null && instructionCount(o) <= instructionCap(o, c);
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
  record(o);
  o.challenge = 0;
  restartRun(o);
  return true;
}

/** Completes the active Challenge once its goal stands; returns it or 0. */
export function checkChallenge(o: Oracle): number {
  const c = o.challenge;
  if (c === 0) return 0;
  const goal = challengeGoal(o, c);
  if (goal === null || cmp(topLabel(o), goal) < 0 || (c === BEAVER && o.halted === 0)) return 0;
  o.completions[c - 1]++;
  record(o);
  o.challenge = 0;
  restartRun(o);
  return c;
}

