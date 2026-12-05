import { ORACLE } from "../../config";
import * as Bu from "../../math/buchholz";
import { type Dial, dial, floorIndex, usable } from "../../math/dial";
import type { Oracle } from "../state";
import { type Effects, effects } from "./program";

/** Per-ring events of one step, for the machine view and the solver. */
export interface OracleTick {
  readonly advanced: number[];
  readonly carried: number[];
}

const SILENT = 1;
const FIXED = 2;
const MAX_STEP = 2 ** 52;

/** Returns every ring's dial at its tape length. */
export function dialsOf(o: Oracle, fx: Effects = effects(o)): Dial[] {
  const top = o.labels.length - 1;
  return o.labels.map((l, i) => dial(l, o.labels, i === top ? fx.topTape : i === 0 ? fx.firstTape : ORACLE.dialNodes));
}

export function topIndex(o: Oracle): number {
  return o.labels.length - 1;
}

export function topLabel(o: Oracle): number {
  return o.labels[o.labels.length - 1];
}

/** Returns the entry a ring shows; an inner ring at −1 shows nothing. */
export function entryOf(o: Oracle, ds: readonly Dial[], i: number): Bu.B {
  return o.pos[i] < 0 ? Bu.ZERO : ds[i].entries[o.pos[i]];
}

/** Returns the hydra the machine writes: ψ₀ of every ring's entry, outermost first. */
export function oracleTerm(o: Oracle): Bu.B {
  const ds = dialsOf(o);
  let a: Bu.B = Bu.ZERO;
  for (let i = o.labels.length - 1; i >= 0; i--) a = Bu.add(a, entryOf(o, ds, i));
  return Bu.psi(0, a);
}

/** Returns ring i's usable entries: inner rings under the top entry. */
export function usableOf(o: Oracle, ds: readonly Dial[], i: number): { order: Int32Array; rank: Int32Array; size: number } {
  const top = topIndex(o);
  const u = i === top ? usable(ds[i], Bu.ZERO) : usable(ds[i], entryOf(o, ds, top));
  return { order: u.order, rank: u.rank, size: i === top ? u.order.length : u.order.length + 1 };
}

/** Returns ring i's place on its dial as a fraction of a turn. */
export function dialTurn(o: Oracle, ds: readonly Dial[], i: number): number {
  const u = usableOf(o, ds, i);
  const top = i === topIndex(o);
  const r = o.pos[i] < 0 ? 0 : Math.max(0, u.rank[o.pos[i]] - (top ? 1 : 0));
  return Math.min(1, (r + (atEnd(o) && top ? 0 : o.frac[i])) / Math.max(1, top ? u.size - 1 : u.size));
}

/** True when the top ring stands on its last entry: the machine has halted. */
export function atEnd(o: Oracle): boolean {
  const ds = dialsOf(o);
  const top = topIndex(o);
  const u = usableOf(o, ds, top);
  return u.rank[o.pos[top]] === u.size;
}

/** Returns ring i's own speed in entries per second. */
export function ringSpeed(o: Oracle, i: number, fx: Effects = effects(o)): number {
  const top = topIndex(o);
  const levels = (o.challenge === FIXED ? 0 : o.freq[i]) + fx.freeFreq;
  return (ORACLE.baseSpeed / ORACLE.speedRatio ** i) * fx.freqMult ** levels * (i < top ? fx.innerSpeed : 1);
}

/** Returns Cycles per entry on ring i. */
export function cyclesPerEntry(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.cycleRing ** i * fx.cycles;
}

