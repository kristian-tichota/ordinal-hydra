import { ORACLE, ORACLE_RULES } from "../../config";
import { type X, cmp, omega } from "../../math/extended";
import { ceiling, tape, tapeFloor, tapeReady } from "../../math/tape";
import type { Oracle } from "../state";
import { atCeiling, atEnd, nextLabel, ringSpeed, tapeRank } from "./machine";
import { type Effects, effects, instructionCount } from "./program";
import { HALTING, JUMP, KOLMOGOROV, RUNNING, jumpTape, stage, startFuel } from "./rules";

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && atEnd(o);
}

/** Returns the rings a run uses after the Limit: the clock rings and the top placeholder. */
export function baseLabels(): X[] {
  return [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), ORACLE.topPlaceholder];
}

/** Returns the longest label tape a run outside Kolmogorov Complexity and Turing Jump may walk: one more cell per three completions. */
export function maxTape(o: Oracle): number {
  let done = 0;
  for (const n of o.completions) done += n;
  return Math.min(ORACLE.maxTape, ORACLE.tapeStart + Math.floor(done / ORACLE.tapeEvery));
}

/** Returns the subscript a run starts at: ω, or with Q4 ψ(Ω), raised to ψ(Ω_ω) by the third Halting Problem reward. */
export function startLabel(o: Oracle): X {
  return effects(o).keepStart ? ORACLE.marks[o.completions[HALTING - 1] >= 3 ? 1 : 0] : omega;
}

/** Clears a run's dials, Frequency, and Cycles. */
function clearRun(o: Oracle): void {
  o.labels = baseLabels();
  o.pos = o.labels.map((_, i) => (i === o.labels.length - 1 ? 0 : -1));
  o.frac = o.labels.map(() => 0);
  o.freq = o.labels.map(() => 0);
  o.cycles = 0;
  o.runCount = 0;
}

/** Returns the jumps a finished run leaves its successor: a Turing Jump run ending on its ceiling adds one to its oracle's; after the first Kolmogorov Complexity reward a Kolmogorov run leaves one. */
function jumpsLeft(o: Oracle): number {
  if (o.challenge === JUMP) return cmp(o.alpha, ceiling(o.tape)) === 0 ? o.jumps + 1 : 0;
  return o.challenge === KOLMOGOROV && o.completions[KOLMOGOROV - 1] >= 1 ? 1 : 0;
}

/** Records a run that wrote a subscript as the oracle of the next: its tape rank and jumps. */
export function record(o: Oracle): void {
  if (o.limit && !o.closed && o.runWrites > 0) {
    o.prior = tapeRank(o);
    o.last = o.alpha;
    o.jumps = jumpsLeft(o);
  }
  o.runWrites = 0;
}

/** Restarts the run at the tape start: entries, Frequency, Cycles, and α reset; Challenges set their tapes and fuel. */
export function restartRun(o: Oracle): void {
  record(o);
  clearRun(o);
  o.halted = RUNNING;
  if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
  else if (o.challenge === JUMP) o.tape = jumpTape(o.jumps);
  else if (o.limit) o.tape = Math.min(o.tape, maxTape(o));
  o.alpha = o.limit ? startLabel(o) : ORACLE.topPlaceholder;
  if (o.challenge === KOLMOGOROV && ORACLE_RULES.kolmogorovStart[stage(o, KOLMOGOROV)]) o.alpha = tape(o.tape)[Math.max(tapeFloor(o.tape, omega), tapeFloor(o.tape, o.last))];
  o.fuel = startFuel(o);
}

/** Returns the label tape length the Kolmogorov Complexity rule sets: the Program's instruction count, within the tape range. */
export function programTape(o: Oracle): number {
  return Math.min(ORACLE.maxTape, Math.max(ORACLE.tapeStart, instructionCount(o)));
}

export function canRetape(o: Oracle, s: number): boolean {
  return o.active && o.limit && !o.closed && o.challenge !== KOLMOGOROV && o.challenge !== JUMP && s !== o.tape && s >= ORACLE.tapeStart && s <= maxTape(o) && tapeReady(s);
}

/** Sets the label tape length and restarts the run at the tape start. */
export function retape(o: Oracle, s: number): boolean {
  if (!canRetape(o, s)) return false;
  record(o);
  o.tape = s;
  restartRun(o);
  return true;
}

/** Returns the shortest tape length whose ceiling reaches a subscript. */
export function tapeFor(target: X): number {
  let s = ORACLE.tapeStart;
  while (s < ORACLE.maxTape && cmp(ceiling(s), target) < 0) s++;
  return s;
}

/** Folds Ω₄ to Ω₆ into Ω_ω, opens the Program, and grants its first States. */
export function limit(o: Oracle): boolean {
  if (!canLimit(o)) return false;
  o.limit = true;
  o.states += ORACLE.limitStates;
  restartRun(o);
  return true;
}

/** Returns the subscripts a closing run writes: every entry of the longest tape above ω. */
export function closeWrites(): number {
  return tape(ORACLE.maxTape).length - 1 - tapeFloor(ORACLE.maxTape, omega);
}

/** True when a run that wrote every entry of the longest tape from ω stands on its ceiling; the longest tape needs every completion. */
export function canClose(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.challenge === 0 && o.tape === ORACLE.maxTape && maxTape(o) === ORACLE.maxTape && tapeReady(o.tape) && o.runWrites >= closeWrites() && atCeiling(o);
}

/** Closes the longest tape at its ceiling: the top ring becomes Ω_Ω and the stage ends. */
export function close(o: Oracle): boolean {
  if (!canClose(o)) return false;
  o.closed = true;
  o.alpha = ORACLE.closedLabel;
  o.pos = o.labels.map((_, i) => (i === o.labels.length - 1 ? 0 : -1));
  o.frac = o.labels.map(() => 0);
  return true;
}

/** Returns the Cycle cost of ring i's next Frequency level. */
export function freqCost(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.freqCost * ORACLE.freqCostRing ** i * fx.freqGrowth ** o.freq[i];
}

export function canBuyFreq(o: Oracle, i: number): boolean {
  return o.active && !o.closed && i === 0 && o.freq[0] < effects(o).freqCap && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  return true;
}

/** Buys Ω₁ Frequency until none is affordable. */
export function buyFreqMax(o: Oracle): number {
  if (!o.active || o.closed) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const cost = freqCost(o, 0, fx);
    if (!Number.isFinite(cost) || o.cycles < cost || o.freq[0] >= fx.freqCap) return bought;
    o.cycles -= cost;
    o.freq[0]++;
    bought++;
  }
  return bought;
}

/** Returns the seconds until the next Frequency level is affordable from Ω₁'s Cycles, or Infinity. */
export function untilFreq(o: Oracle): number {
  if (!o.limit || o.closed) return Infinity;
  const fx = effects(o);
  if (o.freq[0] >= fx.freqCap) return Infinity;
  const short = freqCost(o, 0, fx) - o.cycles;
  if (short <= 0) return 0;
  const rate = ringSpeed(o, 0, fx) * fx.cycles;
  return rate > 0 ? short / rate : Infinity;
}
