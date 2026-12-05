import { ORACLE } from "../../config";
import { type X, cmp, omega } from "../../math/extended";
import { ceiling, tape, tapeFloor, tapeReady } from "../../math/tape";
import type { Oracle } from "../state";
import { CHAITIN, HALTING, JUMP, KOLMOGOROV, atCeiling, atEnd, nextLabel, tapeRank } from "./machine";
import { type Effects, effects, instructionCount } from "./program";

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && atEnd(o);
}

/** Returns the rings a run uses after the Limit: the clock rings and the top placeholder. */
export function baseLabels(): X[] {
  return [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), ORACLE.topPlaceholder];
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

/** Restarts the run at the tape start: entries, Frequency, Cycles, and α reset; the tape keeps its length; a run that wrote a subscript leaves its rank as the prior. */
export function restartRun(o: Oracle): void {
  if (o.limit && !o.closed && o.runWrites > 0) o.prior = tapeRank(o);
  clearRun(o);
  o.alpha = startLabel(o);
  o.runWrites = 0;
  o.ink = 0;
  if (o.challenge === KOLMOGOROV) o.tape = programTape(o);
}

/** Returns the States a Chaitin's Ω halt spends: 2 to the Program's instruction count. */
export function haltPrice(o: Oracle): number {
  return 2 ** instructionCount(o);
}

/** Halts a Chaitin's Ω run on a carry into the top: spends States, writes α's next entry, and clears the run; false without States, ink, or entry. */
export function chaitinHalt(o: Oracle): boolean {
  const next = nextLabel(o);
  const price = haltPrice(o);
  if (next === null || o.ink < 1 || o.states < price) return false;
  o.alpha = next;
  o.ink -= 1;
  o.states -= price;
  o.runWrites++;
  clearRun(o);
  return true;
}

/** Returns the label tape length the Kolmogorov Complexity rule sets: the Program's instruction count, within the tape range. */
export function programTape(o: Oracle): number {
  return Math.min(ORACLE.maxTape, Math.max(ORACLE.tapeStart, instructionCount(o)));
}

export function canRetape(o: Oracle, s: number): boolean {
  return o.active && o.limit && !o.closed && o.challenge !== KOLMOGOROV && s !== o.tape && s >= ORACLE.tapeStart && s <= ORACLE.maxTape && tapeReady(s);
}

/** Sets the label tape length and restarts the run at the tape start. */
export function retape(o: Oracle, s: number): boolean {
  if (!canRetape(o, s)) return false;
  restartRun(o);
  o.tape = s;
  return true;
}

/** Returns the shortest tape length whose ceiling reaches a subscript. */
export function tapeFor(target: X): number {
  let s = ORACLE.tapeStart;
  while (s < ORACLE.maxTape && cmp(ceiling(s), target) < 0) s++;
  return s;
}

/** Folds Ω₄ to Ω₆ into Ω_ω, opens the Program, and grants a State. */
export function limit(o: Oracle): boolean {
  if (!canLimit(o)) return false;
  o.limit = true;
  o.states += 1;
  restartRun(o);
  return true;
}

/** Returns the subscripts a closing run writes: every entry of the longest tape above ω. */
export function closeWrites(): number {
  return tape(ORACLE.maxTape).length - 1 - tapeFloor(ORACLE.maxTape, omega);
}

/** True when a run that wrote every entry of the longest tape from ω stands on its ceiling. */
export function canClose(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.challenge === 0 && o.tape === ORACLE.maxTape && tapeReady(o.tape) && o.runWrites >= closeWrites() && atCeiling(o);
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

/** True unless the active Challenge turns Frequency off: Turing Jump, Kolmogorov Complexity, and Chaitin's Ω. */
export function frequencyOn(o: Oracle): boolean {
  return o.challenge !== JUMP && o.challenge !== KOLMOGOROV && o.challenge !== CHAITIN;
}

/** Returns the Cycle cost of ring i's next Frequency level. */
export function freqCost(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.freqCost * ORACLE.freqCostRing ** i * fx.freqGrowth ** o.freq[i];
}

export function canBuyFreq(o: Oracle, i: number): boolean {
  return o.active && !o.closed && frequencyOn(o) && i === 0 && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  return true;
}

/** Buys Ω₁ Frequency until none is affordable. */
export function buyFreqMax(o: Oracle): number {
  if (!o.active || o.closed || !frequencyOn(o)) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const cost = freqCost(o, 0, fx);
    if (!Number.isFinite(cost) || o.cycles < cost) return bought;
    o.cycles -= cost;
    o.freq[0]++;
    bought++;
  }
  return bought;
}
