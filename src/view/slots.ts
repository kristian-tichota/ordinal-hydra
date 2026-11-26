import { VIEW } from "../config";
import type { TreeBuf } from "./tree";

export const SLOTS = VIEW.maxNodes + 260;
export const FREE = 0;
export const LIVE = 1;
export const DYING = 2;
export const UNPAINTED = 255;
export const DEPTHS = 64;
const TABLE = 4096;
const TAU = Math.PI * 2;
const CUT_AT = 0.62;
const FALL_PUSH = 34;

/** A carried duel frame: the node each new node splits from, and the node a removed key merges into. */
export interface Carry {
  readonly src: Int16Array;
  mergeOf(key: number): number;
}

/** Pooled hydra nodes in typed arrays, matched across rebuilds by path key. */
export class Slots {
  readonly state = new Uint8Array(SLOTS);
  readonly key = new Int32Array(SLOTS);
  readonly parent = new Int16Array(SLOTS);
  readonly depth = new Uint8Array(SLOTS);
  readonly kind = new Uint8Array(SLOTS);
  readonly leaf = new Uint8Array(SLOTS);
  readonly look = new Uint8Array(SLOTS).fill(UNPAINTED);
  readonly restX = new Float32Array(SLOTS);
  readonly restY = new Float32Array(SLOTS);
  readonly angle = new Float32Array(SLOTS);
  readonly restRadius = new Float32Array(SLOTS);
  readonly thickness = new Float32Array(SLOTS);
  readonly copies = new Float64Array(SLOTS);
  /** Whether a drawn end stands for a hidden subtree. */
  readonly stub = new Uint8Array(SLOTS);
  readonly restSeg = new Float64Array(SLOTS);
  readonly restLen = new Float32Array(SLOTS);

  readonly x = new Float32Array(SLOTS);
  readonly y = new Float32Array(SLOTS);
  readonly radius = new Float32Array(SLOTS);
  readonly growth = new Float32Array(SLOTS);
  readonly tangentX = new Float32Array(SLOTS);
  readonly tangentY = new Float32Array(SLOTS);
  readonly phase = new Float32Array(SLOTS);
  readonly bend = new Float64Array(SLOTS);
  readonly vbend = new Float64Array(SLOTS);
  readonly len = new Float32Array(SLOTS);
  readonly vlen = new Float32Array(SLOTS);
  readonly turn = new Float64Array(SLOTS);
  readonly fresh = new Uint8Array(SLOTS);
  /** The live slot a dying slot fuses into, or -1 to retract. */
  readonly into = new Int16Array(SLOTS).fill(-1);
  readonly intoKey = new Int32Array(SLOTS);
  readonly fusing = new Uint8Array(SLOTS);
  readonly fuseX = new Float32Array(SLOTS);
  readonly fuseY = new Float32Array(SLOTS);
  /** A dying slot's radius when it began to die. */
  readonly deathRadius = new Float32Array(SLOTS);
  /** Whether a dying slot falls away rigidly with the piece above its cut. */
  readonly falling = new Uint8Array(SLOTS);
  /** The cut point a falling piece hangs from, and its velocity. */
  readonly fallX = new Float32Array(SLOTS);
  readonly fallY = new Float32Array(SLOTS);
  readonly fallVX = new Float32Array(SLOTS);
  readonly fallVY = new Float32Array(SLOTS);

  readonly order = new Int16Array(SLOTS);
  orderCount = 0;
  readonly dropped = new Int16Array(SLOTS);
  droppedCount = 0;
  readonly slotOf = new Int16Array(VIEW.maxNodes);
  extent = 0;
  maxDepth = 0;

  private readonly seen = new Uint32Array(SLOTS);
  private readonly born = new Uint32Array(SLOTS);
  private readonly died = new Uint32Array(SLOTS);
  private readonly grew = new Uint32Array(SLOTS);
  private readonly targetNew = new Uint8Array(SLOTS);
  private readonly tip = new Int16Array(VIEW.maxNodes);
  private readonly candTip = new Int16Array(VIEW.maxNodes);
  private readonly candParent = new Int16Array(VIEW.maxNodes);
  private readonly candFresh = new Uint8Array(VIEW.maxNodes);
  private readonly targetAt = new Uint32Array(SLOTS);
  private readonly free = new Int16Array(SLOTS);
  private freeTop = SLOTS;
  private readonly bucket = new Int16Array(DEPTHS + 1);
  private readonly table = new Int16Array(TABLE);
  private stamp = 0;

