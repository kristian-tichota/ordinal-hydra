import Decimal from "break_eternity.js";
import * as Bu from "./buchholz";
import { powBig } from "./magnitude";

const CUTS = 300;
const NODES = 3000;
const MAX_DEPTH = 1500;
const CACHE_SIZE = 64;
const STOP = Symbol("stop");
const ONE = new Decimal(1);

interface Step {
  sum: Bu.B;
  i: number;
}

function replaceOne(sum: Bu.B, i: number, rep: Bu.B): Bu.B {
  const rest = sum.slice();
  const t = sum[i]!;
  if (t.n > 1) rest[i] = { v: t.v, a: t.a, n: t.n - 1 };
  else rest.splice(i, 1);
  return Bu.natAdd(rest, rep);
}

function at(path: readonly Step[], d: number): Bu.BTerm {
  return path[d]!.sum[path[d]!.i]!;
}

/** Replaces the node at depth d by rep, rebuilding ancestors down to depth stop. */
function rebuild(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = replaceOne(path[d]!.sum, path[d]!.i, rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = at(path, e);
    sum = replaceOne(path[e]!.sum, path[e]!.i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

/** Returns the root children after cutting the last head of root child t. */
export function cutLast(t: Bu.BTerm, n: number): Bu.B {
  const path: Step[] = [{ sum: [{ v: t.v, a: t.a, n: 1 }], i: 0 }];
  for (let a = t.a; a.length > 0; a = a[a.length - 1]!.a) path.push({ sum: a, i: a.length - 1 });
  const last = path.length - 1;
  const head = at(path, last);
  if (last === 0) return Bu.ZERO;
  if (head.v === 0) {
    const p = at(path, last - 1);
    const trimmed = replaceOne(p.a, path[last]!.i, Bu.ZERO);
    return rebuild(path, last - 1, n > 0 ? [{ v: p.v, a: trimmed, n }] : Bu.ZERO, 0);
  }
  const u = head.v - 1;
  let j = last - 1;
  while (j > 0 && at(path, j).v > u) j--;
  let graft: Bu.B = [{ v: u, a: Bu.ZERO, n: 1 }];
  for (let k = 0; k < n; k++) graft = [{ v: u, a: rebuild(path, last, graft, j + 1), n: 1 }];
  return rebuild(path, j, [{ v: at(path, j).v, a: rebuild(path, last, graft, j + 1), n: 1 }], 0);
}

interface Ctx {
  n: number;
  cuts: number;
  depth: number;
  ids: WeakMap<Bu.B, number>;
  names: Map<string, number>;
  power: Map<number, Decimal>;
  fixed: Map<number, Decimal>;
}

/** Returns a number shared by all structurally equal terms of one evaluation. */
function id(b: Bu.B, ctx: Ctx): number {
  let k = ctx.ids.get(b);
  if (k === undefined) {
    let sig = "";
    for (const t of b) sig += `${t.v}.${id(t.a, ctx)}.${t.n},`;
    k = ctx.names.get(sig);
    if (k === undefined) {
      if (ctx.names.size >= NODES) throw STOP;
      ctx.names.set(sig, (k = ctx.names.size));
    }
    ctx.ids.set(b, k);
  }
  return k;
}

function finite(x: Decimal): Decimal {
  if (!x.isFinite() || x.isNan()) throw STOP;
  return x;
}

function sumG(b: Bu.B, ctx: Ctx): Decimal {
  let out = new Decimal(0);
  for (const t of b) out = finite(out.add(principalG(t, ctx).mul(t.n)));
  return out;
}

/** Returns G of D_0(a): n^G(low), times G(D_0(high)) when summands above level 0 lead a. */
function principalG(t: Bu.BTerm, ctx: Ctx): Decimal {
  if (t.v > 0) throw STOP;
  if (t.a.length === 0) return ONE;
  const k = id(t.a, ctx);
  const known = ctx.power.get(k);
  if (known) return known;
  if (++ctx.depth > MAX_DEPTH) throw STOP;
  let split = 0;
  while (split < t.a.length && t.a[split]!.v > 0) split++;
  let out = finite(powBig(ctx.n, sumG(split === 0 ? t.a : t.a.slice(split), ctx)));
  if (split > 0) out = finite(out.mul(fixedG(split === t.a.length ? t.a : t.a.slice(0, split), ctx)));
  ctx.depth--;
  ctx.power.set(k, out);
  return out;
}

/** Returns G of D_0(high), every summand of high above level 0, through one cut. */
function fixedG(high: Bu.B, ctx: Ctx): Decimal {
  const k = id(high, ctx);
  const known = ctx.fixed.get(k);
  if (known) return known;
  if (--ctx.cuts < 0) throw STOP;
  const out = sumG(cutLast({ v: 0, a: high, n: 1 }, ctx.n), ctx);
  ctx.fixed.set(k, out);
  return out;
}

function text(b: Bu.B): string {
  let s = "";
  for (const t of b) s += `${t.v}(${text(t.a)})${t.n},`;
  return s;
}

const cache = new Map<string, Decimal | null>();

/** Returns G_α(n) along the hydra's last-head cuts, or null past reach. */
export function slowTerm(b: Bu.B, n: number): Decimal | null {
  if (!Number.isInteger(n) || n < 1) return null;
  const k = `${n}|${text(b)}`;
  const known = cache.get(k);
  if (known !== undefined) return known;
  let out: Decimal | null;
  try {
    out = sumG(b, { n, cuts: CUTS, depth: 0, ids: new WeakMap(), names: new Map(), power: new Map(), fixed: new Map() });
  } catch (e) {
    // Workaround: terms nested past the engine's call stack overflow it.
    if (e !== STOP && !(e instanceof RangeError)) throw e;
    out = null;
  }
  if (cache.size >= CACHE_SIZE) cache.clear();
  cache.set(k, out);
  return out;
}
