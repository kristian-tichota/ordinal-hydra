import { ORACLE } from "../../config";
import { type Dial, dial, floorIndex, usable } from "../../math/dial";
import { type X, ZERO, add, cmp, psi } from "../../math/extended";
import { relabel, tape, tapeFloor } from "../../math/tape";
import type { Oracle } from "../state";
import { type Effects, effects } from "./program";
import { CHAITIN, CHANGED, DIAGONAL, EMPTY, PREDICTED, RUNNING, countOmega, forbidden, fuelLeft, goalStands, predict, predicted, refuel, rewritesHere, writable } from "./rules";
import { restartRun } from "./run";

/** Events of one step; rest is the time left when the run stopped early. */
export interface OracleTick {
  carried: number;
  built: number;
  halted: boolean;
  rest: number;
}

const TICK: OracleTick = { carried: 0, built: 0, halted: false, rest: 0 };
const MAX_EVENTS = 4_000_000;
const MAX_MOVE = 2 ** 52;
const DIALS = new Map<number, Dial[]>();

/** Returns ring i's tape length among n rings. */
function tapeAt(fx: Effects, i: number, n: number): number {
  return i === n - 1 ? fx.tapes[3] : i < 2 ? fx.tapes[i] : fx.tapes[2];
}

/** Returns every ring's dial at its tape length, cached by ring count and tape lengths. */
export function dialsOf(o: Oracle, fx: Effects = effects(o)): Dial[] {
  const n = o.labels.length;
  const key = ((((n * 16 + fx.tapes[0]) * 16 + fx.tapes[1]) * 16 + fx.tapes[2]) * 16 + fx.tapes[3]) * 2 + (o.limit ? 1 : 0);
  let ds = DIALS.get(key);
  if (!ds) DIALS.set(key, (ds = o.labels.map((l, i) => dial(l, o.labels, tapeAt(fx, i, n)))));
  return ds;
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

/** Returns the hydra: ψ₀ of every ring's entry, outermost first, α for the placeholder. */
export function oracleTerm(o: Oracle): X {
  const ds = dialsOf(o);
  let a: X = ZERO;
  for (let i = o.labels.length - 1; i >= 0; i--) a = add(a, entryOf(o, ds, i));
  return o.limit ? relabel([psi(ZERO, a)], ORACLE.topPlaceholder, o.alpha) : [psi(ZERO, a)];
}

/** Returns ring i's usable entries; an inner ring's size counts its empty place. */
export function usableOf(o: Oracle, ds: readonly Dial[], i: number): { order: Int32Array; rank: Int32Array; size: number } {
  const top = topIndex(o);
  const u = i === top ? usable(ds[i], ZERO) : usable(ds[i], entryOf(o, ds, top));
  return { order: u.order, rank: u.rank, size: i === top ? u.order.length : u.order.length + 1 };
}

/** Returns ring i's rank: 0 on the empty place, else its usable place from 1. */
function rankOf(o: Oracle, ds: readonly Dial[], i: number, top: X): number {
  if (o.pos[i] < 0) return 0;
  return usable(ds[i], i === o.labels.length - 1 ? ZERO : top).rank[o.pos[i]];
}

/** Returns every inner ring's last non-empty rank in the run: the oracle a Turing Jump run reads. */
export function ringRanks(o: Oracle): number[] {
  if (o.limit) return o.trail.slice(0, o.labels.length - 1);
  const ds = dialsOf(o);
  const top = entryOf(o, ds, o.labels.length - 1);
  return o.labels.slice(0, -1).map((_, i) => rankOf(o, ds, i, top));
}

/** Returns ring i's usable size without allocating. */
export function ringSize(o: Oracle, ds: readonly Dial[], i: number): number {
  const top = o.labels.length - 1;
  return i === top ? usable(ds[i], ZERO).order.length : usable(ds[i], entryOf(o, ds, top)).order.length + 1;
}

/** Returns ring i's place on its dial as a fraction of a turn. */
export function dialTurn(o: Oracle, ds: readonly Dial[], i: number): number {
  const top = i === o.labels.length - 1;
  const size = ringSize(o, ds, i);
  const r = Math.max(0, rankOf(o, ds, i, entryOf(o, ds, o.labels.length - 1)) - (top ? 1 : 0));
  return Math.min(1, (r + (i === 0 ? o.frac[0] : 0)) / Math.max(1, top ? size - 1 : size));
}

/** True when the top ring stands on its last entry. */
export function atEnd(o: Oracle): boolean {
  const ds = dialsOf(o);
  const u = usable(ds[topIndex(o)], ZERO);
  return u.rank[o.pos[topIndex(o)]] === u.order.length;
}

/** Returns Ω₁'s speed in entries per second; no other ring turns by itself. */
export function ringSpeed(o: Oracle, i: number, fx: Effects = effects(o)): number {
  if (o.closed || i !== 0 || o.halted !== RUNNING) return 0;
  return ORACLE.baseSpeed * fx.speed * fx.freqMult ** Math.min(o.freq[0], fx.freqCap);
}

/** Returns Cycles per entry on ring i: every ring before the Limit, then Ω₁ alone. */
export function cyclesPerEntry(o: Oracle, i: number, fx: Effects = effects(o)): number {
  return (o.limit ? (i === 0 ? 1 : 0) : ORACLE.cycleRing ** i) * fx.cycles;
}

/** Returns what the top dial writes next: a new ring or α's next entry. */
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
  const freq = o.freq.slice();
  const frac = o.frac[0];
  change();
  const after = dialsOf(o);
  const top = o.labels.length - 1;
  const was = o.labels.map((l) => labels.findIndex((m) => cmp(m, l) === 0));
  o.pos = o.labels.map((_, i) => {
    const t = was[i] < 0 ? ZERO : terms[was[i]];
    return t.length === 0 ? (i === top ? 0 : -1) : floorIndex(after[i], t);
  });
  o.frac = o.labels.map((_, i) => (i === 0 ? frac : 0));
  o.freq = was.map((w) => (w < 0 ? 0 : freq[w]));
  const own = usable(after[top], ZERO);
  while (o.pos[top] > 0 && own.rank[o.pos[top]] < 0) o.pos[top]--;
  o.pos[top] = Math.max(0, o.pos[top]);
  settle(o, after);
}

