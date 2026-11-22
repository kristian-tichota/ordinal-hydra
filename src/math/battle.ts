import Decimal from "break_eternity.js";
import { bigText, powBig } from "./magnitude";
import * as Bu from "./buchholz";
import { ONE, type Ord, type Term, ZERO, add, cmp, finiteValue, fund, isSucc, isZero, mulNat, nat, natSum, omegaPow, pred, toHtml, toText } from "./ordinal";

export type Regrowth = { kind: "const"; c: number } | { kind: "lin" } | { kind: "exp" };

/** A count: a number, or H or G at an index, ranked by key. */
export type Strength =
  | { kind: "num"; mag: Decimal }
  | { kind: "fgh"; index: Ord; arg: Decimal; approx: boolean }
  | { kind: "term"; term: Bu.B; key: Bu.B; label: string; arg: Decimal; slow: boolean; approx: boolean; add: number };

/** A hydra copy: Cantor normal form below the ψ jump, else a labelled Buchholz term. */
export interface Fighter {
  ord: Ord;
  term: Bu.B | null;
  label: string;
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

function slowStrength(f: Fighter, c: number): Strength {
  return { kind: "num", mag: slow(f.ord, c).add(f.n0) };
}

function growing(f: Fighter): Strength {
  return hardy(f.ord, new Decimal(f.n0), f.regrowth.kind === "exp");
}

function heracles(f: Fighter): Strength {
  return f.regrowth.kind === "const" ? slowStrength(f, f.regrowth.c) : growing(f);
}

function lull(f: Fighter): Strength {
  if (f.regrowth.kind === "const") return heracles(f);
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
  if (f.regrowth.kind === "const") return torch(f);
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

/** Rules an opponent fights by. */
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

/** Applies Lull's starting counter and Drain's weaker rung and lowered labels to a fighter. */
export function prepare(rules: Rules, f: Fighter, ladder: readonly Regrowth[]): Fighter {
  const out = { ...f, n0: rules.lull ? 1 : f.n0, regrowth: rules.drain ? weaken(f.regrowth, ladder) : f.regrowth };
  if (rules.drain && f.term && Bu.topLabel(f.term) > 1) ({ term: out.term, label: out.label } = drained(f.term));
  return out;
}

function flat(b: Bu.B): Ord {
  let out: Ord = ZERO;
  for (const t of b) out = add(out, omegaPow(flat(t.a), t.n));
  return out;
}

/** Returns G's fast-growing level below the BHO: log_Ω of the argument, Ω read as ω. */
function slowLevel(t: Bu.B): Ord {
  const top = t[0]?.a[0];
  if (!top || top.v === 0) return nat(2);
  let e: Ord = ONE;
  for (const s of top.a) if (s.v === 1) e = add(e, omegaPow(flat(s.a), s.n));
  const k = finiteValue(e);
  return k === null ? e : nat(k + 2);
}

function ordTerm(o: Ord): Bu.B {
  return o.map((t) => ({ v: 0, a: ordTerm(t.exp), n: t.coef }));
}

/** Shifts an argument one cardinal level down; countable parts become their slow level. */
function shift(b: Bu.B): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const t of b) {
    const s = t.v > 0 ? [{ v: t.v - 1, a: shift(t.a), n: t.n }] : ordTerm(omegaPow(Bu.topLabel(t.a) > 0 ? slowLevel([t]) : flat(t.a), t.n));
    out = Bu.natAdd(out, s);
  }
  return out;
}

const slowKeys = new WeakMap<Bu.B, Bu.B>();

/** Returns the Hardy index ranking G_t, by the Girard–Wainer level shift past the BHO. */
export function slowKey(t: Bu.B): Bu.B {
  let key = slowKeys.get(t);
  if (!key) slowKeys.set(t, (key = Bu.topLabel(t) > 1 ? Bu.psi(0, shift(t[0].a)) : Bu.psi(0, ordTerm(slowLevel(t)))));
  return key;
}

const lowered = new WeakMap<Bu.B, { term: Bu.B; label: string }>();

/** Returns a term with its Ω₂ necks lowered to Ω, with its label. */
function drained(t: Bu.B): { term: Bu.B; label: string } {
  let out = lowered.get(t);
  if (!out) {
    const term = Bu.lower(t);
    lowered.set(t, (out = { term, label: Bu.termHtml(term) }));
  }
  return out;
}

function regrowAt(r: Regrowth, n: number): Decimal {
  return r.kind === "const" ? new Decimal(r.c) : r.kind === "lin" ? new Decimal(n) : powBig(2, Math.min(n, EXP_LIMIT));
}

function hTerm(f: Fighter, arg: Decimal, approx: boolean, plus = 0): Strength {
  return { kind: "term", term: f.term!, key: f.term!, label: f.label, arg, slow: false, approx, add: plus };
}

function rootNecks(t: Bu.B): number {
  let n = 0;
  for (const s of t) n += s.n;
  return n;
}

/** Evaluates a prepared Buchholz hydra: H_T for growing regrowth, n₀ + G_T for constant or Volley. */
function psiBattle(rules: Rules, f: Fighter): Strength {
  const r = f.regrowth;
  if (r.kind === "const" || rules.volley) {
    return { kind: "term", term: f.term!, key: slowKey(f.term!), label: f.label, arg: regrowAt(r, f.n0), slow: true, approx: false, add: f.n0 };
  }
  const exp = r.kind === "exp";
  if (rules.lull && !rules.torch && !exp) return { kind: "num", mag: new Decimal(f.n0 + rootNecks(f.term!)) };
  if (rules.lull) return hTerm(f, regrowAt(r, 1), true);
  if (rules.torch) return hTerm(f, regrowAt(r, f.n0).sub(1), true, 1);
  return hTerm(f, regrowAt(r, f.n0), exp);
}

/** Evaluates a prepared fighter under the cutting rules. */
export function evaluate(rules: Rules, f: Fighter): Strength {
  if (f.term) return psiBattle(rules, f);
  if (rules.volley) return volley(f);
  if (rules.lull && rules.torch) return lullTorch(f);
  if (rules.torch) return torch(f);
  if (rules.lull) return lull(f);
  return heracles(f);
}

export function battle(rules: Rules, f: Fighter, ladder: readonly Regrowth[]): Strength {
  return evaluate(rules, prepare(rules, f, ladder));
}

