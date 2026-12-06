import { ORACLE } from "../../config";
import { type Dial, dial, floorIndex, usable } from "../../math/dial";
import { type X, ZERO, add, cmp, psi } from "../../math/extended";
import { relabel, tape, tapeFloor } from "../../math/tape";
import type { Oracle } from "../state";
import { type Effects, effects } from "./program";
import { BANNED, BEAVER, CHAITIN, RUNNING, TIMED, UNPAID, addClock, banned, collect, goalStands, stepsLeft, unpaid, writable } from "./rules";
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

/** Returns each inner ring's place: where a run that ends now leaves it, for Turing Jump. */
export function ringRanks(o: Oracle): number[] {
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

/** True when count steps of step places from r rest on place k. */
function restsOn(r: number, step: number, count: number, size: number, k: number): boolean {
  if (k >= size || count <= 0) return false;
  const s = step % size;
  for (let j = 1, at = r; j <= Math.min(count, size); j++) {
    at = (at + s) % size;
    if (at === k) return true;
  }
  return false;
}

/** Ω₁ makes n entries and inner rings carry; returns the carries into the top. */
function advance(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): number {
  if (n <= 0) return 0;
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  let count = n;
  let hit = false;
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
    if (!o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + count * step * cyclesPerEntry(o, i, fx));
    const f = banned(o, i);
    if (f >= 0 && restsOn(r, step, count, size, f)) hit = true;
    o.carries += wraps;
    TICK.carried += wraps;
    count = wraps;
  }
  if (!hit) return count;
  o.halted = BANNED;
  TICK.halted = true;
  return 0;
}

/** True when n Ω₁ entries rest some ring on its banned place. */
function hits(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): boolean {
  const top = o.labels.length - 1;
  const topEntry = entryOf(o, ds, top);
  let count = n;
  for (let i = 0; i < top && count > 0; i++) {
    const size = usable(ds[i], topEntry).order.length + 1;
    const r = rankOf(o, ds, i, topEntry);
    const step = i === 0 ? 1 : moveOf(fx, i);
    const f = banned(o, i);
    if (f >= 0 && restsOn(r, step, count, size, f)) return true;
    count = Math.floor(Math.min(MAX_MOVE, r + count * step) / size);
  }
  return false;
}

/** Returns the fewest Ω₁ entries up to n that rest a ring on its banned place, or 0. */
function firstHit(o: Oracle, ds: readonly Dial[], fx: Effects, n: number): number {
  if (n <= 0 || (banned(o, 0) < 0 && banned(o, 1) < 0 && banned(o, 2) < 0)) return 0;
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
  if (unpaid(o)) return haltFor(o, UNPAID);
  o.moves = 0;
  if (!growRing(o)) return false;
  TICK.built = o.labels.length;
  addClock(o);
  if (o.challenge !== CHAITIN) return true;
  collect(o);
  restartRun(o);
  return false;
}

/** Moves the top ring by c carries; a pass beyond its last entry writes and refreshes the effects. */
function topMoves(o: Oracle, fx0: Effects, c: number): void {
  let fx = fx0;
  let carries = 1;
  let left = Math.min(MAX_MOVE, c * fx.carryMove);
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
      left = fx.carryMove;
      continue;
    }
    left -= moved + 1;
    if (!write(o) || !o.limit || goalStands(o)) return;
    fx = effects(o);
    if (left === 0) {
      carries--;
      left = fx.carryMove;
    }
  }
}

/** Returns the seconds the run may still go: Busy Beaver's clock, else the slice. */
function span(o: Oracle, left: number): number {
  return o.challenge === BEAVER ? Math.min(left, o.clock) : left;
}

/** Runs Busy Beaver's clock down by dt seconds. */
function tick(o: Oracle, dt: number): void {
  if (o.challenge === BEAVER) o.clock = Math.max(0, o.clock - dt);
}

/** Ends a run whose Ω₁ steps ran out: Chaitin's Ω restarts it, others halt. */
function outOfSteps(o: Oracle): void {
  if (o.challenge === CHAITIN) restartRun(o);
  else haltFor(o, TIMED);
}

/** Advances the machine sec seconds in event order; stops at halt, stall, goal, or write. */
export function stepMachine(o: Oracle, sec: number, toWrite = false): OracleTick {
  TICK.carried = 0;
  TICK.built = 0;
  TICK.halted = false;
  let left = sec > 0 ? sec : 0;
  for (let k = 0; k < MAX_EVENTS && left > 0; k++) {
    if (o.closed || o.halted !== RUNNING || stalled(o) || goalStands(o) || (toWrite && TICK.built > 0)) break;
    if (o.challenge === BEAVER && o.clock <= 0) {
      haltFor(o, TIMED);
      break;
    }
    const fx = effects(o);
    const ds = dialsOf(o, fx);
    const v = ringSpeed(o, 0, fx);
    if (!(v > 0)) break;
    const need = toTop(o, ds, fx);
    const steps = stepsLeft(o);
    if (steps <= 0) {
      outOfSteps(o);
      continue;
    }
    const stop = Math.min(need, steps);
    const run = span(o, left);
    const reach = o.frac[0] + v * run;
    const hit = firstHit(o, ds, fx, Math.min(stop, Math.floor(reach)));
    if (hit > 0) {
      const dt = Math.max(0, (hit - o.frac[0]) / v);
      if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * dt * fx.cycles);
      left = Math.max(0, left - dt);
      tick(o, dt);
      o.frac[0] = 0;
      advance(o, ds, fx, hit);
      break;
    }
    if (reach < stop) {
      const whole = Math.floor(reach);
      if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * run * fx.cycles);
      advance(o, ds, fx, whole);
      o.frac[0] = reach - whole;
      left -= run;
      tick(o, run);
      continue;
    }
    const dt = Math.max(0, (stop - o.frac[0]) / v);
    if (o.limit) o.cycles = Math.min(ORACLE.cap, o.cycles + v * dt * fx.cycles);
    left = Math.max(0, left - dt);
    tick(o, dt);
    o.frac[0] = 0;
    const c = advance(o, ds, fx, stop);
    if (o.halted !== RUNNING) break;
    if (c > 0) topMoves(o, fx, c);
  }
  TICK.rest = left;
  return TICK;
}
