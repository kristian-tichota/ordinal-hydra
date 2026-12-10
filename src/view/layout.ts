import { VIEW } from "../config";
import { wrap } from "./num";
import type { TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const MEGA = 0.045;
const MEGA_LOG = 11;
const LEAF_ROOM = 1;
const KNOT_ROOM = 3 * VIEW.headRadius;
const HORIZON = Math.PI / 2 - 0.12;
/** Longest neck the layout keeps, in ring steps at the neck's depth, while neighbours leave room. */
const NECK_CAP = 5;
const TAG = KNOT_ROOM / 2;

/** Returns how far a disc at distance ru and angle au may turn in direction dir before it comes within room of a disc at rv and av. */
function reach(ru: number, au: number, rv: number, av: number, room: number, dir: number): number {
  const near = (ru * ru + rv * rv - room * room) / (2 * ru * rv);
  if (near >= 1) return Infinity;
  const ahead = dir * wrap(av - au);
  return ahead > 0 ? Math.max(0, ahead - Math.acos(Math.max(-1, near))) : Infinity;
}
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
  private readonly inside = new Uint16Array(MAX);
  private readonly branch = new Int16Array(MAX);
  private readonly order = new Int16Array(MAX);
  private readonly want = new Float32Array(MAX);
  private stamp = 0;
  private shrunk = 1;

  place(buf: TreeBuf): void {
    const n = buf.count;
    this.link(buf, n);
    const scale = this.size(buf, n);
    this.spread(buf, n, scale);
    this.tighten(buf, n, scale);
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
    this.shrunk = shrink;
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

  /** Turns branches whose neck exceeds the cap toward their parent, deepest first and with the siblings inside them, at most halfway to the nearest sibling across the parent, until the cap or a neighbour stops them. */
  private tighten(buf: TreeBuf, n: number, scale: number): void {
    for (let i = 0; i < n; i++) if (buf.mirror[i] >= 0 || this.queued[i]) return;
    const { order, want } = this;
    for (let p = n - 1; p > 0; p--) {
      if (buf.kids[p] < 2 || buf.mirror[p] >= 0) continue;
      let left = Math.PI;
      let right = Math.PI;
      for (let c = this.first[p]; c >= 0; c = this.next[c]) {
        const turn = wrap(buf.angle[c] - buf.angle[p]);
        if (turn < 0) left = Math.min(left, -turn);
        else right = Math.min(right, turn);
      }
      for (let side = -1; side <= 1; side += 2) {
        const cross = (side < 0 ? right : left) / 2;
        let m = 0;
        for (let c = this.first[p]; c >= 0; c = this.next[c]) {
          const turn = side * wrap(buf.angle[c] - buf.angle[p]);
          if (turn <= 0) continue;
          let j = m++;
          for (; j > 0 && side * wrap(buf.angle[order[j - 1]] - buf.angle[p]) > turn; j--) order[j] = order[j - 1];
          order[j] = c;
        }
        let need = 0;
        for (let j = m - 1; j >= 0; j--) {
          const c = order[j];
          need = Math.max(need, this.excess(buf, p, c, scale));
          want[j] = Math.min(need, side * wrap(buf.angle[c] - buf.angle[p]) + cross);
        }
        for (let j = 0; j < m && need > 0; j++) if (want[j] > 0) this.rotate(buf, n, order[j], -side, want[j]);
      }
    }
  }

  /** Returns how far c must turn toward p for its neck to meet the cap, or 0. */
  private excess(buf: TreeBuf, p: number, c: number, scale: number): number {
    const rp = Math.hypot(buf.x[p], buf.y[p]);
    const rc = Math.hypot(buf.x[c], buf.y[c]);
    const cap = NECK_CAP * (RINGS[buf.depth[c]] - RINGS[buf.depth[c] - 1]) * scale;
    const theta = Math.abs(wrap(buf.angle[c] - buf.angle[p]));
    if (rp * rc <= 0 || rp * rp + rc * rc - 2 * rp * rc * Math.cos(theta) <= cap * cap) return 0;
    return theta - Math.acos(Math.min(1, Math.max(-1, (rp * rp + rc * rc - cap * cap) / (2 * rp * rc))));
  }

  /** Rotates the branch of c about the body by up to turn radians in direction dir, stopping short of any other node. */
  private rotate(buf: TreeBuf, n: number, c: number, dir: number, turn: number): void {
    const stamp = ++this.stamp;
    let size = 0;
    this.branch[size++] = c;
    for (let k = 0; k < size; k++) {
      const u = this.branch[k];
      this.inside[u] = stamp;
      for (let v = this.first[u]; v >= 0; v = this.next[v]) this.branch[size++] = v;
    }
    for (let k = 0; k < size && turn > 0; k++) {
      const u = this.branch[k];
      const ru = Math.hypot(buf.x[u], buf.y[u]);
      const bu = this.body(buf, u);
      const tu = this.tag(buf, u, ru);
      for (let v = 1; v < n && turn > 0; v++) {
        if (this.inside[v] === stamp) continue;
        const rv = Math.hypot(buf.x[v], buf.y[v]);
        const bv = this.body(buf, v);
        const tv = this.tag(buf, v, rv);
        turn = Math.min(turn, reach(ru, buf.angle[u], rv, buf.angle[v], bu + bv, dir));
        if (tu > 0) turn = Math.min(turn, reach(ru, buf.angle[u] + tu, rv, buf.angle[v], TAG + bv, dir));
        if (tv > 0) turn = Math.min(turn, reach(ru, buf.angle[u], rv, buf.angle[v] + tv, bu + TAG, dir));
      }
    }
    if (turn <= 0) return;
    const cos = Math.cos(dir * turn);
    const sin = Math.sin(dir * turn);
    for (let k = 0; k < size; k++) {
      const u = this.branch[k];
      const x = buf.x[u];
      const y = buf.y[u];
      buf.x[u] = x * cos - y * sin;
      buf.y[u] = x * sin + y * cos;
      buf.angle[u] += dir * turn;
    }
  }

  /** Returns the clearance node i keeps around its centre, a head's label included. */
  private body(buf: TreeBuf, i: number): number {
    const r = buf.radius[i];
    return r + (VIEW.gap / 2) * this.shrunk + (buf.kids[i] === 0 ? (LEAF_ROOM * buf.kind[i] * r) / 2 : 0);
  }

  /** Returns the angle from a labelled knot at distance r from the body to the centre of its label beside it, or 0. */
  private tag(buf: TreeBuf, i: number, r: number): number {
    return buf.kids[i] > 0 && buf.kind[i] > 0 && r > 0 ? (buf.radius[i] + TAG) / r : 0;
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