/** Orders counts: numbers below symbols, symbols by Hardy index, then argument. */
export function cmpStrength(a: Strength, b: Strength): number {
  if (a.kind === "num" || b.kind === "num") return a.kind !== b.kind ? (a.kind === "num" ? -1 : 1) : (a as { mag: Decimal }).mag.cmp((b as { mag: Decimal }).mag);
  if (a.kind === "fgh" && b.kind === "fgh") return cmp(a.index, b.index) || a.arg.cmp(b.arg);
  const ka = a.kind === "term" ? a.key : ordTerm(a.index);
  const kb = b.kind === "term" ? b.key : ordTerm(b.index);
  return Math.sign(Bu.cmp(ka, kb)) || a.arg.cmp(b.arg) || (a.kind === "term" ? a.add : 0) - (b.kind === "term" ? b.add : 0);
}

function single(index: Ord): Ord | null {
  return index.length === 1 && index[0].coef === 1 && !isZero(index[0].exp) ? index[0].exp : null;
}

function termCount(s: Extract<Strength, { kind: "term" }>, arg: string, label: string): string {
  return `${s.approx ? "≈" : ""}${s.slow ? "G" : "H"}<sub>${label}</sub>(${arg})${s.add ? `+${s.add}` : ""}`;
}

/** Turns sub- and superscripts into plain text. */
export function plainText(html: string): string {
  return html.replace(/<sub>(.*?)<\/sub>/g, "_$1").replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")");
}

export function strengthHtml(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag, true);
  if (s.kind === "term") return termCount(s, bigText(s.arg, true), s.label || Bu.termHtml(s.term));
  const delta = single(s.index);
  const head = delta ? `f<sub>${toHtml(delta, 2)}</sub>` : `H<sub>${toHtml(s.index, 2)}</sub>`;
  return `${s.approx ? "≈" : ""}${head}(${bigText(s.arg, true)})`;
}

export function strengthText(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag);
  if (s.kind === "term") return plainText(termCount(s, bigText(s.arg), s.label || Bu.termHtml(s.term)));
  const delta = single(s.index);
  return `${delta ? `f_${toText(delta)}` : `H_${toText(s.index)}`}(${bigText(s.arg)})`;
}

interface Frame {
  ord: Ord;
  n: Decimal;
  regrew: number;
}

export interface Battle extends Frame {
  gain: Decimal;
  mark: Ord | null;
  base?: Ord;
}

const REGROW_CAP = 2 ** 53;
const TORCH_COPIES = 4096;
const UNKNOWN = new Decimal(Infinity);

/** Returns the copies a Buchholz graft draws at counter n. */
function regrown(r: Regrowth, n: number): number {
  return r.kind === "const" ? r.c : r.kind === "lin" ? Math.min(n, REGROW_CAP) : Math.pow(2, Math.min(n, 40));
}

/** Returns the copies a cut regrows at counter n, or Infinity where they exceed exact doubles. */
function copiesAt(r: Regrowth, n: Decimal): number {
  const x = r.kind === "const" ? r.c : r.kind === "lin" ? n.toNumber() : Math.pow(2, n.toNumber());
  return x <= REGROW_CAP ? x : Infinity;
}

/** Applies one blow under the rules to the ordinal; the regrowth at n MUST be finite. */
function visualStep(ord: Ord, n: Decimal, rules: Rules, regrowth: Regrowth): Frame {
  const i = rules.volley ? 0 : ord.length - 1;
  const t = ord[i];
  const rest = ord.slice();
  if (t.coef > 1) rest[i] = { exp: t.exp, coef: t.coef - 1 };
  else rest.splice(i, 1);
  if (isZero(t.exp)) return { ord: rest, n: n.add(1), regrew: 0 };
  if (rules.torch && isSucc(t.exp)) return { ord: natSum(rest, [{ exp: pred(t.exp), coef: 1 }]), n: n.add(1), regrew: 0 };
  const r = copiesAt(regrowth, n);
  return { ord: natSum(rest, fund([{ exp: t.exp, coef: 1 }], r)), n, regrew: r };
}

function dropOne(ord: Ord, i: number): Ord {
  const rest = ord.slice();
  if (rest[i].coef > 1) rest[i] = { exp: rest[i].exp, coef: rest[i].coef - 1 };
  else rest.splice(i, 1);
  return rest;
}

/** Applies up to many blows, cutting a run of root heads at once; Lull resets n after each root copy; a regrowth too large to draw cuts one whole copy. */
export function strike(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, many: number): Battle {
  const i = rules.volley ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const orpheus = !!rules.lull;
  if (isZero(t.exp)) {
    const k = Math.min(many, t.coef);
    const rest = b.ord.slice();
    if (t.coef > k) rest[i] = { exp: t.exp, coef: t.coef - k };
    else rest.splice(i, 1);
    if (orpheus && !b.mark) return { ord: rest, n: new Decimal(n0), regrew: 0, gain: b.gain.add(k), mark: null };
    const next: Battle = { ord: rest, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark };
    return orpheus ? settle(next, n0) : next;
  }
  const at = orpheus && !b.mark ? new Decimal(n0) : b.n;
  if (!(rules.torch && isSucc(t.exp)) && !Number.isFinite(copiesAt(regrowth, at))) return consume(b, rules, regrowth, n0, 1);
  const mark = orpheus && !b.mark ? dropOne(b.ord, i) : b.mark;
  const v = visualStep(b.ord, at, rules, regrowth);
  const next: Battle = { ord: v.ord, n: v.n, regrew: v.regrew, gain: b.gain, mark };
  return orpheus ? settle(next, n0) : next;
}

function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: new Decimal(n0), regrew: b.regrew, gain: b.gain.add(b.n).sub(n0), mark: null };
}

/** Returns the running total of a battle: the counter, plus what Lull banked; infinite where it has no closed form. */
export function shown(b: Battle, rules: Rules, n0: number): Decimal {
  return rules.lull ? b.gain.add(n0).add(b.mark ? b.n.sub(n0) : 0) : b.n.add(b.gain);
}

export function shownTerm(b: TermBattle, rules: Rules, n0: number): number {
  return rules.lull ? n0 + b.gain + (b.mark ? b.n - n0 : 0) : b.n + b.gain;
}

