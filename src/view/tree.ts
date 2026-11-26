import { VIEW } from "../config";
import type { Ord } from "../math/ordinal";
import type { PNode } from "../math/psi";
import { Folder } from "./fold";
import { FanLayout } from "./layout";

const MAX = VIEW.maxNodes;
const MAX_DEPTH = 60;
const ROOT_KEY = 0x51ed270b;
const EXACT = 2 ** 53;
const NOISE = 2 ** -50;
const LOOSE_HEADS = 24;

export const PLAIN = 0;
export const OMEGA = 1;
export const BHO = 2;

function childKey(parentKey: number, index: number): number {
  let h = Math.imul(parentKey ^ (index + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

function multHash(n: number): number {
  const lo = n >>> 0;
  const hi = Math.floor(n / 4294967296) >>> 0;
  return hi === 0 ? lo | 0 : childKey(lo | 0, hi | 0);
}

/** Flat hydra tree in typed arrays: grown, folded to a head cap, then laid out. */
export class TreeBuf {
  count = 0;
  truncated = false;
  focus = -1;
  /** Whether the last fold showed extra copies of a focus run. */
  lifted = false;
  readonly parent = new Int16Array(MAX);
  readonly depth = new Uint8Array(MAX);
  readonly kind = new Uint8Array(MAX);
  readonly key = new Int32Array(MAX);
  readonly kids = new Uint16Array(MAX);
  readonly times = new Float64Array(MAX);
  /** Whether a drawn end stands for a hidden subtree. */
  readonly stub = new Uint8Array(MAX);
  readonly mult = new Float64Array(MAX);
  readonly angle = new Float32Array(MAX);
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  readonly radius = new Float32Array(MAX);
  readonly thick = new Float32Array(MAX);
  /** Order in which each node joined its run of identical siblings. */
  readonly rank = new Int16Array(MAX);
  /** Hash of each subtree's shape, including descendant copy counts. */
  readonly shape = new Int32Array(MAX);
  private readonly first = new Int16Array(MAX);
  private readonly next = new Int16Array(MAX);
  private readonly perm = new Int16Array(MAX);
  private readonly folder = new Folder();
  private readonly fan = new FanLayout();

  /** Empties the tree down to its root and returns the root index. */
  reset(): number {
    this.count = 0;
    this.truncated = false;
    this.focus = -1;
    return this.push(-1, PLAIN, ROOT_KEY);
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
    this.stub[i] = 0;
    this.times[i] = 1;
    this.mult[i] = 1;
    return i;
  }

  /** Appends a child standing for copies identical subtrees; returns -1 when full. */
  child(parent: number, kind: number, copies = 1): number {
    if (this.depth[parent] >= MAX_DEPTH) return -1;
    const i = this.push(parent, kind, 0);
    if (i < 0) return -1;
    this.kids[parent]++;
    this.mult[i] = copies;
    return i;
  }

  /** Hashes subtree shapes and keys each node by its parent's key and its rank within its run, or by its sibling position. */
  rekey(byPlace = false): void {
    const n = this.count;
    const { parent, first, next, shape, key, rank, mult } = this;
    for (let i = 0; i < n; i++) first[i] = -1;
    for (let i = n - 1; i > 0; i--) {
      const p = parent[i];
      next[i] = first[p];
      first[p] = i;
    }
    for (let p = n - 1; p >= 0; p--) {
      let h = this.kind[p] + 1;
      for (let c = first[p]; c >= 0; ) {
        const sh = shape[c];
        let total = 0;
        for (; c >= 0 && shape[c] === sh; c = next[c]) total += mult[c];
        h = childKey(h, total === 1 ? sh : childKey(sh ^ 0x5bd1e995, multHash(total)));
      }
      shape[p] = h;
    }
    for (let p = 0; p < n; p++) {
      for (let c = first[p], at = 0; c >= 0; ) {
        const sh = shape[c];
        let size = 0;
        for (let d = c; d >= 0 && shape[d] === sh; d = next[d]) size++;
        if (byPlace) {
          for (let q = 0; q < size; q++, at++, c = next[c]) {
            rank[c] = q;
            key[c] = childKey(childKey(key[p], this.kind[c]), at);
          }
          continue;
        }
        let occ = 0;
        for (let e = first[p]; e !== c; ) {
          const esh = shape[e];
          if (esh === sh) occ++;
          while (e !== c && shape[e] === esh) e = next[e];
        }
        const runKey = childKey(childKey(key[p], sh), occ);
        this.shuffle(runKey, size);
        for (let q = 0; q < size; q++, c = next[c]) {
          rank[c] = this.perm[q];
          key[c] = childKey(runKey, rank[c]);
        }
      }
    }
  }

  /** Returns the head the next blow cuts: the newest copy down the first or last root run, then down last runs. */
  nextCut(largestFirst: boolean): number {
    if (this.count <= 1) return -1;
    const { first, next, shape, rank } = this;
    let node = 0;
    for (let top = largestFirst; first[node] >= 0; top = false) {
      let pick = first[node];
      for (let c = first[node]; c >= 0; ) {
        pick = c;
        let d = c;
        for (; d >= 0 && shape[d] === shape[c]; d = next[d]) if (rank[d] > rank[pick]) pick = d;
        if (top) break;
        c = d;
      }
      node = pick;
    }
    return node;
  }

  /** Fills perm[0, size) with join orders: the j-th copy lands at a seeded position among the first j. */
  private shuffle(seed: number, size: number): void {
    const perm = this.perm;
    for (let j = 0; j < size; j++) {
      const at = (childKey(seed, j) >>> 0) % (j + 1);
      perm.copyWithin(at + 1, at, j);
      perm[at] = j;
    }
  }

  fold(cap: number, expand = false, lift = 0): void {
    this.lifted = this.folder.fold(this, cap, expand, lift);
  }

  layout(): void {
    this.fan.place(this);
  }
}

function finish(buf: TreeBuf, largestFirst?: boolean, byPlace = false, lift = 0): void {
  buf.rekey(byPlace);
  if (largestFirst !== undefined) buf.focus = buf.nextCut(largestFirst);
  buf.fold(VIEW.headCap, largestFirst !== undefined, lift);
  buf.layout();
}

function addDigits(buf: TreeBuf, parent: number, n: number, base: number, extra: number, lump: number): void {
  let rest = Math.floor(n + 1e-9);
  const noise = n >= EXACT ? n * NOISE : 0;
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
    for (let i = 0, copies = e === lump ? 1 : c; i < copies; i++) {
      const k = buf.child(parent, PLAIN, e === lump ? c : 1);
      if (k < 0) return;
      addDigits(buf, k, e, base, 0, -1);
    }
    rest -= c * p;
  }
  if (heads > (lump === 0 ? 1 : LOOSE_HEADS)) buf.child(parent, PLAIN, heads);
  else for (let i = 0; i < heads; i++) buf.child(parent, PLAIN);
}

function ordNodes(ord: Ord, cap: number, limit: number): number {
  let sum = 0;
  for (let j = 0; j < ord.length; j++) {
    const t = ord[j];
    const reps = t.coef > cap ? 1 : t.coef;
    const sub = 1 + ordNodes(t.exp, cap, limit);
    sum += reps * sub;
    if (sum > limit) return sum;
  }
  return sum;
}

function addTerms(buf: TreeBuf, parent: number, ord: Ord, cap: number, at = -1, drawn = -1, compact = false): void {
  for (let j = 0; j < ord.length; j++) {
    const t = ord[j];
    const many = j !== at && (t.coef > cap || (compact && t.coef > 1));
    for (let i = 0, n = j === at ? drawn : many ? 1 : t.coef; i < n; i++) {
      const k = buf.child(parent, PLAIN, many ? t.coef : 1);
      if (k < 0) return;
      addTerms(buf, k, t.exp, cap, -1, -1, compact);
    }
  }
}

function addPsi(buf: TreeBuf, parent: number, node: PNode): void {
  for (const kid of node.kids) {
    const k = buf.child(parent, kid.label, kid.copies ?? 1);
    if (k < 0) return;
    addPsi(buf, k, kid);
  }
}

/** Builds the hydra of ord written in base, with over extra heads on the root; the root run of exponent lump shows as one counted head. */
export function buildNumber(buf: TreeBuf, ord: number, over: number, base: number, lump = -1): void {
  addDigits(buf, buf.reset(), ord, base, over, lump);
  finish(buf);
}

/** Builds a duel frame; focus marks the head that the next blow cuts; drawn copies of the run under the blade show singly unless negative; the focus run at depth lift shows a few more copies. */
export function buildOrd(buf: TreeBuf, ord: Ord, cap: number, largestFirst: boolean, drawn = -1, lift = 0): void {
  const compact = drawn < 0 && ordNodes(ord, cap, MAX - 32) > MAX - 32;
  addTerms(buf, buf.reset(), ord, cap, drawn < 0 ? -1 : largestFirst ? 0 : ord.length - 1, drawn, compact);
  finish(buf, largestFirst, false, lift);
}

/** Builds a Buchholz hydra keyed by sibling position; largestFirst marks the head the next blow cuts; the focus run at depth lift shows a few more copies. */
export function buildPsi(buf: TreeBuf, tree: PNode, largestFirst?: boolean, lift = 0): void {
  addPsi(buf, buf.reset(), tree);
  finish(buf, largestFirst, true, lift);
}
