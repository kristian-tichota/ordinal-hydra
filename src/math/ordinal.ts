export interface Term {
  readonly exp: Ord;
  readonly coef: number;
}

export type Ord = readonly Term[];

export type Tree = Tree[];

export const ZERO: Ord = [];
export const ONE: Ord = [{ exp: ZERO, coef: 1 }];
export const OMEGA: Ord = [{ exp: ONE, coef: 1 }];

export function nat(n: number): Ord {
  return n > 0 ? [{ exp: ZERO, coef: n }] : ZERO;
}

export function omegaPow(exp: Ord, coef = 1): Ord {
  return coef > 0 ? [{ exp, coef }] : ZERO;
}

export function isZero(a: Ord): boolean {
  return a.length === 0;
}

export function isSucc(a: Ord): boolean {
  return a.length > 0 && a[a.length - 1].exp.length === 0;
}

function isLimit(a: Ord): boolean {
  return a.length > 0 && a[a.length - 1].exp.length > 0;
}

export function isOne(a: Ord): boolean {
  return a.length === 1 && a[0].exp.length === 0 && a[0].coef === 1;
}

export function finiteValue(a: Ord): number | null {
  if (a.length === 0) return 0;
  return a.length === 1 && a[0].exp.length === 0 ? a[0].coef : null;
}

export function cmp(a: Ord, b: Ord): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const e = cmp(a[i].exp, b[i].exp);
    if (e !== 0) return e;
    if (a[i].coef !== b[i].coef) return a[i].coef < b[i].coef ? -1 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

export function add(a: Ord, b: Ord): Ord {
  if (b.length === 0) return a;
  const lead = b[0];
  const out: Term[] = [];
  for (const t of a) {
    const c = cmp(t.exp, lead.exp);
    if (c > 0) out.push(t);
    else if (c === 0) {
      out.push({ exp: lead.exp, coef: t.coef + lead.coef });
      return out.concat(b.slice(1));
    } else break;
  }
  return out.concat(b);
}

/** Returns the natural sum, which merges both term lists in decreasing order. */
export function natSum(a: Ord, b: Ord): Ord {
  const out: Term[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const c = i >= a.length ? -1 : j >= b.length ? 1 : cmp(a[i].exp, b[j].exp);
    if (c > 0) out.push(a[i++]);
    else if (c < 0) out.push(b[j++]);
    else out.push({ exp: a[i].exp, coef: a[i++].coef + b[j++].coef });
  }
  return out;
}

export function mulNat(a: Ord, k: number): Ord {
  if (k <= 0 || a.length === 0) return ZERO;
  return [{ exp: a[0].exp, coef: a[0].coef * k }, ...a.slice(1)];
}

function dropLast(a: Ord): Term[] {
  const last = a[a.length - 1];
  const rest = a.slice(0, -1);
  if (last.coef > 1) rest.push({ exp: last.exp, coef: last.coef - 1 });
  return rest;
}

export function pred(a: Ord): Ord {
  if (!isSucc(a)) throw new Error("pred of a non-successor");
  return dropLast(a);
}

/** Returns the n-th element of the Wainer fundamental sequence of a limit ordinal. */
export function fund(a: Ord, n: number): Ord {
  if (!isLimit(a)) throw new Error("fund of a non-limit");
  const exp = a[a.length - 1].exp;
  const rest = dropLast(a);
  if (isSucc(exp)) {
    if (n > 0) rest.push({ exp: pred(exp), coef: n });
  } else {
    rest.push({ exp: fund(exp, n), coef: 1 });
  }
  return rest;
}

export function hydraStep(a: Ord, n: number): { ord: Ord; n: number } {
  return isSucc(a) ? { ord: pred(a), n: n + 1 } : { ord: fund(a, n), n };
}

const EXACT_LIMIT = 2 ** 53;

/** Converts a hereditary base-b integer to its ordinal with base replaced by omega. */
export function fromInt(n: number, base: number, maxTerms = 64): Ord {
  const terms: Term[] = [];
  let rest = Math.floor(n + 1e-9);
  const noise = n >= EXACT_LIMIT ? n * 2 ** -50 : 0;
  while (rest >= 1 && rest > noise && terms.length < maxTerms) {
    if (rest < base) {
      terms.push({ exp: ZERO, coef: rest });
      break;
    }
    let e = 0;
    let p = 1;
    if (rest < EXACT_LIMIT) {
      while (p * base <= rest) {
        p *= base;
        e++;
      }
    } else {
      e = Math.floor(Math.log(rest) / Math.log(base) + 1e-9);
      p = Math.pow(base, e);
      if (p > rest) p = Math.pow(base, --e);
    }
    const c = Math.max(1, Math.min(base - 1, Math.floor(rest / p + 1e-9)));
    terms.push({ exp: fromInt(e, base), coef: c });
    rest -= c * p;
  }
  return terms;
}