/** Advances every ring by own speed and carries; the top ring stops at its end. */
export function stepMachine(o: Oracle, sec: number): OracleTick {
  const n = o.labels.length;
  const out: OracleTick = { advanced: new Array<number>(n).fill(0), carried: new Array<number>(n).fill(0) };
  if (!(sec > 0)) return out;
  const fx = effects(o);
  const ds = dialsOf(o, fx);
  const top = n - 1;
  const silent = o.challenge === SILENT;
  let carryIn = 0;
  for (let i = 0; i < n; i++) {
    if (silent && i === top) o.witnesses = Math.min(ORACLE.cap, o.witnesses + carryIn * fx.witnesses * fx.silentPay);
    const x = Math.min(MAX_STEP, o.frac[i] + ringSpeed(o, i, fx) * sec + carryIn * fx.carryMove);
    const k = Math.floor(x);
    o.frac[i] = x - k;
    carryIn = 0;
    if (k <= 0) continue;
    const u = usableOf(o, ds, i);
    if (i < top) {
      const r = o.pos[i] < 0 ? 0 : u.rank[o.pos[i]];
      const next = r + k;
      const wraps = Math.floor(next / u.size);
      const at = next - wraps * u.size;
      o.pos[i] = at === 0 ? -1 : u.order[at - 1];
      o.cycles = Math.min(ORACLE.cap, o.cycles + k * cyclesPerEntry(o, i, fx));
      out.advanced[i] = k;
      out.carried[i] = wraps;
      o.carries += wraps;
      if (!silent) o.witnesses = Math.min(ORACLE.cap, o.witnesses + wraps * fx.witnesses);
      carryIn = wraps;
      continue;
    }
    const r = u.rank[o.pos[i]];
    const at = Math.min(u.size, r + k);
    const moved = at - r;
    o.pos[i] = u.order[at - 1];
    if (at === u.size) o.frac[i] = 0;
    o.cycles = Math.min(ORACLE.cap, o.cycles + moved * cyclesPerEntry(o, i, fx));
    o.writes += moved;
    out.advanced[i] = moved;
  }
  return out;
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
  o.pos = o.labels.map((l, i) => {
    const was = labels.indexOf(l);
    const t = was < 0 ? Bu.ZERO : terms[was];
    return t.length === 0 ? (i === top ? 0 : -1) : floorIndex(after[i], t);
  });
  o.frac = o.labels.map((l) => (labels.indexOf(l) < 0 ? 0 : frac[labels.indexOf(l)]));
  o.freq = o.labels.map((l) => (labels.indexOf(l) < 0 ? 0 : freq[labels.indexOf(l)]));
  const own = usable(after[top], Bu.ZERO);
  while (o.pos[top] > 0 && own.rank[o.pos[top]] < 0) o.pos[top]--;
  o.pos[top] = Math.max(0, o.pos[top]);
  const topEntry = entryOf(o, after, top);
  for (let i = 0; i < top; i++) {
    const u = usable(after[i], topEntry);
    while (o.pos[i] >= 0 && u.rank[o.pos[i]] < 0) o.pos[i]--;
  }
}

/** Returns the label the next hyperjump builds, or null. */
export function nextLabel(o: Oracle): number | null {
  if (!o.limit) {
    const k = o.labels.length - ORACLE.startLabels.length;
    return k < ORACLE.finiteLabels.length ? ORACLE.finiteLabels[k] : null;
  }
  const k = o.labels.filter((l) => l > Bu.OMEGA_LABEL).length;
  return k < ORACLE.postLabels.length ? ORACLE.postLabels[k] : null;
}

/** Returns the Witness cost of the next hyperjump. */
export function jumpCost(o: Oracle, fx: Effects = effects(o)): number {
  if (!o.limit) return ORACLE.jumpCosts[o.labels.length - ORACLE.startLabels.length] ?? Infinity;
  const k = o.labels.filter((l) => l > Bu.OMEGA_LABEL).length;
  return (ORACLE.postCosts[k] ?? Infinity) / fx.jumpDiv;
}

export function canHyperjump(o: Oracle): boolean {
  return o.active && nextLabel(o) !== null && o.witnesses >= jumpCost(o);
}

/** Builds the next ring as the top band; every dial keeps its entry. */
export function hyperjump(o: Oracle): boolean {
  if (!canHyperjump(o)) return false;
  o.witnesses -= jumpCost(o);
  const next = nextLabel(o)!;
  redial(o, () => o.labels.push(next));
  return true;
}

export function canLimit(o: Oracle): boolean {
  return o.active && !o.limit && nextLabel(o) === null && o.witnesses >= ORACLE.limitCost;
}

/** Returns the ring labels a run starts from after the Limit. */
export function baseLabels(o: Oracle, fx: Effects = effects(o)): number[] {
  const labels = [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), Bu.OMEGA_LABEL];
  if (fx.keepJump && o.challenge === 0) labels.push(ORACLE.postLabels[0]);
  return labels;
}

/** Restarts the run from the base rings: entries, Frequency, Cycles, and Witnesses reset. */
export function restartRun(o: Oracle): void {
  o.labels = baseLabels(o);
  o.pos = o.labels.map((_, i) => (i === o.labels.length - 1 ? 0 : -1));
  o.frac = o.labels.map(() => 0);
  o.freq = o.labels.map(() => 0);
  o.cycles = 0;
  o.witnesses = 0;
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
  return o.active && o.challenge !== FIXED && i >= 0 && i < o.labels.length && o.cycles >= freqCost(o, i);
}

export function buyFreq(o: Oracle, i: number): boolean {
  if (!canBuyFreq(o, i)) return false;
  o.cycles -= freqCost(o, i);
  o.freq[i]++;
  return true;
}

/** Buys the cheapest Frequency level until none is affordable; returns the count. */
export function buyFreqMax(o: Oracle): number {
  if (!o.active || o.challenge === FIXED) return 0;
  const fx = effects(o);
  let bought = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    let best = -1;
    let cost = Infinity;
    for (let i = 0; i < o.labels.length; i++) {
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
