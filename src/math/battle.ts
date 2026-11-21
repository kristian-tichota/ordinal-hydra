import Decimal from "break_eternity.js";
import { bigText, powBig } from "./magnitude";
import { type Ord, type Term, ZERO, add, cmp, finiteValue, fund, isSucc, isZero, mulNat, nat, natSum, omegaPow, pred, toHtml, toText } from "./ordinal";
import { psiHtml, slowIndex } from "./psi";

export type Regrowth = { kind: "const"; c: number } | { kind: "lin" } | { kind: "exp" };

export type Strength =
  | { kind: "num"; mag: Decimal }
  | { kind: "fgh"; index: Ord; arg: Decimal; approx: boolean }
  | { kind: "psi"; ord: number };

export interface Fighter {
  ord: Ord;
  psi: number;
  n0: number;
  regrowth: Regrowth;
}

const OVERFLOW = Symbol("overflow");
const BUDGET = 6000;
const MAX_DEPTH = 300;
const EXP_LIMIT = 1000;

interface Ctx {
  exp: boolean;
  left: number;
  depth: number;
}

const EXACT_LIMIT = 1e300;
const TOWER_LIMIT = Decimal.fromComponents(1, 3, 300);

function copies(n: Decimal, ctx: Ctx): number {
  const x = n.toNumber();
  if (!(x < EXACT_LIMIT)) throw OVERFLOW;
  if (!ctx.exp) return x;
  if (x > EXP_LIMIT) throw OVERFLOW;
  return Math.pow(2, x);
}

function towerStep(delta: number, ctx: Ctx): boolean {
  return ctx.exp ? delta === 1 : delta === 2;
}

function step(gamma: Ord, n: Decimal, ctx: Ctx): Decimal {
  if (--ctx.left < 0 || ctx.depth > MAX_DEPTH) throw OVERFLOW;
  const g = finiteValue(gamma);
  if (g === 0) return n.add(1);
  if (g === 1) return ctx.exp ? n.add(powBig(2, n)) : n.mul(2);
  if (g === 2 && !ctx.exp) return n.mul(powBig(2, n));
  ctx.depth++;
  const out = isSucc(gamma) ? iterate(pred(gamma), copies(n, ctx), n, ctx) : step(fund(gamma, copies(n, ctx)), n, ctx);
  ctx.depth--;
  return out;
}

function iterate(delta: Ord, count: number, n: Decimal, ctx: Ctx): Decimal {
  const d = finiteValue(delta);
  if (d === 0) return n.add(count);
  if (d === 1 && !ctx.exp) return n.mul(powBig(2, count));
  if (d !== null && towerStep(d, ctx)) {
    let done = 0;
    while (done < count && n.lt(TOWER_LIMIT)) {
      n = step(delta, n, ctx);
      done++;
    }
    return done < count ? n.layeradd10(count - done) : n;
  }
  if (count > ctx.left) throw OVERFLOW;
  for (let i = 0; i < count; i++) n = step(delta, n, ctx);
  return n;
}

/** Evaluates the Hardy-style battle count of an ordinal from counter n with growing regrowth. */
export function hardy(alpha: Ord, n: Decimal, exp = false): Strength {
  const ctx: Ctx = { exp, left: BUDGET, depth: 0 };
  let cur = n;
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    const single = t.coef <= 64;
    let done = 0;
    try {
      if (single) {
        for (; done < t.coef; done++) cur = step(t.exp, cur, ctx);
      } else {
        cur = iterate(t.exp, t.coef, cur, ctx);
      }
    } catch (e) {
      if (e !== OVERFLOW) throw e;
      ctx.depth = 0;
      const rest: Term[] = alpha.slice(0, i);
      rest.push({ exp: t.exp, coef: t.coef - done });
      return { kind: "fgh", index: rest, arg: cur, approx: exp };
    }
  }
  return { kind: "num", mag: cur };
}

/** Evaluates the ordinal with omega replaced by c, the slow-growing hierarchy value. */
export function slow(alpha: Ord, c: number): Decimal {
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add(powBig(c, slow(t.exp, c)).mul(t.coef));
  return sum;
}

function selfTower(c: number): Decimal {
  const reps = Math.min(c, 4096) - 1;
  let x = new Decimal(c);
  for (let i = 0; i < reps; i++) x = powBig(c, x);
  return c > 4096 ? x.layeradd10(c - 4096) : x;
}

