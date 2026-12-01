import { VIEW } from "../config";
import { childKey } from "./num";
import type { TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const MAX_LEVELS = 65;
const FOCUS_LEAF_MAX = 10;
const FOCUS_BRANCH_MAX = 8;
const SIDE_LEAF_MAX = 6;
const SIDE_BRANCH_MAX = 5;
const LIFT = 3;

/** Caps visible ends: the focus path first, then levels breadth-first, then runs. */
export class Folder {
  private readonly leaves = new Float64Array(MAX);
  private readonly first = new Int16Array(MAX);
  private readonly next = new Int16Array(MAX);
  private readonly lead = new Int16Array(MAX);
  private readonly eldest = new Int16Array(MAX);
  private readonly run = new Float64Array(MAX);
  private readonly members = new Uint16Array(MAX);
  private readonly open = new Uint8Array(MAX);
  private readonly show = new Uint16Array(MAX);
  private readonly unit = new Int16Array(MAX);
  private readonly level = new Int16Array(MAX_LEVELS + 1);
  private readonly up = new Int16Array(MAX);
  private readonly map = new Int16Array(MAX);
  private readonly path = new Uint8Array(MAX);
  private readonly focusLead = new Uint8Array(MAX);
  private readonly chain = new Int16Array(MAX_LEVELS + 1);
  private readonly outParent = new Int16Array(MAX);
  private readonly outDepth = new Uint8Array(MAX);
  private readonly outKind = new Uint8Array(MAX);
  private readonly outKey = new Int32Array(MAX);
  private readonly outRank = new Int16Array(MAX);
  private readonly outTimes = new Float64Array(MAX);
  private readonly outStub = new Uint8Array(MAX);
  private outCount = 0;
  private levels = 0;
  private forced = 0;
  private focusLeaf = -1;
  private focusOut = -1;
  private lifted = false;
  private expand = false;

  /** Folds buf to the cap, opening the focus run; split lets a node standing for copies spread them; returns whether it folded. */
  fold(buf: TreeBuf, cap: number, expand = false, lift = 0, split = false): boolean {
    const n = buf.count;
    this.lifted = false;
    this.expand = expand;
    if (n <= 1) return false;
    this.summarize(buf, n);
    this.groupRuns(buf, n);
    this.markPath(buf, expand);
    const opened = this.openLevels(cap);
    this.splitRuns(buf, cap, opened, expand, lift, split);
    this.rewrite(buf, n);
    return this.lifted;
  }

  /** Links children and sums subtree leaves bottom-up. */
  private summarize(buf: TreeBuf, n: number): void {
    for (let i = 0; i < n; i++) {
      this.leaves[i] = 0;
      this.first[i] = -1;
      this.next[i] = -1;
      this.lead[i] = -1;
      this.eldest[i] = i;
      this.run[i] = buf.mult[i];
      this.members[i] = 1;
      this.open[i] = 0;
      this.show[i] = 1;
      this.map[i] = -1;
      this.path[i] = 0;
      this.focusLead[i] = 0;
      this.up[i] = buf.parent[i];
    }
    for (let i = n - 1; i > 0; i--) {
      const p = buf.parent[i];
      if (buf.kids[i] === 0) this.leaves[i] = 1;
      this.leaves[p] += this.leaves[i] * buf.mult[i];
      this.next[i] = this.first[p];
      this.first[p] = i;
    }
  }

  /** Marks each run of identical siblings with its lead and its eldest member. */
  private groupRuns(buf: TreeBuf, n: number): void {
    const { shape, rank } = buf;
    for (let p = 0; p < n; p++) {
      for (let c = this.first[p]; c >= 0; ) {
        let d = this.next[c];
        while (d >= 0 && shape[d] === shape[c]) {
          this.lead[d] = c;
          if (rank[d] < rank[this.eldest[c]]) this.eldest[c] = d;
          this.run[c] += buf.mult[d];
          this.members[c]++;
          d = this.next[d];
        }
        c = d;
      }
    }
  }

  /** Opens focus-path units, marks focused run leads, and reserves one drawn focus leaf. */
  private markPath(buf: TreeBuf, expand: boolean): void {
    this.forced = 0;
    this.focusLeaf = -1;
    let depth = 0;
    for (let a = buf.focus; a > 0 && depth <= MAX_LEVELS; a = buf.parent[a]) this.chain[depth++] = a;
    for (let u = 0, d = depth - 1; d >= 0; d--) {
      const a = this.chain[d];
      const lead = this.lead[a] >= 0 ? this.lead[a] : a;
      let b = this.first[u];
      for (let c = this.first[buf.parent[a]]; c !== lead && c >= 0 && b >= 0; ) {
        for (let k = this.members[c]; k > 0 && c >= 0; k--) c = this.next[c];
        for (let k = this.members[b]; k > 0 && b >= 0; k--) b = this.next[b];
      }
      if (b < 0) break;
      this.focusLead[b] = 1;
      if (d === 0) {
        if (expand && this.first[b] < 0 && this.run[b] > 1) {
          this.focusLeaf = b;
          this.forced++;
        }
        break;
      }
      u = b;
      this.path[u] = 1;
      this.forced += this.leads(u, 0) - 1;
    }
  }

  /** Appends the lead of every sibling run of p at unit[at]. */
  private leads(p: number, at: number): number {
    for (let c = this.first[p]; c >= 0; c = this.next[c]) if (this.lead[c] < 0) this.unit[at++] = c;
    return at;
  }

  /** Counts visible ends below run lead c under the current open and show choices. */
  private ends(c: number): number {
    if (!this.open[c]) return 1;
    let e = 0;
    for (let k = this.first[c]; k >= 0; k = this.next[k]) if (this.lead[k] < 0) e += this.show[k] * this.ends(k);
    return e;
  }

  /** Counts emitted tree nodes below run lead c under the current open and show choices. */
  private subNodes(c: number): number {
    if (!this.open[c]) return 1;
    let s = 1;
    for (let k = this.first[c]; k >= 0; k = this.next[k]) if (this.lead[k] < 0) s += this.show[k] * this.subNodes(k);
    return s;
  }

  /** Opens run leads level by level within cap; returns the end count. */
  private openLevels(cap: number): number {
    this.open[0] = 1;
    let end = this.leads(0, 0);
    let total = end + this.forced;
    let levels = 0;
    for (let start = 0; start < end && levels < MAX_LEVELS; levels++) {
      this.level[levels] = start;
      const from = end;
      for (let u = start; u < from; u++) {
        const c = this.unit[u];
        if (this.first[c] < 0) continue;
        const at = this.leads(c, end);
        if (!this.path[c]) {
          if (total + at - end - 1 > cap) continue;
          total += at - end - 1;
        }
        this.open[c] = 1;
        end = at;
      }
      start = from;
    }
    this.level[levels] = end;
    this.levels = levels;
    return total;
  }

  /** Expands runs deepest level first within the cap, partly opening large runs when asked. */
  private splitRuns(buf: TreeBuf, cap: number, total: number, expand: boolean, lift: number, split: boolean): void {
    let usedNodes = expand || split ? this.subNodes(0) : 0;
    const passes = expand ? 2 : 1;
    for (let l = this.levels - 1; l >= 0; l--) {
      for (let pass = 0; pass < passes; pass++) {
        for (let u = this.level[l]; u < this.level[l + 1]; u++) {
          const c = this.unit[u];
          if (this.run[c] < 2) continue;
          const onFocus = this.focusLead[c] === 1;
          if (expand && (pass === 0) !== onFocus) continue;
          const exact = this.members[c] === this.run[c];
          if (!expand && !exact && !split) continue;
          const e = this.ends(c);
          if (!expand) {
            const cost = (this.run[c] - 1) * e;
            const added = split ? (this.run[c] - 1) * this.subNodes(c) : 0;
            if (total + cost > cap || usedNodes + added > MAX) continue;
            total += cost;
            usedNodes += added;
            this.show[c] = this.run[c];
            continue;
          }
          const sn = this.subNodes(c);
          const reserved = c === this.focusLeaf ? 1 : 0;
          const fitHeads = 1 + reserved + Math.floor(Math.max(0, cap - total) / e);
          const fitNodes = 1 + Math.floor(Math.max(0, MAX - usedNodes) / sn);
          const limit = exact ? this.run[c] : onFocus ? (e === 1 ? FOCUS_LEAF_MAX : FOCUS_BRANCH_MAX) : e === 1 ? SIDE_LEAF_MAX : SIDE_BRANCH_MAX;
          const fit = Math.min(Math.floor(this.run[c]), limit, fitHeads, fitNodes);
          const k = onFocus && lift > 0 && buf.depth[c] === lift ? Math.min(Math.floor(this.run[c]), Math.max(1, fit) + LIFT, fitNodes) : fit;
          if (k <= 1) continue;
          this.lifted ||= k > fit;
          total += Math.max(0, fit - 1 - reserved) * e;
          usedNodes += (k - 1) * sn;
          this.show[c] = k;
        }
      }
    }
  }

  /** Compacts the visible nodes via scratch arrays and remaps focus onto them. */
  private rewrite(buf: TreeBuf, n: number): void {
    this.outCount = 0;
    this.focusOut = -1;
    this.emit(buf, 0, 0, -1, 1, buf.focus > 0, 0, -1);
    const m = this.outCount;
    buf.count = m;
    for (let i = 0; i < m; i++) {
      buf.parent[i] = this.outParent[i];
      buf.depth[i] = this.outDepth[i];
      buf.kind[i] = this.outKind[i];
      buf.key[i] = this.outKey[i];
      buf.rank[i] = this.outRank[i];
      buf.times[i] = this.outTimes[i];
      buf.stub[i] = this.outStub[i];
    }
    for (let i = 1; i < n; i++) {
      if (this.map[i] >= 0) continue;
      const e = this.eldest[this.lead[i] >= 0 ? this.lead[i] : i];
      this.map[i] = this.map[e] >= 0 ? this.map[e] : this.map[this.up[i]];
    }
    buf.kids.fill(0, 0, m);
    for (let i = 1; i < m; i++) buf.kids[buf.parent[i]]++;
    if (buf.focus >= 0) buf.focus = this.focusOut >= 0 ? this.focusOut : this.map[buf.focus];
  }

  /** Writes node i into scratch arrays using the choices of run lead u. */
  private emit(buf: TreeBuf, i: number, u: number, out: number, copies: number, onFocus: boolean, salt: number, rankOverride: number): void {
    if (this.outCount >= MAX) return;
    const m = this.outCount++;
    const opened = this.open[u] === 1 && this.first[i] >= 0;
    if (salt === 0 && this.map[i] < 0) this.map[i] = m;
    this.outDepth[m] = buf.depth[i];
    this.outKind[m] = buf.kind[i];
    this.outKey[m] = salt === 0 ? buf.key[i] : childKey(buf.key[i], salt);
    this.outRank[m] = rankOverride >= 0 ? rankOverride : buf.rank[i];
    this.outParent[m] = out;
    this.outTimes[m] = copies * (opened || this.first[i] < 0 ? 1 : this.leaves[i]);
    this.outStub[m] = !opened && this.first[i] >= 0 ? 1 : 0;
    if (!opened) {
      if (onFocus) this.focusOut = m;
      return;
    }
    for (let a = this.first[i], b = this.first[u]; a >= 0 && b >= 0; ) {
      const hit = onFocus && this.focusLead[b] === 1;
      const shown = this.show[b];
      if (shown > 1 && this.members[a] === this.run[b] && shown === this.members[a]) {
        let newest = a;
        if (hit) {
          for (let d = a, k = this.members[a]; k > 0 && d >= 0; k--, d = this.next[d]) if (buf.rank[d] > buf.rank[newest]) newest = d;
        }
        for (let d = a, k = this.members[a]; k > 0 && d >= 0; k--, d = this.next[d]) this.emit(buf, d, b, m, buf.mult[d], hit && d === newest, salt, -1);
      } else if (shown > 1) {
        const rep = this.eldest[a];
        const baseKey = buf.key[rep] ^ salt;
        this.emit(buf, rep, b, m, this.run[b] - (shown - 1), false, salt, 0);
        for (let q = 1; q < shown - 1; q++) this.emit(buf, rep, b, m, 1, false, childKey(baseKey, q), q);
        if (this.members[a] === this.run[b]) {
          let newest = a;
          for (let d = a, k = this.members[a]; k > 0 && d >= 0; k--, d = this.next[d]) if (buf.rank[d] > buf.rank[newest]) newest = d;
          this.emit(buf, newest, b, m, 1, hit, salt, shown - 1);
        } else {
          const tipTag = this.expand ? (Math.floor(this.run[b]) % 0x7fffffff) | 0 : shown - 1;
          this.emit(buf, rep, b, m, 1, hit, childKey(baseKey, tipTag), shown - 1);
        }
      } else {
        this.emit(buf, this.eldest[a], b, m, this.run[b], hit, salt, -1);
      }
      for (let k = this.members[a]; k > 0 && a >= 0; k--) a = this.next[a];
      for (let k = this.members[b]; k > 0 && b >= 0; k--) b = this.next[b];
    }
  }
}
