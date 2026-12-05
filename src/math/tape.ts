import { type X, type XP, ZERO, cmp, cmpP, normal, psi } from "./extended";

const PRINCIPALS = new Map<number, XP[]>();
const SUMS = new Map<number, X[]>();
const COUNTABLE = new Map<number, X[]>();
const TAPES = new Map<number, readonly X[]>();

/** Principal terms ψ_l(a) with exactly z cells, labels counted; labels are countable sums. */
function principals(z: number): XP[] {
  const hit = PRINCIPALS.get(z);
  if (hit) return hit;
  const out: XP[] = [];
  for (let ls = 0; ls < z; ls++) for (const l of countable(ls)) for (const a of sums(z - 1 - ls)) out.push(psi(l, a));
  PRINCIPALS.set(z, out);
  return out;
}

/** Non-increasing sums with exactly z cells whose summands satisfy keep. */
function sumsOf(z: number, keep: (p: XP) => boolean): X[] {
  const pool: { p: XP; size: number }[] = [];
  for (let k = 1; k <= z; k++) for (const p of principals(k)) if (keep(p)) pool.push({ p, size: k });
  pool.sort((x, y) => cmpP(y.p, x.p));
  const out: X[] = [];
  const rec = (left: number, from: number, acc: XP[]): void => {
    if (left === 0) {
      out.push(acc.slice());
      return;
    }
    for (let j = from; j < pool.length; j++) {
      if (pool[j].size > left) continue;
      acc.push(pool[j].p);
      rec(left - pool[j].size, j, acc);
      acc.pop();
    }
  };
  rec(z, 0, []);
  return out;
}

function sums(z: number): X[] {
  if (z === 0) return [ZERO];
  let hit = SUMS.get(z);
  if (!hit) SUMS.set(z, (hit = sumsOf(z, () => true)));
  return hit;
}

function countable(z: number): X[] {
  if (z === 0) return [ZERO];
  let hit = COUNTABLE.get(z);
  if (!hit) COUNTABLE.set(z, (hit = sumsOf(z, (p) => p.l.length === 0)));
  return hit;
}

/** Counts every node of a term, label nodes included. */
export function cells(t: X): number {
  return t.reduce((n, p) => n + 1 + cells(p.l) + cells(p.a), 0);
}

/** Returns the label tape L(s): normal countable terms of at most s cells, ascending. */
export function tape(s: number): readonly X[] {
  const hit = TAPES.get(s);
  if (hit) return hit;
  const out: X[] = [];
  for (let z = 1; z <= s; z++) for (const t of countable(z)) if (normal(t)) out.push(t);
  out.sort(cmp);
  TAPES.set(s, out);
  return out;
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

/** Returns the largest entry of L(s). */
export function ceiling(s: number): X {
  const list = tape(s);
  return list[list.length - 1];
}

/** Replaces every label equal to from, through labels and arguments, by to. */
export function relabel(t: X, from: X, to: X): X {
  return t.map((p) => psi(cmp(p.l, from) === 0 ? to : relabel(p.l, from, to), relabel(p.a, from, to)));
}
