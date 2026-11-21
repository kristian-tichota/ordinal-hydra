import { VIEW } from "../config";
import type { Ord } from "../math/ordinal";
import type { PNode } from "../math/psi";

const MAX = VIEW.maxNodes;
const EXACT = 2 ** 53;
const EXTRA_CAP = 24;
const RINGS = new Float32Array(64);
for (let d = 1; d < RINGS.length; d++) RINGS[d] = RINGS[d - 1] + VIEW.ring * Math.max(VIEW.ringMin, VIEW.ringShrink ** (d - 1));

function mix(a: number, b: number): number {
  let h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

export class TreeBuf {
  count = 0;
  truncated = false;
  focus = -1;
  readonly parent = new Int16Array(MAX);
  readonly depth = new Uint8Array(MAX);
  readonly kind = new Uint8Array(MAX);
  readonly key = new Int32Array(MAX);
  readonly kids = new Uint16Array(MAX);
  readonly height = new Uint8Array(MAX);
  readonly weight = new Float32Array(MAX);
  readonly angle = new Float32Array(MAX);
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  readonly radius = new Float32Array(MAX);
  readonly thick = new Float32Array(MAX);
  readonly times = new Float32Array(MAX);
  readonly mult = new Float32Array(MAX);
  private readonly cursor = new Float32Array(MAX);
  private readonly share = new Float32Array(MAX);
  private readonly leaves = new Float32Array(MAX);
  private readonly first = new Int16Array(MAX);
  private readonly next = new Int16Array(MAX);
  private readonly lead = new Int16Array(MAX);
  private readonly run = new Float32Array(MAX);
  private readonly members = new Uint16Array(MAX);
  private readonly open = new Uint8Array(MAX);
  private readonly split = new Uint8Array(MAX);
  private readonly unit = new Int16Array(MAX);
  private readonly level = new Int16Array(66);
  private readonly up = new Int16Array(MAX);
  private readonly map = new Int16Array(MAX);

  reset(): number {
    this.count = 0;
    this.truncated = false;
    this.focus = -1;
    return this.push(-1, 0, 0x51ed270b);
  }

  push(parent: number, kind: number, key: number): number {
    if (this.count >= MAX) {
      this.truncated = true;
      return -1;
    }
    const i = this.count++;
    this.parent[i] = parent;
    this.depth[i] = parent < 0 ? 0 : this.depth[parent] + 1;
    this.kind[i] = kind;
    this.key[i] = key;
    this.kids[i] = 0;
    this.times[i] = 1;
    this.mult[i] = 1;
    return i;
  }

  child(parent: number, kind: number, copies = 1): number {
    if (this.depth[parent] >= 60) return -1;
    const i = this.push(parent, kind, mix(this.key[parent], this.kids[parent]++));
    if (i >= 0) this.mult[i] = Math.min(copies, 3e38);
    return i;
  }

  private same(a: number, b: number): boolean {
    return this.weight[a] === this.weight[b] && this.leaves[a] === this.leaves[b] && this.height[a] === this.height[b] && this.kind[a] === this.kind[b];
  }

  /** Appends the first child of every identical-sibling run of p at unit[at]. */
  private reps(p: number, at: number): number {
    for (let c = this.first[p]; c >= 0; c = this.next[c]) if (this.lead[c] < 0) this.unit[at++] = c;
    return at;
  }

  /** Counts visible ends below shape node c under the current open and split choices. */
  private ends(c: number): number {
    if (!this.open[c]) return 1;
    let e = 0;
    for (let k = this.first[c]; k >= 0; k = this.next[k]) if (this.lead[k] < 0) e += (this.split[k] ? this.run[k] : 1) * this.ends(k);
    return e;
  }

  /** Caps visible ends: levels open breadth-first, then sibling runs split deepest-first; others carry ×n. */
  fold(cap: number): void {
    const n = this.count;
    if (n <= 1) return;
    for (let i = 0; i < n; i++) {
      this.weight[i] = 1;
      this.height[i] = 0;
      this.leaves[i] = 0;
      this.first[i] = -1;
      this.next[i] = -1;
      this.lead[i] = -1;
      this.run[i] = this.mult[i];
      this.members[i] = 1;
      this.open[i] = 0;
      this.split[i] = 0;
      this.map[i] = -1;
      this.up[i] = this.parent[i];
    }
    for (let i = n - 1; i > 0; i--) {
      const p = this.parent[i];
      if (this.kids[i] === 0) this.leaves[i] = 1;
      this.weight[p] += this.weight[i] * this.mult[i];
      this.leaves[p] += this.leaves[i] * this.mult[i];
      this.height[p] = Math.max(this.height[p], this.height[i] + 1);
      this.next[i] = this.first[p];
      this.first[p] = i;
    }
    for (let p = 0; p < n; p++) {
      for (let c = this.first[p]; c >= 0; ) {
        let d = this.next[c];
        while (d >= 0 && this.same(c, d)) {
          this.lead[d] = c;
          this.run[c] += this.mult[d];
          this.members[c]++;
          d = this.next[d];
        }
        c = d;
      }
    }
    this.open[0] = 1;
    let end = this.reps(0, 0);
    let total = end;
    let levels = 0;
    for (let start = 0; start < end && levels < this.level.length - 1; levels++) {
      this.level[levels] = start;
      const from = end;
      for (let u = start; u < from; u++) {
        const c = this.unit[u];
        if (this.first[c] < 0) continue;
        const at = this.reps(c, end);
        if (total + at - end - 1 > cap) continue;
        total += at - end - 1;
        this.open[c] = 1;
        end = at;
      }
      start = from;
    }
    this.level[levels] = end;
    for (let l = levels - 1; l >= 0; l--) {
      for (let u = this.level[l]; u < this.level[l + 1]; u++) {
        const c = this.unit[u];
        if (this.run[c] < 2 || this.members[c] !== this.run[c]) continue;
        const cost = (this.run[c] - 1) * this.ends(c);
        if (total + cost > cap) continue;
        total += cost;
        this.split[c] = 1;
      }
    }
    this.count = 0;
    this.emit(0, 0, -1, 1);
    for (let i = 1; i < n; i++) if (this.map[i] < 0) this.map[i] = this.map[this.lead[i] >= 0 ? this.lead[i] : this.up[i]];
    const m = this.count;
    this.kids.fill(0, 0, m);
    for (let i = 1; i < m; i++) this.kids[this.parent[i]]++;
    if (this.focus >= 0) this.focus = this.map[this.focus];
  }

  /** Writes node i at the next output index using the choices of shape node u. */
  private emit(i: number, u: number, out: number, copies: number): void {
    const m = this.count++;
    const opened = this.open[u] === 1 && this.first[i] >= 0;
    this.map[i] = m;
    this.depth[m] = this.depth[i];
    this.kind[m] = this.kind[i];
    this.key[m] = this.key[i];
    this.parent[m] = out;
    this.times[m] = copies * (opened || this.first[i] < 0 ? 1 : this.leaves[i]);
    if (!opened) return;
    for (let a = this.first[i], b = this.first[u]; a >= 0 && b >= 0; ) {
      if (this.split[b]) for (let d = a, k = this.members[a]; k > 0 && d >= 0; k--, d = this.next[d]) this.emit(d, b, m, this.mult[d]);
      else this.emit(a, b, m, this.run[b]);
      for (let k = this.members[a]; k > 0 && a >= 0; k--) a = this.next[a];
      for (let k = this.members[b]; k > 0 && b >= 0; k--) b = this.next[b];
    }
  }

  /** Places nodes on depth rings of an upward fan so that no two nodes overlap. */
  layout(): void {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      this.first[i] = -1;
      this.next[i] = -1;
      this.weight[i] = i > 0 && this.kids[i] === 0 ? this.times[i] : 0;
      this.share[i] = 0;
      this.leaves[i] = 0;
      this.run[i] = 0;
    }
    for (let i = 1; i < n; i++) if (this.kids[i] === 0) this.leaves[this.parent[i]]++;
    for (let i = n - 1; i > 0; i--) {
      const p = this.parent[i];
      if (this.kids[i] > 0) this.weight[i] *= this.times[i];
      this.weight[p] += this.weight[i];
      this.next[i] = this.first[p];
      this.first[p] = i;
    }
    this.radius[0] = VIEW.bodyRadius;
    this.thick[0] = 0;
    for (let i = n - 1; i > 0; i--) {
      const w = Math.log2(this.weight[i]);
      this.radius[i] = this.kids[i] === 0 ? VIEW.headRadius * (this.times[i] > 1 ? 1.1 : 1) : VIEW.knotRadius * Math.min(1.6, 1 + 0.12 * w);
      this.thick[i] = VIEW.neckWidth * Math.min(2.6, 1 + 0.32 * w);
      const rows = this.kids[i] === 0 && this.leaves[this.parent[i]] >= VIEW.staggerFrom ? VIEW.staggerRows : 1;
      const own = (2 * this.radius[i] + VIEW.gap) / RINGS[this.depth[i]];
      if (rows > 1) this.run[this.parent[i]] = Math.max(this.run[this.parent[i]], own * (1 - 1 / rows));
      this.share[i] += this.run[i];
      this.cursor[i] = Math.max(own / rows, this.share[i]);
      this.share[this.parent[i]] += this.cursor[i];
    }
    this.share[0] += this.run[0];
    const need = this.share[0] / (2 * VIEW.fan);
    const size = need > 1 ? Math.max(VIEW.headMin, need ** -VIEW.headShare) : 1;
    const scale = Math.max(1, need * size);
    for (let i = 0; i < n; i++) {
      this.cursor[i] *= size;
      this.share[i] *= size;
      this.run[i] *= size;
      if (i === 0) continue;
      this.radius[i] *= size;
      this.thick[i] *= Math.sqrt(size);
    }
    this.cursor[0] = 2 * VIEW.fan * scale;
    this.angle[0] = 0;
    this.x[0] = 0;
    this.y[0] = 0;
    for (let i = 0; i < n; i++) this.leaves[i] = this.leaves[i] >= VIEW.staggerFrom ? 1 : 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        const r = RINGS[this.depth[i]] * scale + this.weight[i];
        this.x[i] = Math.sin(this.angle[i]) * r;
        this.y[i] = -Math.cos(this.angle[i]) * r;
      }
      const total = this.share[i];
      if (total <= 0) continue;
      const spread = Math.min(this.cursor[i], total * (i === 0 ? VIEW.looseRoot : VIEW.loose));
      let at = this.angle[i] - spread / (2 * scale) + (this.run[i] * spread) / total / scale / 2;
      let row = 0;
      for (let c = this.first[i]; c >= 0; c = this.next[c]) {
        const a = (this.cursor[c] * spread) / total / scale;
        this.angle[c] = at + a / 2;
        at += a;
        this.cursor[c] = a * scale;
        const staggered = this.leaves[i] === 1 && this.kids[c] === 0;
        this.weight[c] = staggered ? (row++ % VIEW.staggerRows) * VIEW.staggerStep * this.radius[c] : 0;
      }
    }
  }
}

