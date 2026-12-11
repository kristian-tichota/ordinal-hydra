import * as Bu from "./buchholz";
import { OmegaNum } from "./hyper";
import { OMEGA, ONE, type Ord, fromInt, isOne, nat, omegaPow, toHtml } from "./ordinal";

export const PSI_UNIT = 1e270;
export const PSI_START = 4e270;
export const BHO_MARK = 27;
const BHO_INDEX = 40;
export const BHO = PSI_START * 3 ** BHO_INDEX;

const BHO_LOG = Math.log10(PSI_START) + BHO_INDEX * Math.log10(3);

/** Returns log10 of a stored ordinal's magnitude; above the BHO each BHO step is ×3. */
export function realLog(stored: number): number {
  return stored <= BHO ? Math.log10(stored) : BHO_LOG + (stored / BHO - 1) * Math.log10(3);
}

/** Inverts realLog. */
export function storedOf(log: number): number {
  return log <= BHO_LOG ? Math.pow(10, log) : ((log - BHO_LOG) / Math.log10(3) + 1) * BHO;
}

/** Adds two stored ordinals in real terms. */
export function addStored(a: number, b: number): number {
  if (a <= BHO && b <= BHO && a + b <= BHO) return a + b;
  const x = realLog(Math.max(a, b));
  const y = realLog(Math.min(a, b));
  return storedOf(x + Math.log10(1 + Math.pow(10, y - x)));
}

type Hole = "coef" | "expAdd" | "expOmega" | "expOmega2" | "expExp" | "eps";

interface Mark {
  a: number;
  c: number;
  d: number;
  hole: Hole;
}

function buildMarks(): Mark[] {
  const out: Mark[] = [];
  for (let a = 0; a < 3; a++) {
    for (let c = 0; c < 3; c++) {
      for (let d = 0; d < 3; d++) if (a + c + d > 0) out.push({ a, c, d, hole: "coef" });
      out.push({ a, c, d: 0, hole: "expAdd" });
    }
    out.push({ a, c: 0, d: 0, hole: "expOmega" });
  }
  out.push({ a: 0, c: 0, d: 0, hole: "expOmega2" });
  out.push({ a: 0, c: 0, d: 0, hole: "expExp" });
  out.push({ a: 0, c: 0, d: 0, hole: "eps" });
  return out;
}

export const MARKS: readonly Mark[] = buildMarks();

const COEF_MARKS: readonly number[] = MARKS.map((m, i) => (m.hole === "coef" ? i : -1)).filter((i) => i >= 0);

/** Returns the ordinal value at the n-th coefficient mark, the Factor Boost threshold scale. */
export function markValue(n: number): number {
  const i = n >= BHO_MARK ? BHO_INDEX : COEF_MARKS[Math.max(1, n) - 1];
  return PSI_START * 3 ** i;
}

type Countable = { cnf: Ord } | { psi: PsiVal };

interface PsiVal {
  k: number;
  x: Countable;
}

const SMALL_COEF: readonly Ord[] = [ONE, OMEGA, omegaPow(OMEGA), omegaPow(omegaPow(nat(2)))];
const SMALL_EXP: readonly Ord[] = [OMEGA, omegaPow(nat(2)), omegaPow(OMEGA), omegaPow(omegaPow(nat(2)))];

function markIndex(ord: number): number {
  const k = Math.floor(Math.log((ord + 1e268) / PSI_START) / Math.log(3) + 1e-9);
  return Math.max(0, Math.min(BHO_INDEX, k));
}

function decompose(ord: number, floor: number, depth = 0): PsiVal {
  const k = markIndex(ord);
  let rem = ord - PSI_START * 3 ** k;
  if (rem > 0 && Math.log10(rem) < floor) rem = 0;
  const table = MARKS[k].hole === "coef" ? SMALL_COEF : SMALL_EXP;
  if (depth >= 6 || rem + 1e265 < PSI_START) {
    const i = Math.max(0, Math.min(3, Math.floor((rem + 1e268) / PSI_UNIT)));
    return { k, x: { cnf: table[i] } };
  }
  return { k, x: { psi: decompose(rem, floor, depth + 1) } };
}

