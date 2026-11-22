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

  readonly order = new Int16Array(SLOTS);
  orderCount = 0;
  readonly dropped = new Int16Array(SLOTS);
  droppedCount = 0;
  /** Slots that the last match removed. */
  readonly fallen = new Int16Array(SLOTS);
  fallenCount = 0;
  readonly slotOf = new Int16Array(VIEW.maxNodes);
  extent = 0;
  maxDepth = 0;

  private readonly seen = new Uint32Array(SLOTS);
  private readonly free = new Int16Array(SLOTS);
  private freeTop = SLOTS;
  private readonly bucket = new Int16Array(DEPTHS + 1);
  private readonly table = new Int16Array(TABLE);
  private stamp = 0;

  constructor() {
    for (let i = 0; i < SLOTS; i++) this.free[i] = SLOTS - 1 - i;
  }

  /** Matches tree nodes to live slots by key; unmatched slots start dying. */
  match(buf: TreeBuf): void {
    const stamp = ++this.stamp;
    this.fallenCount = 0;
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
      if (this.state[s] === LIVE) this.fallen[this.fallenCount++] = s;
      this.state[s] = DYING;
      this.restRadius[s] = 0;
    }
    this.index();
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