/** Returns the count after j whole copies of ω^e are cut from count n; infinite where it has no closed form. */
function cutCopies(e: Ord, j: number, n: Decimal, rules: Rules, r: Regrowth): Decimal {
  if (!n.isFinite() || !Number.isFinite(j)) return UNKNOWN;
  if (r.kind === "const") return (rules.torch ? slow(e, r.c).add(1) : powBig(r.c, slow(e, r.c))).mul(j).add(n);
  const exp = r.kind === "exp";
  if (!rules.torch) {
    const s = hardy([{ exp: e, coef: j }], n, exp);
    return s.kind === "num" ? s.mag : UNKNOWN;
  }
  const k = finiteValue(e);
  if (k !== null) return n.add(j * (k + 1));
  if (j > TORCH_COPIES) return UNKNOWN;
  let cur = n;
  for (let i = 0; i < j; i++) {
    const s = hardy(e, cur, exp);
    if (s.kind !== "num") return UNKNOWN;
    cur = s.mag.add(1);
  }
  return cur;
}

/** Cuts j whole copies of the term the next blow works on; Lull counts each root copy from n0, Volley banks its count. */
export function consume(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, j: number): Battle {
  const i = rules.volley ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const k = Math.min(j, t.coef);
  const rest = b.ord.slice();
  if (t.coef > k) rest[i] = { exp: t.exp, coef: t.coef - k };
  else rest.splice(i, 1);
  if (rules.volley) {
    const c = regrown(regrowth, b.n.toNumber());
    return { ord: rest, n: b.n, regrew: 0, gain: b.gain.add(slow([{ exp: t.exp, coef: 1 }], c).mul(k)), mark: b.mark };
  }
  if (rules.lull && !b.mark) {
    const one = cutCopies(t.exp, 1, new Decimal(n0), rules, regrowth);
    return { ord: rest, n: new Decimal(n0), regrew: 0, gain: b.gain.add(one.sub(n0).mul(k)), mark: null };
  }
  const next: Battle = { ord: rest, n: cutCopies(t.exp, k, b.n, rules, regrowth), regrew: 0, gain: b.gain, mark: b.mark };
  return rules.lull ? settle(next, n0) : next;
}

/** Copies of a run that a duel draws one by one. */
export const VISIBLE = 12;
const DETAIL = 6;
const MAX_BURSTS = 5;
const VOLLEY_BURSTS = 5;
const ASTRO_DETAIL = 5;
const ASTRO_SUCC_BURST = 8;
const ASTRO_LIM_BURST = 4;
const CALM_SUCC_BURST = 4;
const LITERAL_HEADS = 4;
const FINAL_BLOWS = 5;
const SWEEP = 3;

/** Collapses a deep exponent one structural level toward finite height 3 during calm wind-down. */
function calmLower(exp: Ord): Ord {
  const k = finiteValue(exp);
  if (k !== null) return nat(k > 4 ? 4 : Math.max(0, k - 1));
  if (exp.length > 1) return [{ exp: exp[0].exp, coef: 1 }];
  const top = exp[0];
  if (top.coef > 1) return [{ exp: top.exp, coef: 1 }];
  if (finiteValue(top.exp) === 1) return nat(3);
  return [{ exp: calmLower(top.exp), coef: 1 }];
}

export const BLOW = 0;
export const HEADS = 1;
export const COPIES = 2;
export const NECKS = 3;

/** How much one snapshot may skip: nothing, what cannot be drawn, or everything inside a root neck. */
export const LITERAL = 0;
export const PACED = 1;
export const BRISK = 2;
export type Tempo = typeof LITERAL | typeof PACED | typeof BRISK;

/** Cuts whole copies until the battle stands at mark, a state below it. */
function settleAt(b: Battle, mark: Ord, rules: Rules, regrowth: Regrowth, n0: number): Battle {
  for (let guard = 0; guard < 64 && b.ord.length > 0 && cmp(b.ord, mark) > 0; guard++) {
    const i = rules.volley ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    const kept = mark.find((m) => cmp(m.exp, t.exp) === 0)?.coef ?? 0;
    b = consume(b, rules, regrowth, n0, t.coef > kept ? t.coef - kept : t.coef);
  }
  return b;
}

/** Steps a battle one snapshot, each a visible grow burst or degrow sweep. */
export class Unfold {
  /** What the last step cut: one head, bare root heads, whole copies, or whole root necks. */
  kind: typeof BLOW | typeof HEADS | typeof COPIES | typeof NECKS = BLOW;
  private readonly open: { mark: Ord; exp: Ord; astro?: boolean }[] = [];
  private done: Ord | null = null;
  private lastExp: Ord | null = null;
  private unwinding = false;
  private bursts = 0;
  private bulkStride = 0;

  reset(): void {
    this.open.length = 0;
    this.done = null;
    this.lastExp = null;
    this.unwinding = false;
    this.bursts = 0;
    this.bulkStride = 0;
  }

  /** Returns -1 so Folder expands every run within the visual head budget. */
  drawn(_b: Battle, _rules: Rules): number {
    return -1;
  }

  /** True between root necks: no cut neck is partly regrown. */
  get clean(): boolean {
    return this.open.length === 0;
  }