function polyHtml(a: number, c: number, tail: string): string {
  const parts: string[] = [];
  if (a > 0) parts.push(`Ω<sup>2</sup>${a > 1 ? a : ""}`);
  if (c > 0) parts.push(`Ω${c > 1 ? c : ""}`);
  if (tail) parts.push(tail);
  return parts.join("+");
}

function countableHtml(x: Countable, depth = Infinity): string {
  if ("cnf" in x) return toHtml(x.cnf, 3);
  return depth <= 0 ? "…" : valHtml(x.psi, depth - 1);
}

function valHtml(v: PsiVal, depth = Infinity): string {
  return markHtml(MARKS[v.k], countableHtml(v.x, depth), "cnf" in v.x && isOne(v.x.cnf));
}

function markHtml(m: Mark, x: string, unit: boolean): string {
  switch (m.hole) {
    case "coef": {
      const e = polyHtml(m.a, m.c, m.d > 0 ? String(m.d) : "");
      const pow = e === "1" ? "Ω" : `Ω<sup>${e}</sup>`;
      return `ψ(${pow}${unit ? "" : `·${x}`})`;
    }
    case "expAdd":
      return `ψ(Ω<sup>${polyHtml(m.a, m.c, x)}</sup>)`;
    case "expOmega":
      return `ψ(Ω<sup>${polyHtml(m.a, 0, `Ω${unit ? "" : `·${x}`}`)}</sup>)`;
    case "expOmega2":
      return `ψ(Ω<sup>Ω<sup>2</sup>${unit ? "" : `·${x}`}</sup>)`;
    case "expExp":
      return `ψ(Ω<sup>Ω<sup>${x}</sup></sup>)`;
    default:
      return unit ? "BHO" : `ψ(ε<sub>Ω+${x}</sub>)`;
  }
}

const Q = "ψ<sub>1</sub>(Ω<sub>2</sub>Ω";
const W1 = Bu.big(1);
const OMEGA2 = Bu.big(2);
const W2W = Bu.mul(OMEGA2, W1);
const LOW_W = Bu.omegaPow(Bu.ONE);
const lift = (x: Bu.B): Bu.B => Bu.psi(1, Bu.add(W2W, x));
const Q0 = lift(Bu.ZERO);
const QW = lift(W1);

type Arg = (x: Bu.B) => Bu.B;

interface Post {
  html: string;
  arg: Arg;
  low: Bu.B;
}

const powW = (e: Bu.B): Bu.B => Bu.omegaPow(Bu.mul(W1, e));
const poly = (a: number, c: number, tail: Bu.B): Bu.B => Bu.add(Bu.add(Bu.mul(powW(Bu.nat(2)), Bu.nat(a)), Bu.mul(W1, Bu.nat(c))), tail);

/** Returns the collapsed argument of a base mark at x, reading ε_(Ω+x) as ψ₁(Ω₂x). */
function baseArg(m: Mark, x: Bu.B): Bu.B {
  switch (m.hole) {
    case "coef":
      return Bu.mul(powW(poly(m.a, m.c, Bu.nat(m.d))), x);
    case "expAdd":
      return powW(poly(m.a, m.c, x));
    case "expOmega":
      return powW(Bu.add(Bu.mul(powW(Bu.nat(2)), Bu.nat(m.a)), Bu.mul(W1, x)));
    case "expOmega2":
      return powW(Bu.mul(powW(Bu.nat(2)), x));
    case "expExp":
      return powW(powW(x));
    default:
      return Bu.psi(1, Bu.mul(OMEGA2, x));
  }
}

const post = (html: string, arg: Arg, low: Bu.B = Bu.ONE): Post => ({ html, arg, low });
const inner = (html: string, arg: Arg): Post => post(html, arg, LOW_W);
const times = (list: readonly Post[], prefix: string, by: Bu.B): Post[] => list.map((p) => post(p.html.replace("ψ(", `ψ(${prefix}`), (x) => Bu.mul(by, p.arg(x)), p.low));

