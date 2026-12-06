import { ORACLE } from "../../config";
import { type X, cmp, omega } from "../../math/extended";
import { ceiling, tape, tapeFloor, tapeReady } from "../../math/tape";
import type { Oracle } from "../state";
import { atCeiling, atEnd, nextLabel, ringRanks, ringSpeed } from "./machine";
import { type Effects, effects, instructionCount } from "./program";
import { DIAGONAL, FREQUENCY, JUMP, KOLMOGOROV, RUNNING, countMove, jumpTape, startFuel } from "./rules";

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && atEnd(o);
}

/** Returns the rings after the Limit: the clock rings and the top placeholder. */
export function baseLabels(): X[] {
  return [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), ORACLE.topPlaceholder];
}

/** Returns the mark index the Halt after h Halts needs. */
export function haltMark(h: number): number {
  return (ORACLE.haltNeeds[h] ?? ORACLE.haltNeeds[ORACLE.haltNeeds.length - 1]) - 1;
}

/** Returns the longest tape: one more cell per three completions, at least the last Halt's and the longest used. */
export function tapeCap(done: number, halts: number, longest = 0): number {
  const halted = halts > 0 ? ORACLE.firstMark + haltMark(halts - 1) : ORACLE.tapeStart;
  return Math.min(ORACLE.maxTape, Math.max(ORACLE.tapeStart + Math.floor(done / ORACLE.tapeEvery), halted, longest));
}

export function maxTape(o: Oracle): number {
  let done = 0;
  for (const n of o.completions) done += n;
  return tapeCap(done, o.halts, o.longest);
}

/** Returns a run's start: ψ(Ω) with Q4 below 10 cells, outside Challenges but Kolmogorov. */
export function startLabel(o: Oracle): X {
  return effects(o).keepStart && (o.challenge === 0 || o.challenge === KOLMOGOROV) && o.tape < ORACLE.maxTape ? ORACLE.marks[0] : omega;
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

/** Records a run that wrote as the next oracle: ring ranks and Turing Jump streak. */
export function record(o: Oracle): void {
  if (o.limit && !o.closed && o.runWrites > 0) {
    o.seen = ringRanks(o);
    o.jumps = o.challenge === JUMP ? o.jumps + 1 : 0;
    o.haltedJump = o.challenge === JUMP && o.halted === DIAGONAL;
  }
  o.runWrites = 0;
}

/** Restarts the run at the tape start; Challenges set their tapes and fuel. */
export function restartRun(o: Oracle): void {
  record(o);
  clearRun(o);
  o.halted = RUNNING;
  o.trail = [0, 0, 0];
  o.moves = 0;
  o.passes = 0;
  if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
  else if (o.challenge === JUMP) o.tape = jumpTape(o);
  else if (o.limit) {
    o.tape = o.ownTape = Math.min(o.ownTape, maxTape(o));
    o.longest = Math.max(o.longest, o.tape);
  }
  o.alpha = o.limit ? startLabel(o) : ORACLE.topPlaceholder;
  o.fuel = startFuel(o);
}

/** Returns Kolmogorov Complexity's tape: a cell per instruction, within the tape range. */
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
  o.ownTape = s;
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

/** True when a run that wrote the whole longest tape stands on its ceiling. */
export function canClose(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.challenge === 0 && o.tape === ORACLE.maxTape && maxTape(o) === ORACLE.maxTape && tapeReady(o.tape) && o.runWrites >= closeWrites() && atCeiling(o);
}

/** Closes the longest tape: the top ring becomes Ω_Ω and the stage ends. */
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
  return ORACLE.freqCost * fx.freqGrowth ** o.freq[i];
}

export function canBuyFreq(o: Oracle, i: number): boolean {
  return o.active && !o.closed && i === 0 && o.freq[0] < effects(o).freqCap && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  countMove(o, FREQUENCY);
  return true;
}

/** Buys Ω₁ Frequency until none is affordable; counts as a Halting Problem move. */
export function buyFreqMax(o: Oracle): number {
  if (!o.active || o.closed) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const cost = freqCost(o, 0, fx);
    if (!Number.isFinite(cost) || o.cycles < cost || o.freq[0] >= fx.freqCap) break;
    o.cycles -= cost;
    o.freq[0]++;
    bought++;
  }
  if (bought > 0) countMove(o, FREQUENCY);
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
