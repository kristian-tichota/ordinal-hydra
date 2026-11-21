import { VIEW } from "../config";
import type { TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const MAX_LEVELS = 65;

/** Caps visible ends: levels open breadth-first, then sibling runs split deepest-first; others carry ×n. */
export class Folder {
  private readonly weight = new Float32Array(MAX);
  private readonly height = new Uint8Array(MAX);
  private readonly leaves = new Float32Array(MAX);
  private readonly first = new Int16Array(MAX);
  private readonly next = new Int16Array(MAX);
  private readonly lead = new Int16Array(MAX);
  private readonly run = new Float32Array(MAX);
  private readonly members = new Uint16Array(MAX);
  private readonly open = new Uint8Array(MAX);
  private readonly split = new Uint8Array(MAX);
  private readonly unit = new Int16Array(MAX);
  private readonly level = new Int16Array(MAX_LEVELS + 1);
  private readonly up = new Int16Array(MAX);
  private readonly map = new Int16Array(MAX);
  private levels = 0;

  fold(buf: TreeBuf, cap: number): void {
    const n = buf.count;
    if (n <= 1) return;
    this.summarize(buf, n);
    this.groupRuns(buf, n);
    const opened = this.openLevels(cap);
    this.splitRuns(cap, opened);
    this.rewrite(buf, n);
  }

  /** Links children and sums subtree weight, leaves and height bottom-up. */
  private summarize(buf: TreeBuf, n: number): void {
    for (let i = 0; i < n; i++) {
      this.weight[i] = 1;
      this.height[i] = 0;
      this.leaves[i] = 0;
      this.first[i] = -1;
      this.next[i] = -1;
      this.lead[i] = -1;
      this.run[i] = buf.mult[i];
      this.members[i] = 1;
      this.open[i] = 0;
      this.split[i] = 0;
      this.map[i] = -1;
      this.up[i] = buf.parent[i];
    }
    for (let i = n - 1; i > 0; i--) {
      const p = buf.parent[i];
      if (buf.kids[i] === 0) this.leaves[i] = 1;
      this.weight[p] += this.weight[i] * buf.mult[i];
      this.leaves[p] += this.leaves[i] * buf.mult[i];
      this.height[p] = Math.max(this.height[p], this.height[i] + 1);
      this.next[i] = this.first[p];
      this.first[p] = i;
    }
  }

  private same(a: number, b: number, kind: Uint8Array): boolean {
    return this.weight[a] === this.weight[b] && this.leaves[a] === this.leaves[b] && this.height[a] === this.height[b] && kind[a] === kind[b];
  }

  /** Marks each run of identical adjacent siblings with its first member as lead. */
  private groupRuns(buf: TreeBuf, n: number): void {
    for (let p = 0; p < n; p++) {
      for (let c = this.first[p]; c >= 0; ) {
        let d = this.next[c];
        while (d >= 0 && this.same(c, d, buf.kind)) {
          this.lead[d] = c;
          this.run[c] += buf.mult[d];
          this.members[c]++;
          d = this.next[d];
        }
        c = d;
      }
    }
  }

  /** Appends the lead of every sibling run of p at unit[at]. */
  private leads(p: number, at: number): number {
    for (let c = this.first[p]; c >= 0; c = this.next[c]) if (this.lead[c] < 0) this.unit[at++] = c;
    return at;
  }

  /** Counts visible ends below run lead c under the current open and split choices. */
  private ends(c: number): number {
    if (!this.open[c]) return 1;
    let e = 0;
    for (let k = this.first[c]; k >= 0; k = this.next[k]) if (this.lead[k] < 0) e += (this.split[k] ? this.run[k] : 1) * this.ends(k);
    return e;
  }

  /** Opens run leads level by level within cap; returns the end count. */
  private openLevels(cap: number): number {
    this.open[0] = 1;
    let end = this.leads(0, 0);
    let total = end;
    let levels = 0;
    for (let start = 0; start < end && levels < MAX_LEVELS; levels++) {
      this.level[levels] = start;
      const from = end;
      for (let u = start; u < from; u++) {
        const c = this.unit[u];
        if (this.first[c] < 0) continue;
        const at = this.leads(c, end);
        if (total + at - end - 1 > cap) continue;
        total += at - end - 1;
        this.open[c] = 1;
        end = at;
      }
      start = from;
    }
    this.level[levels] = end;
    this.levels = levels;
    return total;
  }

  /** Shows every copy of a run, deepest level first, within cap. */
  private splitRuns(cap: number, total: number): void {
    for (let l = this.levels - 1; l >= 0; l--) {
      for (let u = this.level[l]; u < this.level[l + 1]; u++) {
        const c = this.unit[u];
        if (this.run[c] < 2 || this.members[c] !== this.run[c]) continue;
        const cost = (this.run[c] - 1) * this.ends(c);
        if (total + cost > cap) continue;
        total += cost;
        this.split[c] = 1;
      }
    }
  }

  /** Compacts the visible nodes in place and remaps the focus onto them. */
  private rewrite(buf: TreeBuf, n: number): void {
    buf.count = 0;
    this.emit(buf, 0, 0, -1, 1);
    for (let i = 1; i < n; i++) if (this.map[i] < 0) this.map[i] = this.map[this.lead[i] >= 0 ? this.lead[i] : this.up[i]];
    const m = buf.count;
    buf.kids.fill(0, 0, m);
    for (let i = 1; i < m; i++) buf.kids[buf.parent[i]]++;
    if (buf.focus >= 0) buf.focus = this.map[buf.focus];
  }

  /** Writes node i at the next output index using the choices of run lead u. */
  private emit(buf: TreeBuf, i: number, u: number, out: number, copies: number): void {
    const m = buf.count++;
    const opened = this.open[u] === 1 && this.first[i] >= 0;
    this.map[i] = m;
    buf.depth[m] = buf.depth[i];
    buf.kind[m] = buf.kind[i];
    buf.key[m] = buf.key[i];
    buf.parent[m] = out;
    buf.times[m] = copies * (opened || this.first[i] < 0 ? 1 : this.leaves[i]);
    if (!opened) return;
    for (let a = this.first[i], b = this.first[u]; a >= 0 && b >= 0; ) {
      if (this.split[b]) for (let d = a, k = this.members[a]; k > 0 && d >= 0; k--, d = this.next[d]) this.emit(buf, d, b, m, buf.mult[d]);
      else this.emit(buf, a, b, m, this.run[b]);
      for (let k = this.members[a]; k > 0 && a >= 0; k--) a = this.next[a];
      for (let k = this.members[b]; k > 0 && b >= 0; k--) b = this.next[b];
    }
  }
}
