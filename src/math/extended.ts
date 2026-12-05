/** One summand ψ_l(a) of an extended Buchholz term; its label l is itself a term. */
export interface XP {
  readonly l: X;
  readonly a: X;
}

/** An extended Buchholz term: a non-increasing sum of summands; the empty sum is 0. */
export type X = readonly XP[];

export const ZERO: X = [];
export const psi = (l: X, a: X): XP => ({ l, a });
export const ONE: X = [psi(ZERO, ZERO)];
export const nat = (n: number): X => Array.from({ length: n }, () => ONE[0]);
export const omega: X = [psi(ZERO, ONE)];

/** Returns Ω_l, the cardinal of label l; Ω_0 is 1. */
export function big(l: X): X {
  return [psi(l, ZERO)];
}

export function cmpP(p: XP, q: XP): number {
  return cmp(p.l, q.l) || cmp(p.a, q.a);
}

/** Orders terms: summands by label, then argument; sums lexicographically. */
export function cmp(s: X, t: X): number {
  if (s === t) return 0;
  for (let i = 0; i < s.length && i < t.length; i++) {
    const c = cmpP(s[i], t[i]);
    if (c !== 0) return c;
  }
  return s.length - t.length;
}

/** Returns the ordinal sum s + t, absorbing summands of s below t's lead. */
export function add(s: X, t: X): X {
  if (t.length === 0) return s;
  let keep = s.length;
  while (keep > 0 && cmpP(s[keep - 1], t[0]) < 0) keep--;
  return [...s.slice(0, keep), ...t];
}

function gather(v: X, t: X, out: X[]): void {
  for (const p of t) {
    if (cmp(p.l, v) < 0) continue;
    out.push(p.a);
    gather(v, p.l, out);
    gather(v, p.a, out);
  }
}

/** Tests normal form: sums non-increasing, and every ψ_l(a) has G_l(a) below a. */
export function normal(t: X): boolean {
  for (let i = 0; i < t.length; i++) {
    const p = t[i];
    if (i > 0 && cmpP(t[i - 1], p) < 0) return false;
    if (!normal(p.l) || !normal(p.a)) return false;
    const g: X[] = [];
    gather(p.l, p.a, g);
    if (g.some((x) => cmp(x, p.a) >= 0)) return false;
  }
  return true;
}

/** Returns n when the term is the natural number n, else null. */
export function finite(t: X): number | null {
  return t.every((p) => p.l.length === 0 && p.a.length === 0) ? t.length : null;
}

/** Counts the summands of a term, labels excluded. */
export function nodes(t: X): number {
  return t.reduce((s, p) => s + 1 + nodes(p.a), 0);
}

const isZero = (t: X): boolean => t.length === 0;

/** Splits an argument into summands with labels above v and the rest. */
function split(a: X, v: X): [X, X] {
  let i = 0;
  while (i < a.length && cmp(a[i].l, v) > 0) i++;
  return [a.slice(0, i), a.slice(i)];
}

/** Returns the exponent e with ω^e = ψ_l(a). */
function log(p: XP): X {
  const [high, low] = split(p.a, p.l);
  const base = high.length > 0 ? [psi(p.l, high)] : isZero(p.l) ? ZERO : big(p.l);
  return add(base, low);
}

/** Returns ω^e as a principal term. */
function omegaPow(e: X): XP {
  if (e.length === 0) return ONE[0];
  const lead = e[0];
  const [high, low] = split(lead.a, lead.l);
  const fixed = low.length === 0 && (!isZero(lead.l) || high.length > 0);
  return psi(lead.l, [...high, ...(fixed ? e.slice(1) : e)]);
}

/** Returns the product s · t. */
function mul(s: X, t: X): X {
  if (s.length === 0) return ZERO;
  const lead = log(s[0]);
  let out: X = ZERO;
  for (const q of t) {
    if (isZero(q.l) && isZero(q.a)) out = add(out, s);
    else out = add(out, [omegaPow(add(lead, log(q)))]);
  }
  return out;
}

const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

/** Returns "ω" or "ω+n" when the term is ω + n, else null. */
function omegaPlus(l: X): string | null {
  if (l.length === 0 || cmpP(l[0], omega[0]) !== 0) return null;
  const n = finite(l.slice(1));
  return n === null ? null : n === 0 ? "ω" : `ω+${n}`;
}

/** Formats a label as plain text: digits, ω + n, or its term. */
export function labelText(l: X): string {
  return String(finite(l) ?? omegaPlus(l) ?? html(l).replace(/<[^>]+>/g, ""));
}

/** Formats Ω of a label as plain text, with subscript digits for finite labels. */
export function bigText(l: X): string {
  const n = finite(l);
  if (n === 1) return "Ω";
  return n !== null ? `Ω${String(n).replace(/\d/g, (d) => SUBSCRIPT[Number(d)])}` : `Ω${labelText(l)}`;
}

function bigHtml(l: X): string {
  return finite(l) === 1 ? "Ω" : `Ω<sub>${labelHtml(l)}</sub>`;
}

/** Formats a label as html. */
export function labelHtml(l: X): string {
  return String(finite(l) ?? omegaPlus(l) ?? html(l));
}

function powHtml(base: string, e: X, depth: number): string {
  return finite(e) === 1 ? base : `${base}<sup>${html(e, depth - 1)}</sup>`;
}

function group(t: X): { p: XP; k: number }[] {
  const out: { p: XP; k: number }[] = [];
  for (const p of t) {
    const last = out[out.length - 1];
    if (last && cmpP(last.p, p) === 0) last.k++;
    else out.push({ p, k: 1 });
  }
  return out;
}

/** Formats ψ_l(a) as a collapse, or as a power of Ω_l or ω. */
function summandHtml(p: XP, depth: number): string {
  if (p.a.some((s) => cmp(s.l, p.l) > 0)) return `ψ${isZero(p.l) ? "" : `<sub>${labelHtml(p.l)}</sub>`}(${html(p.a, depth - 1)})`;
  if (isZero(p.l)) return powHtml("ω", p.a, depth);
  let e: X = ONE;
  let low: X = ZERO;
  for (const s of p.a) {
    if (cmp(s.l, p.l) < 0) low = add(low, [s]);
    else e = add(e, mul(s.a.some((x) => cmp(x.l, p.l) > 0) ? [psi(p.l, s.a)] : [omegaPow(s.a)], ONE));
  }
  const factor = low.length > 0 ? omegaPow(low) : null;
  return powHtml(bigHtml(p.l), e, depth) + (factor ? summandHtml(factor, depth) : "");
}

/** Formats a term with powers of Ω and ω; slots nested past depth read "…". */
export function html(t: X, depth = Infinity): string {
  if (t.length === 0) return "0";
  if (depth <= 0) return "…";
  return group(t)
    .map(({ p, k }) => (isZero(p.l) && isZero(p.a) ? String(k) : summandHtml(p, depth) + (k > 1 ? String(k) : "")))
    .join("+");
}
