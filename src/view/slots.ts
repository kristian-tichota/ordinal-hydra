import { VIEW } from "../config";
import { Twins } from "./merge";
import { TAU } from "./num";
import type { TreeBuf } from "./tree";

export const SLOTS = VIEW.maxNodes + 260;
export const FREE = 0;
export const LIVE = 1;
export const DYING = 2;
export const UNPAINTED = 255;
export const DEPTHS = 64;
/** Fusing values of a copy sliding onto its partner, and of one lying on it. */
export const MERGE = 2;
export const LANDED = 3;
const TABLE = 4096;
const RESERVE_HOLD = 1.0;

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
  /** Drawn neck thickness, which eases toward thickness on a smooth hydra. */
  readonly width = new Float32Array(SLOTS);
  readonly vwidth = new Float32Array(SLOTS);
  /** Queue place of each node of a receding copy, else 0; the receding copies a node fronts. */
  readonly recede = new Uint8Array(SLOTS);
  readonly fronted = new Uint8Array(SLOTS);
  /** Queue place eased toward recede, which delays sway and heartbeat. */
  readonly lag = new Float32Array(SLOTS);
  readonly vlag = new Float32Array(SLOTS);
  /** For each node of a receding copy, the front node it repeats; else -1. */
  readonly mirrorOf = new Int16Array(SLOTS).fill(-1);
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
  readonly arc = new Float32Array(SLOTS);
  /** Radians temporarily reserved on the right side of the root fan after a carry, and remaining hold seconds. */
  rightReserve = 0;
  rightHold = 0;
  rootFan: number = VIEW.fan;
  readonly len = new Float32Array(SLOTS);
  readonly vlen = new Float32Array(SLOTS);
  readonly turn = new Float64Array(SLOTS);
  readonly fresh = new Uint8Array(SLOTS);
  /** The label drawn on a node and the growth of its mini-hydra, which shrinks away before the label changes. */
  readonly shownKind = new Uint8Array(SLOTS);
  readonly sprout = new Float32Array(SLOTS);
  readonly vsprout = new Float32Array(SLOTS);
  /** The live slot a dying slot fuses into, or -1 to retract. */
  readonly into = new Int16Array(SLOTS).fill(-1);
  readonly intoKey = new Int32Array(SLOTS);
  readonly fusing = new Uint8Array(SLOTS);
  /** Where a fusing slot heads, or a merging slot's start angle and length offset from its partner. */
  readonly fuseX = new Float32Array(SLOTS);
  readonly fuseY = new Float32Array(SLOTS);
  /** How much of its start offset a merging slot keeps, and its rate. */
  readonly slide = new Float32Array(SLOTS);
  readonly vslide = new Float32Array(SLOTS);
  /** A dying slot's radius when it began to die. */
  readonly deathRadius = new Float32Array(SLOTS);

  readonly order = new Int16Array(SLOTS);
  orderCount = 0;
  readonly dropped = new Int16Array(SLOTS);
  droppedCount = 0;
  readonly slotOf = new Int16Array(VIEW.maxNodes);
  extent = 0;
  maxDepth = 0;
  maxRecede = 0;
  /** Whether the last match fused, so necks ease their width rather than scale it with growth. */
  smooth = false;
  /** Stamps at which each slot was born, died, and its count rose or fell. */
  readonly born = new Uint32Array(SLOTS);
  readonly died = new Uint32Array(SLOTS);
  readonly grew = new Uint32Array(SLOTS);
  readonly fell = new Uint32Array(SLOTS);
  private readonly gain = new Float64Array(SLOTS);

  private readonly seen = new Uint32Array(SLOTS);
  private readonly targetNew = new Uint8Array(SLOTS);
  private readonly tip = new Int16Array(VIEW.maxNodes);
  private readonly candTip = new Int16Array(VIEW.maxNodes);
  private readonly candRoot = new Int16Array(VIEW.maxNodes);
  private readonly candParent = new Int16Array(VIEW.maxNodes);
  private readonly candFresh = new Uint8Array(VIEW.maxNodes);
  private readonly targetAt = new Uint32Array(SLOTS);
  private readonly firstKid = new Int16Array(SLOTS);
  private readonly nextKid = new Int16Array(SLOTS);
  private readonly twins = new Twins();
  private readonly free = new Int16Array(SLOTS);
  private freeTop = SLOTS;
  private readonly bucket = new Int16Array(DEPTHS + 1);
  private readonly table = new Int16Array(TABLE);
  private stamp = 0;

  constructor() {
    for (let i = 0; i < SLOTS; i++) this.free[i] = SLOTS - 1 - i;
  }

  /** Matches tree nodes to slots by key; unmatched slots die, or fuse when asked. */
  match(buf: TreeBuf, fuse = false): void {
    const stamp = ++this.stamp;
    this.smooth = fuse;
    let prevMaxKept = -Infinity;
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
      } else if (i > 0 && buf.parent[i] === 0 && buf.mirror[i] < 0 && this.restSeg[s] > prevMaxKept) {
        prevMaxKept = this.restSeg[s];
      }
      this.seen[s] = stamp;
      this.slotOf[i] = s;
      this.parent[s] = p;
      this.depth[s] = Math.min(DEPTHS - 1, buf.depth[i]);
      this.leaf[s] = buf.kids[i] === 0 && i > 0 ? 1 : 0;
      this.kind[s] = buf.kind[i];
      if (this.born[s] === stamp) {
        this.shownKind[s] = buf.kind[i];
        this.sprout[s] = 1;
        this.vsprout[s] = 0;
      }
      this.restX[s] = buf.x[i];
      this.restY[s] = buf.y[i];
      this.angle[s] = buf.angle[i];
      this.arc[s] = buf.arc[i];
      this.restRadius[s] = buf.radius[i];
      this.thickness[s] = buf.thick[i];
      if (!fuse || this.born[s] === stamp) {
        this.width[s] = fuse ? 0 : buf.thick[i];
        this.vwidth[s] = 0;
      }
      if (this.born[s] !== stamp && buf.times[i] > this.copies[s]) {
        this.grew[s] = stamp;
        this.gain[s] = buf.times[i] - this.copies[s];
      }
      if (this.born[s] !== stamp && buf.times[i] < this.copies[s]) this.fell[s] = stamp;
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
    this.twins.queue(this, buf, stamp);
    this.index();
    if (fuse) this.fuse(buf, stamp);
    this.updateRightReserve(stamp, fuse, prevMaxKept);
    this.twins.record(this, buf);
  }

  /** Reserves vacated right-side root fan width after carries so left branches do not seesaw right and left. */
  private updateRightReserve(stamp: number, fuse: boolean, prevMaxKept: number): void {
    const { state, parent, born, died, fusing, recede, restSeg, arc } = this;
    if (!fuse) {
      this.rightReserve = 0;
      this.rightHold = 0;
      this.rootFan = VIEW.fan;
      return;
    }
    let liveCount = 0;
    let maxKept = -Infinity;
    let maxAbs: number = VIEW.fan;
    let addedRight = 0;
    let diedRight = 0;
    let droppedReset = false;
    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      const p = parent[s];
      if (p < 0 || parent[p] >= 0 || recede[s] > 0) continue;
      if (state[s] === LIVE) {
        liveCount++;
        const a = Math.abs(restSeg[s]);
        if (a > maxAbs) maxAbs = a;
        if (born[s] !== stamp && restSeg[s] > maxKept) maxKept = restSeg[s];
      } else if (died[s] === stamp && fusing[s] === 0) {
        droppedReset = true;
      }
    }
    this.rootFan = maxAbs;
    if (droppedReset || liveCount <= 1) {
      this.rightReserve = 0;
      this.rightHold = 0;
      return;
    }
    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      const p = parent[s];
      if (p < 0 || parent[p] >= 0 || recede[s] > 0) continue;
      if (died[s] === stamp && fusing[s] === 1 && restSeg[s] > prevMaxKept) {
        diedRight += arc[s];
      } else if (state[s] === LIVE && born[s] === stamp && restSeg[s] > maxKept) {
        addedRight += arc[s];
      }
    }
    if (addedRight > 0) {
      this.rightReserve = Math.max(0, this.rightReserve - addedRight);
      this.rightHold = 0;
    }
    if (diedRight > 0) {
      this.rightReserve = Math.min(this.rootFan * 0.75, this.rightReserve + diedRight);
      this.rightHold = RESERVE_HOLD;
    }
  }

  /** Sends each removed subtree into the tip of the nearest new or grown node. */
  private fuse(buf: TreeBuf, stamp: number): void {
    this.twins.merge(this, stamp);
    this.twins.split(this, buf, stamp);
    this.twins.swell(this, buf, stamp);
    const cands = this.collectTargets(buf, stamp);
    this.aimDying(stamp, cands);
    this.inheritAims(stamp);
    this.startFresh(buf, stamp);
    this.pinFuse(stamp);
  }

  /** Marks new or grown nodes and fronts of new queued copies as targets; returns their count. */
  private collectTargets(buf: TreeBuf, stamp: number): number {
    const { parent, born, targetAt, tip, candTip, candRoot, candParent, candFresh } = this;
    for (let i = 0; i < buf.count; i++) tip[i] = i;
    for (let i = buf.count - 1; i > 0; i--) tip[buf.parent[i]] = tip[i];
    let cands = 0;
    for (let i = 1; i < buf.count; i++) {
      const s = this.slotOf[i];
      if (s < 0) continue;
      const fresh = born[s] === stamp;
      const at = fresh && buf.queue[i] > 0 ? buf.twin[i] : i;
      const t = at >= 0 ? this.slotOf[at] : -1;
      const pureFold = t >= 0 && this.twins.absorbed[t] === stamp && this.twins.absorbedCopies[t] >= this.gain[t];
      if (t < 0 || (at !== i ? born[t] === stamp : fresh ? this.twins.cloned[t] === stamp : this.grew[t] !== stamp || pureFold || this.stub[t] === 1) || born[parent[t]] === stamp) continue;
      const end = this.slotOf[tip[at]] < 0 ? t : this.slotOf[tip[at]];
      candParent[cands] = parent[t];
      candRoot[cands] = t;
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
    return cands;
  }

  /** Aims each removed node at the nearest target within one ring; copies leaving a live queue and a stub's children retract. */
  private aimDying(stamp: number, cands: number): void {
    const { parent, depth, leaf, died, targetAt, into, fusing, x, y, restX, restY, candTip, candRoot, candParent, candFresh } = this;
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || fusing[s] >= MERGE) continue;
      into[s] = -1;
      fusing[s] = 0;
      const p = parent[s];
      const m = this.mirrorOf[s];
      const leftLiveQueue = this.recede[s] > 0 && m >= 0 && this.state[m] === LIVE && this.grew[m] === stamp;
      if (p < 0 || this.state[p] !== LIVE || this.stub[p] === 1 || leftLiveQueue) continue;
      let a = p;
      while (a >= 0 && targetAt[a] !== stamp) a = parent[a];
      if (a < 0) continue;
      const wantFresh = this.targetNew[a] === 1;
      const maxD = depth[s] + (leaf[s] ? 1 : 0);
      let best = -1;
      let bestD2 = Infinity;
      for (let k = 0; k < cands; k++) {
        if (wantFresh && !candFresh[k]) continue;
        if (this.recede[s] > 0 && candRoot[k] === m) continue;
        let u = candParent[k];
        while (u >= 0 && u !== a) u = parent[u];
        if (u !== a) continue;
        let end = candTip[k];
        while (end !== a && depth[end] > maxD && parent[end] >= 0) end = parent[end];
        if (end === a || depth[end] > maxD) continue;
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
  }

  /** Maps each dying child of a fusing node to the nearest live front child of its parent's target. */
  private inheritAims(stamp: number): void {
    const { state, parent, died, into, intoKey, fusing, key, recede, x, y, restX, restY, firstKid, nextKid } = this;
    firstKid.fill(-1, 0, this.extent);
    for (let n = this.orderCount - 1; n >= 0; n--) {
      const s = this.order[n];
      const p = parent[s];
      if (state[s] !== LIVE || recede[s] > 0 || p < 0) continue;
      nextKid[s] = firstKid[p];
      firstKid[p] = s;
    }
    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      if (died[s] !== stamp || into[s] >= 0) continue;
      const p = parent[s];
      if (p < 0 || died[p] !== stamp || into[p] < 0 || fusing[p] >= MERGE) continue;
      const tp = into[p];
      let best = -1;
      let bestD2 = Infinity;
      for (let c = firstKid[tp]; c >= 0; c = nextKid[c]) {
        const dx = restX[c] - x[s];
        const dy = restY[c] - y[s];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = c;
        }
      }
      const t = best >= 0 ? best : tp;
      into[s] = t;
      intoKey[s] = key[t];
      fusing[s] = fusing[p];
    }
  }

  /** Starts each new node where the removed nodes fusing into it gather. */
  private startFresh(buf: TreeBuf, stamp: number): void {
    const { parent, depth, born, died, into, recede, x, y, restLen } = this;
    for (let i = 1; i < buf.count; i++) {
      const t = this.slotOf[i];
      const pt = t < 0 ? -1 : parent[t];
      if (pt < 0 || born[t] !== stamp || born[pt] === stamp || this.twins.cloned[t] === stamp) continue;
      let n = 0;
      let cx = 0;
      let cy = 0;
      let rn = 0;
      let rcx = 0;
      let rcy = 0;
      const dt = depth[t];
      for (let s = 0; s < SLOTS; s++) {
        if (died[s] !== stamp || into[s] < 0 || depth[s] !== dt) continue;
        let u = into[s];
        while (u !== t && depth[u] > dt && parent[u] >= 0) u = parent[u];
        if (u !== t) continue;
        if (recede[s] === 0) {
          n++;
          cx += x[s];
          cy += y[s];
        } else {
          rn++;
          rcx += x[s];
          rcy += y[s];
        }
      }
      if (n === 0 && rn === 0) continue;
      const dx = (n > 0 ? cx / n : rcx / rn) - x[pt];
      const dy = (n > 0 ? cy / n : rcy / rn) - y[pt];
      const rawLen = Math.sqrt(dx * dx + dy * dy);
      const startLen = Math.max(restLen[t] * 0.75, Math.min(restLen[t] * 1.15, rawLen));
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
      if (t < 0 || born[t] !== stamp || this.twins.cloned[t] === stamp) continue;
      const pt = parent[t];
      if (pt >= 0 && born[pt] === stamp) {
        x[t] = x[pt];
        y[t] = y[pt];
        this.turn[t] = this.turn[pt];
      }
    }
  }

  /** Records where each fusing node heads. */
  private pinFuse(stamp: number): void {
    const { died, into, fuseX, fuseY, x, y } = this;
    for (let s = 0; s < SLOTS; s++) {
      if (died[s] !== stamp || into[s] < 0 || this.fusing[s] >= MERGE) continue;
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
    this.maxRecede = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE) continue;
      this.order[this.bucket[this.depth[s]]++] = s;
      this.extent = s + 1;
      this.maxRecede = Math.max(this.maxRecede, this.recede[s]);
      if (this.state[s] !== LIVE) continue;
      let h = this.key[s] & (TABLE - 1);
      while (this.table[h] !== 0) h = (h + 1) & (TABLE - 1);
      this.table[h] = s + 1;
    }
    this.maxDepth = this.orderCount > 0 ? this.depth[this.order[this.orderCount - 1]] : 0;
  }
}
