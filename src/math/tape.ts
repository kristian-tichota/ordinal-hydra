import { type X, type XP, ZERO, cmp, cmpP, normal, psi } from "./extended";

const PRINCIPALS = new Map<number, XP[]>();
const SUMS = new Map<number, X[]>();
const COUNTABLE = new Map<number, X[]>();
const TAPES = new Map<number, readonly X[]>();
const SLICE = 512;

/** Runs a generator to its end. */
function finish<T>(g: Generator<unknown, T>): T {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}

/** Principal terms ψ_l(a) with exactly z cells, labels counted; labels are countable sums. */
function* principals(z: number): Generator<unknown, XP[]> {
  const hit = PRINCIPALS.get(z);
  if (hit) return hit;
  const out: XP[] = [];
  for (let ls = 0; ls < z; ls++) {
    const labels = yield* countable(ls);
    const args = yield* sums(z - 1 - ls);
    for (const l of labels) for (const a of args) out.push(psi(l, a));
    yield;
  }
  PRINCIPALS.set(z, out);
  return out;
}

/** Non-increasing sums with exactly z cells whose summands satisfy keep. */
function* sumsOf(z: number, keep: (p: XP) => boolean): Generator<unknown, X[]> {
  const pool: { p: XP; size: number }[] = [];
  for (let k = 1; k <= z; k++) for (const p of yield* principals(k)) if (keep(p)) pool.push({ p, size: k });
  pool.sort((x, y) => cmpP(y.p, x.p));
  yield;
  const out: X[] = [];
  const stack: { left: number; from: number }[] = [{ left: z, from: 0 }];
  const acc: XP[] = [];
  let work = 0;
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (top.left === 0) {
      out.push(acc.slice());
      stack.pop();
      acc.pop();
      continue;
    }
    let j = top.from;
    while (j < pool.length && pool[j].size > top.left) j++;
    if (j >= pool.length) {
      stack.pop();
      acc.pop();
      continue;
    }
    top.from = j + 1;
    acc.push(pool[j].p);
    stack.push({ left: top.left - pool[j].size, from: j });
    if (++work % SLICE === 0) yield;
  }
  return out;
}

function* sums(z: number): Generator<unknown, X[]> {
  if (z === 0) return [ZERO];
  let hit = SUMS.get(z);
  if (!hit) SUMS.set(z, (hit = yield* sumsOf(z, () => true)));
  return hit;
}

function* countable(z: number): Generator<unknown, X[]> {
  if (z === 0) return [ZERO];
  let hit = COUNTABLE.get(z);
  if (!hit) COUNTABLE.set(z, (hit = yield* sumsOf(z, (p) => p.l.length === 0)));
  return hit;
}

/** Counts every node of a term, label nodes included. */
export function cells(t: X): number {
  return t.reduce((n, p) => n + 1 + cells(p.l) + cells(p.a), 0);
}

const labelled = (t: X): boolean => t.every((p) => countableTerm(p.l) && labelled(p.a));
const countableTerm = (t: X): boolean => t.every((p) => p.l.length === 0 && labelled(p.a));

/** True when t is an entry of L(s), checked without building the tape. */
export function onTape(s: number, t: X): boolean {
  return t.length > 0 && countableTerm(t) && cells(t) <= s && normal(t);
}

/** Builds L(s), yielding between slices of work. */
function* build(s: number): Generator<unknown, readonly X[]> {
  const hit = TAPES.get(s);
  if (hit) return hit;
  const out: X[] = [];
  for (let z = 1; z <= s; z++) {
    let n = 0;
    for (const t of yield* countable(z)) {
      if (normal(t)) out.push(t);
      if (++n % SLICE === 0) yield;
    }
  }
  const sorted = yield* mergeSort(out);
  TAPES.set(s, sorted);
  return sorted;
}

/** Sorts terms ascending by bottom-up merges, yielding between slices. */
function* mergeSort(a: X[]): Generator<unknown, X[]> {
  let src = a;
  let dst: X[] = new Array<X>(a.length);
  let work = 0;
  for (let width = 1; width < src.length; width *= 2) {
    for (let lo = 0; lo < src.length; lo += 2 * width) {
      const mid = Math.min(lo + width, src.length);
      const hi = Math.min(lo + 2 * width, src.length);
      let i = lo;
      let j = mid;
      for (let k = lo; k < hi; k++) {
        dst[k] = i < mid && (j >= hi || cmp(src[i], src[j]) <= 0) ? src[i++] : src[j++];
        if (++work % SLICE === 0) yield;
      }
    }
    [src, dst] = [dst, src];
  }
  return src;
}

/** Returns the label tape L(s): normal countable terms of at most s cells, ascending. */
export function tape(s: number): readonly X[] {
  return TAPES.get(s) ?? finish(build(s));
}

export function tapeReady(s: number): boolean {
  return TAPES.has(s);
}

let warming: { s: number; job: Generator<unknown, readonly X[]> } | null = null;

/** Builds the tapes up to max in slices within a time budget; returns true once all are ready. */
export function warmTapes(max: number, ms: number): boolean {
  const end = performance.now() + ms;
  for (;;) {
    if (!warming) {
      let s = 1;
      while (s <= max && TAPES.has(s)) s++;
      if (s > max) return true;
      warming = { s, job: build(s) };
    }
    while (!warming.job.next().done) if (performance.now() >= end) return false;
    warming = null;
    if (performance.now() >= end) return false;
  }
}

/** Returns the index of the largest entry of L(s) at most t, or −1. */
export function tapeFloor(s: number, t: X): number {
  const list = tape(s);
  let lo = 0;
  let hi = list.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(list[mid], t) <= 0) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}

/** Returns the largest entry of L(s): ω, ψ(Ω), then ψ(Ω_c(s−2)). */
export function ceiling(s: number): X {
  return s <= 2 ? [psi(ZERO, [psi(ZERO, ZERO)])] : [psi(ZERO, [psi(s === 3 ? [psi(ZERO, ZERO)] : ceiling(s - 2), ZERO)])];
}

/** Replaces every label equal to from, through labels and arguments, by to. */
export function relabel(t: X, from: X, to: X): X {
  return t.map((p) => psi(cmp(p.l, from) === 0 ? to : relabel(p.l, from, to), relabel(p.a, from, to)));
}

/** Returns the smallest entry of L(s) above t, or null. */
export function nextEntry(s: number, t: X): X | null {
  return tape(s)[tapeFloor(s, t) + 1] ?? null;
}

/** Returns the largest entry of L(s) below t, or null. */
export function prevEntry(s: number, t: X): X | null {
  const list = tape(s);
  let i = tapeFloor(s, t);
  if (i >= 0 && cmp(list[i], t) === 0) i--;
  return i >= 0 ? list[i] : null;
}