  constructor() {
    for (let i = 0; i < SLOTS; i++) this.free[i] = SLOTS - 1 - i;
  }

  /** Matches tree nodes to live slots by key; unmatched slots die, fusing into new nodes when asked, or splitting and falling as a carried frame says. */
  match(buf: TreeBuf, fuse = false, carry: Carry | null = null): void {
    const stamp = ++this.stamp;
    for (let i = 0; i < buf.count; i++) {
      const p = i === 0 ? -1 : this.slotOf[buf.parent[i]];
      if (i > 0 && p < 0) {
        this.slotOf[i] = -1;
        continue;
      }
      let s = this.lookup(buf.key[i]);
      if (s < 0 || this.seen[s] === stamp || this.state[s] !== LIVE) {
        if (this.freeTop === 0) {
          this.slotOf[i] = -1;
          continue;
        }
        s = this.free[--this.freeTop];
        this.spawn(s, buf.key[i], p, i === 0 ? buf.radius[0] : 0);
      }
      this.seen[s] = stamp;
      this.slotOf[i] = s;
      this.parent[s] = p;
      this.depth[s] = Math.min(DEPTHS - 1, buf.depth[i]);
      this.leaf[s] = buf.kids[i] === 0 && i > 0 ? 1 : 0;
      this.kind[s] = buf.kind[i];
      this.restX[s] = buf.x[i];
      this.restY[s] = buf.y[i];
      this.angle[s] = buf.angle[i];
      this.restRadius[s] = buf.radius[i];
      this.thickness[s] = buf.thick[i];
      if (this.born[s] !== stamp && buf.times[i] > this.copies[s]) this.grew[s] = stamp;
      this.copies[s] = buf.times[i];
      this.stub[s] = buf.stub[i];
      if (i > 0) {
        const dx = buf.x[i] - buf.x[buf.parent[i]];
        const dy = buf.y[i] - buf.y[buf.parent[i]];
        this.restSeg[s] = Math.atan2(dx, -dy);
        this.restLen[s] = Math.sqrt(dx * dx + dy * dy);
        if (this.born[s] === stamp) {
          this.tangentX[s] = Math.sin(this.restSeg[s]);
          this.tangentY[s] = -Math.cos(this.restSeg[s]);
        }
      }
    }
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE || this.seen[s] === stamp) continue;
      if (this.state[s] === LIVE) {
        this.died[s] = stamp;
        this.deathRadius[s] = Math.max(1e-3, this.radius[s]);
        this.into[s] = -1;
        this.fusing[s] = 0;
      }
      this.state[s] = DYING;
      this.restRadius[s] = 0;
    }
    if (fuse) this.fuse(buf, stamp);
    else if (carry) this.carry(buf, carry, stamp);
    this.index();
  }

  /** Starts each new copy on the node it splits from; removed pieces merge into a grown node or fall from their cut. */
  private carry(buf: TreeBuf, carry: Carry, stamp: number): void {
    const { state, parent, born, died, into, fusing, x, y, key } = this;
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      const j = carry.src[i];
      const u = j >= 0 ? this.slotOf[j] : -1;
      if (t < 0 || u < 0 || born[t] !== stamp || state[u] !== LIVE) continue;
      x[t] = x[u];
      y[t] = y[u];
      this.radius[t] = this.radius[u];
      this.growth[t] = 0;
      this.len[t] = this.len[u];
      this.vlen[t] = 0;
      this.bend[t] = this.bend[u];
      this.vbend[t] = 0;
      this.turn[t] = this.turn[u];
      this.tangentX[t] = this.tangentX[u];
      this.tangentY[t] = this.tangentY[u];
      this.phase[t] = this.phase[u];
      this.fresh[t] = 0;
    }
    for (let s = 0; s < SLOTS; s++) {
      const p = parent[s];
      if (died[s] !== stamp || p < 0 || died[p] === stamp) continue;
      const m = carry.mergeOf(key[s]);
      const t = m >= 0 ? this.slotOf[m] : -1;
      if (t >= 0) {
        into[s] = t;
        this.intoKey[s] = key[t];
        fusing[s] = 1;
        continue;
      }
      if (state[p] !== LIVE) continue;
      const bx = x[p] + (x[s] - x[p]) * CUT_AT;
      const by = y[p] + (y[s] - y[p]) * CUT_AT;
      const dx = x[s] - bx;
      const dy = y[s] - by;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      this.falling[s] = 1;
      this.fallX[s] = bx;
      this.fallY[s] = by;
      this.fallVX[s] = (dx / d) * FALL_PUSH;
      this.fallVY[s] = (dy / d) * FALL_PUSH;
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp) continue;
      let a = parent[s];
      while (a >= 0 && died[a] === stamp && parent[a] >= 0 && died[parent[a]] === stamp) a = parent[a];
      if (a < 0 || died[a] !== stamp) continue;
      this.falling[s] = this.falling[a];
      into[s] = into[a];
      this.intoKey[s] = this.intoKey[a];
      fusing[s] = fusing[a];
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || into[s] < 0) continue;
      this.fuseX[s] = x[into[s]];
      this.fuseY[s] = y[into[s]];
    }
  }

  /** Transitions a live slot directly to dying for progressive sweep removal. */
  kill(s: number): void {
    if (this.state[s] !== LIVE) return;
    this.state[s] = DYING;
    this.restRadius[s] = 0;
    this.deathRadius[s] = Math.max(1e-3, this.radius[s]);
    this.into[s] = -1;
    this.fusing[s] = 0;
  }

  /** Sends each removed subtree into the tip of the nearest new or grown node; a new node starts where they gather. */
  private fuse(buf: TreeBuf, stamp: number): void {
    const { parent, born, died, targetAt, into, fusing, fuseX, fuseY, x, y, restX, restY, restLen, tip, candTip, candParent, candFresh } = this;
    for (let i = 0; i < buf.count; i++) tip[i] = i;
    for (let i = buf.count - 1; i > 0; i--) tip[buf.parent[i]] = tip[i];
    let cands = 0;
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      if (t < 0) continue;
      const fresh = born[t] === stamp;
      if ((!fresh && this.grew[t] !== stamp) || born[parent[t]] === stamp) continue;
      const end = this.slotOf[tip[i]] < 0 ? t : this.slotOf[tip[i]];
      candParent[cands] = parent[t];
      candTip[cands] = end;
      candFresh[cands] = fresh ? 1 : 0;
      cands++;
      for (let a = parent[t]; a >= 0; a = parent[a]) {
        if (targetAt[a] !== stamp) {
          targetAt[a] = stamp;
          this.targetNew[a] = fresh ? 1 : 0;
        } else if (fresh) {
          this.targetNew[a] = 1;
        }
      }
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp) continue;
      into[s] = -1;
      fusing[s] = 0;
      const p = parent[s];
      if (p < 0 || this.state[p] !== LIVE) continue;
      let a = p;
      while (a >= 0 && targetAt[a] !== stamp) a = parent[a];
      if (a < 0) continue;
      const wantFresh = this.targetNew[a] === 1;
      let best = -1;
      let bestD2 = Infinity;
      for (let k = 0; k < cands; k++) {
        if (wantFresh && !candFresh[k]) continue;
        let u = candParent[k];
        while (u >= 0 && u !== a) u = parent[u];
        if (u !== a) continue;
        const end = candTip[k];
        const dx = restX[end] - x[s];
        const dy = restY[end] - y[s];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = end;
        }
      }
      if (best < 0) continue;
      into[s] = best;
      this.intoKey[s] = this.key[best];
      fusing[s] = 1;
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || into[s] >= 0) continue;
      let a = parent[s];
      while (a >= 0 && died[a] === stamp && into[a] < 0) a = parent[a];
      if (a < 0 || died[a] !== stamp) continue;
      into[s] = into[a];
      this.intoKey[s] = this.intoKey[a];
      fusing[s] = fusing[a];
    }
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      const pt = t < 0 ? -1 : parent[t];
      if (pt < 0 || born[t] !== stamp || born[pt] === stamp) continue;
      let n = 0;
      let cx = 0;
      let cy = 0;
      const end = this.slotOf[tip[i]];
      for (let s = 0; s < SLOTS; s++) {
        if (died[s] !== stamp || (into[s] !== t && into[s] !== end)) continue;
        n++;
        cx += x[s];
        cy += y[s];
      }
      if (n === 0) continue;
      const dx = cx / n - x[pt];
      const dy = cy / n - y[pt];
      const rawLen = Math.sqrt(dx * dx + dy * dy);
      const startLen = Math.max(restLen[t] * 0.35, Math.min(restLen[t] * 1.25, rawLen));
      this.fresh[t] = 0;
      this.bend[t] = Math.atan2(dx, -dy) - this.turn[pt];
      this.vbend[t] = 0;
      this.len[t] = startLen;
      this.vlen[t] = 0;
      const a = this.turn[pt] + this.bend[t];
      this.turn[t] = a;
      x[t] = x[pt] + startLen * Math.sin(a);
      y[t] = y[pt] - startLen * Math.cos(a);
    }
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      if (t < 0 || born[t] !== stamp) continue;
      const pt = parent[t];
      if (pt >= 0 && born[pt] === stamp) {
        x[t] = x[pt];
        y[t] = y[pt];
        this.turn[t] = this.turn[pt];
      }
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || into[s] < 0) continue;
      const t = into[s];
      fuseX[s] = x[t];
      fuseY[s] = y[t];
    }
  }

  /** Frees slot s and records it for the drawing layers. */
  release(s: number): void {
    this.state[s] = FREE;
    this.free[this.freeTop++] = s;
    this.dropped[this.droppedCount++] = s;
  }

  private spawn(s: number, key: number, p: number, radius: number): void {
    this.state[s] = LIVE;
    this.key[s] = key;
    this.x[s] = p < 0 ? 0 : this.x[p];
    this.y[s] = p < 0 ? 0 : this.y[p];
    this.radius[s] = radius;
    this.growth[s] = 0;
    this.len[s] = 0;
    this.vlen[s] = 0;
    this.vbend[s] = 0;
    this.turn[s] = 0;
    this.fresh[s] = 1;
    this.into[s] = -1;
    this.fusing[s] = 0;
    this.falling[s] = 0;
    this.born[s] = this.stamp;
    this.tangentX[s] = 0;
    this.tangentY[s] = -1;
    this.phase[s] = Math.random() * TAU;
    this.look[s] = UNPAINTED;
  }

  private lookup(key: number): number {
    let h = key & (TABLE - 1);
    for (;;) {
      const v = this.table[h];
      if (v === 0) return -1;
      if (this.key[v - 1] === key) return v - 1;
      h = (h + 1) & (TABLE - 1);
    }
  }

  /** Sorts used slots by depth and rebuilds the key table. */
  private index(): void {
    this.bucket.fill(0);
    for (let s = 0; s < SLOTS; s++) if (this.state[s] !== FREE) this.bucket[this.depth[s] + 1]++;
    for (let d = 0; d < DEPTHS; d++) this.bucket[d + 1] += this.bucket[d];
    this.orderCount = this.bucket[DEPTHS];
    this.table.fill(0);
    this.extent = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE) continue;
      this.order[this.bucket[this.depth[s]]++] = s;
      this.extent = s + 1;
      if (this.state[s] !== LIVE) continue;
      let h = this.key[s] & (TABLE - 1);
      while (this.table[h] !== 0) h = (h + 1) & (TABLE - 1);
      this.table[h] = s + 1;
    }
    this.maxDepth = this.orderCount > 0 ? this.depth[this.order[this.orderCount - 1]] : 0;
  }
}