function slowStrength(f: Fighter, c: number): Strength {
  if (f.psi > 0) {
    if (c <= 1) return { kind: "num", mag: new Decimal(f.n0 + 1) };
    const index = slowIndex(f.psi);
    const level = finiteValue(index);
    if (level === 3) return { kind: "num", mag: selfTower(c) };
    return { kind: "fgh", index: omegaPow(index), arg: new Decimal(c), approx: true };
  }
  return { kind: "num", mag: slow(f.ord, c).add(f.n0) };
}

function growing(f: Fighter): Strength {
  if (f.psi > 0) return { kind: "psi", ord: f.psi };
  return hardy(f.ord, new Decimal(f.n0), f.regrowth.kind === "exp");
}

function hercules(f: Fighter): Strength {
  return f.regrowth.kind === "const" ? slowStrength(f, f.regrowth.c) : growing(f);
}

function lull(f: Fighter): Strength {
  if (f.regrowth.kind === "const" || f.psi > 0) return hercules(f);
  const start = new Decimal(f.n0);
  let sum = start;
  for (const t of f.ord) {
    const one = hardy([{ exp: t.exp, coef: 1 }], start, f.regrowth.kind === "exp");
    if (one.kind !== "num") return one;
    sum = sum.add(one.mag.sub(f.n0).mul(t.coef));
  }
  return { kind: "num", mag: sum };
}

function torch(f: Fighter): Strength {
  if (f.psi > 0) return hercules(f);
  let cur = new Decimal(f.n0);
  for (let i = f.ord.length - 1; i >= 0; i--) {
    const t = f.ord[i];
    const reps = Math.min(t.coef, 4096);
    for (let j = 0; j < reps; j++) {
      if (f.regrowth.kind === "const") {
        cur = cur.add(slow(t.exp, f.regrowth.c)).add(1);
        continue;
      }
      const r = hardy(t.exp, cur, f.regrowth.kind === "exp");
      if (r.kind === "num") {
        cur = r.mag.add(1);
        continue;
      }
      if (r.kind !== "fgh") return r;
      let index: Ord = ZERO;
      for (let m = 0; m < i; m++) index = add(index, mulNat(add(f.ord[m].exp, nat(1)), f.ord[m].coef));
      index = add(index, mulNat(add(t.exp, nat(1)), t.coef - j - 1));
      return { kind: "fgh", index: add(index, r.index), arg: r.arg, approx: true };
    }
  }
  return { kind: "num", mag: cur };
}

function lullTorch(f: Fighter): Strength {
  if (f.regrowth.kind === "const" || f.psi > 0) return torch(f);
  let sum = new Decimal(f.n0);
  for (const t of f.ord) {
    const one = hardy(t.exp, new Decimal(f.n0), f.regrowth.kind === "exp");
    if (one.kind !== "num") return { ...one, approx: true } as Strength;
    sum = sum.add(one.mag.add(1).sub(f.n0).mul(t.coef));
  }
  return { kind: "num", mag: sum };
}

function volley(f: Fighter): Strength {
  const r = f.regrowth;
  const c = r.kind === "const" ? r.c : r.kind === "lin" ? f.n0 : Math.pow(2, Math.min(f.n0, EXP_LIMIT));
  return slowStrength(f, c);
}

/** Rules an opponent fights by. Lull: the counter starts at 1 and returns to 1 after each root neck. Torch: root stumps never regrow. Drain: regrowth is one rung weaker. Volley: the largest head is cut first. */
export interface Rules {
  lull?: boolean;
  torch?: boolean;
  drain?: boolean;
  volley?: boolean;
}

/** Returns the rung below r among the owned rungs, or a single copy below the lowest. */
export function weaken(r: Regrowth, ladder: readonly Regrowth[]): Regrowth {
  const i = ladder.findIndex((x) => x.kind === r.kind && (x.kind !== "const" || x.c === (r as { c: number }).c));
  return i > 0 ? ladder[i - 1] : { kind: "const", c: 1 };
}

/** Applies Lull's starting counter and Drain's weaker rung to a fighter. */
export function prepare(rules: Rules, f: Fighter, ladder: readonly Regrowth[]): Fighter {
  return { ...f, n0: rules.lull ? 1 : f.n0, regrowth: rules.drain ? weaken(f.regrowth, ladder) : f.regrowth };
}

/** Evaluates a prepared fighter under the cutting rules. */
export function evaluate(rules: Rules, f: Fighter): Strength {
  if (rules.volley) return volley(f);
  if (rules.lull && rules.torch) return lullTorch(f);
  if (rules.torch) return torch(f);
  if (rules.lull) return lull(f);
  return hercules(f);
}

