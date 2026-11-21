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
  for (let i = 0; i < a.length && i < b.length; i++) {
    const c = cmpTerm(a[i], b[i]);
    if (c !== 0) return c;
    if (a[i].n !== b[i].n) return a[i].n - b[i].n;
  }
  return a.length - b.length;
}

/** Returns the ordinal sum a + b, absorbing summands of a below the lead of b. */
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
