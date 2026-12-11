import { type X, type XP, ONE, ZERO, big, cmp, normal, omega, psi } from "./extended";

const E = 0;
const P = 1;
const TOP = 0;
const LABEL = 1;
const ARG = 2;

class Scan {
  s = 0;
  n = 0;
  cells = 0;
  depth = 0;
  ties = 0;
  closed = false;
  tok = new Uint8Array(0);
  role = new Uint8Array(0);
  countable = new Uint8Array(0);
  forced = new Uint8Array(0);
  start = new Int32Array(0);
  prev = new Int32Array(0);
  filled = new Uint8Array(0);
  prin = new Int32Array(0);
  labS = new Int32Array(0);
  labE = new Int32Array(0);
  early = new Int32Array(0);
  late = new Int32Array(0);
  sib = new Uint8Array(0);

  reset(s: number): void {
    if (this.tok.length < 3 * s + 8) this.grow(3 * s + 8);
    this.s = s;
    this.n = 0;
    this.cells = 0;
    this.ties = 0;
    this.closed = false;
    this.depth = 0;
    this.frame(TOP, 0, 1, 0, -1, 0, 0);
  }

  grow(cap: number): void {
    this.tok = new Uint8Array(cap);
    for (const k of ["role", "countable", "forced", "filled", "sib"] as const) this[k] = new Uint8Array(cap);
    for (const k of ["start", "prev", "prin", "labS", "labE", "early", "late"] as const) this[k] = new Int32Array(cap);
  }

  frame(role: number, start: number, countable: number, forced: number, prin: number, labS: number, labE: number): void {
    const d = this.depth++;
    this.role[d] = role;
    this.start[d] = start;
    this.countable[d] = countable;
    this.forced[d] = forced;
    this.prev[d] = -1;
    this.filled[d] = 0;
    this.prin[d] = prin;
    this.labS[d] = labS;
    this.labE[d] = labE;
  }

  tie(early: number, late: number, sib: number): void {
    const k = this.ties++;
    this.early[k] = early;
    this.late[k] = late;
    this.sib[k] = sib;
  }

  drop(k: number): void {
    const last = --this.ties;
    this.early[k] = this.early[last];
    this.late[k] = this.late[last];
    this.sib[k] = this.sib[last];
  }

  canP(): boolean {
    if (this.closed || this.cells >= this.s || this.forced[this.depth - 1]) return false;
    const { tok, early, late, n } = this;
    for (let k = 0; k < this.ties; k++) if (tok[early[k] + n - late[k]] === E) return false;
    return true;
  }

  canE(): boolean {
    return !this.closed && (this.depth > 1 || this.filled[0] === 1);
  }

  push(c: number): boolean {
    return c === P ? this.pushP() : this.pushE();
  }

  pushP(): boolean {
    if (!this.canP()) return false;
    const at = this.n++;
    this.tok[at] = P;
    this.cells++;
    const d = this.depth - 1;
    if (this.prev[d] >= 0) this.tie(this.prev[d], at, 1);
    this.frame(LABEL, at + 1, 1, this.countable[d], at, 0, 0);
    return true;
  }

  pushE(): boolean {
    if (!this.canE()) return false;
    const at = this.n++;
    const { tok, early, late, sib } = this;
    tok[at] = E;
    for (let k = this.ties - 1; k >= 0; k--) if (tok[early[k] + at - late[k]] === P) this.drop(k);
    const d = --this.depth;
    const role = this.role[d];
    if (role === TOP) {
      this.closed = true;
      return true;
    }
    if (role === LABEL) {
      this.frame(ARG, at + 1, 0, 0, this.prin[d], this.start[d], at + 1);
      this.gather();
      return true;
    }
    const start = this.start[d];
    const prin = this.prin[d];
    for (let k = this.ties - 1; k >= 0; k--) {
      if (sib[k] === 0 && late[k] === start) return false;
      if (sib[k] === 1 && late[k] === prin) this.drop(k);
    }
    this.prev[d - 1] = prin;
    this.filled[d - 1] = 1;
    return true;
  }