function digits(buf: TreeBuf, parent: number, n: number, base: number, extra: number): void {
  let rest = Math.floor(n + 1e-9);
  const noise = n >= EXACT ? n * 2 ** -50 : 0;
  let heads = extra;
  while (rest >= 1 && rest > noise && !buf.truncated) {
    if (rest < base) {
      heads += rest;
      break;
    }
    let e = 0;
    let p = 1;
    if (rest < EXACT) {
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
    for (let i = 0; i < c; i++) {
      const k = buf.child(parent, 0);
      if (k < 0) return;
      digits(buf, k, e, base, 0);
    }
    rest -= c * p;
  }
  if (heads > EXTRA_CAP) buf.child(parent, 0, heads);
  else for (let i = 0; i < heads; i++) buf.child(parent, 0);
}

export function buildNumber(buf: TreeBuf, ord: number, over: number, base: number): void {
  const root = buf.reset();
  digits(buf, root, ord, base, over);
  buf.fold(VIEW.headCap);
  buf.layout();
}

function terms(buf: TreeBuf, parent: number, ord: Ord, cap: number): void {
  for (const t of ord) {
    const many = t.coef > cap;
    for (let i = 0, n = many ? 1 : t.coef; i < n; i++) {
      const k = buf.child(parent, 0, many ? t.coef : 1);
      if (k < 0) return;
      terms(buf, k, t.exp, cap);
    }
  }
}

/** Builds a duel frame; focus marks the head that the next blow cuts. */
export function buildOrd(buf: TreeBuf, ord: Ord, cap: number, largestFirst: boolean): void {
  const root = buf.reset();
  terms(buf, root, ord, cap);
  buf.focus = buf.count > 1 ? buf.count - 1 : -1;
  if (largestFirst && buf.count > 1) {
    let end = buf.count;
    for (let i = 2; i < buf.count; i++) {
      if (buf.parent[i] === 0) {
        end = i;
        break;
      }
    }
    buf.focus = end - 1;
  }
  buf.fold(VIEW.headCap);
  buf.layout();
}

function nodes(buf: TreeBuf, parent: number, node: PNode): void {
  for (const kid of node.kids) {
    const k = buf.child(parent, kid.label);
    if (k < 0) return;
    nodes(buf, k, kid);
  }
}

export function buildPsi(buf: TreeBuf, tree: PNode): void {
  const root = buf.reset();
  nodes(buf, root, tree);
  buf.fold(VIEW.headCap);
  buf.layout();
}