/** Parses CNF text such as "w^(w+1)*2+w^3+5", with w for ω. */
export function parseOrd(src: string): Ord {
  let i = 0;
  const digits = (): number => {
    let s = "";
    while (/[0-9]/.test(src[i] ?? "")) s += src[i++];
    return Number(s);
  };
  const atom = (): Ord => {
    if (src[i] === "(") {
      i++;
      const e = sum();
      i++;
      return e;
    }
    if (src[i] === "w") {
      i++;
      if (src[i] !== "^") return OMEGA;
      i++;
      return omegaPow(atom());
    }
    return nat(digits());
  };
  const term = (): Ord => {
    let a = atom();
    while (src[i] === "*") {
      i++;
      a = mulNat(a, digits());
    }
    return a;
  };
  const sum = (): Ord => {
    let out = term();
    while (src[i] === "+") {
      i++;
      out = add(out, term());
    }
    return out;
  };
  return sum();
}

/** Evaluates the ordinal with omega replaced by k. */
export function evalAt(a: Ord, k: number): number {
  let sum = 0;
  for (const t of a) sum += t.coef * Math.pow(k, evalAt(t.exp, k));
  return sum;
}

/** Returns the smallest ordinal valid in the base whose OP value reaches x. */
export function ceilOrd(x: number, b: number): Ord {
  if (x <= 0) return [];
  if (x < b) return nat(Math.ceil(x));
  if (x < 10) return OMEGA;
  const e = Math.floor(Math.log10(x) + 1e-9);
  const unit = Math.pow(10, e);
  const exp = ceilOrd(e, b);
  if (evalAt(exp, 10) > e) return omegaPow(exp);
  let c = Math.floor(x / unit + 1e-9);
  const rest = x - c * unit;
  const tail = rest > unit * 1e-9 ? ceilOrd(rest, b) : [];
  if (evalAt(tail, 10) >= unit) c++;
  if (c >= b) return omegaPow(ceilOrd(e + 1, b));
  return evalAt(tail, 10) >= unit ? omegaPow(exp, c) : [...omegaPow(exp, c), ...tail];
}

export function fromTree(t: Tree): Ord {
  const values = t.map(fromTree).sort((x, y) => cmp(y, x));
  const out: Term[] = [];
  for (const v of values) {
    const last = out[out.length - 1];
    if (last && cmp(last.exp, v) === 0) out[out.length - 1] = { exp: v, coef: last.coef + 1 };
    else out.push({ exp: v, coef: 1 });
  }
  return out;
}

export function toTree(a: Ord): Tree {
  const kids: Tree = [];
  for (const t of a) for (let i = 0; i < t.coef; i++) kids.push(toTree(t.exp));
  return kids;
}

/** Cuts the rightmost head; the grandparent then holds n copies of the trimmed parent. */
export function chop(root: Tree, n: number): Tree {
  const copy = (t: Tree): Tree => t.map(copy);
  const out = copy(root);
  let grand: Tree | null = null;
  let parent = out;
  while (parent[parent.length - 1].length > 0) {
    grand = parent;
    parent = parent[parent.length - 1];
  }
  parent.pop();
  if (grand) {
    grand.pop();
    for (let i = 0; i < n; i++) grand.push(copy(parent));
  }
  return out;
}


function coefText(c: number): string {
  return c < 1e6 ? String(Math.round(c)) : c.toExponential(2).replace("e+", "e");
}

export function toText(a: Ord, maxTerms = 99): string {
  if (a.length === 0) return "0";
  const parts: string[] = [];
  for (let i = 0; i < a.length && i < maxTerms; i++) {
    const t = a[i];
    if (t.exp.length === 0) {
      parts.push(coefText(t.coef));
      continue;
    }
    let s = "ω";
    if (!isOne(t.exp)) {
      const e = toText(t.exp, maxTerms);
      s += t.exp.length === 1 && (t.exp[0].exp.length === 0 || t.exp[0].coef === 1) && !e.includes("^") ? `^${e}` : `^(${e})`;
    }
    if (t.coef > 1) s += `·${coefText(t.coef)}`;
    parts.push(s);
  }
  if (a.length > maxTerms) parts.push("…");
  return parts.join("+");
}

export function toHtml(a: Ord, maxTerms = 5, expTerms = maxTerms): string {
  if (a.length === 0) return "0";
  const parts: string[] = [];
  for (let i = 0; i < a.length && i < maxTerms; i++) {
    const t = a[i];
    if (t.exp.length === 0) {
      parts.push(coefText(t.coef));
      continue;
    }
    let s = "ω";
    if (!isOne(t.exp)) s += `<sup>${toHtml(t.exp, expTerms)}</sup>`;
    if (t.coef > 1) s += coefText(t.coef);
    parts.push(s);
  }
  if (a.length > maxTerms) parts.push("…");
  return parts.join("+");
}
