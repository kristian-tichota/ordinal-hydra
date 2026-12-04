import { ORACLE } from "../config";
import * as Bu from "../math/buchholz";
import { VERSE_TOP } from "../math/psi";
import { exitChallenge } from "./actions";
import { exitOmega } from "./omega";
import { type Oracle, type State, freshOracle } from "./state";

export type FocusZone = "none" | "inner" | "mid" | "outer";
export type TransitionMode = "expand" | "snapshots" | "cyclic";

export interface CyclicFrame {
  readonly term: Bu.B;
  readonly fold: boolean;
  readonly wave: number;
}

export interface OracleTick {
  collapses: number;
  alignments: number;
  alignedRing: number;
}

const W_ONE = Bu.omegaPow(Bu.ONE);
const W_TWO = Bu.omegaPow(Bu.nat(2));
const W_1 = Bu.big(1);
const LADDERS = new Map<number, readonly Bu.B[]>();

function bSum(...xs: Bu.B[]): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const x of xs) out = Bu.add(out, x);
  return out;
}

/** Returns a strictly increasing, monotonically denser Buchholz ladder inside [ψ(Ω_n), ψ(Ω_{n+1})). */
export function denseLadder(n: number): readonly Bu.B[] {
  const clamped = Math.max(ORACLE.startRings, Math.min(ORACLE.maxRings, Math.floor(n)));
  const cached = LADDERS.get(clamped);
  if (cached) return cached;
  const wn = Bu.big(clamped);
  const wp = Bu.big(clamped - 1);
  const wpp = Bu.big(Math.max(1, clamped - 2));
  const powWn = (e: Bu.B): Bu.B => Bu.omegaPow(Bu.mul(wn, e));
  const c1 = Bu.psi(clamped - 1, Bu.mul(wn, wp));
  const c2 = Bu.psi(clamped - 1, bSum(Bu.mul(wn, wn), Bu.mul(wn, wp), c1));
  const c3 = Bu.psi(clamped - 1, bSum(powWn(wn), Bu.mul(wn, wn), c2));
  const p = (a: Bu.B): Bu.B => Bu.psi(0, a);

  const a0 = wn;
  const a1 = bSum(wn, wp, W_ONE);
  const a2 = bSum(Bu.mul(wn, Bu.nat(2)), Bu.mul(wp, W_ONE), wpp, W_TWO);
  const a3 = bSum(Bu.mul(wn, W_ONE), Bu.mul(wn, Bu.nat(2)), Bu.mul(wp, wp), wpp, W_TWO, W_ONE);
  const a4 = bSum(Bu.mul(wn, wp), Bu.mul(wn, W_ONE), Bu.mul(wp, wp), Bu.mul(wpp, W_ONE), W_TWO);
  const a5 = bSum(Bu.mul(wn, wn), Bu.mul(wn, wp), Bu.mul(wn, W_TWO), Bu.mul(wp, wp), Bu.mul(wp, wpp), W_TWO, W_ONE);
  const a6 = bSum(powWn(c1), Bu.mul(wn, wn), Bu.mul(wn, wp), Bu.mul(wp, wp), Bu.mul(wp, W_ONE), wpp, W_TWO);
  const a7 = bSum(powWn(c2), powWn(c1), Bu.mul(wn, wn), Bu.mul(wn, wp), Bu.mul(wp, wp), Bu.mul(wpp, W_TWO), W_TWO);
  const a8 = bSum(powWn(powWn(c3)), powWn(c2), powWn(wn), Bu.mul(wn, wn), Bu.mul(wn, wp), Bu.mul(wp, wp), Bu.mul(wpp, W_1), W_TWO, W_ONE);

  const ladder: readonly Bu.B[] = [
    p(a0),
    bSum(p(a1), p(a0)),
    bSum(p(a2), p(a1), p(a0)),
    bSum(p(a3), p(a2), p(a1), Bu.omegaPow(W_TWO)),
    bSum(p(a4), p(a3), p(a2), p(a1), Bu.omegaPow(W_TWO)),
    bSum(p(a5), p(a4), p(a3), p(a2), p(a1)),
    bSum(p(a6), p(a5), p(a4), p(a3), p(a2), p(a1)),
    bSum(p(a7), p(a6), p(a5), p(a4), p(a3), p(a2)),
    bSum(p(a8), p(a7), p(a6), p(a5), p(a4), p(a3)),
  ];
  LADDERS.set(clamped, ladder);
  return ladder;
}

