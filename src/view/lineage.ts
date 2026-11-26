import { VIEW } from "../config";
import type { TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const TABLE = 1024;
const TWO32 = 4294967296;

function mix(a: number, b: number): number {
  let h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

class Frame {
  count = 0;
  readonly parent = new Int16Array(MAX);
  readonly key = new Int32Array(MAX);
  readonly sig = new Int32Array(MAX);
  readonly times = new Float64Array(MAX);
  readonly first = new Int16Array(MAX);
  readonly next = new Int16Array(MAX);
  readonly ord = new Int16Array(MAX);
  readonly pair = new Int16Array(MAX);

  /** Links children in order and hashes each subtree with its kinds and copy counts. */
  read(buf: TreeBuf): void {
    const n = buf.count;
    this.count = n;
    const { parent, first, next, ord, sig, times } = this;
    for (let i = 0; i < n; i++) {
      parent[i] = buf.parent[i];
      times[i] = buf.times[i];
      first[i] = -1;
      ord[i] = 0;
    }
    for (let i = n - 1; i > 0; i--) {
      next[i] = first[parent[i]];
      first[parent[i]] = i;
    }
    for (let i = n - 1; i >= 0; i--) {
      const t = times[i];
      let h = mix(buf.kind[i] + 1, (t % TWO32) | 0);
      h = mix(h, (Math.floor(t / TWO32) % TWO32) | 0);
      for (let c = first[i], k = 0; c >= 0; c = next[c], k++) {
        ord[c] = k;
        h = mix(h, sig[c]);
      }
      sig[i] = h;
    }
  }

  /** Returns the k-th child of i, or -1. */
  kid(i: number, k: number): number {
    let c = this.first[i];
    for (; c >= 0 && k > 0; k--) c = this.next[c];
    return c;
  }
}

/** Carries node identity across duel frames: kept and shortened necks keep their keys, regrown copies split from a sibling, and removed nodes may merge into a grown sibling. */
export class Lineage {
  /** For each node of the last carried frame, the node it splits from, or -1. */
  readonly src = new Int16Array(MAX);
  private prev = new Frame();
  private cur = new Frame();
  private readonly cut = new Uint8Array(MAX);
  private readonly oldKids = new Int16Array(MAX);
  private readonly newKids = new Int16Array(MAX);
  private readonly mergeKey = new Int32Array(TABLE);
  private readonly mergeTo = new Int16Array(TABLE);
  private readonly mergeAt = new Uint32Array(TABLE);
  private stamp = 0;
  private serial = 0;

  /** Forgets the previous frame, so the next frame keeps its own keys. */
  reset(): void {
    this.prev.count = 0;
  }

  /** Rekeys buf against the previous frame; cut is the previous frame's index of the head just cut, or -1. */
  carry(buf: TreeBuf, cut: number): void {
    const cur = this.cur;
    const old = this.prev;
    cur.read(buf);
    const n = cur.count;
    this.src.fill(-1, 0, n);
    this.stamp++;
    if (old.count === 0 || n === 0) {
      for (let i = 0; i < n; i++) cur.key[i] = buf.key[i];
      return this.swap();
    }
    this.cut.fill(0, 0, old.count);
    for (let a = cut; a > 0 && a < old.count; a = old.parent[a]) this.cut[a] = 1;
    cur.pair.fill(-1, 0, n);
    old.pair.fill(-1, 0, old.count);
    cur.pair[0] = 0;
    old.pair[0] = 0;
    for (let i = 0; i < n; i++) if (cur.pair[i] >= 0) this.matchKids(i, cur.pair[i]);
    for (let i = 0; i < n; i++) {
      const o = cur.pair[i];
      cur.key[i] = o >= 0 ? old.key[o] : this.freshKey();
      buf.key[i] = cur.key[i];
    }
    for (let i = 1; i < n; i++) {
      if (cur.pair[i] >= 0) continue;
      const p = cur.parent[i];
      if (cur.pair[p] >= 0) this.src[i] = this.sourceOf(i);
      else if (this.src[p] >= 0) this.src[i] = cur.kid(this.src[p], cur.ord[i]);
    }
    for (let o = 1; o < old.count; o++) {
      if (old.pair[o] >= 0) continue;
      const np = old.pair[old.parent[o]];
      if (np >= 0) this.setMerge(old.key[o], this.grownNear(np, old.ord[o]));
    }
    this.swap();
  }

  /** Returns the node a removed node's key merges into, or -1. */
  mergeOf(key: number): number {
    for (let h = key & (TABLE - 1); ; h = (h + 1) & (TABLE - 1)) {
      if (this.mergeAt[h] !== this.stamp) return -1;
      if (this.mergeKey[h] === key) return this.mergeTo[h];
    }
  }

  /** Pairs the children of matched nodes: equal subtrees first in order, then the rest in order; the cut path is never paired as equal. */
  private matchKids(ni: number, oi: number): void {
    const { cur, prev: old, oldKids, newKids } = this;
    let k = 0;
    for (let c = cur.first[ni]; c >= 0; c = cur.next[c]) newKids[k++] = c;
    let m = 0;
    for (let c = old.first[oi]; c >= 0; c = old.next[c]) oldKids[m++] = c;
    for (let a = 0; a < k; a++) {
      const c = newKids[a];
      for (let b = 0; b < m; b++) {
        const o = oldKids[b];
        if (old.pair[o] >= 0 || this.cut[o] || old.sig[o] !== cur.sig[c]) continue;
        cur.pair[c] = o;
        old.pair[o] = c;
        break;
      }
    }
    for (let a = 0, b = 0; a < k; a++) {
      const c = newKids[a];
      if (cur.pair[c] >= 0) continue;
      while (b < m && old.pair[oldKids[b]] >= 0) b++;
      if (b === m) break;
      cur.pair[c] = oldKids[b];
      old.pair[oldKids[b]] = c;
      b++;
    }
  }

  /** Returns the kept sibling equal to a new copy, preferring the shortened cut neck, then the nearest. */
  private sourceOf(i: number): number {
    const cur = this.cur;
    let best = -1;
    let bestScore = Infinity;
    for (let c = cur.first[cur.parent[i]]; c >= 0; c = cur.next[c]) {
      const o = cur.pair[c];
      if (o < 0 || cur.sig[c] !== cur.sig[i]) continue;
      const score = Math.abs(cur.ord[c] - cur.ord[i]) - (this.cut[o] ? MAX : 0);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  /** Returns the child of new node p nearest sibling position at whose copy count grew, or -1. */
  private grownNear(p: number, at: number): number {
    const { cur, prev: old } = this;
    let best = -1;
    let bestD = Infinity;
    for (let c = cur.first[p]; c >= 0; c = cur.next[c]) {
      const o = cur.pair[c];
      const grew = o >= 0 ? cur.times[c] > old.times[o] : cur.times[c] > 1;
      const d = Math.abs(cur.ord[c] - at);
      if (grew && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private setMerge(key: number, to: number): void {
    if (to < 0) return;
    let h = key & (TABLE - 1);
    while (this.mergeAt[h] === this.stamp) h = (h + 1) & (TABLE - 1);
    this.mergeAt[h] = this.stamp;
    this.mergeKey[h] = key;
    this.mergeTo[h] = to;
  }

  private freshKey(): number {
    return mix(0x2f6b1d35, ++this.serial);
  }

  private swap(): void {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
  }
}
