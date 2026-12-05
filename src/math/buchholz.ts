/** One summand of a Buchholz term: n copies of D_v(a). */
export interface BTerm {
  readonly v: number;
  readonly a: B;
  readonly n: number;
}

/** A Buchholz term: a non-increasing sum of D_v(a) summands with equal neighbours merged. */
export type B = readonly BTerm[];

export const ZERO: B = [];

export function nat(n: number): B {
  return n > 0 ? [{ v: 0, a: ZERO, n }] : ZERO;
}

export const ONE = nat(1);

/** Returns Ω_v = D_v(0); Ω_0 is 1. */
export function big(v: number): B {
  return [{ v, a: ZERO, n: 1 }];
}

/** Returns the principal term D_v(a). */
export function psi(v: number, a: B): B {
  return [{ v, a, n: 1 }];
}

function cmpTerm(s: BTerm, t: BTerm): number {
  return s.v !== t.v ? s.v - t.v : cmp(s.a, t.a);
}

/** Compares two terms in Buchholz normal form; the sign follows a − b. */
export function cmp(a: B, b: B): number {
  if (a === b) return 0;
  for (let i = 0; i < a.length && i < b.length; i++) {
    const c = cmpTerm(a[i], b[i]);
    if (c !== 0) return c;
    if (a[i].n !== b[i].n) return a[i].n - b[i].n;
  }
  return a.length - b.length;
}

/** Returns the ordinal sum a + b, absorbing summands of a below b's lead. */
export function add(a: B, b: B): B {
  if (b.length === 0) return a;
  const lead = b[0];
  const out: BTerm[] = [];
  for (const t of a) {
    const c = cmpTerm(t, lead);
    if (c > 0) out.push(t);
    else if (c === 0) {
      out.push({ v: t.v, a: t.a, n: t.n + lead.n });
      for (let i = 1; i < b.length; i++) out.push(b[i]);
      return out;
    } else break;
  }
  for (const t of b) out.push(t);
  return out;
}

/** Splits an argument into summands above level v and summands at level v or below. */
function split(a: B, v: number): [B, B] {
  let i = 0;
  while (i < a.length && a[i].v > v) i++;
  return [a.slice(0, i), a.slice(i)];
}

/** Returns the exponent e with ω^e = D_v(a). */
export function log(t: BTerm): B {
  const [high, low] = split(t.a, t.v);
  const base = high.length > 0 ? psi(t.v, high) : t.v > 0 ? big(t.v) : ZERO;
  return add(base, low);
}

/** Returns ω^e as a principal Buchholz term; the inverse of log. */
export function omegaPow(e: B): B {
  if (e.length === 0) return ONE;
  const lead = e[0];
  const [high, low] = split(lead.a, lead.v);
  const fixed = low.length === 0 && (lead.v > 0 || high.length > 0);
  const tail = fixed ? (lead.n > 1 ? [{ v: lead.v, a: lead.a, n: lead.n - 1 }, ...e.slice(1)] : e.slice(1)) : e;
  return psi(lead.v, high.concat(tail));
}

/** Returns the ordinal product a · b. */
export function mul(a: B, b: B): B {
  if (a.length === 0) return ZERO;
  const lead = log({ v: a[0].v, a: a[0].a, n: 1 });
  let out: B = ZERO;
  for (const s of b) {
    if (s.v === 0 && s.a.length === 0) {
      out = add(out, [{ v: a[0].v, a: a[0].a, n: a[0].n * s.n }, ...a.slice(1)]);
      continue;
    }
    const p = omegaPow(add(lead, log(s)))[0];
    out = add(out, [{ v: p.v, a: p.a, n: s.n }]);
  }
  return out;
}

/** Collects Buchholz's G_v(a): arguments of all subterms D_u(c) of a with u ≥ v. */
function gather(a: B, v: number, out: B[]): void {
  for (const t of a) {
    if (t.v < v) continue;
    out.push(t.a);
    gather(t.a, v, out);
  }
}

/** Tests Buchholz normal form: sums are strictly decreasing and every D_v(a) has G_v(a) below a. */
export function normal(a: B): boolean {
  for (let i = 0; i < a.length; i++) {
    const t = a[i];
    if (t.n < 1 || (i > 0 && cmpTerm(a[i - 1], t) <= 0)) return false;
    if (!normal(t.a)) return false;
    const inner: B[] = [];
    gather(t.a, t.v, inner);
    if (inner.some((g) => cmp(g, t.a) >= 0)) return false;
  }
  return true;
}

/** Returns the natural sum of a and b: all summands in non-increasing order. */
export function natAdd(a: B, b: B): B {
  const out: BTerm[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const t = j >= b.length || (i < a.length && cmpTerm(a[i], b[j]) >= 0) ? a[i++] : b[j++];
    const last = out[out.length - 1];
    if (last && cmpTerm(last, t) === 0) out[out.length - 1] = { v: t.v, a: t.a, n: last.n + t.n };
    else out.push(t);
  }
  return out;
}

