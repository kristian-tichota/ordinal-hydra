import { VIEW } from "../config";
import { type Ord, type Term, cmp, finiteValue, isZero } from "../math/ordinal";
import type { Carry } from "./slots";
import { PLAIN, type TreeBuf } from "./tree";

const MAX = VIEW.maxNodes;
const TABLE = 1024;
const COPIES = 12;
const FULL = 3;
const SHOW = 0.085;
const DETAIL = 0.22;
const QUEUE = 0.73;
const BACK = 0.66;
const FAN = 1.5;
const PITCH = 0.48;
const FILL = 0.86;
const NECK = 3 * VIEW.ring;
const LOOSE = 2.35 * VIEW.ring;
const ROOT_HEAD = 0.9 * VIEW.headRadius;
const NEAR = 0.6;
const CROWN_QUEUE = 0.8;
const CROWN_FAN = 0.62;
const CROWN_PITCH = 0.55;
const CROWN_SPAN = 1.4;
const CROWN_FILL = 0.46;
const CROWN_EVEN = 0.5;
const CROWN_NEAR = 0.62;
const STALK = 0.7 * VIEW.ring;
const STEM = 0.86 * VIEW.ring;
const INNER_HEAD = 0.72 * VIEW.headRadius;

/** No cut since the last frame. */
export const STILL = 0;
/** One head was cut. */
export const CUT = 1;
/** Copies left the front of the root run under the blade. */
export const DRAIN = 2;
/** A step-down chain advanced; root runs keep their places. */
export const KEEP = 3;