/** Returns dense ladder indices shown during a transition, adapting to ring completion period. */
export function adaptiveSteps(periodSec: number, mode: TransitionMode): readonly number[] {
  if (mode === "expand") {
    if (periodSec >= 6) return [2, 4, 5, 7, 8];
    if (periodSec >= 2) return [4, 6, 8];
    if (periodSec >= 0.7) return [6, 8];
    return [8];
  }
  if (periodSec >= 6) return [1, 2, 3, 4, 5, 7, 8];
  if (periodSec >= 2) return [2, 4, 6, 8];
  if (periodSec >= 0.7) return [5, 8];
  return [8];
}

/** Returns total animation seconds for a transition mode at the given ring completion period. */
export function transitionDuration(periodSec: number, mode: TransitionMode): number {
  const cap = Math.max(0.18, periodSec * 0.72);
  if (mode === "expand") {
    const base = periodSec >= 6 ? 1.45 : periodSec >= 2 ? 0.85 : periodSec >= 0.7 ? 0.48 : 0.28;
    return Math.min(base, cap);
  }
  if (mode === "cyclic") {
    const base = periodSec >= 6 ? 1.75 : periodSec >= 2 ? 1.0 : periodSec >= 0.7 ? 0.52 : 0.28;
    return Math.min(base, cap);
  }
  const base = periodSec >= 6 ? 1.15 : periodSec >= 2 ? 0.60 : periodSec >= 0.7 ? 0.32 : 0.20;
  return Math.min(base, cap);
}

/** Returns a strictly increasing cyclic grow-fold-grow sequence inside [ψ(Ω_n), ψ(Ω_{n+1})). */
export function cyclicSequence(n: number, periodSec: number): readonly CyclicFrame[] {
  const clamped = Math.max(ORACLE.startRings, Math.min(ORACLE.maxRings, Math.floor(n)));
  const L = denseLadder(clamped);
  const wn = Bu.big(clamped);
  const wp = Bu.big(clamped - 1);
  const c1 = Bu.psi(clamped - 1, Bu.mul(wn, wp));
  const c2 = Bu.psi(clamped - 1, bSum(Bu.mul(wn, wn), Bu.mul(wn, wp), c1));
  const fold1 = Bu.psi(0, Bu.mul(wn, wn));
  const fold2 = Bu.psi(0, Bu.omegaPow(Bu.mul(wn, c2)));

  if (periodSec >= 6) {
    return [
      { term: L[2], fold: false, wave: 1 },
      { term: L[4], fold: false, wave: 1 },
      { term: fold1, fold: true, wave: 1 },
      { term: L[5], fold: false, wave: 2 },
      { term: L[6], fold: false, wave: 2 },
      { term: fold2, fold: true, wave: 2 },
      { term: L[7], fold: false, wave: 3 },
      { term: L[8], fold: false, wave: 3 },
    ];
  }
  if (periodSec >= 2) {
    return [
      { term: L[4], fold: false, wave: 1 },
      { term: fold2, fold: true, wave: 1 },
      { term: L[7], fold: false, wave: 2 },
      { term: L[8], fold: false, wave: 2 },
    ];
  }
  if (periodSec >= 0.7) {
    return [
      { term: L[6], fold: false, wave: 1 },
      { term: L[8], fold: false, wave: 1 },
    ];
  }
  return [{ term: L[8], fold: false, wave: 1 }];
}

