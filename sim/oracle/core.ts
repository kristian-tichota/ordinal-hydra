import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { buyFreq, buyFreqMax, buyInstruction, canLimit, effects, limit, restartRun, retape, runOracle, stalled, stepMachine, tapeFor, topLabel, untilFreq } from "../../src/game/oracle";
import { type Oracle, freshOracle } from "../../src/game/state";
import { type X, bigText, cmp } from "../../src/math/extended";
import { tape } from "../../src/math/tape";

export const CAP = Number(process.env["ORACLE_CAP"] ?? 7 * 24) * 3600;
const SLICE = 6 * 3600;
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
export const count = (p: readonly number[]): number => p.reduce((a, b) => a + b, 0);

/** Lists every Program a State budget buys. */
export function builds(states: number): number[][] {
  const out: number[][] = [];
  const max = INSTRUCTIONS[0].length;
  for (let w = 0; w <= max; w++) for (let m = 0; m <= max; m++) for (let q = 0; q <= max; q++) if (spentOf([w, m, q]) <= states) out.push([w, m, q]);
  return out;
}

/** Returns a copy holding Program p outside Challenges, Frequency autobuy set. */
export function withProgram(o: Oracle, p: readonly number[], freq = true): Oracle {
  const c = clone(o);
  c.states += spentOf(c.program) - spentOf(p);
  c.program = p.slice();
  c.challenge = 0;
  c.auto = freq;
  restartRun(c);
  return c;
}

/** A per-stop hook: returns true when it changed the machine, so the run goes on. */
export type Hook = (o: Oracle) => boolean;

/** Runs a machine until stop() or the cap; returns seconds or Infinity. */
export function play(o: Oracle, stop: (o: Oracle) => boolean, hook?: Hook, cap = CAP): number {
  let t = 0;
  while (t <= cap) {
    if (stop(o)) return t;
    const r = runOracle(o, Math.min(SLICE, cap - t + 1));
    if (r.done > 0 && stop(o)) return t + r.at;
    t += r.used;
    if (stop(o)) return t;
    if (r.used < 0.999 * Math.min(SLICE, cap - t + 1) || stalled(o) || o.halted !== 0) {
      if (hook?.(o)) continue;
      return Infinity;
    }
  }
  return Infinity;
}

/** Frequency to hold before a run's j-th subscript: a level, or −1 for autobuy. */
export type FreqPlan = (o: Oracle, j: number) => number;
export const AUTO: FreqPlan = () => -1;
export const OFF: FreqPlan = () => 0;

/** Holds Frequency at the plan's level for the next subscript; returns the seconds until the next level, or Infinity. */
function holdFrequency(o: Oracle, plan: FreqPlan, j: number): number {
  const target = plan(o, j);
  o.auto = target < 0;
  if (target < 0) return Infinity;
  while (o.freq[0] < target && buyFreq(o, 0));
  return o.freq[0] < Math.min(target, effects(o).freqCap) ? Math.max(1e-9, untilFreq(o)) : Infinity;
}

/** Plays a run until stop() or the cap; act() runs at the start, after each subscript, and when the run stops; returns seconds or Infinity. */
export function drive(o: Oracle, stop: (o: Oracle) => boolean, act: Hook | undefined, plan: FreqPlan, cap = CAP): number {
  let t = 0;
  let j = 0;
  act?.(o);
  for (let guard = 0; guard < 1_000_000 && t <= cap; guard++) {
    if (stop(o)) return t;
    const wait = Math.min(holdFrequency(o, plan, j), SLICE, cap - t + 1);
    const mark = o.runWrites + o.counted.length * 1e6;
    const count = o.runCount;
    const r = runOracle(o, wait, true);
    if (r.done > 0 && stop(o)) return t + r.at;
    t += r.used;
    if (stop(o)) return t;
    if (o.runWrites + o.counted.length * 1e6 !== mark || o.runCount < count) {
      j = o.runCount < count ? 0 : j + 1;
      act?.(o);
      continue;
    }
    if (r.used < 0.999 * wait && (o.halted !== 0 || stalled(o) || r.used <= 0)) {
      if (act?.(o)) continue;
      return Infinity;
    }
  }
  return Infinity;
}

/** Plays a run outside Challenges on tape s until the subscript reaches t; returns seconds. */
export function climb(o: Oracle, s: number, t: X, cap = CAP): number {
  if (o.tape !== s && !retape(o, s)) return Infinity;
  return play(o, (x) => reached(x, t), undefined, cap);
}

/** Returns the hook that writes the first affordable instruction in column order once the run stalls. */
export function lengthen(order: readonly number[]): Hook {
  return (o) => {
    if (!stalled(o)) return false;
    for (const col of order) if (buyInstruction(o, col)) return true;
    return false;
  };
}

/** Plays the tutorial to the Limit; returns the machine and seconds. */
export function tutorial(log: (s: string) => void): { o: Oracle; sec: number } {
  for (let s = 1; s <= ORACLE.maxTape; s++) tape(s);
  const o = freshOracle(true);
  const marks: string[] = [];
  let t = 0;
  let rings = o.labels.length;
  for (; t < CAP && !o.limit; t += 1) {
    stepMachine(o, 1);
    buyFreqMax(o);
    if (o.labels.length > rings) {
      rings = o.labels.length;
      marks.push(`${ring(topLabel(o))} ${hours(t)}`);
    }
    if (canLimit(o)) limit(o);
  }
  o.auto = true;
  log(`tutorial: ${marks.join(", ")}, Limit ${hours(t)}`);
  return { o, sec: t };
}

export { tapeFor };