/** Moves every inner ring down to an entry usable under the top entry. */
function settle(o: Oracle, ds: readonly Dial[]): void {
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  for (let i = 0; i < top; i++) {
    const u = usable(ds[i], topEntry);
    while (o.pos[i] >= 0 && u.rank[o.pos[i]] < 0) o.pos[i]--;
  }
}

/** Completes the top dial: a new ring, or α's next entry with every dial restarted. */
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
    return true;
  }
  redial(o, () => o.labels.push(next));
  o.pos[was] = -1;
  o.frac[was] = 0;
  return true;
}

/** True while α stands on its tape's ceiling and the top on its last entry. */
export function atCeiling(o: Oracle): boolean {
  return o.limit && !o.closed && nextLabel(o) === null && atEnd(o);
}

/** True while the top ring waits on its last entry, unable to write. */
export function stalled(o: Oracle): boolean {
  if (!o.limit) return nextLabel(o) === null && atEnd(o);
  return o.closed || (atEnd(o) && !writable(o));
}

/** Returns the moves one carry gives ring i. */
function moveOf(fx: Effects, i: number): number {
  return i === 1 ? fx.carryMove * fx.firstMove : fx.carryMove;
}

/** Returns Ω₁'s entries until the next carry reaches the top ring. */
function toTop(o: Oracle, ds: readonly Dial[], fx: Effects): number {
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  let need = 1;
  for (let i = top - 1; i >= 0; i--) {
    const size = usable(ds[i], topEntry).order.length + 1;
    const moves = need * size - rankOf(o, ds, i, topEntry);
    need = i === 0 ? moves : Math.ceil(moves / moveOf(fx, i));
  }
  return Math.max(1, need);
}

/** True when count steps of step entries from rank r rest on rank k, or on any entry for k = 0. */
function restsOn(r: number, step: number, count: number, size: number, k: number): boolean {
  if (k >= size || count <= 0) return false;
  const s = step % size;
  for (let j = 1, at = r; j <= Math.min(count, size); j++) {
    at = (at + s) % size;
    if (at === k || (k === 0 && at > 0)) return true;
  }
  return false;
}

/** Returns the last non-empty rank a ring rested on after count steps of step entries ending at rank at. */
function lastEntry(step: number, count: number, size: number, at: number, was: number): number {
  if (at > 0 || count <= 0) return at > 0 ? at : was;
  const s = step % size;
  for (let j = count - 1, k = at; j >= Math.max(0, count - size); j--) {
    k = (k - s + size) % size;
    if (k > 0) return k;
  }
  return was;
}

/** Ω₁ makes n entries and inner rings carry; returns the carries into the top. */
function advance(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): number {
  if (n <= 0) return 0;
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  let count = n;
  o.runCount += n;
  for (let i = 0; i < top; i++) {
    const u = usable(ds[i], topEntry);
    const size = u.order.length + 1;
    const r = rankOf(o, ds, i, topEntry);
    const step = i === 0 ? 1 : moveOf(fx, i);
    const total = Math.min(MAX_MOVE, r + count * step);
    const wraps = Math.floor(total / size);
    const at = total - wraps * size;
    o.pos[i] = at === 0 ? -1 : u.order[at - 1];
    if (o.limit) o.trail[i] = lastEntry(step, count, size, at, o.trail[i]);
    if (!o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + count * step * cyclesPerEntry(o, i, fx));
    const f = forbidden(o, i);
    if (f >= 0 && restsOn(r, step, count, size, f)) {
      o.halted = DIAGONAL;
      TICK.halted = true;
      return 0;
    }
    o.carries += wraps;
    TICK.carried += wraps;
    count = wraps;
  }
  return count;
}