  gather(): void {
    const h = this.depth - 1;
    for (let k = h - 1; k > 0; k--) {
      if (this.role[k] === ARG && this.binds(k, h)) {
        this.tie(this.start[k], this.start[h], 0);
        return;
      }
    }
  }

  binds(k: number, h: number): boolean {
    const vs = this.labS[k];
    const ve = this.labE[k];
    if (ve - vs === 1) return true;
    for (let j = k + 1; j <= h; j++) if (this.role[j] !== ARG || this.below(this.labS[j], this.labE[j], vs, ve)) return false;
    return true;
  }

  below(a: number, ae: number, b: number, be: number): boolean {
    const { tok } = this;
    while (a < ae && b < be) {
      const d = tok[a++] - tok[b++];
      if (d !== 0) return d < 0;
    }
    return ae - a < be - b;
  }
}

const scan = new Scan();
let src = new Uint8Array(0);
let srcLen = 0;

function encode(t: X, cap: number): void {
  if (src.length < cap) src = new Uint8Array(cap);
  srcLen = 0;
  write(t, cap);
}

function write(t: X, cap: number): boolean {
  for (const p of t) {
    if (srcLen >= cap) return false;
    src[srcLen++] = P;
    if (!write(p.l, cap) || !write(p.a, cap)) return false;
  }
  if (srcLen >= cap) return false;
  src[srcLen++] = E;
  return true;
}

function decode(tok: Uint8Array, len: number): X {
  let at = 0;
  const read = (): X => {
    const out: XP[] = [];
    while (at < len && tok[at] === P) {
      at++;
      const l = read();
      out.push(psi(l, read()));
    }
    at++;
    return out;
  };
  return read();
}

/** Counts every node of a term, label nodes included. */
export function cells(t: X): number {
  return t.reduce((n, p) => n + 1 + cells(p.l) + cells(p.a), 0);
}

const labelled = (t: X): boolean => t.every((p) => countableTerm(p.l) && labelled(p.a));
const countableTerm = (t: X): boolean => t.every((p) => p.l.length === 0 && labelled(p.a));

/** True when t is an entry of L(s), checked without building the tape. */
export function onTape(s: number, t: X): boolean {
  return t.length > 0 && countableTerm(t) && cells(t) <= s && normal(t);
}

/** Returns the smallest entry of L(s) strictly above t, or null above the ceiling. */
export function nextEntry(s: number, t: X): X | null {
  if (s < 1) return null;
  encode(t, 3 * s + 8);
  scan.reset(s);
  let flip = -1;
  for (let i = 0; i < srcLen; i++) {
    const c = src[i];
    if (c === E && scan.canP()) flip = i;
    if (!scan.push(c)) break;
  }
  if (flip < 0) return null;
  src[flip] = P;
  return decode(src, flip + 1);
}

/** Returns the largest entry of L(s) strictly below t, or null if none. */
export function prevEntry(s: number, t: X): X | null {
  if (s < 1) return null;
  encode(t, 3 * s + 8);
  scan.reset(s);
  let flip = -1;
  for (let i = 0; i < srcLen; i++) {
    const c = src[i];
    if (c === P && scan.canE()) flip = i;
    if (!scan.push(c)) break;
  }
  if (flip < 0) return null;
  scan.reset(s);
  for (let i = 0; i < flip; i++) scan.push(src[i]);
  scan.pushE();
  while (!scan.closed) if (!scan.pushP() && !scan.pushE()) return null;
  return decode(scan.tok, scan.n);
}

/** Returns the largest entry of L(s) by its closed form: 1, ω, then ψ(Ω_ceiling(s−2)). */
export function ceiling(s: number): X {
  return s < 1 ? ZERO : s === 1 ? ONE : s === 2 ? omega : [psi(ZERO, big(ceiling(s - 2)))];
}

/** Replaces every label equal to from, through labels and arguments, by to. */
export function relabel(t: X, from: X, to: X): X {
  return t.map((p) => psi(cmp(p.l, from) === 0 ? to : relabel(p.l, from, to), relabel(p.a, from, to)));
}
