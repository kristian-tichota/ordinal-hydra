import { ORACLE } from "../../config";

import { type Dial, dial, floorIndex, usable } from "../../math/dial";
import { type X, ZERO, add, cmp, omega, psi } from "../../math/extended";
import type { Oracle } from "../state";
import { type Effects, effects } from "./program";

/** Events of one step, for the machine view and the solver. */
export interface OracleTick {
  carried: number;
  built: number;
  halted: boolean;
}

export const HALTING = 1;
export const BEAVER = 3;
const MAX_STEP = 2 ** 52;

/** Returns every ring's dial at its tape length. */
export function dialsOf(o: Oracle, fx: Effects = effects(o)): Dial[] {
  const top = o.labels.length - 1;
  return o.labels.map((l, i) => dial(l, o.labels, i === top ? fx.topTape : i === 0 ? fx.firstTape : i === 1 ? fx.secondTape : fx.innerTape));
}

export function topIndex(o: Oracle): number {
  return o.labels.length - 1;
}

export function topLabel(o: Oracle): X {
  return o.labels[o.labels.length - 1];
}

/** Returns the entry a ring shows; an inner ring at −1 shows nothing. */
export function entryOf(o: Oracle, ds: readonly Dial[], i: number): X {
  return o.pos[i] < 0 ? ZERO : ds[i].entries[o.pos[i]];
}

/** Returns the hydra the machine writes: ψ₀ of every ring's entry, outermost first. */
export function oracleTerm(o: Oracle): X {
  const ds = dialsOf(o);
  let a: X = ZERO;
  for (let i = o.labels.length - 1; i >= 0; i--) a = add(a, entryOf(o, ds, i));
  return [psi(ZERO, a)];
}

/** Returns ring i's usable entries: inner rings under the top entry. */
export function usableOf(o: Oracle, ds: readonly Dial[], i: number): { order: Int32Array; rank: Int32Array; size: number } {
  const top = topIndex(o);
  const u = i === top ? usable(ds[i], ZERO) : usable(ds[i], entryOf(o, ds, top));
  return { order: u.order, rank: u.rank, size: i === top ? u.order.length : u.order.length + 1 };
}

/** Returns ring i's place on its dial as a fraction of a turn. */
export function dialTurn(o: Oracle, ds: readonly Dial[], i: number): number {
  const u = usableOf(o, ds, i);
  const top = i === topIndex(o);
  const r = o.pos[i] < 0 ? 0 : Math.max(0, u.rank[o.pos[i]] - (top ? 1 : 0));
  return Math.min(1, (r + o.frac[i]) / Math.max(1, top ? u.size - 1 : u.size));
}

/** True when the top ring stands on its last entry. */
export function atEnd(o: Oracle): boolean {
  const ds = dialsOf(o);
  const top = topIndex(o);
  const u = usableOf(o, ds, top);
  return u.rank[o.pos[top]] === u.size;
}

/** Returns ring i's own speed in entries per second: only Ω₁ turns by itself. */
export function ringSpeed(o: Oracle, i: number, fx: Effects = effects(o)): number {
  const clock = ORACLE.baseSpeed * fx.freqMult ** o.freq[0];
  if (i === 0) return clock;
  return o.challenge === HALTING && i === topIndex(o) ? ORACLE.baseSpeed / ORACLE.haltRatio : 0;
}

/** Returns Cycles per entry on ring i. */
export function cyclesPerEntry(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.cycleRing ** i * fx.cycles;
}

/** Counts the rings past Ω_ω. */
export function pastOmega(o: Oracle): number {
  return o.labels.filter((l) => cmp(l, omega) > 0).length;
}

/** Returns the label the top ring's completed dial builds next, or null. */
export function nextLabel(o: Oracle): X | null {
  if (!o.limit) {
    const k = o.labels.length - ORACLE.startLabels.length;
    return k < ORACLE.finiteLabels.length ? ORACLE.finiteLabels[k] : null;
  }
  const k = pastOmega(o);
  return k < ORACLE.postLabels.length ? ORACLE.postLabels[k] : null;
}

/** Applies a change, then moves every ring to its entry or the next below. */
export function redial(o: Oracle, change: () => void): void {
  const before = dialsOf(o);
  const labels = o.labels.slice();
  const terms = o.labels.map((_, i) => entryOf(o, before, i));
  const frac = o.frac.slice();
  const freq = o.freq.slice();
  change();
  const after = dialsOf(o);
  const top = o.labels.length - 1;
  const was = o.labels.map((l) => labels.findIndex((m) => cmp(m, l) === 0));
  o.pos = o.labels.map((_, i) => {
    const t = was[i] < 0 ? ZERO : terms[was[i]];
    return t.length === 0 ? (i === top ? 0 : -1) : floorIndex(after[i], t);
  });
  o.frac = was.map((w) => (w < 0 ? 0 : frac[w]));
  o.freq = was.map((w) => (w < 0 ? 0 : freq[w]));
  const own = usable(after[top], ZERO);
  while (o.pos[top] > 0 && own.rank[o.pos[top]] < 0) o.pos[top]--;
  o.pos[top] = Math.max(0, o.pos[top]);
  const topEntry = entryOf(o, after, top);
  for (let i = 0; i < top; i++) {
    const u = usable(after[i], topEntry);
    while (o.pos[i] >= 0 && u.rank[o.pos[i]] < 0) o.pos[i]--;
  }
}