function mix(a: number, b: number): number {
  let h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

function height(exp: Ord): number {
  const n = finiteValue(exp);
  return n === null ? FULL : Math.min(FULL, n);
}

class Frame {
  count = 0;
  focus = -1;
  readonly key = new Int32Array(MAX);
  readonly parent = new Int16Array(MAX);
  readonly first = new Int16Array(MAX);
  readonly next = new Int16Array(MAX);
  readonly last = new Int16Array(MAX);
  readonly copy = new Int16Array(MAX);
  readonly place = new Int16Array(MAX);
  readonly size = new Float64Array(MAX);
  readonly cut = new Uint8Array(MAX);
  readonly exp: Ord[] = [];
}

/** Lays a duel hydra out as fronds and carries node identity between frames. */
export class Fronds implements Carry {
  readonly src = new Int16Array(MAX);
  /** Drawn copies of the root run under the blade. */
  queue = 0;
  /** Whether the last frame was matched against one before it. */
  carried = false;
  private old = new Frame();
  private cur = new Frame();
  private readonly matched = new Uint8Array(MAX);
  private readonly now = new Int16Array(MAX);
  private readonly places = new Int16Array(64);
  private readonly mergeKey = new Int32Array(TABLE);
  private readonly mergeTo = new Int16Array(TABLE);
  private readonly mergeAt = new Uint32Array(TABLE);
  private stamp = 0;
  private serial = 0;
  private mode = STILL;
  private left = 0;
  private flip = false;
  private buf!: TreeBuf;

  /** Forgets the previous frame. */
  reset(): void {
    this.old.count = 0;
  }

  /** Builds terms into buf; mode names the last cut, left the copies it removed. */
  build(buf: TreeBuf, terms: readonly Term[], largestFirst: boolean, mode = STILL, left = 0): void {
    const cur = this.cur;
    this.buf = buf;
    this.carried = this.old.count > 0;
    this.mode = this.carried ? mode : STILL;
    this.left = left;
    this.flip = largestFirst;
    this.stamp++;
    this.matched.fill(0, 0, this.old.count);
    const root = buf.reset();
    cur.count = 0;
    cur.focus = -1;
    cur.exp.length = 0;
    this.note(root, -1, [], 0, 0, 0);
    cur.key[root] = buf.key[root];
    this.matched[0] = 1;
    this.now[0] = root;
    buf.x[root] = 0;
    buf.y[root] = 0;
    buf.angle[root] = 0;
    buf.radius[root] = VIEW.bodyRadius;
    buf.thick[root] = 0;
    this.src[root] = -1;
    this.grow(root, terms, this.old.count > 0 ? 0 : -1, true, 1, 0);
    buf.focus = cur.focus;
    this.queue = 0;
    for (let a = cur.focus; a > 0; a = cur.parent[a]) if (cur.parent[a] === root) for (let c = cur.first[root]; c >= 0; c = cur.next[c]) if (cmp(cur.exp[c], cur.exp[a]) === 0) this.queue++;
    this.settle();
    for (let a = cur.focus; a > 0; a = cur.parent[a]) cur.cut[a] = 1;
    this.cur = this.old;
    this.old = cur;
  }

  mergeOf(key: number): number {
    for (let h = key & (TABLE - 1); ; h = (h + 1) & (TABLE - 1)) {
      if (this.mergeAt[h] !== this.stamp) return -1;
      if (this.mergeKey[h] === key) return this.mergeTo[h];
    }
  }

  private note(i: number, parent: number, exp: Ord, copy: number, place: number, size: number): void {
    const cur = this.cur;
    cur.count = i + 1;
    cur.parent[i] = parent;
    cur.first[i] = -1;
    cur.next[i] = -1;
    cur.last[i] = -1;
    cur.copy[i] = copy;
    cur.place[i] = place;
    cur.size[i] = size;
    cur.cut[i] = 0;
    cur.exp[i] = exp;
    if (parent < 0) return;
    if (cur.last[parent] < 0) cur.first[parent] = i;
    else cur.next[cur.last[parent]] = i;
    cur.last[parent] = i;
  }

  /** Returns the unmatched old child of po for a copy of exp at a queue index. */
  private find(po: number, exp: Ord, copy: number, place: number): number {
    const old = this.old;
    const byPlace = this.mode === KEEP && po === 0;
    for (let c = old.first[po]; c >= 0; c = old.next[c]) {
      if (old.copy[c] !== copy || this.matched[c]) continue;
      if (byPlace ? old.place[c] === place && isZero(old.exp[c]) === isZero(exp) : cmp(old.exp[c], exp) === 0) return c;
    }
    return -1;
  }

  /** Returns the size of the old run of exp under po, or -1 without one. */
  private had(po: number, exp: Ord): number {
    const old = this.old;
    for (let c = old.first[po]; c >= 0; c = old.next[c]) if (cmp(old.exp[c], exp) === 0) return old.size[c];
    return -1;
  }

  /** Returns how many copies of the old run of exp under po are drawn. */
  private drawn(po: number, exp: Ord): number {
    const old = this.old;
    let n = 0;
    for (let c = old.first[po]; c >= 0; c = old.next[c]) if (cmp(old.exp[c], exp) === 0) n++;
    return n;
  }

  /** Adds the runs of terms under node p, matched against old node po. */
  private grow(p: number, terms: readonly Term[], po: number, path: boolean, s: number, dir: number): void {
    const n = terms.length;
    if (n === 0) return;
    const { buf, cur, old, places } = this;
    const root = p === 0;
    const flip = root && this.flip;
    for (let j = n - 1, prev = -1; j >= 0; j--) {
      prev = flip ? j : Math.max(height(terms[j].exp), prev + 1);
      places[j] = prev;
    }
    const at = path ? (flip ? 0 : n - 1) : -1;
    const even = !root && n === 1 && isZero(terms[0].exp) && terms[0].coef <= 4;
    let oc = -1;
    if (po >= 0 && (this.mode === CUT || this.mode === DRAIN)) for (let c = old.first[po]; c >= 0; c = old.next[c]) if (old.cut[c]) oc = c;
    const ends = oc >= 0 && (oc === old.focus || (root && this.mode === DRAIN));
    let to = -1;
    if (oc >= 0 && !ends) {
      for (let j = 0; j < n; j++) {
        if (cmp(terms[j].exp, old.exp[oc]) >= 0) continue;
        const before = this.had(po, terms[j].exp);
        if (before < 0 || terms[j].coef > before) {
          to = j;
          break;
        }
      }
    }
    let carrier = -1;
    for (let j = 0; j < n; j++) {
      const t = terms[j];
      const leaf = isZero(t.exp);
      const v = places[j];
      const back = BACK ** Math.max(0, v - FULL);
      const kept = to === j ? this.drawn(po, t.exp) : 0;
      const shift = oc >= 0 && cmp(old.exp[oc], t.exp) === 0 ? (ends ? this.left : 1) : 0;
      for (let u = 0; u < COPIES && u < t.coef; u++) {
        const q = (root || !even ? (root ? QUEUE : CROWN_QUEUE) : 1) ** u;
        const size = s * back * q;
        if (size < SHOW) break;
        let o = po < 0 ? -1 : to === j && u === kept ? oc : this.find(po, t.exp, u + shift, v);
        if (o >= 0 && this.matched[o]) o = -1;
        const i = buf.child(p, PLAIN);
        if (i < 0) return;
        this.note(i, p, t.exp, u, v, t.coef);
        this.pose(i, p, root, flip, even, leaf, n === 1, v, u, t.coef, s, dir, size);
        if (o >= 0) {
          this.matched[o] = 1;
          this.now[o] = i;
          buf.key[i] = old.key[o];
          this.src[i] = -1;
          if (o === oc) carrier = i;
        } else {
          buf.key[i] = mix(0x2f6b1d35, ++this.serial);
          this.src[i] = to === j && carrier >= 0 ? carrier : this.src[p] >= 0 ? this.twin(this.src[p], t.exp, u) : -1;
        }
        cur.key[i] = buf.key[i];
        const ahead = path && j === at && u === 0;
        if (leaf) {
          if (ahead && cur.focus < 0) cur.focus = i;
          continue;
        }
        if (size >= DETAIL || ahead) this.grow(i, t.exp, o, ahead, size, Math.atan2(buf.x[i] - buf.x[p], buf.y[p] - buf.y[i]));
      }
    }
    if (oc >= 0 && !ends && !this.matched[oc] && to >= 0 && cur.last[p] >= 0) {
      let tail = -1;
      for (let c = cur.first[p]; c >= 0; c = cur.next[c]) if (cmp(cur.exp[c], terms[to].exp) === 0) tail = c;
      if (tail >= 0) this.merge(old.key[oc], tail);
    }
  }

  /** Returns the child of new node p for a copy of exp, or p. */
  private twin(p: number, exp: Ord, copy: number): number {
    const cur = this.cur;
    for (let c = cur.first[p]; c >= 0; c = cur.next[c]) if (cur.copy[c] === copy && cmp(cur.exp[c], exp) === 0) return c;
    return p;
  }

  /** Places node i by its place and queue index about its parent. */
  private pose(i: number, p: number, root: boolean, flip: boolean, even: boolean, leaf: boolean, alone: boolean, v: number, u: number, count: number, s: number, dir: number, size: number): void {
    const buf = this.buf;
    const deep = Math.max(0, v - FULL);
    let a: number;
    let len: number;
    if (root) {
      const q = QUEUE ** u;
      const room = FILL * PITCH * BACK ** Math.max(0, v - FULL + 1);
      const run = PITCH * Math.min(v, FULL) + (deep > 0 ? (PITCH * BACK * (1 - BACK ** deep)) / (1 - BACK) : 0);
      a = (flip ? run + room - FAN : FAN - run) - room * (1 - q);
      len = (leaf ? LOOSE : NECK) * BACK ** deep * (NEAR + (1 - NEAR) * q);
    } else if (even) {
      a = dir + ((Math.min(count, 4) - 1) / 2 - u) * CROWN_EVEN;
      len = STALK * s;
    } else {
      const q = CROWN_QUEUE ** u;
      const front = dir + CROWN_FAN - CROWN_PITCH * Math.min(v, FULL) - (deep > 0 ? (CROWN_PITCH * BACK * (1 - BACK ** deep)) / (1 - BACK) : 0);
      a = front - (alone ? CROWN_SPAN : CROWN_FILL * BACK ** Math.max(0, v - FULL + 1)) * (1 - q);
      len = (leaf ? STALK : STEM) * s * BACK ** deep * (CROWN_NEAR + (1 - CROWN_NEAR) * q);
    }
    buf.x[i] = buf.x[p] + Math.sin(a) * len;
    buf.y[i] = buf.y[p] - Math.cos(a) * len;
    buf.angle[i] = Math.atan2(buf.x[i], -buf.y[i]);
    buf.radius[i] = (leaf ? (root ? ROOT_HEAD : INNER_HEAD) : VIEW.knotRadius) * size;
    buf.thick[i] = VIEW.neckWidth * (root ? 1.5 : 1) * size ** 0.85;
  }

  /** Lets each removed node fall when it was cut, or draw back into its parent. */
  private settle(): void {
    const old = this.old;
    for (let o = 1; o < old.count; o++) {
      if (this.matched[o]) continue;
      const po = old.parent[o];
      if (!this.matched[po]) continue;
      const cut = old.cut[o] === 1 && (this.mode === CUT || this.mode === DRAIN);
      const swept = this.mode === DRAIN && po === 0 && this.sweptRun(o);
      if (!cut && !swept && this.mergeOf(old.key[o]) < 0) this.merge(old.key[o], this.now[po]);
    }
  }

  /** Returns whether old root child o belongs to the run under the blade. */
  private sweptRun(o: number): boolean {
    const old = this.old;
    for (let c = old.first[0]; c >= 0; c = old.next[c]) if (old.cut[c]) return cmp(old.exp[c], old.exp[o]) === 0;
    return false;
  }

  private merge(key: number, to: number): void {
    let h = key & (TABLE - 1);
    while (this.mergeAt[h] === this.stamp) h = (h + 1) & (TABLE - 1);
    this.mergeAt[h] = this.stamp;
    this.mergeKey[h] = key;
    this.mergeTo[h] = to;
  }
}