/** True when n Ω₁ entries rest some diagonal ring on its own entry number. */
function hits(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): boolean {
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  let count = n;
  for (let i = 0; i < top && count > 0; i++) {
    const size = usable(ds[i], topEntry).order.length + 1;
    const r = rankOf(o, ds, i, topEntry);
    const step = i === 0 ? 1 : moveOf(fx, i);
    const f = forbidden(o, i);
    if (f >= 0 && restsOn(r, step, count, size, f)) return true;
    count = Math.floor(Math.min(MAX_MOVE, r + count * step) / size);
  }
  return false;
}

/** Returns the fewest Ω₁ entries up to n that rest a diagonal ring, or 0. */
function firstHit(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): number {
  if (n <= 0 || (forbidden(o, 0) < 0 && forbidden(o, 1) < 0 && forbidden(o, 2) < 0)) return 0;
  if (!hits(o, ds, fx, n)) return 0;
  let lo = 1;
  let hi = n;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (hits(o, ds, fx, mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Halts the run for a reason. */
function haltFor(o: Oracle, reason: number): false {
  o.halted = reason;
  TICK.halted = true;
  return false;
}

/** Writes the next subscript or ring; false when the run cannot write, halts, or restarts. */
function write(o: Oracle): boolean {
  if (o.limit && !writable(o)) return false;
  if (rewritesHere(o)) return haltFor(o, CHANGED);
  if (predicted(o)) return haltFor(o, PREDICTED);
  predict(o);
  if (!growRing(o)) return false;
  TICK.built = o.labels.length;
  if (o.challenge !== CHAITIN) return true;
  countOmega(o);
  restartRun(o);
  return false;
}

/** Moves the top ring by c carries; a pass beyond its last entry writes. */
function topMoves(o: Oracle, fx: Effects, c: number): void {
  const step = fx.carryMove;
  let carries = 1;
  let left = Math.min(MAX_MOVE, c * step);
  while (carries > 0) {
    const ds = dialsOf(o, fx);
    const top = o.labels.length - 1;
    const u = usable(ds[top], ZERO);
    const size = u.order.length;
    const r = u.rank[o.pos[top]];
    const moved = Math.min(left, size - r);
    o.pos[top] = u.order[r + moved - 1];
    o.writes += moved;
    if (!o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + moved * cyclesPerEntry(o, top, fx));
    settle(o, ds);
    if (left <= size - r) {
      carries--;
      left = step;
      continue;
    }
    left -= moved + 1;
    if (!write(o) || !o.limit || goalStands(o)) return;
    if (left === 0) {
      carries--;
      left = step;
    }
  }
}

/** Advances the machine sec seconds in event order; stops at a halt, stall, goal, or, if asked, a write. */
export function stepMachine(o: Oracle, sec: number, toWrite = false): OracleTick {
  TICK.carried = 0;
  TICK.built = 0;
  TICK.halted = false;
  let left = sec > 0 ? sec : 0;
  for (let k = 0; k < MAX_EVENTS && left > 0; k++) {
    if (o.closed || o.halted !== RUNNING || stalled(o) || goalStands(o) || (toWrite && TICK.built > 0)) break;
    const fx = effects(o);
    const ds = dialsOf(o, fx);
    const v = ringSpeed(o, 0, fx);
    if (!(v > 0)) break;
    const need = toTop(o, ds, fx);
    const fuel = fuelLeft(o);
    const stop = Math.min(need, fuel);
    const reach = o.frac[0] + v * left;
    const hit = firstHit(o, ds, fx, Math.min(stop, Math.floor(reach)));
    if (hit > 0) {
      const dt = Math.max(0, (hit - o.frac[0]) / v);
      if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * dt * fx.cycles);
      left = Math.max(0, left - dt);
      o.frac[0] = 0;
      advance(o, ds, fx, hit);
      break;
    }
    if (reach < stop) {
      const whole = Math.floor(reach);
      if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * left * fx.cycles);
      advance(o, ds, fx, whole);
      o.frac[0] = reach - whole;
      left = 0;
      break;
    }
    const dt = Math.max(0, (stop - o.frac[0]) / v);
    if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * dt * fx.cycles);
    left = Math.max(0, left - dt);
    o.frac[0] = 0;
    const c = advance(o, ds, fx, stop);
    if (o.halted !== RUNNING) break;
    if (c > 0) {
      const runWrites = o.runWrites;
      topMoves(o, fx, c);
      refuel(o, c, o.runWrites - runWrites);
    }
    if (stop < need && fuelLeft(o) <= 0) {
      o.halted = EMPTY;
      TICK.halted = true;
      break;
    }
  }
  TICK.rest = left;
  return TICK;
}
