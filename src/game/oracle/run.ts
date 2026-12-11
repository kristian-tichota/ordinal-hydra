import { ORACLE } from "../../config";
import { type X, ONE, ZERO, omega, psi, big } from "../../math/extended";
import type { Oracle } from "../state";
import { atCeiling, atEnd, nextLabel, ringSpeed } from "./machine";
import { type Effects, effects } from "./program";

const EPSILON: X = [psi(ZERO, big(ONE))];

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && atEnd(o);
}

/** Returns the rings after the Limit: the clock rings and the top placeholder. */
export function baseLabels(): X[] {
  return [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), ORACLE.topPlaceholder];
}

/** Returns the tape whose ceiling the Halt after h Halts needs. */
export function haltTape(h: number): number {
  return ORACLE.haltTape + Math.floor(h / 2);
}

/** Returns a run's start: ψ(Ω) with Q4 below the end tape, else ω. */
export function startLabel(o: Oracle): X {
  return effects(o).keepStart && o.tape < ORACLE.endTape ? EPSILON : omega;
}

/** Clears a run's dials, Frequency, and Cycles. */
function clearRun(o: Oracle): void {
  o.labels = baseLabels();
  o.pos = o.labels.map((_, i) => (i === o.labels.length - 1 ? 0 : -1));
  o.frac = o.labels.map(() => 0);
  o.freq = o.labels.map(() => 0);
  o.cycles = 0;
  o.runCount = 0;
  o.runWrites = 0;
}

/** Restarts the run at the tape start. */
export function restartRun(o: Oracle): void {
  clearRun(o);
  o.alpha = o.limit ? startLabel(o) : ORACLE.topPlaceholder;
  o.fromStart = o.limit && o.alpha === omega;
}

export function canRetape(o: Oracle, s: number): boolean {
  return o.active && o.limit && !o.closed && Number.isInteger(s) && s !== o.tape && s >= ORACLE.tapeStart && s <= ORACLE.endTape;
}

/** Sets the label tape length and restarts the run at the tape start. */
export function retape(o: Oracle, s: number): boolean {
  if (!canRetape(o, s)) return false;
  o.tape = s;
  restartRun(o);
  return true;
}

/** Folds Ω₄ to Ω₆ into Ω_ω, opens the Program, and grants its first States. */
export function limit(o: Oracle): boolean {
  if (!canLimit(o)) return false;
  o.limit = true;
  o.states += ORACLE.limitStates;
  restartRun(o);
  return true;
}

/** True when a run from ω on the end tape stands on its ceiling. */
export function canClose(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.replay === 0 && o.tape === ORACLE.endTape && o.fromStart && atCeiling(o);
}

/** Closes the end tape: the top ring becomes Ω_Ω and the stage ends. */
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
  return o.active && !o.closed && i === 0 && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  return true;
}

/** Buys Ω₁ Frequency until none is affordable; returns the levels bought. */
export function buyFreqMax(o: Oracle): number {
  if (!o.active || o.closed) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const cost = freqCost(o, 0, fx);
    if (!Number.isFinite(cost) || o.cycles < cost) break;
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
  const short = freqCost(o, 0, fx) - o.cycles;
  if (short <= 0) return 0;
  const rate = ringSpeed(o, 0, fx) * fx.cycles;
  return rate > 0 ? short / rate : Infinity;
}
