import { VIEW } from "../config";
import type { TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const MEGA = 0.045;
const MEGA_LOG = 11;
const LEAF_ROOM = 1;
const KNOT_ROOM = 3 * VIEW.headRadius;
const HORIZON = Math.PI / 2 - 0.12;
const RINGS = new Float32Array(64);
for (let d = 1; d < RINGS.length; d++) RINGS[d] = RINGS[d - 1] + VIEW.ring * Math.max(VIEW.ringMin, VIEW.ringShrink ** (d - 1));

/** Places nodes on depth rings of an upward fan so that no two nodes overlap. */
export class FanLayout {
  private readonly first = new Int16Array(MAX);
  private readonly next = new Int16Array(MAX);
  private readonly load = new Float64Array(MAX);
  private readonly leafKids = new Uint16Array(MAX);
  private readonly reserve = new Float32Array(MAX);
  private readonly share = new Float32Array(MAX);
  private readonly span = new Float32Array(MAX);
  private readonly offset = new Float32Array(MAX);
  private readonly maxLeafR = new Float32Array(MAX);
  private readonly own = new Float32Array(MAX);
  private readonly pad = new Float32Array(MAX);
  private readonly row = new Uint8Array(MAX);
  private readonly extra = new Float32Array(MAX);
  private readonly queued = new Uint8Array(MAX);
  private readonly top = new Int16Array(MAX);
  private readonly shrink = new Float32Array(MAX);
  private readonly turn = new Float32Array(MAX);
  private readonly fanKids = new Uint16Array(MAX);
  private readonly side = new Int8Array(MAX);

  place(buf: TreeBuf): void {
    const n = buf.count;
    this.link(buf, n);
    const scale = this.size(buf, n);
    this.spread(buf, n, scale);
    this.recede(buf, n);
  }

  private staggers(p: number): boolean {
    return this.leafKids[p] >= VIEW.staggerFrom;
  }

  /** Links children and sums the head count below each node. */
  private link(buf: TreeBuf, n: number): void {
    for (let i = 0; i < n; i++) {
      this.first[i] = -1;
      this.next[i] = -1;
      this.load[i] = i > 0 && buf.kids[i] === 0 ? (buf.spread ? 1 : buf.times[i]) : 0;
      this.share[i] = 0;
      this.leafKids[i] = 0;
      this.reserve[i] = 0;
      this.maxLeafR[i] = 0;
      this.pad[i] = 0;
      this.row[i] = 0;
      this.extra[i] = 0;
      this.queued[i] = 0;
      this.fanKids[i] = 0;
    }
    for (let i = 1; i < n; i++) {
      if (buf.queue[i] > 0) this.queued[buf.twin[i]] = 1;
      if (buf.mirror[i] >= 0) continue;
      this.fanKids[buf.parent[i]]++;
      if (buf.kids[i] === 0) this.leafKids[buf.parent[i]]++;
    }
    for (let i = n - 1; i > 0; i--) {
      const p = buf.parent[i];
      if (!buf.spread && buf.kids[i] > 0) this.load[i] *= buf.times[i];
      this.load[p] += this.load[i];
      if (buf.mirror[i] >= 0) continue;
      this.next[i] = this.first[p];
      this.first[p] = i;
    }
  }

  /** Sizes nodes and angular shares, shrinking crowded heads; returns the ring scale. */
  private size(buf: TreeBuf, n: number): number {
    buf.radius[0] = VIEW.bodyRadius;
    buf.thick[0] = 0;
    for (let i = n - 1; i > 0; i--) {
      if (buf.mirror[i] >= 0) continue;
      const p = buf.parent[i];
      const w = Math.log2(this.load[i]);
      const leaf = buf.kids[i] === 0;
      const times = buf.spread || this.queued[i] ? 1 : buf.times[i];
      buf.radius[i] = leaf ? VIEW.headRadius * (times > 1 ? 1.1 + MEGA * Math.min(MEGA_LOG, Math.log10(times)) : 1) : VIEW.knotRadius * Math.min(1.6, 1 + 0.12 * w);
      buf.thick[i] = VIEW.neckWidth * Math.min(2.6, 1 + 0.32 * w);
      if (leaf) this.maxLeafR[p] = Math.max(this.maxLeafR[p], buf.radius[i]);
      const rows = leaf && this.staggers(p) ? VIEW.staggerRows : 1;
      const label = buf.kind[i];
      const own = (2 * buf.radius[i] + VIEW.gap + (leaf ? LEAF_ROOM * Math.min(label, 3) * buf.radius[i] : 0)) / RINGS[buf.depth[i]];
      this.own[i] = own;
      this.row[i] = rows > 1 ? buf.rank[i] & 1 : 0;
      if (rows > 1) this.reserve[p] = Math.max(this.reserve[p], own * (1 - 1 / rows));
      this.padStagger(buf, i);
      this.share[i] += this.reserve[i];
      if (label > 0 && !leaf) this.share[i] += KNOT_ROOM / RINGS[buf.depth[i]];
      this.span[i] = Math.max(own / rows, this.share[i]);
      if (this.queued[i]) this.extra[i] = VIEW.queueRoom * this.span[i];
      this.span[i] += this.extra[i];
      this.share[p] += this.span[i];
    }
    this.padStagger(buf, 0);
    this.share[0] += this.reserve[0];
    const need = this.share[0] / (2 * VIEW.fan);
    const shrink = need > 1 ? Math.max(VIEW.headMin, need ** -VIEW.headShare) : 1;
    const scale = Math.max(1, need * shrink);
    for (let i = 0; i < n; i++) {
      this.span[i] *= shrink;
      this.share[i] *= shrink;
      this.reserve[i] *= shrink;
      this.pad[i] *= shrink;
      this.extra[i] *= shrink;
      this.maxLeafR[i] *= shrink;
      if (i === 0) continue;
      buf.radius[i] *= shrink;
      buf.thick[i] *= Math.sqrt(shrink);
    }
    this.span[0] = 2 * VIEW.fan * scale;
    return scale;
  }

  /** Adds angular spacing where stable stagger rows place neighboring leaves on the same row. */
  private padStagger(buf: TreeBuf, p: number): void {
    if (!this.staggers(p)) return;
    let prev = -1;
    let prev2 = -1;
    for (let c = this.first[p]; c >= 0; c = this.next[c]) {
      if (buf.kids[c] > 0) {
        prev = prev2 = -1;
        continue;
      }
      let extra = 0;
      if (prev >= 0 && this.row[prev] === this.row[c]) {
        extra = Math.max(0, (this.own[prev] + this.own[c]) * 0.5 - (this.span[prev] + this.span[c]) * 0.5);
      } else if (prev >= 0 && prev2 >= 0 && this.row[prev2] === this.row[c]) {
        const have = (this.span[prev2] + this.span[c]) * 0.5 + this.span[prev] + this.pad[prev];
        extra = Math.max(0, (this.own[prev2] + this.own[c]) * 0.5 - have);
      }
      this.pad[c] = extra;
      this.share[p] += extra;
      prev2 = prev;
      prev = c;
    }
  }

  /** Splits each node's angle among its children top-down and places nodes on their rings. */
  private spread(buf: TreeBuf, n: number, scale: number): void {
    buf.angle[0] = 0;
    buf.x[0] = 0;
    buf.y[0] = 0;
    this.side[0] = 1;
    for (let i = 0; i < n; i++) {
      if (buf.mirror[i] >= 0) continue;
      if (i > 0) {
        const r = RINGS[buf.depth[i]] * scale + this.offset[i];
        buf.x[i] = Math.sin(buf.angle[i]) * r;
        buf.y[i] = -Math.cos(buf.angle[i]) * r;
      }
      const total = this.share[i];
      if (total <= 0) continue;
      const spread = Math.min(this.span[i], total * (i === 0 ? VIEW.looseRoot : VIEW.loose));
      let at = buf.angle[i] - spread / (2 * scale) + (this.reserve[i] * spread) / total / scale / 2;
      const staggered = this.staggers(i);
      for (let c = this.first[i], k = 0; c >= 0; c = this.next[c], k++) {
        const place = 2 * k + 1 - this.fanKids[i];
        this.side[c] = place < 0 ? -1 : place > 0 ? 1 : this.side[i];
        at += (this.pad[c] * spread) / total / scale;
        const a = (this.span[c] * spread) / total / scale;
        const e = (this.extra[c] * spread) / total / scale;
        buf.angle[c] = at + (a - this.side[c] * e) / 2;
        buf.arc[c] = a;
        at += a;
        this.span[c] = (a - e) * scale;
        this.offset[c] = staggered && buf.kids[c] === 0 ? this.row[c] * VIEW.staggerStep * this.maxLeafR[i] : 0;
      }
    }
  }

  /** Places receding copies as their front turned outward, shortened toward the joint, and scaled. */
  private recede(buf: TreeBuf, n: number): void {
    this.top[0] = -1;
    for (let i = 1; i < n; i++) {
      const m = buf.mirror[i];
      const up = this.top[buf.parent[i]];
      this.top[i] = m < 0 ? -1 : up >= 0 ? up : i;
      if (m < 0) continue;
      if (up < 0) {
        const q = VIEW.queueScale ** buf.queue[i];
        this.shrink[i] = q;
        const p = buf.parent[i];
        const dir = Math.atan2(buf.x[m] - buf.x[p], buf.y[p] - buf.y[m]);
        const side = this.side[m];
        const turn = Math.min(Math.max(dir + side * VIEW.queueTurn * (1 - q), -HORIZON), HORIZON) - dir;
        this.turn[i] = side * Math.max(0, side * turn);
      }
      const t = this.top[i];
      const q = this.shrink[t];
      const pivot = up < 0 ? buf.parent[i] : t;
      const origin = up < 0 ? buf.parent[i] : buf.mirror[t];
      const f = up < 0 ? VIEW.queueReach + (1 - VIEW.queueReach) * q : q;
      const cos = Math.cos(this.turn[t]) * f;
      const sin = Math.sin(this.turn[t]) * f;
      const dx = buf.x[m] - buf.x[origin];
      const dy = buf.y[m] - buf.y[origin];
      buf.x[i] = buf.x[pivot] + dx * cos - dy * sin;
      buf.y[i] = buf.y[pivot] + dx * sin + dy * cos;
      buf.radius[i] = buf.radius[m] * q;
      buf.thick[i] = buf.thick[m] * q;
      buf.angle[i] = buf.angle[m] + this.turn[t];
    }
  }
}
