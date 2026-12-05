import { INSTRUCTIONS, ORACLE } from "../../config";

import { type Dial, dial, floorIndex, usable } from "../../math/dial";
import { type X, ZERO, add, cmp, psi } from "../../math/extended";
import { relabel, tape, tapeFloor } from "../../math/tape";
import type { Oracle } from "../state";
import { type Effects, effects } from "./program";
import { chaitinHalt, restartRun } from "./run";

/** Events of one step, for the machine view and the solver. */
export interface OracleTick {
  carried: number;
  built: number;
  halted: boolean;
}

export const HALTING = 1;
export const RECURSION = 2;
export const BEAVER = 3;
export const JUMP = 4;
export const KOLMOGOROV = 5;
export const CHAITIN = 6;
const MAX_STEP = 2 ** 52;
const INSTRUCTION_DEPTH = INSTRUCTIONS[0].length;

/** Returns every ring's dial at its tape length. */
export function dialsOf(o: Oracle, fx: Effects = effects(o)): Dial[] {
  const top = o.labels.length - 1;
  return o.labels.map((l, i) => dial(l, o.labels, i === top ? fx.topTape : i === 0 ? fx.firstTape : i === 1 ? fx.secondTape : fx.innerTape));
}

export function topIndex(o: Oracle): number {
  return o.labels.length - 1;
}

/** Returns ring i's label: after the Limit the top ring carries the subscript α. */
export function ringLabel(o: Oracle, i: number): X {
  return o.limit && i === o.labels.length - 1 ? o.alpha : o.labels[i];
}

export function topLabel(o: Oracle): X {
  return ringLabel(o, o.labels.length - 1);
}

/** Returns α's index on the label tape L(s). */
export function tapeRank(o: Oracle): number {
  return o.closed ? tape(o.tape).length : Math.max(0, tapeFloor(o.tape, o.alpha));
}

/** Counts the tape ceilings c(3), c(4), … at most the top ring's label. */
export function reach(o: Oracle): number {
  const top = topLabel(o);
  let k = 0;
  while (k < ORACLE.marks.length && cmp(ORACLE.marks[k], top) <= 0) k++;
  return k;
}

/** Returns the entry a ring shows; an inner ring at −1 shows nothing. */
export function entryOf(o: Oracle, ds: readonly Dial[], i: number): X {
  return o.pos[i] < 0 ? ZERO : ds[i].entries[o.pos[i]];
}

/** Returns the hydra the machine writes: ψ₀ of every ring's entry, outermost first, with α for the placeholder. */
export function oracleTerm(o: Oracle): X {
  const ds = dialsOf(o);
  let a: X = ZERO;
  for (let i = o.labels.length - 1; i >= 0; i--) a = add(a, entryOf(o, ds, i));
  return o.limit ? relabel([psi(ZERO, a)], ORACLE.topPlaceholder, o.alpha) : [psi(ZERO, a)];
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

/** Returns ring i's own speed in entries per second: Ω₁ turns by itself; in the Halting Problem the top crawls, in Turing Jump it alone turns, at the prior. */
export function ringSpeed(o: Oracle, i: number, fx: Effects = effects(o)): number {
  if (o.closed) return 0;
  const top = i === topIndex(o);
  if (o.challenge === JUMP) return top ? o.prior * ORACLE.jumpScale : 0;
  if (i === 0) return ORACLE.baseSpeed * fx.speed * fx.freqMult ** o.freq[0];
  return o.challenge === HALTING && top ? ORACLE.baseSpeed / ORACLE.haltRatio : 0;
}

/** Returns Cycles per entry on ring i. */
export function cyclesPerEntry(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return ORACLE.cycleRing ** i * fx.cycles;
}

/** Returns the subscripts the tape head writes per second: ×3 for each completion every Challenge has. */
export function writeRate(o: Oracle): number {
  return ORACLE.writeRate * ORACLE.roundRate ** Math.min(...o.completions);
}

/** Returns the label the top ring's completed dial writes next: a new ring, or α's next tape entry; null at the end. */
export function nextLabel(o: Oracle): X | null {
  if (!o.limit) {
    const k = o.labels.length - ORACLE.startLabels.length;
    return k < ORACLE.finiteLabels.length ? ORACLE.finiteLabels[k] : null;
  }
  if (o.closed) return null;
  return tape(o.tape)[tapeRank(o) + 1] ?? null;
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

/** Completes the top dial: builds the next ring, or after the Limit writes α's next tape entry and restarts every dial. */
export function growRing(o: Oracle): boolean {
  const next = nextLabel(o);
  if (next === null) return false;
  const was = topIndex(o);
  if (o.limit) {
    o.alpha = next;
    o.runWrites++;
    o.pos.fill(-1, 0, was);
    o.frac.fill(0, 0, was);
    o.pos[was] = 0;
    o.frac[was] = 0;
    return true;
  }
  redial(o, () => o.labels.push(next));
  o.pos[was] = -1;
  o.frac[was] = 0;
  return true;
}

/** True after the Limit while α stands on its tape's ceiling and the top ring on its last entry. */
export function atCeiling(o: Oracle): boolean {
  return o.limit && !o.closed && nextLabel(o) === null && (o.challenge === CHAITIN || atEnd(o));
}

/** True after the Limit while the top ring waits on its last entry: α stands on the ceiling, or the tape head has no ink. */
export function stalled(o: Oracle): boolean {
  return o.limit && (o.closed || (o.challenge !== CHAITIN && atEnd(o) && (o.ink < 1 || nextLabel(o) === null)));
}

/** Returns Ω₁'s entry budget left in Busy Beaver, else Infinity. */
function budget(o: Oracle): number {
  if (o.challenge !== BEAVER) return Infinity;
  return Math.max(0, ORACLE.beaverCounts[Math.min(o.completions[BEAVER - 1], ORACLE.beaverCounts.length - 1)] - o.runCount);
}

/** Advances every ring by own speed and carries; a completed top dial builds the next ring. */
export function stepMachine(o: Oracle, sec: number): OracleTick {
  const out: OracleTick = { carried: 0, built: 0, halted: false };
  if (!(sec > 0)) return out;
  if (o.limit) o.ink = Math.min(o.ink + writeRate(o) * sec, 1 + writeRate(o) * sec);
  if (stalled(o)) return out;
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
    if (i === top && carryIn > 0 && o.challenge === CHAITIN) {
      out.halted = chaitinHalt(o);
      if (out.halted) out.built = o.labels.length;
      return out;
    }
    if (i === top && o.challenge === CHAITIN) return out;
    let x = Math.min(MAX_STEP, o.frac[i] + ringSpeed(o, i, fx) * sec + carryIn * fx.carryMove * (i === 1 ? fx.firstMove : 1));
    if (i === 0) x = Math.min(x, budget(o));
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
    for (let left = k; left > 0; ) {
      const r = u.rank[o.pos[i]];
      const at = Math.min(u.size, r + left);
      o.pos[i] = u.order[at - 1];
      o.cycles = Math.min(ORACLE.cap, o.cycles + (at - r) * cyclesPerEntry(o, i, fx));
      o.writes += at - r;
      left -= at - r + 1;
      if (left < 0) break;
      o.frac[i] = 0;
      if (o.limit && o.ink < 1) break;
      if (!growRing(o)) break;
      if (o.limit) o.ink -= 1;
      if (o.challenge === RECURSION && o.program.some((d) => d > 0 && d < INSTRUCTION_DEPTH)) {
        restartRun(o);
        out.halted = true;
        return out;
      }
      out.built = o.labels.length;
      if (!o.limit) break;
    }
  }
  return out;
}