/** Builds Ordinal Markup's post-BHO mark templates, each with its collapsed argument. */
function buildPostMarks(): Post[] {
  let list = MARKS.map((m) => post(markHtml(m, "x", false), (x) => baseArg(m, x), m.hole === "coef" || m.hole === "eps" ? Bu.ONE : LOW_W));
  const q2 = lift(Q0);
  list = list.concat([post(`ψ(${Q})x)`, (x) => Bu.mul(Q0, x))], times(list, `${Q})`, Q0), [post(`ψ(${Q}+${Q}))x)`, (x) => Bu.mul(q2, x))], times(list, `${Q}+${Q}))`, q2));
  const q3 = lift(QW);
  const q4 = lift(Bu.mul(QW, Bu.nat(2)));
  list = list.concat(
    [inner(`ψ(${Q}+${Q})x))`, (x) => lift(Bu.mul(Q0, x))), post(`ψ(${Q}+${Q}+Ω))x)`, (x) => Bu.mul(q3, x))],
    times(list, `${Q}+${Q}+Ω))`, q3),
    [inner(`ψ(${Q}+${Q}+Ω)+${Q})x))`, (x) => lift(Bu.add(QW, Bu.mul(Q0, x)))), post(`ψ(${Q}+${Q}+Ω)2)x)`, (x) => Bu.mul(q4, x))],
    times(list, `${Q}+${Q}+Ω)2)`, q4),
  );
  const q5 = lift(lift(Bu.mul(W1, Bu.nat(2))));
  list = list.concat(
    [
      inner(`ψ(${Q}+${Q}+Ω)2+${Q})x))`, (x) => lift(Bu.add(Bu.mul(QW, Bu.nat(2)), Bu.mul(Q0, x)))),
      inner(`ψ(${Q}+${Q}+Ω)x))`, (x) => lift(Bu.mul(QW, x))),
      post(`ψ(${Q}+${Q}+Ω2))x)`, (x) => Bu.mul(q5, x)),
    ],
    times(list, `${Q}+${Q}+Ω2))`, q5),
  );
  list = list.map((p, i) => (i > BHO_INDEX ? post(p.html.replace("ψ(", "ψ(Ω<sub>2</sub>Ω+"), (x) => Bu.add(W2W, p.arg(x)), p.low) : p));
  list[BHO_INDEX] = post("ψ(Ω<sub>2</sub>x)", (x) => Bu.mul(OMEGA2, x));
  return list;
}

const POST = buildPostMarks();
const LAST_MARK = BHO * (POST.length - BHO_INDEX + 1) * (1 - 1e-12);

const LOG3 = Math.log10(3);

/** Splits a stored post-BHO ordinal into mark and slot; exact avoids overflow, floor empties slots. */
function postMark(ord: number, exact = false, floor = -Infinity): { mark: Post; inner: number } {
  const t = ord / BHO - 1;
  let k = Math.floor(t);
  let frac = Math.pow(3, t) - Math.pow(3, k);
  const top = t - k >= 1 - 1e-12;
  if (top || (!exact && !Number.isFinite(frac))) {
    k += top ? 1 : 0;
    frac = 0;
  }
  let inner = frac < 1 ? BHO * frac : storedOf(Math.log10(frac * BHO));
  if (exact) {
    const log = top ? -Infinity : k * LOG3 + Math.log10(Math.pow(3, t - k) - 1);
    inner = log + BHO_LOG < floor ? 0 : log < 0 ? BHO * Math.pow(10, log) : storedOf(log + Math.log10(BHO));
  }
  return { mark: POST[Math.min(POST.length - 1, k + BHO_INDEX)], inner: inner < PSI_START ? 0 : Math.ceil(inner + 1e265) };
}

/** Writes a stored ordinal on the ψ scale; slots past depth read "…". */
export function psiHtml(ord: number, depth = Infinity): string {
  if (ord < BHO * (1 - 1e-9)) return valHtml(decompose(ord, -Infinity), depth);
  if (ord <= BHO * (1 + 1e-9)) return "BHO";
  const { mark, inner } = postMark(Math.min(ord, LAST_MARK));
  if (inner === 0) return mark.html.replace(/[+·]x/, "").replace("x", "");
  return mark.html.replace("x", depth <= 0 ? "…" : psiHtml(inner, depth - 1));
}

export interface PNode {
  label: number;
  kids: PNode[];
  copies?: number;
}

interface Mono {
  exp: OTerm;
  coef: Countable;
}

type OTerm = Mono[];

