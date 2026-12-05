import { type X, type XP, ZERO, add, cmp, cmpP, normal, psi } from "./extended";

/** A ring's dial: its label and sorted entries. */
export interface Dial {
  readonly label: X;
  readonly entries: readonly X[];
}

/** Usable entries under one top entry: their indices, and each index's rank or −1. */
export interface Usable {
  readonly order: Int32Array;
  readonly rank: Int32Array;
}

interface Gen {
  readonly labels: readonly X[];
  readonly principals: Map<number, XP[]>;
  readonly sums: Map<number, X[]>;
}

const GENS = new Map<string, Gen>();
const keyOf = (t: X | readonly X[]): string => JSON.stringify(t);

function gen(labels: readonly X[]): Gen {
  const key = keyOf(labels);
  let g = GENS.get(key);
  if (!g) GENS.set(key, (g = { labels: [ZERO, ...labels], principals: new Map(), sums: new Map() }));
  return g;
}

/** Principal terms ψ_l(a) with exactly z nodes, a over the generator's labels. */
function principals(g: Gen, z: number): XP[] {
  const hit = g.principals.get(z);
  if (hit) return hit;
  const out: XP[] = [];
  for (const a of sums(g, z - 1)) for (const l of g.labels) out.push(psi(l, a));
  g.principals.set(z, out);
  return out;
}

/** Non-increasing sums with exactly z nodes whose summands satisfy keep. */
function sumsOf(g: Gen, z: number, keep: (p: XP) => boolean): X[] {
  const pool: { p: XP; size: number }[] = [];
  for (let k = 1; k <= z; k++) for (const p of principals(g, k)) if (keep(p)) pool.push({ p, size: k });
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

function sums(g: Gen, z: number): X[] {
  if (z === 0) return [ZERO];
  const hit = g.sums.get(z);
  if (hit) return hit;
  const out = sumsOf(g, z, () => true);
  g.sums.set(z, out);
  return out;
}

const DIALS = new Map<string, Dial>();

/** Returns ascending normal sums of label-band collapses with at most size nodes. */
export function dial(label: X, labels: readonly X[], size: number): Dial {
  const key = `${keyOf(label)}|${keyOf(labels)}|${size}`;
  const hit = DIALS.get(key);
  if (hit) return hit;
  const g = gen(labels);
  const entries: X[] = [];
  for (let z = 1; z <= size; z++) for (const t of sumsOf(g, z, (p) => cmp(p.l, label) === 0)) if (normal(t)) entries.push(t);
  entries.sort(cmp);
  const d: Dial = { label, entries };
  DIALS.set(key, d);
  return d;
}

const USABLE = new WeakMap<Dial, Map<X, Usable>>();

/** Lists the entries keeping ψ₀(top + entry) in normal form; ranks start at 1. */
export function usable(inner: Dial, top: X): Usable {
  let byTop = USABLE.get(inner);
  if (!byTop) USABLE.set(inner, (byTop = new Map()));
  const hit = byTop.get(top);
  if (hit) return hit;
  const rank = new Int32Array(inner.entries.length).fill(-1);
  const order: number[] = [];
  for (let i = 0; i < inner.entries.length; i++) {
    if (!normal([psi(ZERO, add(top, inner.entries[i]))])) continue;
    rank[i] = order.length + 1;
    order.push(i);
  }
  const u: Usable = { order: Int32Array.from(order), rank };
  byTop.set(top, u);
  return u;
}

/** Returns the index of the largest entry at most t, or −1. */
export function floorIndex(d: Dial, t: X): number {
  let lo = 0;
  let hi = d.entries.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(d.entries[mid], t) <= 0) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}