export function battle(rules: Rules, f: Fighter, ladder: readonly Regrowth[]): Strength {
  return evaluate(rules, prepare(rules, f, ladder));
}

const RANK = { num: 0, fgh: 1, psi: 2 } as const;

export function cmpStrength(a: Strength, b: Strength): number {
  if (a.kind !== b.kind) return RANK[a.kind] < RANK[b.kind] ? -1 : 1;
  if (a.kind === "num" && b.kind === "num") return a.mag.cmp(b.mag);
  if (a.kind === "fgh" && b.kind === "fgh") return cmp(a.index, b.index) || a.arg.cmp(b.arg);
  if (a.kind === "psi" && b.kind === "psi") return a.ord === b.ord ? 0 : a.ord < b.ord ? -1 : 1;
  return 0;
}

function single(index: Ord): Ord | null {
  return index.length === 1 && index[0].coef === 1 && !isZero(index[0].exp) ? index[0].exp : null;
}

export function strengthHtml(s: Strength, n0 = 3): string {
  if (s.kind === "num") return bigText(s.mag, true);
  if (s.kind === "psi") return `f<sub>${psiHtml(s.ord)}</sub>(${n0})`;
  const delta = single(s.index);
  const head = delta ? `f<sub>${toHtml(delta, 2)}</sub>` : `H<sub>${toHtml(s.index, 2)}</sub>`;
  return `${s.approx ? "≈" : ""}${head}(${bigText(s.arg, true)})`;
}

export function strengthText(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag);
  if (s.kind === "psi") return `f_psi(${s.ord.toExponential(3)})`;
  const delta = single(s.index);
  return `${delta ? `f_${toText(delta)}` : `H_${toText(s.index)}`}(${bigText(s.arg)})`;
}

interface Frame {
  ord: Ord;
  n: number;
  regrew: number;
}

export interface Battle extends Frame {
  gain: number;
  mark: Ord | null;
}

function regrown(r: Regrowth, n: number): number {
  return r.kind === "const" ? r.c : r.kind === "lin" ? n : Math.pow(2, Math.min(n, 40));
}

/** Applies one blow under the rules to the ordinal for display. */
function visualStep(ord: Ord, n: number, rules: Rules, regrowth: Regrowth): Frame {
  const i = rules.volley ? 0 : ord.length - 1;
  const t = ord[i];
  const rest = ord.slice();
  if (t.coef > 1) rest[i] = { exp: t.exp, coef: t.coef - 1 };
  else rest.splice(i, 1);
  if (isZero(t.exp)) return { ord: rest, n: n + 1, regrew: 0 };
  if (rules.torch && isSucc(t.exp)) return { ord: natSum(rest, [{ exp: pred(t.exp), coef: 1 }]), n: n + 1, regrew: 0 };
  const r = regrown(regrowth, n);
  return { ord: natSum(rest, fund([{ exp: t.exp, coef: 1 }], r)), n, regrew: r };
}

function dropOne(ord: Ord, i: number): Ord {
  const rest = ord.slice();
  if (rest[i].coef > 1) rest[i] = { exp: rest[i].exp, coef: rest[i].coef - 1 };
  else rest.splice(i, 1);
  return rest;
}

/** Applies up to many blows, cutting a run of root heads at once; Lull resets n after each root copy. */
export function strike(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, many: number): Battle {
  const i = rules.volley ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const orpheus = !!rules.lull;
  if (isZero(t.exp)) {
    const k = Math.min(many, t.coef);
    const rest = b.ord.slice();
    if (t.coef > k) rest[i] = { exp: t.exp, coef: t.coef - k };
    else rest.splice(i, 1);
    if (orpheus && !b.mark) return { ord: rest, n: n0, regrew: 0, gain: b.gain + k, mark: null };
    const next: Battle = { ord: rest, n: b.n + k, regrew: 0, gain: b.gain, mark: b.mark };
    return orpheus ? settle(next, n0) : next;
  }
  const mark = orpheus && !b.mark ? dropOne(b.ord, i) : b.mark;
  const v = visualStep(b.ord, orpheus && !b.mark ? n0 : b.n, rules, regrowth);
  const next: Battle = { ord: v.ord, n: v.n, regrew: v.regrew, gain: b.gain, mark };
  return orpheus ? settle(next, n0) : next;
}

function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: n0, regrew: b.regrew, gain: b.gain + b.n - n0, mark: null };
}

export function shown(b: Battle, rules: Rules, n0: number): number {
  return rules.lull ? n0 + b.gain + (b.mark ? b.n - n0 : 0) : b.n;
}