function ensurePhases(o: Oracle): void {
  while (o.phases.length < o.rings) o.phases.push(0);
  if (o.phases.length > o.rings) o.phases.length = o.rings;
}

/** Returns the carry base of 1-indexed ring k (4 down to 2 as Compression rises). */
export function carryBase(o: Oracle, k: number): number {
  if (k <= 1) return ORACLE.baseCarry;
  const outer = Math.max(1, o.rings - 1);
  const idx = k - 2;
  const full = Math.floor(o.compress / outer);
  const rem = o.compress % outer;
  return Math.max(ORACLE.minCarry, ORACLE.baseCarry - full - (idx < rem ? 1 : 0));
}

export function maxCompress(o: Oracle): number {
  return Math.max(0, o.rings - 1) * (ORACLE.baseCarry - ORACLE.minCarry);
}

/** Returns the hydra cardinal label base, starting at 10 and lowering toward 3 with Compression. */
export function oracleBase(o: Oracle): number {
  return Math.max(ORACLE.minBase, ORACLE.startBase - o.compress);
}

export function compressUnlocked(o: Oracle): boolean {
  return o.rings >= ORACLE.compressUnlockRing || o.folded;
}

export function focusUnlocked(o: Oracle): boolean {
  return o.rings >= ORACLE.focusUnlockRing || o.folded;
}

export function alignUnlocked(o: Oracle): boolean {
  return o.rings >= ORACLE.alignUnlockRing || o.folded;
}

export function focusZone(o: Oracle): FocusZone {
  if (!focusUnlocked(o) || o.focus < 1 || o.focus > o.rings) return "none";
  if (o.focus === 1) return "inner";
  return o.focus === o.rings ? "outer" : "mid";
}

export function foldMult(o: Oracle): number {
  return Math.pow(ORACLE.foldBonus, o.folds);
}

/** Returns revolutions per second for 1-indexed ring k. */
export function ringSpeed(o: Oracle, k: number): number {
  const zone = focusZone(o);
  let v = ORACLE.baseSpeed * Math.pow(ORACLE.freqMult, o.freq) * foldMult(o) * (zone === "inner" ? ORACLE.innerFocusSpeed : 1);
  for (let r = 2; r <= k; r++) {
    v /= carryBase(o, r);
    if (zone === "mid" && o.focus === r) v *= ORACLE.midFocusSpeed;
  }
  return v;
}

/** Returns seconds per outermost collapse revolution. */
export function outerPeriod(o: Oracle): number {
  return 1 / ringSpeed(o, o.rings);
}

export function witnessPerCollapse(o: Oracle): number {
  const zone = focusZone(o);
  return Math.pow(ORACLE.witnessBase, o.rings - ORACLE.startRings) * foldMult(o) * (zone === "outer" ? ORACLE.outerFocusWitness : 1);
}

export function alignMult(o: Oracle): number {
  const zone = focusZone(o);
  return (1 + ORACLE.alignStepBonus * o.align) * (zone === "mid" ? ORACLE.midFocusAlign : 1);
}

/** Returns steady-state Cycles per second across all rings. */
export function cycleRate(o: Oracle): number {
  const zone = focusZone(o);
  const innerMult = zone === "inner" ? ORACLE.innerFocusCycles : 1;
  const aligned = alignUnlocked(o);
  const aMult = alignMult(o);
  let total = 0;
  for (let k = 1; k <= o.rings; k++) {
    const v = ringSpeed(o, k);
    const base = Math.pow(ORACLE.cycleBase, k - 1);
    total += v * base * innerMult;
    if (aligned && k >= 3) total += v * base * aMult;
  }
  return total;
}

/** Returns steady-state Witnesses per second including Meridian Alignment yield. */
export function witnessRate(o: Oracle): number {
  const w = witnessPerCollapse(o);
  let total = ringSpeed(o, o.rings) * w;
  if (alignUnlocked(o)) {
    const aMult = alignMult(o);
    for (let k = 3; k <= o.rings; k++) {
      total += ringSpeed(o, k) * w * 0.08 * aMult * Math.pow(0.5, o.rings - k);
    }
  }
  return total;
}