  /** Steps one snapshot at a tempo; calm mode unwinds smoothly down to individual finishing blows. */
  step(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, tempo: Tempo = PACED, calm = false): Battle {
    const open = this.open;
    while (open.length > 0 && cmp(b.ord, open[open.length - 1].mark) <= 0) this.done = open.pop()!.exp;
    if (open.length === 0) {
      this.unwinding = false;
      this.bursts = 0;
    }
    const i = rules.volley ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    const brisk = tempo === BRISK;
    this.kind = HEADS;
    if (brisk) return this.sweep(b, rules, regrowth, n0, true);
    const inAstro = b.base !== undefined;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = inAstro ? Infinity : copiesAt(regrowth, rules.lull && !b.mark ? new Decimal(n0) : b.n);
    const finite = !inAstro && shown(b, rules, n0).isFinite() && (torchSucc || Number.isFinite(r));
    if (tempo === LITERAL) {
      if (isZero(t.exp)) {
        if (inAstro) return this.calmAstro(b, rules, regrowth, n0);
        if (b.ord.length === 1 && t.coef <= FINAL_BLOWS) return strike(b, rules, regrowth, n0, 1);
        return strike(b, rules, regrowth, n0, t.coef <= LITERAL_HEADS ? 1 : t.coef);
      }
      if (!finite) {
        if (!rules.volley && (inAstro || open.length === 0) && open.length < ASTRO_DETAIL) return this.burstAstro(b, i, t, rules);
        return inAstro ? this.unwindAstro(b, rules, regrowth, n0) : this.sweep(b, rules, regrowth, n0, false);
      }
      this.kind = BLOW;
      this.lastExp = t.exp;
      open.push({ mark: dropOne(b.ord, i), exp: t.exp });
      return strike(b, rules, regrowth, n0, 1);
    }
    const topFinite = finiteValue(b.ord[0].exp);
    const volleyCalm = Boolean(rules.volley && topFinite !== null && (b.ord.length === 1 ? topFinite <= 3 : topFinite <= 2));
    const lastRoot = !rules.volley && (inAstro ? b.base!.length === 1 && b.base![0].coef === 1 : open.length === 0 ? b.ord.length === 1 && b.ord[0].coef === 1 : open[0].mark.length === 0);
    if (calm || volleyCalm || (lastRoot && (inAstro || !finite || r <= 1 || (b.ord.length === 1 && (isZero(t.exp) || finiteValue(t.exp) === 1))))) {
      return this.calmStep(b, rules, regrowth, n0);
    }
    if (isZero(t.exp)) {
      if (inAstro) return this.unwindAstro(b, rules, regrowth, n0);
      return strike(b, rules, regrowth, n0, t.coef);
    }
    if (!finite) {
      if (inAstro && this.unwinding) return this.unwindAstro(b, rules, regrowth, n0);
      const repeated = (this.done !== null && cmp(this.done, t.exp) === 0) || open.some((o) => cmp(o.exp, t.exp) === 0);
      if (!rules.volley && !repeated && (inAstro || open.length === 0) && open.length < ASTRO_DETAIL) return this.burstAstro(b, i, t, rules);
      if (inAstro) {
        this.unwinding = true;
        return this.unwindAstro(b, rules, regrowth, n0);
      }
      return this.sweep(b, rules, regrowth, n0, false);
    }
    if (this.unwinding && open.length > 0) {
      this.kind = COPIES;
      const next = settleAt(b, open[open.length - 1].mark, rules, regrowth, n0);
      return !rules.volley && !shown(next, rules, n0).isFinite() ? this.sweep(next, rules, regrowth, n0, false) : next;
    }
    const bigSucc = isSucc(t.exp) && t.exp[t.exp.length - 1].coef > LITERAL_HEADS;
    const steppingTail = bigSucc && this.lastExp !== null && isSucc(this.lastExp) && cmp(pred(this.lastExp), t.exp) === 0;
    const tailStop = steppingTail && Boolean(rules.volley || torchSucc);
    const thinning = (this.done !== null && cmp(this.done, t.exp) === 0) || tailStop;
    const repeated = rules.volley && open.some((o) => cmp(o.exp, t.exp) === 0);
    const maxBursts = rules.volley ? VOLLEY_BURSTS : MAX_BURSTS;
    const literalRun = (r <= 1 || (torchSucc && !bigSucc)) && open.length < 16;
    let next: Battle;
    if (!thinning && !repeated && (literalRun || (open.length < DETAIL && this.bursts < maxBursts))) {
      this.kind = BLOW;
      if (!literalRun) this.bursts++;
      this.lastExp = t.exp;
      open.push({ mark: dropOne(b.ord, i), exp: t.exp });
      next = strike(b, rules, regrowth, n0, 1);
    } else if (!rules.volley && b.ord.length === 1 && finiteValue(t.exp) === 1 && t.coef > 1 && (open.length === 0 || (open.length === 1 && open[0].mark.length === 0))) {
      this.kind = COPIES;
      this.done = null;
      next = consume(b, rules, regrowth, n0, t.coef - 1);
    } else {
      const cap = open.length >= DETAIL || this.bursts >= maxBursts || tailStop;
      if (cap) this.unwinding = true;
      if (tailStop) this.lastExp = null;
      this.kind = COPIES;
      next = cap && open.length > 0 ? settleAt(b, open[open.length - 1].mark, rules, regrowth, n0) : consume(b, rules, regrowth, n0, t.coef);
    }
    return open.length > 0 && !rules.volley && !shown(next, rules, n0).isFinite() ? this.sweep(next, rules, regrowth, n0, false) : next;
  }

  /** Calmly thins remaining bulk necks down to the final neck, then steps it down to individual bare heads. */
  private calmStep(b: Battle, rules: Rules, regrowth: Regrowth, n0: number): Battle {
    const i = rules.volley ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    if (b.base) return b.base.length > 1 || b.base[0].coef > 1 ? this.finishAstro(b, rules, regrowth, n0, true) : this.calmAstro(b, rules, regrowth, n0);
    if (this.open.length > 0 && this.open[0].mark.length > 0 && !rules.volley) return this.sweep(b, rules, regrowth, n0, false);
    const topFinite = finiteValue(b.ord[0].exp);
    const keepVolleyTail = Boolean(rules.volley && topFinite !== null && topFinite <= 3);
    if (b.ord.length > 1 && !keepVolleyTail) {
      if (this.bulkStride === 0) this.bulkStride = Math.max(1, Math.ceil((b.ord.length - 1) / 3));
      this.open.length = 0;
      this.done = null;
      this.unwinding = false;
      this.bursts = 0;
      this.kind = NECKS;
      const take = Math.min(this.bulkStride, b.ord.length - 1);
      for (let k = 0; k < take && b.ord.length > 1; k++) {
        const idx = rules.volley ? 0 : b.ord.length - 1;
        b = consume(b, rules, regrowth, n0, b.ord[idx].coef);
      }
      return b;
    }
    if (isZero(t.exp)) {
      this.kind = HEADS;
      if (t.coef <= FINAL_BLOWS) return strike(b, rules, regrowth, n0, 1);
      return strike(b, rules, regrowth, n0, t.coef - FINAL_BLOWS);
    }
    const k = finiteValue(t.exp);
    const deep = k === null || k > 3;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = copiesAt(regrowth, rules.lull && !b.mark ? new Decimal(n0) : b.n);
    const finite = shown(b, rules, n0).isFinite() && (torchSucc || Number.isFinite(r));
    if (!finite || (b.ord.length === 1 && deep)) {
      if (t.coef > 1) {
        this.reset();
        this.kind = COPIES;
        return consume(b, rules, regrowth, n0, t.coef - 1);
      }
      if (!finite && rules.volley && b.ord.length > 1) return consume(b, rules, regrowth, n0, t.coef);
      return this.calmAstro({ ...b, base: b.ord }, rules, regrowth, n0);
    }
    if (t.coef > CALM_SUCC_BURST) {
      this.kind = COPIES;
      return consume(b, rules, regrowth, n0, t.coef - CALM_SUCC_BURST);
    }
    if (t.coef > 2) {
      this.kind = COPIES;
      return consume(b, rules, regrowth, n0, t.coef - 2);
    }
    if (t.coef === 2) {
      this.kind = COPIES;
      return consume(b, rules, regrowth, n0, 1);
    }
    this.kind = BLOW;
    if (!rules.volley) {
      this.open.length = 0;
      this.open.push({ mark: [], exp: t.exp });
    }
    return strike(b, rules, regrowth, n0, 1);
  }