/** Builds the next ring once the top dial is complete; the old top ring starts empty. */
export function growRing(o: Oracle): boolean {
  const next = nextLabel(o);
  if (next === null) return false;
  const was = topIndex(o);
  redial(o, () => o.labels.push(next));
  o.pos[was] = -1;
  o.frac[was] = 0;
  return true;
}

/** Advances every ring by own speed and carries; a completed top dial builds the next ring. */
export function stepMachine(o: Oracle, sec: number): OracleTick {
  const out: OracleTick = { carried: 0, built: 0, halted: false };
  if (!(sec > 0)) return out;
  const fx = effects(o);
  const ds = dialsOf(o, fx);
  const top = o.labels.length - 1;
  let carryIn = 0;
  for (let i = 0; i <= top; i++) {
    if (i === top && carryIn > 0 && o.challenge === HALTING) {
      restartRun(o);
      out.halted = true;
      return out;
    }
    let x = Math.min(MAX_STEP, o.frac[i] + ringSpeed(o, i, fx) * sec + carryIn * fx.carryMove * (i === 1 ? fx.firstMove : 1));
    if (i === 0 && o.challenge === BEAVER) x = Math.min(x, Math.max(0, ORACLE.beaverCounts[Math.min(o.completions[2], ORACLE.beaverCounts.length - 1)] - o.runCount));
    const k = Math.floor(x);
    o.frac[i] = x - k;
    carryIn = 0;
    if (k <= 0) continue;
    const u = usableOf(o, ds, i);
    if (i < top) {
      const r = o.pos[i] < 0 ? 0 : u.rank[o.pos[i]];
      const wraps = Math.floor((r + k) / u.size);
      const at = r + k - wraps * u.size;
      o.pos[i] = at === 0 ? -1 : u.order[at - 1];
      o.cycles = Math.min(ORACLE.cap, o.cycles + k * cyclesPerEntry(o, i, fx));
      if (i === 0) o.runCount += k;
      o.carries += wraps;
      out.carried += wraps;
      carryIn = wraps;
      continue;
    }
    const r = u.rank[o.pos[i]];
    const at = Math.min(u.size, r + k);
    o.pos[i] = u.order[at - 1];
    o.cycles = Math.min(ORACLE.cap, o.cycles + (at - r) * cyclesPerEntry(o, i, fx));
    o.writes += at - r;
    o.runWrites += at - r;
    if (r + k <= u.size) continue;
    o.frac[i] = 0;
    if (growRing(o)) out.built = o.labels.length;
  }
  return out;
}

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && atEnd(o);
}

/** Returns the ring labels a run starts from after the Limit. */
export function baseLabels(o: Oracle): X[] {
  const labels = [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), omega];
  if (effects(o).keepJump) labels.push(ORACLE.postLabels[0]);
  return labels;
}

/** Restarts the run from the base rings: entries, Frequency, and Cycles reset. */
export function restartRun(o: Oracle): void {
  o.labels = baseLabels(o);
  o.pos = o.labels.map((_, i) => (i === o.labels.length - 1 ? 0 : -1));
  o.frac = o.labels.map(() => 0);
  o.freq = o.labels.map(() => 0);
  o.cycles = 0;
  o.runCount = 0;
  o.runWrites = 0;
}

/** Folds Ω₄ to Ω₆ into Ω_ω, opens the Program, and grants a State. */
export function limit(o: Oracle): boolean {
  if (!canLimit(o)) return false;
  o.limit = true;
  o.states += 1;
  restartRun(o);
  return true;
}

/** Returns the Cycle cost of ring i's next Frequency level. */
export function freqCost(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.freqCost * ORACLE.freqCostRing ** i * fx.freqGrowth ** o.freq[i];
}

export function canBuyFreq(o: Oracle, i: number): boolean {
  return o.active && i === 0 && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  return true;
}

/** Buys Frequency, cheapest first among the allowed rings, until none is affordable. */
export function buyFreqMax(o: Oracle, allowed: (i: number) => boolean = (i) => i === 0): number {
  if (!o.active) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    let best = -1;
    let cost = Infinity;
    for (let i = 0; i < o.labels.length; i++) {
      if (i > 0 || !allowed(i)) continue;
      const c = freqCost(o, i, fx);
      if (c < cost) {
        cost = c;
        best = i;
      }
    }
    if (best < 0 || !Number.isFinite(cost) || o.cycles < cost) return bought;
    o.cycles -= cost;
    o.freq[best]++;
    bought++;
  }
  return bought;
}
