import { VIEW } from "../config";
import type { Ord } from "../math/ordinal";
import type { PNode } from "../math/psi";

const MAX = VIEW.maxNodes;
const EXACT = 2 ** 53;
const EXTRA_CAP = 24;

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
  readonly badge = new Float64Array(MAX);
  readonly angle = new Float32Array(MAX);
  readonly length = new Float32Array(MAX);
  readonly radius = new Float32Array(MAX);
  readonly thick = new Float32Array(MAX);
  private readonly cursor = new Float32Array(MAX);
  private readonly share = new Float32Array(MAX);
  private readonly rank = new Uint16Array(MAX);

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
    this.badge[i] = 0;
    return i;
  }

  child(parent: number, kind: number): number {
    if (this.depth[parent] >= 60) return -1;
    return this.push(parent, kind, mix(this.key[parent], this.kids[parent]++));
  }

  /** Computes rest angles, neck lengths and radii from the tree shape. */
  layout(): void {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      this.weight[i] = 1;
      this.height[i] = 0;
      this.share[i] = 0;
      this.cursor[i] = 0;
      this.rank[i] = 0;
    }
    for (let i = n - 1; i > 0; i--) {
      const p = this.parent[i];
      this.weight[p] += this.weight[i];
      this.height[p] = Math.max(this.height[p], this.height[i] + 1);
      this.share[p] += Math.pow(this.weight[i], 0.7);
    }
    this.angle[0] = 0;
    this.length[0] = 0;
    this.radius[0] = VIEW.bodyRadius;
    this.thick[0] = 0;
    for (let i = 1; i < n; i++) {
      const p = this.parent[i];
      const d = this.depth[i];
      const k = this.kids[p];
      const spread = VIEW.spread[Math.min(d - 1, VIEW.spread.length - 1)] * ((k - 1) / (k + 1.5));
      const share = Math.pow(this.weight[i], 0.7);
      this.angle[i] = k > 1 ? -spread / 2 + (spread * (this.cursor[p] + share / 2)) / this.share[p] : 0;
      this.cursor[p] += share;
      const shrink = Math.max(0.3, Math.pow(VIEW.neckShrink, d - 1));
      const stagger = k > 2 ? (this.rank[p]++ % 2 === 0 ? 1.1 : 0.86) : 1;
      const len = VIEW.neckLength * shrink * stagger * (0.62 + 0.3 * Math.min(3, this.height[i]) + (d === 1 ? 0.3 : 0));
      this.length[i] = len;
      const arc = k > 1 ? (len * spread * share) / this.share[p] : 1e9;
      const base = this.height[i] === 0 ? VIEW.headRadius * Math.pow(0.92, d - 1) : 6 * shrink;
      this.radius[i] = Math.max(2.2, Math.min(base, arc * 0.8));
      const wide = (6 + 3.5 * Math.log2(1 + this.weight[i])) * Math.max(0.5, shrink);
      this.thick[i] = Math.max(1.6, this.height[i] === 0 ? this.radius[i] * 0.8 : Math.min(arc * 0.5, wide));
    }
  }
}

function digits(buf: TreeBuf, parent: number, n: number, base: number, extra: number): void {
  let rest = Math.floor(n + 1e-9);
  const noise = n >= EXACT ? n * 2 ** -50 : 0;
  while (rest >= 1 && rest > noise && !buf.truncated) {
    if (rest < base) {
      for (let i = 0; i < rest; i++) buf.child(parent, 0);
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
  const cap = Math.min(extra, EXTRA_CAP);
  for (let i = 0; i < cap; i++) buf.child(parent, 0);
}

export function buildNumber(buf: TreeBuf, ord: number, over: number, base: number): void {
  const root = buf.reset();
  digits(buf, root, ord, base, over);
  buf.layout();
}

function terms(buf: TreeBuf, parent: number, ord: Ord, cap: number): void {
  for (const t of ord) {
    const copies = Math.min(t.coef, cap);
    for (let i = 0; i < copies; i++) {
      const k = buf.child(parent, 0);
      if (k < 0) return;
      if (i === copies - 1 && t.coef > cap) buf.badge[k] = t.coef;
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
  buf.layout();
}