  /** Calmly unwinds a final astronomical neck through descending heights down to individual bare heads. */
  private calmAstro(b: Battle, rules: Rules, regrowth: Regrowth, n0: number): Battle {
    const cleanOrd = b.base!;
    const i = b.ord.length - 1;
    const t = b.ord[i];
    if (b.ord.length > 1) {
      this.kind = COPIES;
      return { ...b, ord: b.ord.slice(0, i), regrew: 0 };
    }
    if (isZero(t.exp)) {
      this.kind = HEADS;
      if (t.coef > FINAL_BLOWS) return { ...b, ord: [{ exp: ZERO, coef: FINAL_BLOWS }], regrew: 0 };
      if (t.coef > 1) return { ...b, ord: [{ exp: ZERO, coef: t.coef - 1 }], regrew: 0 };
      return this.finishAstro(b, rules, regrowth, n0, true);
    }
    const k = finiteValue(t.exp);
    if (k !== null && k <= 3) {
      if (t.coef > CALM_SUCC_BURST) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: CALM_SUCC_BURST }], regrew: 0 };
      }
      if (t.coef > 2) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: 2 }], regrew: 0 };
      }
      if (t.coef === 2) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: 1 }], regrew: 0 };
      }
      this.kind = BLOW;
      const burst = rules.torch ? 1 : k === 1 ? FINAL_BLOWS : CALM_SUCC_BURST;
      return { ...b, ord: [{ exp: nat(k - 1), coef: burst }], regrew: 0, base: cleanOrd };
    }
    if (t.coef > 1) {
      this.kind = COPIES;
      return { ...b, ord: [{ exp: t.exp, coef: 1 }], regrew: 0 };
    }
    this.kind = BLOW;
    const nextExp = calmLower(t.exp);
    const burst = rules.torch ? 1 : finiteValue(nextExp) === 3 ? 2 : 1;
    return { ...b, ord: [{ exp: nextExp, coef: burst }], regrew: 0, base: cleanOrd };
  }

  /** Visually expands an astronomical neck into representative subtrees while keeping tally monotonic. */
  private burstAstro(b: Battle, i: number, t: Term, rules: Rules): Battle {
    const rest = dropOne(b.ord, i);
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const rep: Ord = torchSucc ? [{ exp: pred(t.exp), coef: 1 }] : fund([{ exp: t.exp, coef: 1 }], isSucc(t.exp) ? ASTRO_SUCC_BURST : ASTRO_LIM_BURST);
    this.kind = BLOW;
    this.open.push({ mark: rest, exp: t.exp, astro: true });
    return { ord: natSum(rest, rep), n: b.n, regrew: torchSucc ? 0 : Infinity, gain: b.gain, mark: b.mark, base: b.base ?? b.ord };
  }

  /** Unwinds one opened astronomical layer per beat, settling the root neck cleanly on the final layer. */
  private unwindAstro(b: Battle, rules: Rules, regrowth: Regrowth, n0: number): Battle {
    if (this.open.length > 1) {
      const top = this.open.pop()!;
      this.done = top.exp;
      if (cmp(top.mark, this.open[0].mark) <= 0) return this.finishAstro(b, rules, regrowth, n0, false);
      this.kind = COPIES;
      return { ...b, ord: top.mark, regrew: 0 };
    }
    return this.finishAstro(b, rules, regrowth, n0, false);
  }

  /** Resolves an active astronomical burst by consuming one root copy (or all when brisk or finishing). */
  private finishAstro(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, all: boolean): Battle {
    const cleanOrd = b.base!;
    const clean: Battle = { ord: cleanOrd, n: b.n, regrew: 0, gain: b.gain, mark: b.mark };
    this.reset();
    this.kind = NECKS;
    const t = cleanOrd[rules.volley ? 0 : cleanOrd.length - 1];
    const take = all || t.coef <= 1 ? t.coef : t.coef > 4 ? t.coef - 2 : 1;
    return consume(clean, rules, regrowth, n0, take);
  }

  /** Finishes the opened root neck, or cuts one root run, or a third of them when brisk. */
  private sweep(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, brisk: boolean): Battle {
    if (b.base) return this.finishAstro(b, rules, regrowth, n0, brisk);
    const mark = this.open.length > 0 && !rules.volley ? this.open[0].mark : null;
    this.reset();
    this.kind = NECKS;
    if (mark) return settleAt(b, mark, rules, regrowth, n0);
    for (let runs = brisk ? Math.ceil(b.ord.length / SWEEP) : 1; runs > 0 && b.ord.length > 0; runs--) b = consume(b, rules, regrowth, n0, b.ord[rules.volley ? 0 : b.ord.length - 1].coef);
    return b;
  }
}

const SEEK_STEPS = 256;
const SEEK_EVALS = 400;

/** Returns e lowered by m in its finite tail; Torch takes one per blow there. */
function dropTail(e: Ord, m: number): Ord {
  const out = e.slice();
  const last = out[out.length - 1];
  if (last.coef > m) out[out.length - 1] = { exp: last.exp, coef: last.coef - m };
  else out.pop();
  return out;
}

/** Returns the total after j copies of the next run, or null where it has no closed form and may lie below goal. */
function totalAfter(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, j: number, goal: Decimal): Decimal | null {
  const total = shown(j > 0 ? consume(b, rules, regrowth, n0, j) : b, rules, n0);
  return total.isFinite() || goal.lte(EXACT_LIMIT) ? total : null;
}

