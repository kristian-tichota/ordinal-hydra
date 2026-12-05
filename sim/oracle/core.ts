import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, atCeiling, buyFreqMax, dialsOf, haltPrice, ringSpeed, tapeRank, topIndex, usableOf, buyInstruction, canLimit, challengeGoal, checkChallenge, enterChallenge, limit, nextLabel, restartRun, retape, stepMachine, tapeFor, topLabel } from "../../src/game/oracle";
import { type Oracle, freshOracle } from "../../src/game/state";
import { type X, bigText, cmp } from "../../src/math/extended";
import { tape, tapeFloor } from "../../src/math/tape";

export const DT = Number(process.env["ORACLE_DT"] ?? 2);
export const CAP = Number(process.env["ORACLE_CAP"] ?? 12) * 3600;
export const clone = (o: Oracle): Oracle => structuredClone(o);
export const hours = (sec: number): string => (sec === Infinity ? "never" : sec >= 3600 ? `${(sec / 3600).toFixed(1)} h` : `${(sec / 60).toFixed(1)} min`);
export const ring = (l: X): string => bigText(l);
export const mark = (k: number): X => ORACLE.marks[k - 1];
export const reached = (o: Oracle, t: X): boolean => cmp(topLabel(o), t) >= 0;
export const build = (p: readonly number[]): string => p.map((d, c) => (d ? "WMQ"[c] + d : "")).join("") || "none";
export const spentOf = (p: readonly number[]): number => p.reduce((s, d) => s + INSTRUCTION_COSTS.slice(0, d).reduce((a, b) => a + b, 0), 0);
export const total = (o: Oracle): number => o.states + spentOf(o.program);
export const FULL = spentOf(INSTRUCTIONS.map((col) => col.length));
export const name = (c: number): string => ORACLE_CHALLENGES[c - 1].name;

/** Lists every Program a State budget buys. */
export function builds(states: number): number[][] {
  const out: number[][] = [];
  const max = INSTRUCTIONS[0].length;
  for (let w = 0; w <= max; w++) for (let m = 0; m <= max; m++) for (let q = 0; q <= max; q++) if (spentOf([w, m, q]) <= states) out.push([w, m, q]);
  return out;
}

/** Returns a copy holding Program p outside Challenges, with the rest of its States unspent. */
export function withProgram(o: Oracle, p: readonly number[]): Oracle {
  const c = clone(o);
  c.states += spentOf(c.program) - spentOf(p);
  c.program = p.slice();
  c.challenge = 0;
  restartRun(c);
  return c;
}

/** A per-tick hook: Frequency autobuy and extra moves. */
export interface Policy {
  freq: boolean;
  tick?: (o: Oracle) => void;
}

/** Steps a machine until stop() or the cap; returns seconds or Infinity; a Halting Problem restart repeats forever. */
export function play(o: Oracle, stop: (o: Oracle) => boolean, policy: Policy, cap = CAP): number {
  const halting = o.challenge === HALTING || o.challenge === RECURSION;
  for (let t = 0; t <= cap; t += DT) {
    if (stop(o)) return t;
    policy.tick?.(o);
    if (atCeiling(o) || dead(o)) return Infinity;
    const tick = stepMachine(o, DT);
    if (halting && tick.halted) return Infinity;
    if (policy.freq) buyFreqMax(o);
  }
  return Infinity;
}

/** True when a Challenge run can no longer move: Busy Beaver's budget spent, Turing Jump without a prior, or Chaitin's Ω without the price of a halt. */
function dead(o: Oracle): boolean {
  if (o.challenge === BEAVER) return o.runCount >= ORACLE.beaverCounts[Math.min(o.completions[BEAVER - 1], ORACLE.beaverCounts.length - 1)];
  if (o.challenge === JUMP) return o.prior <= 0;
  if (o.challenge === CHAITIN) return o.states < haltPrice(o);
  return false;
}

/** Plays a run on tape s until the subscript reaches t; returns seconds. */
export function climb(o: Oracle, s: number, t: X, policy: Policy, cap = CAP): number {
  retape(o, s);
  return play(o, (x) => reached(x, t), policy, cap);
}

/** Enters Challenge c on tape s and plays its next completion; returns seconds and the machine after it. */
export function challengeRun(o: Oracle, c: number, s: number, policy: Policy, cap = CAP): number {
  const goal = challengeGoal(o, c);
  if (goal === null) return Infinity;
  if (!enterChallenge(o, c)) return Infinity;
  if (c !== KOLMOGOROV && o.tape !== s) retape(o, s);
  const before = o.completions[c - 1];
  if (c === JUMP && jumpBound(o, goal) > cap) return Infinity;
  return play(o, (y) => (checkChallenge(y), y.completions[c - 1] > before), policy, cap);
}

/** Returns the least seconds a Turing Jump run needs: every remaining subscript costs a full top dial at the prior's speed. */
function jumpBound(o: Oracle, goal: X): number {
  const speed = ringSpeed(o, topIndex(o));
  const top = usableOf(o, dialsOf(o), topIndex(o)).size;
  return ((tapeFloor(o.tape, goal) - tapeRank(o)) * top) / speed;
}

/** Returns the Kolmogorov Complexity tick: at the tape's ceiling, write the next instruction of the first affordable column in order. */
export function lengthen(order: readonly number[]): (o: Oracle) => void {
  return (o) => {
    if (nextLabel(o) !== null) return;
    for (const col of order) if (buyInstruction(o, col)) return;
  };
}

/** Plays the tutorial to the Limit; returns the machine and seconds. */
export function tutorial(log: (s: string) => void): { o: Oracle; sec: number } {
  for (let s = 1; s <= ORACLE.maxTape; s++) tape(s);
  const o = freshOracle(true);
  const marks: string[] = [];
  let t = 0;
  let rings = o.labels.length;
  for (; t < CAP && !o.limit; t += DT) {
    stepMachine(o, DT);
    buyFreqMax(o);
    if (o.labels.length > rings) {
      rings = o.labels.length;
      marks.push(`${ring(topLabel(o))} ${hours(t)}`);
    }
    if (canLimit(o)) limit(o);
  }
  log(`tutorial: ${marks.join(", ")}, Limit ${hours(t)}`);
  return { o, sec: t };
}

export { tapeFor };