/** Raises the outermost subterm D_u(c) with u ≥ v and c ≥ top to Ω_(u+1), dropping all that follows it; null when there is none. */
function lift(sum: B, top: B, v: number): B | null {
  for (let i = 0; i < sum.length; i++) {
    const t = sum[i];
    if (t.v < v) continue;
    const head = sum.slice(0, i);
    if (cmp(t.a, top) >= 0) return add(head, big(t.v + 1));
    const inner = lift(t.a, top, v);
    if (inner) return add(head, collapse(t.v, inner));
  }
  return null;
}

/** Returns D_v of a normal term as a normal principal term: past a plateau, D_v of the least term above with G_v below it. */
function collapse(v: number, a: B): B {
  let b = a;
  for (let next = lift(b, b, v); next !== null; next = lift(b, b, v)) b = next;
  return psi(v, b);
}

/** Returns the value of any term, its sums read as natural sums, in Buchholz normal form. */
export function norm(b: B): B {
  let out: B = ZERO;
  for (const t of b) out = natAdd(out, [{ ...collapse(t.v, norm(t.a))[0], n: t.n }]);
  return out;
}

/** Returns the highest label in a term. */
export function topLabel(b: B): number {
  let top = 0;
  for (const t of b) top = Math.max(top, t.v, topLabel(t.a));
  return top;
}

/** Relabels every Ω_(ν+1) neck with ν ≥ 1 as Ω_ν, keeping every node. */
export function lower(b: B): B {
  let out: B = ZERO;
  for (const t of b) out = natAdd(out, [{ v: t.v > 1 ? t.v - 1 : t.v, a: lower(t.a), n: t.n }]);
  return out;
}

/** Label code of ω; the code ω + k stands for the label ω + k. */
export const OMEGA_LABEL = 128;

/** Formats a label code as an ordinal. */
export function labelHtml(v: number): string {
  return v < OMEGA_LABEL ? String(v) : v === OMEGA_LABEL ? "ω" : `ω+${v - OMEGA_LABEL}`;
}

const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

/** Formats Ω of a label code as plain text, with subscript digits for finite labels. */
export function bigText(v: number): string {
  if (v === 1) return "Ω";
  return v < OMEGA_LABEL ? `Ω${String(v).replace(/\d/g, (d) => SUBSCRIPT[Number(d)])}` : `Ω${labelHtml(v)}`;
}

function bigHtml(v: number): string {
  return v === 1 ? "Ω" : `Ω<sub>${labelHtml(v)}</sub>`;
}

function powHtml(base: string, e: B, depth: number): string {
  return e.length === 1 && e[0].v === 0 && e[0].a.length === 0 && e[0].n === 1 ? base : `${base}<sup>${termHtml(e, depth - 1)}</sup>`;
}

/** Formats D_v(a) as a collapse, or as a power of Ω_v or ω. */
function summandHtml(v: number, a: B, depth: number): string {
  if (a.some((s) => s.v > v)) return `ψ${v > 0 ? `<sub>${labelHtml(v)}</sub>` : ""}(${termHtml(a, depth - 1)})`;
  if (v === 0) return powHtml("ω", a, depth);
  let e: B = ONE;
  let low: B = ZERO;
  for (const s of a) {
    if (s.v < v) low = add(low, [s]);
    else e = add(e, mul(s.a.some((x) => x.v > v) ? psi(v, s.a) : omegaPow(s.a), nat(s.n)));
  }
  const factor = low.length > 0 ? omegaPow(low)[0] : null;
  return powHtml(bigHtml(v), e, depth) + (factor ? summandHtml(factor.v, factor.a, depth) : "");
}

/** Formats a term in Buchholz notation with powers of Ω and ω; slots nested past depth read "…". */
export function termHtml(b: B, depth = Infinity): string {
  if (b.length === 0) return "0";
  if (depth <= 0) return "…";
  return b.map((t) => (t.v === 0 && t.a.length === 0 ? String(t.n) : summandHtml(t.v, t.a, depth) + (t.n > 1 ? String(t.n) : ""))).join("+");
}

/** Formats a term as written: a collapse outside normal form stays ψ of its written argument. */
export function writtenHtml(b: B, depth = Infinity): string {
  if (b.length === 0) return "0";
  if (depth <= 0) return "…";
  return b
    .map((t) => {
      if (t.v === 0 && t.a.length === 0) return String(t.n);
      const one = normal([{ v: t.v, a: t.a, n: 1 }]) ? summandHtml(t.v, t.a, depth) : `ψ${t.v > 0 ? `<sub>${labelHtml(t.v)}</sub>` : ""}(${writtenHtml(t.a, depth - 1)})`;
      return one + (t.n > 1 ? String(t.n) : "");
    })
    .join("+");
}