/** Returns the battle right after the blow that first raises its total to goal, or null where that state has no exact form; Volley counts only once every term is root heads. */
export function seek(b: Battle, rules: Rules, regrowth: Regrowth, n0: number, goal: Decimal): Battle | null {
  if (rules.volley) {
    let end = b;
    while (end.ord.length > 0) end = consume(end, rules, regrowth, n0, end.ord[0].coef);
    const left = shown(end, rules, n0).sub(goal);
    if (!Number.isFinite(left.toNumber()) || left.lt(0) || goal.lt(shown(b, rules, n0))) return null;
    return { ord: left.gt(0) ? [{ exp: ZERO, coef: left.toNumber() }] : [], n: goal, regrew: 0, gain: new Decimal(0), mark: null };
  }
  let evals = 0;
  for (let steps = 0; steps < SEEK_STEPS && b.ord.length > 0; steps++) {
    const total = shown(b, rules, n0);
    if (!total.isFinite()) return null;
    if (total.gte(goal)) return b;
    const i = rules.volley ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    if (isZero(t.exp)) {
      b = strike(b, rules, regrowth, n0, Math.min(t.coef, Math.ceil(goal.sub(total).toNumber())));
      continue;
    }
    let lo = 0;
    let hi = t.coef;
    const all = totalAfter(b, rules, regrowth, n0, hi, goal);
    if (all === null) return null;
    if (all.lte(goal)) {
      b = consume(b, rules, regrowth, n0, hi);
      continue;
    }
    while (hi - lo > 1) {
      if (++evals > SEEK_EVALS) return null;
      const mid = Math.floor((lo + hi) / 2);
      const at = totalAfter(b, rules, regrowth, n0, mid, goal);
      if (at === null) return null;
      if (at.lte(goal)) lo = mid;
      else hi = mid;
    }
    if (lo > 0) b = consume(b, rules, regrowth, n0, lo);
    const now = shown(b, rules, n0);
    if (now.gte(goal)) return b;
    if (rules.torch && isSucc(t.exp) && (!rules.lull || b.mark)) {
      const tail = t.exp[t.exp.length - 1].coef;
      const m = Math.min(tail, Math.ceil(goal.sub(now).toNumber()));
      const exp = dropTail(t.exp, m);
      b = settle({ ord: natSum(dropOne(b.ord, i), [{ exp, coef: 1 }]), n: b.n.add(m), regrew: 0, gain: b.gain, mark: b.mark }, n0);
      continue;
    }
    if (!(rules.torch && isSucc(t.exp)) && !Number.isFinite(copiesAt(regrowth, rules.lull && !b.mark ? new Decimal(n0) : b.n))) return null;
    b = strike(b, rules, regrowth, n0, 1);
  }
  return b.ord.length === 0 && shown(b, rules, n0).gte(goal) ? b : null;
}

/** Returns a minus b as multisets of terms, or null when b is not within a. */
function minus(a: Ord, b: Ord): Ord | null {
  const out: Term[] = [];
  let j = 0;
  for (const t of a) {
    const same = j < b.length && cmp(b[j].exp, t.exp) === 0;
    const left = t.coef - (same ? b[j].coef : 0);
    if (left < 0) return null;
    if (same) j++;
    if (left > 0) out.push({ exp: t.exp, coef: left });
  }
  return j === b.length ? out : null;
}

/** Returns the count of a battle of prepared fighter f at state b, or null inside a root neck past doubles. */
export function tally(rules: Rules, f: Fighter, b: Battle): Strength | null {
  const c = shown(b, rules, f.n0);
  if (c.isFinite()) return { kind: "num", mag: c };
  if (rules.volley || f.regrowth.kind === "const") {
    const total = evaluate(rules, f);
    const rest = evaluate(rules, { ...f, ord: b.base ?? b.ord });
    return total.kind === "num" && rest.kind === "num" ? { kind: "num", mag: total.mag.sub(rest.mag).add(f.n0) } : null;
  }
  const gone = minus(f.ord, b.base ?? b.ord);
  return gone && evaluate(rules, { ...f, ord: gone });
}

export interface TermBattle {
  term: Bu.B;
  n: number;
  regrew: number;
  gain: number;
  mark: Bu.B | null;
}

/** Nested copies drawn per graft, and the depth that grafts may reach, in the animation. */
const GRAFT_CAP = 16;
const GRAFT_STEP = 4;
const GRAFT_DEPTH = 20;
const TERM_OPEN_CAP = 6;

/** Returns the depth of the head that the next blow cuts. */
export function cutDepth(term: Bu.B, largestFirst: boolean): number {
  let d = 0;
  for (let sum = term; sum.length > 0; d++) sum = sum[largestFirst && d === 0 ? 0 : sum.length - 1].a;
  return d;
}

interface Step {
  sum: Bu.B;
  i: number;
}

function replaceOne(sum: Bu.B, i: number, rep: Bu.B): Bu.B {
  const rest = sum.slice();
  const t = sum[i];
  if (t.n > 1) rest[i] = { v: t.v, a: t.a, n: t.n - 1 };
  else rest.splice(i, 1);
  return Bu.natAdd(rest, rep);
}

