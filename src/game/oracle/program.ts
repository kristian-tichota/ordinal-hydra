import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, REPLAYS } from "../../config";
import { type X, cmp } from "../../math/extended";
import { ceiling } from "../../math/tape";
import type { Oracle } from "../state";
import { reach, redial, topLabel } from "./machine";
import { haltTape, restartRun } from "./run";

/** Multipliers, tape lengths, and switches the Program and replay completions apply to the machine. */
export interface Effects {
  readonly cycles: number;
  readonly speed: number;
  readonly freqMult: number;
  readonly freqGrowth: number;
  readonly carryMove: number;
  readonly firstMove: number;
  /** Tape lengths of Ω₁, Ω₂, the other inner rings, and the top ring. */
  readonly tapes: readonly number[];
  readonly haltBonus: number;
  readonly keepStart: boolean;
}

const CACHE = new Map<number, Effects>();

/** Returns the Program's effects with every replay completion. */
export function effects(o: Oracle): Effects {
  let key = 0;
  for (const d of o.program) key = key * 5 + d;
  for (const n of o.replays) key = key * 4 + Math.min(3, n);
  key = (key * 16 + o.labels.length) * 2 + (o.limit ? 1 : 0);
  let fx = CACHE.get(key);
  if (!fx) CACHE.set(key, (fx = build(o)));
  return fx;
}

/** Returns the Ω₁ speed factor every replay completion grants together. */
export function replaySpeed(o: Oracle): number {
  let m = 1;
  REPLAYS.forEach((r, i) => {
    for (let k = 0; k < Math.min(o.replays[i] ?? 0, r.speed.length); k++) m *= r.speed[k];
  });
  return m;
}

function build(o: Oracle): Effects {
  const [w, m, q] = o.program;
  const post = o.limit;
  const inner = post && m >= 3 ? ORACLE.innerTape + 1 : ORACLE.innerTape;
  const top = !post || q >= 2 ? ORACLE.dialNodes - 1 : ORACLE.dialNodes;
  return {
    cycles: (w >= 1 ? 5 : 1) * (w >= 3 ? o.labels.length ** 2 : 1),
    speed: (post ? ORACLE.limitSpeed : 1) * replaySpeed(o),
    freqMult: post ? (w >= 2 ? ORACLE.limitMultW2 : ORACLE.limitMult) : ORACLE.freqMult,
    freqGrowth: post ? (w >= 4 ? ORACLE.limitGrowthW4 : ORACLE.limitGrowth) : ORACLE.tutorialGrowth,
    carryMove: m >= 4 ? 2 : 1,
    firstMove: post && m >= 1 ? 2 : 1,
    tapes: [post && m >= 2 ? 1 : inner, inner, inner, top],
    haltBonus: (q >= 1 ? 1 : 0) + (q >= 3 ? 2 : 0),
    keepStart: q >= 4,
  };
}

/** True when the Program holds instruction r of column col. */
export function owns(o: Oracle, col: number, r: number): boolean {
  return o.program[col] > r;
}

export function instructionCost(o: Oracle, col: number): number {
  return INSTRUCTIONS[col][o.program[col]] ? INSTRUCTION_COSTS[o.program[col]] : Infinity;
}

/** True when column col's next instruction is affordable outside a replay. */
export function canBuyInstruction(o: Oracle, col: number): boolean {
  return o.active && o.limit && !o.closed && o.replay === 0 && o.program[col] < INSTRUCTIONS[col].length && o.states >= instructionCost(o, col);
}

/** Writes a column's next instruction and keeps the run on its entries. */
export function buyInstruction(o: Oracle, col: number): boolean {
  if (!canBuyInstruction(o, col)) return false;
  o.states -= instructionCost(o, col);
  redial(o, () => o.program[col]++);
  return true;
}

export function spentStates(o: Oracle): number {
  let spent = 0;
  for (const d of o.program) for (let r = 0; r < d; r++) spent += INSTRUCTION_COSTS[r];
  return spent;
}

export function canRewrite(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.replay === 0 && spentStates(o) > 0;
}

/** Clears the Program, returns its States, and restarts the run. */
export function rewrite(o: Oracle): boolean {
  if (!canRewrite(o)) return false;
  o.states += spentStates(o);
  o.program = o.program.map(() => 0);
  restartRun(o);
  return true;
}

/** Returns the subscript the next Halt needs: a tape ceiling rising every two Halts. */
export function haltNeed(o: Oracle): X {
  return ceiling(haltTape(o.halts));
}

/** Returns the States a Halt grants: one per ceiling reached plus bonuses. */
export function haltGain(o: Oracle): number {
  return 1 + reach(o) + effects(o).haltBonus;
}

export function canHalt(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && cmp(topLabel(o), haltNeed(o)) >= 0;
}

/** Halts the machine: grants States and restarts the run. */
export function halt(o: Oracle): boolean {
  if (!canHalt(o)) return false;
  o.states += haltGain(o);
  o.halts++;
  restartRun(o);
  return true;
}
