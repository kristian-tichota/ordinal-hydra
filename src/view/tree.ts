import { VIEW } from "../config";
import type { Ord } from "../math/ordinal";
import type { PNode } from "../math/psi";
import { Folder } from "./fold";
import { FanLayout } from "./layout";

const MAX = VIEW.maxNodes;
const MAX_DEPTH = 60;
const ROOT_KEY = 0x51ed270b;
const F32_MAX = 3e38;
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

/** Flat hydra tree in typed arrays: grown, folded to a head cap, then laid out. */
export class TreeBuf {
  count = 0;
  truncated = false;
  focus = -1;
  readonly parent = new Int16Array(MAX);
  readonly depth = new Uint8Array(MAX);
  readonly kind = new Uint8Array(MAX);
  readonly key = new Int32Array(MAX);
  readonly kids = new Uint16Array(MAX);
  readonly times = new Float32Array(MAX);
  readonly mult = new Float32Array(MAX);
  readonly angle = new Float32Array(MAX);
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  readonly radius = new Float32Array(MAX);
  readonly thick = new Float32Array(MAX);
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
    this.times[i] = 1;
    this.mult[i] = 1;
    return i;
  }

  /** Appends a child standing for copies identical subtrees; returns -1 when full. */
  child(parent: number, kind: number, copies = 1): number {
    if (this.depth[parent] >= MAX_DEPTH) return -1;
    const i = this.push(parent, kind, childKey(this.key[parent], this.kids[parent]++));
    if (i >= 0) this.mult[i] = Math.min(copies, F32_MAX);
    return i;
  }

  fold(cap: number): void {
    this.folder.fold(this, cap);
  }

  layout(): void {
    this.fan.place(this);
  }
}

function finish(buf: TreeBuf): void {
  buf.fold(VIEW.headCap);
  buf.layout();
}

function addDigits(buf: TreeBuf, parent: number, n: number, base: number, extra: number): void {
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
    for (let i = 0; i < c; i++) {
      const k = buf.child(parent, PLAIN);
      if (k < 0) return;
      addDigits(buf, k, e, base, 0);
    }
    rest -= c * p;
  }
  if (heads > LOOSE_HEADS) buf.child(parent, PLAIN, heads);
  else for (let i = 0; i < heads; i++) buf.child(parent, PLAIN);
}

function addTerms(buf: TreeBuf, parent: number, ord: Ord, cap: number): void {
  for (const t of ord) {
    const many = t.coef > cap;
    for (let i = 0, n = many ? 1 : t.coef; i < n; i++) {
      const k = buf.child(parent, PLAIN, many ? t.coef : 1);
      if (k < 0) return;
      addTerms(buf, k, t.exp, cap);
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

/** Returns the last node of the first root subtree when largestFirst, else the last node. */
function nextCut(buf: TreeBuf, largestFirst: boolean): number {
  if (buf.count <= 1) return -1;
  if (largestFirst) for (let i = 2; i < buf.count; i++) if (buf.parent[i] === 0) return i - 1;
  return buf.count - 1;
}

/** Builds the hydra of ord written in base, with over extra heads on the root. */
export function buildNumber(buf: TreeBuf, ord: number, over: number, base: number): void {
  addDigits(buf, buf.reset(), ord, base, over);
  finish(buf);
}

/** Builds a duel frame; focus marks the head that the next blow cuts. */
export function buildOrd(buf: TreeBuf, ord: Ord, cap: number, largestFirst: boolean): void {
  addTerms(buf, buf.reset(), ord, cap);
  buf.focus = nextCut(buf, largestFirst);
  finish(buf);
}

/** Builds a Buchholz hydra; largestFirst marks the head the next blow cuts. */
export function buildPsi(buf: TreeBuf, tree: PNode, largestFirst?: boolean): void {
  addPsi(buf, buf.reset(), tree);
  if (largestFirst !== undefined) buf.focus = nextCut(buf, largestFirst);
  finish(buf);
}