export function freqCost(o: Oracle): number {
  return Math.round(ORACLE.freqBaseCost * Math.pow(ORACLE.freqCostRatio, o.freq));
}

export function compressCost(o: Oracle): number {
  return Math.round(ORACLE.compressBaseCost * Math.pow(ORACLE.compressCostRatio, o.compress));
}

export function alignCost(o: Oracle): number {
  return Math.round(ORACLE.alignBaseCost * Math.pow(ORACLE.alignCostRatio, o.align));
}

/** Returns the Witness cost to construct ring n + 1, or Infinity at the finite cap. */
export function nextRingCost(o: Oracle): number {
  const idx = o.rings - ORACLE.startRings;
  return idx >= 0 && idx < ORACLE.ringCosts.length ? ORACLE.ringCosts[idx] : Infinity;
}

export function foldCost(o: Oracle): number {
  return Math.round(ORACLE.foldCost * Math.pow(10, o.folds));
}

/** Returns normalized progress in [0, 1] toward the current ring's proof-theoretic bound. */
export function oracleProgress(o: Oracle): number {
  const goal = o.rings < ORACLE.maxRings ? nextRingCost(o) : foldCost(o);
  if (!Number.isFinite(goal) || goal <= 0) return 1;
  return Math.min(1, Math.log1p(o.ringWitnesses) / Math.log1p(goal));
}

export function canEnterOracle(s: State): boolean {
  return !s.oracle.active && s.verse.active && s.verse.ord.div(4).floor().gte(VERSE_TOP);
}

/** Enters the post-endgame Oracle stage at Ω₃, clearing active Challenges. */
export function enterOracle(s: State, force = false): boolean {
  if (!force && !canEnterOracle(s)) return false;
  exitOmega(s);
  exitChallenge(s);
  s.oracle = freshOracle(true);
  return true;
}

export function resetOracle(s: State): void {
  s.oracle = freshOracle(true);
}

export function canBuyOracleFreq(s: State): boolean {
  return s.oracle.active && s.oracle.cycles >= freqCost(s.oracle);
}

export function buyOracleFreq(s: State): boolean {
  if (!canBuyOracleFreq(s)) return false;
  s.oracle.cycles -= freqCost(s.oracle);
  s.oracle.freq++;
  return true;
}

export function canBuyOracleCompress(s: State): boolean {
  const o = s.oracle;
  return o.active && compressUnlocked(o) && o.compress < maxCompress(o) && o.cycles >= compressCost(o);
}

export function buyOracleCompress(s: State): boolean {
  if (!canBuyOracleCompress(s)) return false;
  s.oracle.cycles -= compressCost(s.oracle);
  s.oracle.compress++;
  return true;
}

export function canBuyOracleAlign(s: State): boolean {
  const o = s.oracle;
  return o.active && alignUnlocked(o) && o.cycles >= alignCost(o);
}

export function buyOracleAlign(s: State): boolean {
  if (!canBuyOracleAlign(s)) return false;
  s.oracle.cycles -= alignCost(s.oracle);
  s.oracle.align++;
  return true;
}

export function setOracleFocus(s: State, ring: number): boolean {
  const o = s.oracle;
  if (!o.active || !focusUnlocked(o)) return false;
  const clamped = Math.max(1, Math.min(o.rings, Math.floor(ring)));
  if (o.focus === clamped) return false;
  o.focus = clamped;
  return true;
}

export function canBuyOracleRing(s: State): boolean {
  const o = s.oracle;
  return o.active && o.rings < ORACLE.maxRings && o.witnesses >= nextRingCost(o);
}

