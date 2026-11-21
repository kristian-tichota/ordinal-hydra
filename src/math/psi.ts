import { OMEGA, ONE, type Ord, add, isOne, mulNat, nat, omegaPow, toHtml } from "./ordinal";

export const PSI_UNIT = 1e270;
export const PSI_START = 4e270;
export const BHO_MARK = 27;
const BHO_INDEX = 40;
export const BHO = PSI_START * 3 ** BHO_INDEX;

const BHO_LOG = Math.log10(PSI_START) + BHO_INDEX * Math.log10(3);

/** Returns log10 of the real magnitude of a stored ordinal; above the BHO each BHO step is a factor 3. */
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

function decompose(ord: number, depth = 0): PsiVal {
  const k = markIndex(ord);
  const rem = ord - PSI_START * 3 ** k;
  const table = MARKS[k].hole === "coef" ? SMALL_COEF : SMALL_EXP;
  if (depth >= 3 || rem + 1e265 < PSI_START) {
    const i = Math.max(0, Math.min(3, Math.floor((rem + 1e268) / PSI_UNIT)));
    return { k, x: { cnf: table[i] } };
  }
  return { k, x: { psi: decompose(rem, depth + 1) } };
}

function polyHtml(a: number, c: number, tail: string): string {
  const parts: string[] = [];
  if (a > 0) parts.push(`Ω<sup>2</sup>${a > 1 ? a : ""}`);
  if (c > 0) parts.push(`Ω${c > 1 ? c : ""}`);
  if (tail) parts.push(tail);
  return parts.join("+");
}

function countableHtml(x: Countable): string {
  return "cnf" in x ? toHtml(x.cnf, 3) : valHtml(x.psi);
}

function valHtml(v: PsiVal): string {
  return markHtml(MARKS[v.k], countableHtml(v.x), "cnf" in v.x && isOne(v.x.cnf));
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
const prefixed = (list: readonly string[], prefix: string): string[] => list.map((m) => m.replace("ψ(", `ψ(${prefix}`));

/** Builds Ordinal Markup's mark templates past the BHO from the 41 base marks, with x as the slot. */
function buildPostMarks(): string[] {
  let list = MARKS.map((m) => markHtml(m, "x", false));
  list = list.concat([`ψ(${Q})x)`], prefixed(list, `${Q})`), [`ψ(${Q}+${Q}))x)`], prefixed(list, `${Q}+${Q}))`));
  list = list.concat(
    [`ψ(${Q}+${Q})x))`, `ψ(${Q}+${Q}+Ω))x)`],
    prefixed(list, `${Q}+${Q}+Ω))`),
    [`ψ(${Q}+${Q}+Ω)+${Q})x))`, `ψ(${Q}+${Q}+Ω)2)x)`],
    prefixed(list, `${Q}+${Q}+Ω)2)`),
  );
  list = list.concat([`ψ(${Q}+${Q}+Ω)2+${Q})x))`, `ψ(${Q}+${Q}+Ω)x))`, `ψ(${Q}+${Q}+Ω2))x)`], prefixed(list, `${Q}+${Q}+Ω2))`));
  list = list.map((m, i) => (i > BHO_INDEX ? m.replace("ψ(", "ψ(Ω<sub>2</sub>Ω+") : m));
  list[BHO_INDEX] = "ψ(Ω<sub>2</sub>x)";
  list.push("Hacker Alert x");
  return list;
}

const POST_MARKS = buildPostMarks();

export function psiHtml(ord: number): string {
  if (ord < BHO * (1 - 1e-9)) return valHtml(decompose(ord));
  if (ord <= BHO * (1 + 1e-9)) return "BHO";
  const t = ord / BHO - 1;
  let k = Math.floor(t);
  let frac = Math.pow(3, t) - Math.pow(3, k);
  if (t - k >= 1 - 1e-12 || !Number.isFinite(frac)) {
    k += t - k >= 1 - 1e-12 ? 1 : 0;
    frac = 0;
  }
  const mark = POST_MARKS[Math.min(POST_MARKS.length - 1, k + BHO_INDEX)];
  const inner = frac < 1 ? BHO * frac : storedOf(Math.log10(frac * BHO));
  return inner < PSI_START ? mark.replace("·x", "").replace("x", "") : mark.replace("x", psiHtml(Math.ceil(inner + 1e265)));
}

export interface PNode {
  label: 0 | 1 | 2;
  kids: PNode[];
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

/** Builds the Buchholz hydra of a post-epsilon ordinal; label 1 marks an Omega node. */
export function psiTree(ord: number): PNode {
  if (ord >= BHO * (1 - 1e-9)) return { label: 0, kids: [{ label: 0, kids: [{ label: 2, kids: [] }] }] };
  return { label: 0, kids: [{ label: 0, kids: termKids(termOf(decompose(ord))) }] };
}

const W2 = omegaPow(nat(2));

/** Returns the fast-growing index matched by the slow-growing hierarchy at a post-epsilon ordinal. */
export function slowIndex(ord: number): Ord {
  const m = MARKS[markIndex(ord)];
  const poly = add(mulNat(W2, m.a), mulNat(OMEGA, m.c));
  switch (m.hole) {
    case "coef":
      return m.a + m.c === 0 ? nat(m.d + 2) : add(poly, nat(m.d));
    case "expAdd":
      return m.a + m.c === 0 ? OMEGA : add(poly, nat(3));
    case "expOmega":
      return add(mulNat(W2, m.a), mulNat(OMEGA, 3));
    case "expOmega2":
      return mulNat(W2, 3);
    case "expExp":
      return omegaPow(OMEGA);
    default:
      return omegaPow(omegaPow(OMEGA));
  }
}
