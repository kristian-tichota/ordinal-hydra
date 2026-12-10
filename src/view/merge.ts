import { wrap } from "./num";
import { DEPTHS, FREE, LIVE, MERGE, SLOTS, type Slots } from "./slots";
import type { TreeBuf } from "./tree";

const DIED = 0;
const KEPT = 1;
const BORN = 2;
const SWELL = 2.2;

/** Pairs the copies of a run across rebuilds: folds slide onto the copy that stays, splits start on it. */
export class Twins {
  /** Stamps at which each slot took a merging copy, or started as a split copy. */
  readonly absorbed = new Uint32Array(SLOTS);
  readonly absorbedCopies = new Float64Array(SLOTS);
  readonly cloned = new Uint32Array(SLOTS);
  private readonly swelled = new Uint32Array(SLOTS);
  /** Per slot, the copy it folds into and that copy's key, as of the last match. */
  private readonly of = new Int16Array(SLOTS).fill(-1);
  private readonly ofKey = new Int32Array(SLOTS);
  private readonly firstKid = new Int16Array(SLOTS);
  private readonly nextKid = new Int16Array(SLOTS);
  private readonly kidsA = new Int16Array(SLOTS);
  private readonly kidsB = new Int16Array(SLOTS);
  private readonly pairA = new Int16Array(SLOTS);
  private readonly pairB = new Int16Array(SLOTS);

  /** Sets each matched slot's queue place and front, and counts each front's receding copies. */
  queue(slots: Slots, buf: TreeBuf, stamp: number): void {
    const { slotOf, recede, fronted, mirrorOf, born, lag, vlag } = slots;
    for (let i = 0; i < buf.count; i++) if (slotOf[i] >= 0) fronted[slotOf[i]] = 0;
    for (let i = 0; i < buf.count; i++) {
      const s = slotOf[i];
      if (s < 0) continue;
      const m = buf.mirror[i] >= 0 ? slotOf[buf.mirror[i]] : -1;
      const p = i > 0 ? slotOf[buf.parent[i]] : -1;
      mirrorOf[s] = m;
      recede[s] = Math.min(DEPTHS - 1, (p >= 0 ? recede[p] : 0) + buf.queue[i]);
      if (born[s] === stamp) {
        lag[s] = recede[s];
        vlag[s] = 0;
      }
      if (buf.queue[i] > 0 && m >= 0) fronted[m] = Math.min(255, fronted[m] + 1);
    }
  }

  /** Records each matched slot's twin and that twin's key. */
  record(slots: Slots, buf: TreeBuf): void {
    const { slotOf, key } = slots;
    for (let i = 0; i < buf.count; i++) {
      const s = slotOf[i];
      if (s < 0) continue;
      const t = buf.twin[i] >= 0 ? slotOf[buf.twin[i]] : -1;
      this.of[s] = t;
      this.ofKey[s] = t >= 0 ? key[t] : 0;
    }
  }

  /** Slides each removed copy onto the twin that took its count, pairing descendants by angle. */
  merge(slots: Slots, stamp: number): void {
    const { state, parent, key, died, grew, turn, len } = slots;
    const { pairA, pairB, kidsA, kidsB } = this;
    this.link(slots);
    let top = 0;
    for (let s = 0; s < SLOTS; s++) {
      const p = parent[s];
      const t = this.of[s];
      if (died[s] !== stamp || p < 0 || t < 0 || slots.recede[s] > 0 || state[p] !== LIVE || state[t] !== LIVE || key[t] !== this.ofKey[s] || parent[t] !== p || grew[t] !== stamp) continue;
      pairA[top] = s;
      pairB[top++] = t;
    }
    while (top > 0) {
      const a = pairA[--top];
      const b = pairB[top];
      const pa = parent[a];
      const pb = parent[b];
      const angA = turn[a] - (pa >= 0 ? turn[pa] : 0);
      const angB = turn[b] - (pb >= 0 ? turn[pb] : 0);
      slots.into[a] = b;
      slots.intoKey[a] = key[b];
      slots.fusing[a] = MERGE;
      slots.fuseX[a] = wrap(angA - angB);
      slots.fuseY[a] = len[a] - len[b];
      slots.slide[a] = 1;
      slots.vslide[a] = 0;
      if (this.absorbed[b] !== stamp) {
        this.absorbed[b] = stamp;
        this.absorbedCopies[b] = 0;
      }
      this.absorbedCopies[b] += slots.copies[a];
      const na = this.kidsBy(slots, a, DIED, stamp, kidsA);
      const nb = this.kidsBy(slots, b, KEPT, stamp, kidsB);
      for (let k = 0; k < na && k < nb; k++) {
        pairA[top] = kidsA[k];
        pairB[top++] = kidsB[k];
      }
    }
  }