/** Replaces one summand copy at depth d by rep, rebuilding sums up to depth stop. */
function rebuild(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = replaceOne(path[d].sum, path[d].i, rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

function settleTerm(b: TermBattle, n0: number): TermBattle {
  if (!b.mark || Bu.cmp(b.term, b.mark) !== 0) return b;
  return { term: b.term, n: n0, regrew: b.regrew, gain: b.gain + b.n - n0, mark: null };
}

/** Applies blows to a Buchholz hydra; a cut Ω_(u+1) head grafts r(n) nested relabelled copies. */
export function strikeTerm(b: TermBattle, rules: Rules, regrowth: Regrowth, n0: number, many: number): TermBattle {
  const path: Step[] = [];
  for (let sum = b.term, first = !!rules.volley; ; first = false) {
    const i = first ? 0 : sum.length - 1;
    path.push({ sum, i });
    if (sum[i].a.length === 0) break;
    sum = sum[i].a;
  }
  const last = path.length - 1;
  const head = path[last].sum[path[last].i];
  const orpheus = !!rules.lull;
  if (last === 0) {
    const k = Math.min(many, head.n);
    const rest = b.term.slice();
    if (head.n > k) rest[path[0].i] = { v: head.v, a: head.a, n: head.n - k };
    else rest.splice(path[0].i, 1);
    if (orpheus && !b.mark) return { term: rest, n: n0, regrew: 0, gain: b.gain + k, mark: null };
    const next: TermBattle = { term: rest, n: b.n + k, regrew: 0, gain: b.gain, mark: b.mark };
    return orpheus ? settleTerm(next, n0) : next;
  }
  const fresh = orpheus && !b.mark;
  const mark = fresh ? replaceOne(b.term, path[0].i, Bu.ZERO) : b.mark;
  let n = fresh ? n0 : b.n;
  const r = regrown(regrowth, n);
  let term: Bu.B;
  let regrew = r;
  if (head.v === 0) {
    const p = path[last - 1].sum[path[last - 1].i];
    const trimmed = replaceOne(p.a, path[last].i, Bu.ZERO);
    const torch = rules.torch && last === 1;
    term = rebuild(path, last - 1, [{ v: p.v, a: trimmed, n: torch ? 1 : r }], 0);
    if (torch) {
      n++;
      regrew = 0;
    }
  } else {
    const u = head.v - 1;
    let j = last - 1;
    while (j > 0 && path[j].sum[path[j].i].v > u) j--;
    const y = path[j].sum[path[j].i];
    let graft: Bu.B = [{ v: u, a: Bu.ZERO, n: 1 }];
    const fit = Math.floor((GRAFT_DEPTH - last) / (last - j));
    for (let k = Math.max(1, Math.min(r, GRAFT_CAP, fit)); k > 0; k--) graft = [{ v: u, a: rebuild(path, last, graft, j + 1), n: 1 }];
    term = rebuild(path, j, [{ v: y.v, a: rebuild(path, last, graft, j + 1), n: 1 }], 0);
  }
  const next: TermBattle = { term, n, regrew, gain: b.gain, mark };
  return orpheus ? settleTerm(next, n0) : next;
}

function dropAll(sum: Bu.B, i: number): Bu.B {
  const rest = sum.slice();
  rest.splice(i, 1);
  return rest;
}

/** Replaces all copies of the summand at depth d with rep, rebuilding sums up to stop. */
function rebuildAll(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = Bu.natAdd(dropAll(path[d].sum, path[d].i), rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

/** Steps a Buchholz duel visually: grafts cardinal heads in crazy mode and unwinds layers calmly in calm mode. */
export class TermUnfold {
  private readonly open: { mark: Bu.B; v: number; a: Bu.B }[] = [];
  private done: { v: number; a: Bu.B } | null = null;
  private unwinding = false;
  private cleaveDepth = -1;
  private cleaves = 0;
  private prunes = 0;
  private exact = true;
  private struck = false;

  reset(): void {
    this.exact = true;
    this.open.length = 0;
    this.done = null;
    this.unwinding = false;
    this.cleaveDepth = -1;
    this.cleaves = 0;
    this.prunes = 0;
  }

  private pushOpen(path: readonly Step[], limit: number): void {
    for (let e = 0; e < limit; e++) {
      const t = path[e].sum[path[e].i];
      if (t.n <= 1) continue;
      const mark = rebuild(path, e, Bu.ZERO, 0);
      const top = this.open[this.open.length - 1];
      if (!top || Bu.cmp(top.mark, mark) !== 0) this.open.push({ mark, v: t.v, a: t.a });
    }
    if (this.open.length >= TERM_OPEN_CAP) this.unwinding = true;
  }

  /** Advances one beat; the count follows exact strikes only until a shortcut leaves the exact game. */
  step(b: TermBattle, rules: Rules, regrowth: Regrowth, n0: number, literal: boolean, calm = false): TermBattle {
    this.struck = false;
    const next = calm ? this.calmStep(b, rules, regrowth, n0) : this.unfold(b, rules, regrowth, n0, literal);
    this.exact &&= this.struck;
    return this.exact ? next : { term: next.term, n: b.n, regrew: next.regrew, gain: b.gain, mark: b.mark };
  }

  private strike(b: TermBattle, rules: Rules, regrowth: Regrowth, n0: number, many: number): TermBattle {
    this.struck = true;
    return strikeTerm(b, rules, regrowth, n0, many);
  }

  private unfold(b: TermBattle, rules: Rules, regrowth: Regrowth, n0: number, literal: boolean): TermBattle {
    while (this.open.length > 0 && Bu.cmp(b.term, this.open[this.open.length - 1].mark) <= 0) {
      const top = this.open.pop()!;
      this.done = { v: top.v, a: top.a };
    }
    if (this.open.length === 0) this.unwinding = false;
    const path: Step[] = [];
    for (let sum = b.term, first = !!rules.volley; ; first = false) {
      const i = first ? 0 : sum.length - 1;
      path.push({ sum, i });
      if (sum[i].a.length === 0) break;
      sum = sum[i].a;
    }
    const last = path.length - 1;
    const head = path[last].sum[path[last].i];
    if (last === 0) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      if (literal && head.n <= LITERAL_HEADS) return this.strike(b, rules, regrowth, n0, 1);
      if (b.term.length === 1) {
        if (head.n <= FINAL_BLOWS) return this.strike(b, rules, regrowth, n0, 1);
        return this.strike(b, rules, regrowth, n0, head.n - FINAL_BLOWS);
      }
      return this.strike(b, rules, regrowth, n0, head.n);
    }
    const orpheus = !!rules.lull;
    const fresh = orpheus && !b.mark;
    const mark = fresh ? replaceOne(b.term, path[0].i, Bu.ZERO) : b.mark;
    const n = fresh ? n0 : b.n;
    if (!literal && this.unwinding && this.open.length > 0) {
      const top = this.open.pop()!;
      this.done = { v: top.v, a: top.a };
      this.cleaveDepth = -1;
      this.cleaves = 0;
      const next: TermBattle = { term: top.mark, n: rules.volley ? n : n + 1, regrew: 0, gain: rules.volley ? b.gain + 1 : b.gain, mark };
      return orpheus ? settleTerm(next, n0) : next;
    }
    if (!literal && this.done) {
      for (let e = last; e >= 0; e--) {
        const t = path[e].sum[path[e].i];
        if (t.n > 1 && t.v === this.done.v && Bu.cmp(t.a, this.done.a) === 0) {
          this.done = null;
          this.cleaveDepth = -1;
          this.cleaves = 0;
          const keepOne = e === 0 && b.term.length === 1;
          const take = keepOne ? t.n - 1 : t.n;
          const rep: Bu.B = keepOne ? [{ v: t.v, a: t.a, n: 1 }] : Bu.ZERO;
          this.pushOpen(path, e);
          const term = rebuildAll(path, e, rep, 0);
          if (orpheus && !b.mark && e === 0) return { term, n: n0, regrew: 0, gain: b.gain + take, mark: null };
          const next: TermBattle = { term, n: rules.volley ? n : n + take, regrew: 0, gain: rules.volley ? b.gain + take : b.gain, mark };
          return orpheus ? settleTerm(next, n0) : next;
        }
      }
    }
    if (head.v > 0) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      const r = regrown(regrowth, n);
      if (last >= GRAFT_DEPTH - 4) {
        const drop = 4 + (this.prunes++ % 4) * 2;
        const cutAt = Math.max(2, last - drop);
        const burst = Math.max(2, Math.min(r, 8));
        const rep: Bu.B = this.prunes % 3 === 0 ? Bu.ZERO : [{ v: 0, a: Bu.ZERO, n: burst }];
        this.pushOpen(path, cutAt);
        const term = rebuildAll(path, cutAt, rep, 0);
        return { term, n: n + 1, regrew: 0, gain: b.gain, mark };
      }
      const u = head.v - 1;
      let j = last - 1;
      while (j > 0 && path[j].sum[path[j].i].v > u) j--;
      const y = path[j].sum[path[j].i];
      let graft: Bu.B = [{ v: u, a: Bu.ZERO, n: 1 }];
      const fit = Math.floor((GRAFT_DEPTH - last) / (last - j));
      for (let k = Math.max(1, Math.min(r, GRAFT_STEP, fit)); k > 0; k--) graft = [{ v: u, a: rebuild(path, last, graft, j + 1), n: 1 }];
      this.pushOpen(path, j + 1);
      const term = rebuild(path, j, [{ v: y.v, a: rebuild(path, last, graft, j + 1), n: 1 }], 0);
      const next: TermBattle = { term, n, regrew: r, gain: b.gain, mark };
      return orpheus ? settleTerm(next, n0) : next;
    }
    if (literal) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      return this.strike(b, rules, regrowth, n0, 1);
    }
    const p = path[last - 1].sum[path[last - 1].i];
    const r = regrown(regrowth, n);
    const torch = rules.torch && last === 1;
    if (this.cleaveDepth !== last) {
      this.cleaveDepth = last;
      this.cleaves = 0;
    }
    const cleave = !literal && !torch && head.n > 1 && last > 1 && this.cleaves < 1;
    const trimmed = cleave ? replaceOne(p.a, path[last].i, Bu.ZERO) : dropAll(p.a, path[last].i);
    const count = torch ? 1 : r;
    if (cleave) {
      this.cleaves++;
      this.pushOpen(path, last);
    } else {
      this.cleaves = 0;
      this.pushOpen(path, last - 1);
    }
    const term = cleave
      ? rebuild(path, last - 1, [{ v: p.v, a: trimmed, n: count }], 0)
      : rebuildAll(path, last - 1, [{ v: p.v, a: trimmed, n: count }], 0);
    const next: TermBattle = { term, n: torch ? n + head.n : n, regrew: torch ? 0 : count, gain: b.gain, mark };
    return orpheus ? settleTerm(next, n0) : next;
  }

  /** Calmly thins root necks to one, shaves the hydra layer by layer, then finishes its last bare heads individually. */
  private calmStep(b: TermBattle, rules: Rules, regrowth: Regrowth, n0: number): TermBattle {
    const d = termDepth(b.term);
    const len = b.term.length;
    if (d > 1 && (len > 1 || b.term[0].n > 1)) {
      const keep = Math.ceil(len / 3);
      const term = len > 1 ? (rules.volley ? b.term.slice(len - keep) : b.term.slice(0, keep)) : [{ ...b.term[0], n: 1 }];
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    if (d > 2) {
      let term = shaveTerm(b.term, d);
      if (d > 14) term = shaveTerm(term, termDepth(term));
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    if (d === 2) {
      let term = shaveTerm(b.term, 2);
      const r = regrown(regrowth, b.n);
      if (term.length === 1 && term[0].n === 1 && r > 1) term = [{ v: 0, a: Bu.ZERO, n: Math.min(r, FINAL_BLOWS) }];
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    const i = rules.volley ? 0 : b.term.length - 1;
    const head = b.term[i];
    if (b.term.length > 1) return this.strike(b, rules, regrowth, n0, head.n);
    if (head.n > FINAL_BLOWS) return this.strike(b, rules, regrowth, n0, head.n - FINAL_BLOWS);
    return this.strike(b, rules, regrowth, n0, 1);
  }
}

/** Returns true when a battle is down to its final neck or bare heads and may decelerate. */
export function windingDown(b: Battle, rules: Rules, regrowth: Regrowth, n0: number): boolean {
  if (b.ord.length === 0) return false;
  if (b.base && b.base.length === 1 && b.base[0].coef === 1) return true;
  if (b.base) return false;
  if (b.ord.length === 1 && isZero(b.ord[0].exp)) return true;
  const topFinite = finiteValue(b.ord[0].exp);
  if (rules.volley) return topFinite !== null && (b.ord.length === 1 ? topFinite <= 3 : topFinite <= 2);
  if (b.ord.length > 2) return false;
  const top = b.ord[0];
  if (top.coef > 1) return false;
  const at = rules.lull && !b.mark ? new Decimal(n0) : b.n;
  const r = copiesAt(regrowth, at);
  if (b.ord.length === 1 && (!shown(b, rules, n0).isFinite() || !Number.isFinite(r) || r <= 1)) return true;
  if (topFinite !== 1) return false;
  if (b.ord.length === 2 && !isZero(b.ord[1].exp)) return false;
  return Number.isFinite(r);
}

/** Returns true when a Buchholz battle is down to shallow bare root heads. */
export function windingDownTerm(b: TermBattle): boolean {
  return b.term.length > 0 && termDepth(b.term) <= 1;
}

/** Returns the depth of a Buchholz hydra's deepest head; 0 when it has none. */
export function termDepth(b: Bu.B): number {
  let d = 0;
  for (const t of b) d = Math.max(d, 1 + termDepth(t.a));
  return d;
}

/** Cuts every head at depth d; a parent left bare keeps its copies, and neighbouring bare heads merge. */
export function shaveTerm(b: Bu.B, d: number): Bu.B {
  const out: Bu.BTerm[] = [];
  for (const t of b) {
    const next: Bu.BTerm = t.a.length === 0 ? t : { v: t.v, a: d > 2 ? shaveTerm(t.a, d - 1) : Bu.ZERO, n: t.n };
    const last = out[out.length - 1];
    if (last && last.v === next.v && last.a.length === 0 && next.a.length === 0) out[out.length - 1] = { v: last.v, a: Bu.ZERO, n: last.n + next.n };
    else out.push(next);
  }
  return out;
}
