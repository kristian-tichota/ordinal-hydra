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
  readonly copies = new Float32Array(SLOTS);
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
  /** A dying slot's radius when it began to die. */
  readonly deathRadius = new Float32Array(SLOTS);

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
  private readonly target = new Int16Array(SLOTS);
  private readonly targetAt = new Uint32Array(SLOTS);
  private readonly free = new Int16Array(SLOTS);
  private freeTop = SLOTS;
  private readonly bucket = new Int16Array(DEPTHS + 1);
  private readonly table = new Int16Array(TABLE);
  private stamp = 0;

  constructor() {
    for (let i = 0; i < SLOTS; i++) this.free[i] = SLOTS - 1 - i;
  }

  /** Matches tree nodes to live slots by key; unmatched slots die, fusing into new nodes when asked. */
  match(buf: TreeBuf, fuse = false): void {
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
      if (i > 0) {
        const dx = buf.x[i] - buf.x[buf.parent[i]];
        const dy = buf.y[i] - buf.y[buf.parent[i]];
        this.restSeg[s] = Math.atan2(dx, -dy);
        this.restLen[s] = Math.sqrt(dx * dx + dy * dy);
      }
    }
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE || this.seen[s] === stamp) continue;
      if (this.state[s] === LIVE) {
        this.died[s] = stamp;
        this.deathRadius[s] = Math.max(1e-3, this.radius[s]);
      }
      this.state[s] = DYING;
      this.restRadius[s] = 0;
    }
    if (fuse) this.fuse(buf, stamp);
    this.index();
  }

  /** Sends each removed subtree into the tip of the nearest new or grown node; a new node starts where they gather. */
  private fuse(buf: TreeBuf, stamp: number): void {
    const { parent, born, died, target, targetAt, into, x, y, tip } = this;
    for (let i = 0; i < buf.count; i++) tip[i] = i;
    for (let i = buf.count - 1; i > 0; i--) tip[buf.parent[i]] = tip[i];
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      if (t < 0) continue;
      const fresh = born[t] === stamp;
      if ((!fresh && this.grew[t] !== stamp) || born[parent[t]] === stamp) continue;
      const end = this.slotOf[tip[i]] < 0 ? t : this.slotOf[tip[i]];
      for (let a = parent[t]; a >= 0; a = parent[a]) {
        if (targetAt[a] === stamp && (this.targetNew[a] === 1 || !fresh)) break;
        targetAt[a] = stamp;
        target[a] = end;
        this.targetNew[a] = fresh ? 1 : 0;
      }
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp) continue;
      into[s] = -1;
      const p = parent[s];
      if (p < 0 || this.state[p] !== LIVE) continue;
      let a = p;
      while (a >= 0 && targetAt[a] !== stamp) a = parent[a];
      if (a < 0) continue;
      into[s] = target[a];
      this.intoKey[s] = this.key[target[a]];
    }
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || into[s] >= 0) continue;
      let a = parent[s];
      while (a >= 0 && died[a] === stamp && into[a] < 0) a = parent[a];
      if (a < 0 || died[a] !== stamp) continue;
      into[s] = into[a];
      this.intoKey[s] = this.intoKey[a];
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
      this.fresh[t] = 0;
      this.bend[t] = Math.atan2(dx, -dy) - this.turn[pt];
      this.vbend[t] = 0;
      this.len[t] = Math.sqrt(dx * dx + dy * dy);
      this.vlen[t] = 0;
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
