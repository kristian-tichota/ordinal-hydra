import * as Bu from "./buchholz";

/** A ring's dial: its label and sorted entries. */
export interface Dial {
  readonly label: number;
  readonly entries: readonly Bu.B[];
}

/** Usable entries under one top entry: their indices, and each index's rank or −1. */
export interface Usable {
  readonly order: Int32Array;
  readonly rank: Int32Array;
}

const nodes = (b: Bu.B): number => b.reduce((s, t) => s + t.n * (1 + nodes(t.a)), 0);
const principalCmp = (p: Bu.BTerm, q: Bu.BTerm): number => Bu.cmp([p], [q]);

interface Gen {
  readonly labels: readonly number[];
  readonly principals: Map<number, Bu.BTerm[]>;
  readonly sums: Map<number, Bu.B[]>;
}

const GENS = new Map<string, Gen>();

function gen(labels: readonly number[]): Gen {
  const key = labels.join(",");
  let g = GENS.get(key);
  if (!g) GENS.set(key, (g = { labels: [0, ...labels], principals: new Map(), sums: new Map() }));
  return g;
}

/** Principal terms ψ_v(a) with exactly z nodes, a over the generator's labels. */
function principals(g: Gen, z: number): Bu.BTerm[] {
  const hit = g.principals.get(z);
  if (hit) return hit;
  const out: Bu.BTerm[] = [];
  for (const a of sums(g, z - 1)) for (const v of g.labels) out.push({ v, a, n: 1 });
  g.principals.set(z, out);
  return out;
}

/** Non-increasing sums with exactly z nodes whose summands satisfy keep. */
function sumsOf(g: Gen, z: number, keep: (p: Bu.BTerm) => boolean): Bu.B[] {
  const pool: { p: Bu.BTerm; size: number }[] = [];
  for (let k = 1; k <= z; k++) for (const p of principals(g, k)) if (keep(p)) pool.push({ p, size: k });
  pool.sort((x, y) => principalCmp(y.p, x.p));
  const out: Bu.B[] = [];
  const rec = (left: number, from: number, acc: Bu.B): void => {
    if (left === 0) {
      out.push(acc);
      return;
    }
    for (let j = from; j < pool.length; j++) if (pool[j].size <= left) rec(left - pool[j].size, j, Bu.add(acc, [pool[j].p]));
  };
  rec(z, 0, Bu.ZERO);
  return out;
}

function sums(g: Gen, z: number): Bu.B[] {
  if (z === 0) return [Bu.ZERO];
  const hit = g.sums.get(z);
  if (hit) return hit;
  const out = sumsOf(g, z, () => true);
  g.sums.set(z, out);
  return out;
}

const DIALS = new Map<string, Dial>();

/** Returns ascending normal sums of label-band collapses with at most size nodes. */
export function dial(label: number, labels: readonly number[], size: number): Dial {
  const key = `${label}|${labels.join(",")}|${size}`;
  const hit = DIALS.get(key);
  if (hit) return hit;
  const g = gen(labels);
  const entries: Bu.B[] = [];
  for (let z = 1; z <= size; z++) for (const t of sumsOf(g, z, (p) => p.v === label)) if (Bu.normal(t)) entries.push(t);
  entries.sort(Bu.cmp);
  const d: Dial = { label, entries };
  DIALS.set(key, d);
  return d;
}

const USABLE = new WeakMap<Dial, Map<Bu.B, Usable>>();

/** Lists the entries keeping ψ₀(top + entry) in normal form; ranks start at 1. */
export function usable(inner: Dial, top: Bu.B): Usable {
  let byTop = USABLE.get(inner);
  if (!byTop) USABLE.set(inner, (byTop = new Map()));
  const hit = byTop.get(top);
  if (hit) return hit;
  const rank = new Int32Array(inner.entries.length).fill(-1);
  const order: number[] = [];
  for (let i = 0; i < inner.entries.length; i++) {
    if (!Bu.normal(Bu.psi(0, Bu.add(top, inner.entries[i])))) continue;
    rank[i] = order.length + 1;
    order.push(i);
  }
  const u: Usable = { order: Int32Array.from(order), rank };
  byTop.set(top, u);
  return u;
}

/** Returns the index of the largest entry at most t, or −1. */
export function floorIndex(d: Dial, t: Bu.B): number {
  let lo = 0;
  let hi = d.entries.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (Bu.cmp(d.entries[mid], t) <= 0) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return best;
}

/** Counts the nodes of a term. */
export function termNodes(b: Bu.B): number {
  return nodes(b);
}