export function buyOracleRing(s: State): boolean {
  if (!canBuyOracleRing(s)) return false;
  const o = s.oracle;
  o.witnesses -= nextRingCost(o);
  o.rings++;
  o.ringWitnesses = 0;
  ensurePhases(o);
  if (focusUnlocked(o) && o.focus === 0) o.focus = o.rings;
  return true;
}

export function canFoldOracle(s: State): boolean {
  const o = s.oracle;
  return o.active && o.rings >= ORACLE.maxRings && o.witnesses >= foldCost(o);
}

/** Contracts finite rings into the ω-band and raises the machine to Ω_ω. */
export function foldOracle(s: State): boolean {
  if (!canFoldOracle(s)) return false;
  const o = s.oracle;
  const nextFolds = o.folds + 1;
  s.oracle = {
    ...freshOracle(true),
    folded: true,
    folds: nextFolds,
    totalWitnesses: o.totalWitnesses,
    focus: ORACLE.startRings,
  };
  return true;
}

/** Advances the concentric limit rings by ms milliseconds and returns collapse telemetry. */
export function stepOracle(s: State, ms: number): OracleTick {
  const o = s.oracle;
  const out: OracleTick = { collapses: 0, alignments: 0, alignedRing: 0 };
  if (!o.active || !(ms > 0)) return out;
  ensurePhases(o);
  const zone = focusZone(o);
  const innerMult = zone === "inner" ? ORACLE.innerFocusCycles : 1;
  const aligned = alignUnlocked(o);
  const aMult = alignMult(o);
  const wPer = witnessPerCollapse(o);
  let delta = (ms / 1000) * ringSpeed(o, 1);

  for (let i = 0; i < o.rings; i++) {
    const k = i + 1;
    if (i > 0) {
      delta /= carryBase(o, k);
      if (zone === "mid" && o.focus === k) delta *= ORACLE.midFocusSpeed;
    }
    const next = o.phases[i] + delta;
    const cross = Math.floor(next);
    o.phases[i] = next - cross;
    if (cross < 1) continue;

    const baseCycles = Math.pow(ORACLE.cycleBase, i);
    o.cycles += cross * baseCycles * innerMult;

    if (aligned && k >= 3) {
      o.alignments += cross;
      out.alignments += cross;
      out.alignedRing = k;
      o.cycles += cross * baseCycles * aMult;
      const bonusW = cross * wPer * 0.08 * aMult * Math.pow(0.5, o.rings - k);
      o.witnesses += bonusW;
      o.totalWitnesses += bonusW;
      o.ringWitnesses += bonusW;
    }

    if (k === o.rings) {
      const gain = cross * wPer;
      o.witnesses += gain;
      o.totalWitnesses += gain;
      o.ringWitnesses += gain;
      o.collapses += cross;
      out.collapses += cross;
    }
  }
  return out;
}

/** Returns the normal Buchholz term corresponding to the current ring and progress. */
export function oracleTerm(o: Oracle): Bu.B {
  if (o.folded) {
    const ladder = denseLadder(ORACLE.maxRings);
    const step = Math.min(ladder.length - 1, Math.floor(oracleProgress(o) * ladder.length));
    return ladder[step];
  }
  const ladder = denseLadder(o.rings);
  const step = Math.min(ladder.length - 1, Math.floor(oracleProgress(o) * (ladder.length - 0.001)));
  return ladder[step];
}

/** Formats the Oracle stage's current hydra ordinal as HTML. */
export function oracleOrdHtml(o: Oracle, depth = Infinity): string {
  if (o.folded) {
    const p = oracleProgress(o);
    if (o.folds <= 1 && p < 0.2) return "ψ(Ω<sub>ω</sub>)";
    const extra = o.folds > 1 ? `+Ω<sub>${o.rings}</sub>` : p >= 0.6 ? `·${o.rings}` : "+1";
    return `ψ(Ω<sub>ω</sub>${extra})`;
  }
  return Bu.termHtml(oracleTerm(o), depth);
}