  /** Starts each new split copy on the twin whose count it took, pairing descendants by angle. */
  split(slots: Slots, buf: TreeBuf, stamp: number): void {
    const { state, parent, born, fell, slotOf } = slots;
    const { pairA, pairB, kidsA, kidsB } = this;
    let top = 0;
    for (let i = 1; i < buf.count; i++) {
      const c = slotOf[i];
      const t = buf.twin[i] >= 0 ? slotOf[buf.twin[i]] : -1;
      if (c < 0 || t < 0 || buf.queue[i] > 0 || born[c] !== stamp || fell[t] !== stamp || state[t] !== LIVE || parent[t] !== parent[c]) continue;
      pairA[top] = c;
      pairB[top++] = t;
    }
    while (top > 0) {
      const c = pairA[--top];
      const t = pairB[top];
      this.copyPose(slots, c, t);
      this.cloned[c] = stamp;
      const na = this.kidsBy(slots, c, BORN, stamp, kidsA);
      const nb = this.kidsBy(slots, t, KEPT, stamp, kidsB);
      for (let k = 0; k < na && k < nb && top < SLOTS; k++) {
        pairA[top] = kidsA[k];
        pairB[top++] = kidsB[k];
      }
    }
  }

  /** Swells the subtree of each queue front whose run gained a copy this stamp, once. */
  swell(slots: Slots, buf: TreeBuf, stamp: number): void {
    const { slotOf, fronted, grew, born, growth, restRadius } = slots;
    for (let i = 1; i < buf.count; i++) {
      const s = slotOf[i];
      if (s < 0) continue;
      const f = fronted[s] && grew[s] === stamp && this.absorbed[s] !== stamp ? i : born[s] === stamp && buf.queue[i] > 0 ? buf.twin[i] : -1;
      const fs = f >= 0 ? slotOf[f] : -1;
      if (fs < 0 || born[fs] === stamp || this.swelled[fs] === stamp) continue;
      this.swelled[fs] = stamp;
      for (let j = f; j === f || (j < buf.count && buf.depth[j] > buf.depth[f]); j++) {
        const k = slotOf[j];
        if (k < 0 || born[k] === stamp || slots.radius[k] > restRadius[k] * 1.04) continue;
        const pulse = SWELL * restRadius[k];
        if (growth[k] < pulse) growth[k] = pulse;
      }
    }
  }

  /** Links the children of every used slot. */
  private link(slots: Slots): void {
    const { state, parent } = slots;
    const { firstKid, nextKid } = this;
    firstKid.fill(-1);
    for (let s = SLOTS - 1; s >= 0; s--) {
      const p = parent[s];
      if (state[s] === FREE || p < 0) continue;
      nextKid[s] = firstKid[p];
      firstKid[p] = s;
    }
  }

  /** Fills out with p's children that died, stayed, or were born this stamp, by rest angle. */
  private kidsBy(slots: Slots, p: number, which: number, stamp: number, out: Int16Array): number {
    const { restSeg, died, born, state } = slots;
    let n = 0;
    for (let c = this.firstKid[p]; c >= 0; c = this.nextKid[c]) {
      const ok = which === DIED ? died[c] === stamp : which === BORN ? born[c] === stamp : state[c] === LIVE && born[c] !== stamp;
      if (!ok) continue;
      const a = wrap(restSeg[c] - restSeg[p]);
      let k = n++;
      for (; k > 0 && wrap(restSeg[out[k - 1]] - restSeg[p]) > a; k--) out[k] = out[k - 1];
      out[k] = c;
    }
    return n;
  }

  /** Puts slot c at rest on the current pose of slot t. */
  private copyPose(slots: Slots, c: number, t: number): void {
    slots.x[c] = slots.x[t];
    slots.y[c] = slots.y[t];
    slots.turn[c] = slots.turn[t];
    slots.bend[c] = slots.bend[t];
    slots.len[c] = slots.len[t];
    slots.radius[c] = slots.radius[t];
    slots.width[c] = slots.width[t];
    slots.lag[c] = slots.lag[t];
    slots.tangentX[c] = slots.tangentX[t];
    slots.tangentY[c] = slots.tangentY[t];
    slots.vbend[c] = 0;
    slots.vlen[c] = 0;
    slots.growth[c] = 0;
    slots.vwidth[c] = 0;
    slots.vlag[c] = 0;
    slots.fresh[c] = 0;
  }
}