const unit: Countable = { cnf: ONE };
const num = (n: number): OTerm => (n > 0 ? [{ exp: [], coef: { cnf: nat(n) } }] : []);

function finiteOf(e: OTerm): number | null {
  if (e.length === 0) return 0;
  if (e.length > 1 || e[0].exp.length > 0 || !("cnf" in e[0].coef)) return null;
  const o = e[0].coef.cnf;
  return o.length === 1 && o[0].exp.length === 0 ? o[0].coef : null;
}

function onePlus(e: OTerm): OTerm {
  const n = finiteOf(e);
  return n === null ? e : num(n + 1);
}

function omegaTimesPred(e: OTerm): OTerm {
  const n = finiteOf(e);
  if (n !== null) return n > 1 ? [{ exp: num(1), coef: { cnf: nat(n - 1) } }] : [];
  return e.map((m) => ({ exp: onePlus(m.exp), coef: m.coef }));
}

const COPY_CAP = 6;

function cnfKids(o: Ord): PNode[] {
  const out: PNode[] = [];
  for (const t of o) {
    const n = Math.min(COPY_CAP, t.coef);
    for (let i = 0; i < n; i++) out.push({ label: 0, kids: cnfKids(t.exp) });
  }
  return out;
}

function monoKids(m: Mono): PNode[] {
  if (m.exp.length === 0) return "cnf" in m.coef ? cnfKids(m.coef.cnf) : [{ label: 0, kids: termKids(termOf(m.coef.psi)) }];
  const inner = termKids(omegaTimesPred(m.exp));
  if ("psi" in m.coef) return [{ label: 1, kids: [...inner, { label: 0, kids: termKids(termOf(m.coef.psi)) }] }];
  const out: PNode[] = [];
  for (const t of m.coef.cnf) {
    const n = Math.min(COPY_CAP, t.coef);
    for (let i = 0; i < n; i++) out.push({ label: 1, kids: [...termKids(omegaTimesPred(m.exp)), ...cnfKids(t.exp)] });
  }
  return out.length > 0 ? out : [{ label: 1, kids: inner }];
}

function termKids(t: OTerm): PNode[] {
  return t.flatMap(monoKids);
}

function polyTerm(a: number, c: number, tail: OTerm): OTerm {
  const out: OTerm = [];
  if (a > 0) out.push({ exp: num(2), coef: { cnf: nat(a) } });
  if (c > 0) out.push({ exp: num(1), coef: { cnf: nat(c) } });
  return out.concat(tail);
}

function termOf(v: PsiVal): OTerm {
  const m = MARKS[v.k];
  switch (m.hole) {
    case "coef":
      return [{ exp: polyTerm(m.a, m.c, num(m.d)), coef: v.x }];
    case "expAdd":
      return [{ exp: polyTerm(m.a, m.c, [{ exp: [], coef: v.x }]), coef: unit }];
    case "expOmega":
      return [{ exp: polyTerm(m.a, 0, [{ exp: num(1), coef: v.x }]), coef: unit }];
    case "expOmega2":
      return [{ exp: [{ exp: num(2), coef: v.x }], coef: unit }];
    default:
      return [{ exp: [{ exp: [{ exp: [], coef: v.x }], coef: unit }], coef: unit }];
  }
}

const SLOT_DEPTH = 2;

function termOfKids(kids: readonly PNode[]): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const k of kids) out = Bu.add(out, [{ v: k.label, a: termOfKids(k.kids), n: k.copies ?? 1 }]);
  return out;
}

function kidsOfTerm(b: Bu.B): PNode[] {
  return b.map((t) => (t.n > 1 ? { label: t.v, kids: kidsOfTerm(t.a), copies: t.n } : { label: t.v, kids: kidsOfTerm(t.a) }));
}

/** Returns the Buchholz term of a stored ordinal, dropping remainders below 10^floor. */
export function psiTerm(ord: number, floor = -Infinity, depth = 0): Bu.B {
  if (ord < BHO * (1 - 1e-9)) return termOfKids(psiTree(ord, floor).kids);
  if (ord <= BHO * (1 + 1e-9)) return Bu.psi(0, OMEGA2);
  const { mark, inner } = postMark(Math.min(ord, LAST_MARK), true, floor);
  const open = inner === 0 || depth >= SLOT_DEPTH;
  return Bu.psi(0, mark.arg(open ? mark.low : psiTerm(inner, floor, depth + 1)));
}

/** Builds the hydra of a Buchholz term; a node's label is its cardinal level. */
export function termTree(b: Bu.B): PNode {
  return { label: 0, kids: kidsOfTerm(b) };
}

function cappedKids(b: Bu.B, left: { n: number }, first: boolean): PNode[] {
  const out: (PNode | null)[] = b.map(() => null);
  for (let k = 0; k < b.length && left.n > 0; k++) {
    const i = first ? (k === 0 ? 0 : b.length - k) : b.length - 1 - k;
    const t = b[i];
    left.n--;
    const node: PNode = t.n > 1 ? { label: t.v, kids: [], copies: t.n } : { label: t.v, kids: [] };
    out[i] = node;
    node.kids = cappedKids(t.a, left, false);
  }
  return out.filter((x): x is PNode => x !== null);
}

/** Builds at most budget hydra nodes: the next cut's path first, then right to left. */
export function cappedTree(b: Bu.B, budget: number, largestFirst: boolean): PNode {
  return { label: 0, kids: cappedKids(b, { n: budget }, largestFirst) };
}

/** Builds the Buchholz hydra of a post-epsilon ordinal without remainders below 10^floor. */
export function psiTree(ord: number, floor = -Infinity): PNode {
  if (ord >= BHO * (1 - 1e-9)) return termTree(psiTerm(ord, floor));
  return { label: 0, kids: [{ label: 0, kids: termKids(termOf(decompose(ord, floor))) }] };
}

/** Incrementyverse ordinal slot from which Ordinal Markup writes ψ(Ω₂Ω2), the top of its notation. */
export const VERSE_TOP = OmegaNum.pow(3, OmegaNum.pow(3, 3 ** 26 + 10 / 3).add(27));
const VERSE_CNF = 3 ** 27;
const VERSE_TERMS = 4;
const VERSE_TOP_TERM = Bu.psi(0, Bu.mul(W2W, Bu.nat(2)));

/** Rewrites a Cantor normal form with Ω in place of ω. */
function bigCnf(o: Ord): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const t of o) out = Bu.add(out, Bu.mul(powW(bigCnf(t.exp)), Bu.nat(t.coef)));
  return out;
}

/** Returns Ordinal Markup's slot term: base-3 Ω powers below 3²⁷, then nested ψ₁(Ω₂Ω + …). */
function verseSlot(x: OmegaNum, layer: number): Bu.B {
  if (x.lt(VERSE_CNF)) return bigCnf(fromInt(Math.max(0, x.toNumber()), 3, VERSE_TERMS));
  let next = x.logBase(3).sub(27);
  if (layer === 0) next = next.logBase(3).sub(10 / 3).floor().mul(3);
  const nest = lift(verseSlot(next.floor().max(0), layer + 1));
  return layer === 0 ? Bu.add(W2W, lift(nest)) : nest;
}

/** Terms the Ordinal Levels past 154 need: ψ(Ω₂Ω2), then Ω. */
export const VERSE_LEVEL_TERMS: readonly Bu.B[] = [VERSE_TOP_TERM, W1];

function verseTermOf(ord: OmegaNum): Bu.B {
  if (!ord.isFinite()) return W1;
  const slot = ord.div(4).floor();
  return slot.gte(VERSE_TOP) ? VERSE_TOP_TERM : Bu.psi(0, verseSlot(slot, 0));
}

let verseOrd: OmegaNum | null = null;
let verseB: Bu.B = Bu.ZERO;

/** Returns the Buchholz term Ordinal Markup shows for the Incrementyverse ordinal; Ω once it is infinite. */
export function verseTerm(ord: OmegaNum): Bu.B {
  if (ord === verseOrd) return verseB;
  verseOrd = ord;
  return (verseB = verseTermOf(ord));
}

/** Returns the ordinal cap Ordinal Markup shows inside at Singularity level L: 3^L times BHO / 3e270. */
export function verseCapTerm(level: OmegaNum): Bu.B {
  return verseTermOf(OmegaNum.pow(3, level).mul(BHO / (3 * PSI_UNIT)));
}
