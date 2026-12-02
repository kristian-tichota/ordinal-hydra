import { DUMMY_DRAWN, DUMMY_FOLD as F, DUMMY_LOOK as LOOK, VIEW } from "../../config";
import { type Hy, chainTo } from "../../math/cut";
import { clamp } from "../num";
import { TreeBuf } from "../tree";
import { ContourLayout, Rings, ringStep } from "./contour";

const MAX = VIEW.maxNodes;
const CAP = DUMMY_DRAWN + 2;
const BUCKETS = 256;
/** Deepest level a drawn node may open at; the tree buffer refuses children past depth 60. */
const DEEPEST = 58;

/** A drawn dummy: its tree, node ids, drawn index by id, nearest drawn stand-in by id, copies per drawn node, and layout inputs. */
export class Laid {
  readonly buf = new TreeBuf();
  readonly ids = new Int32Array(MAX);
  readonly indexOf = new Map<number, number>();
  readonly repOf = new Map<number, number>();
  readonly run = new Uint16Array(MAX);
  readonly rings = new Rings();
}

/** Returns the end of the run of identical siblings that starts at kids[a]. */
function runEnd(kids: readonly Hy[], a: number): number {
  let b = a + 1;
  while (b < kids.length && kids[b]!.key === kids[a]!.key) b++;
  return b;
}

/** Returns the oldest member of kids[a..b). */
function eldest(kids: readonly Hy[], a: number, b: number): Hy {
  let front = kids[a]!;
  for (let k = a + 1; k < b; k++) if (kids[k]!.id < front.id) front = kids[k]!;
  return front;
}

function hide(repOf: Map<number, number>, h: Hy, at: number): void {
  repOf.set(h.id, at);
  for (const k of h.kids) hide(repOf, k, at);
}

/** Folds a dummy into its drawn picture: identical siblings stack behind one front copy, branches far from the focus fold into stubs, the focus path deep below the focus forms a trunk, and long single-child chains shorten. */
export class DummyFold {
  private readonly front: Hy[] = [];
  private readonly parent = new Int32Array(CAP);
  private readonly depth = new Int32Array(CAP);
  private readonly first = new Int32Array(CAP);
  private readonly last = new Int32Array(CAP);
  private readonly next = new Int32Array(CAP);
  private readonly kids = new Int32Array(CAP);
  private readonly run = new Int32Array(CAP);
  private readonly dist = new Int32Array(CAP);
  private readonly open = new Uint8Array(CAP);
  private readonly split = new Uint8Array(CAP);
  private readonly path = new Uint8Array(CAP);
  /** Focus path nodes below the window: drawn with their path child only. */
  private readonly bead = new Uint8Array(CAP);
  private readonly seen = new Uint8Array(CAP);
  private readonly queue = new Int32Array(CAP);
  private readonly order = new Int32Array(CAP);
  private readonly head = new Int32Array(BUCKETS);
  private readonly tail = new Int32Array(BUCKETS);
  private readonly single = new Uint8Array(MAX);
  /** Per drawn node: whether it lies on the focus path, and its index in the outer or inner layout. */
  private readonly onPath = new Uint8Array(MAX);
  private readonly toOuter = new Int16Array(MAX);
  private readonly toInner = new Int16Array(MAX);
  /** The picture without the window, and the window laid out from the trunk tip as its own fan. */
  private readonly outer = new TreeBuf();
  private readonly inner = new TreeBuf();
  private readonly outerRings = new Rings();
  private readonly innerRings = new Rings();
  private readonly contour = new ContourLayout();
  private count = 0;
  private ends = 0;
  private nodes = 0;
  /** Depth of the window's lowest level; the trunk lies at and below it. */
  private base = 0;
  /** Whether the last choice folded a branch for the limits or stopped the focus path, and whether it stopped the focus path. */
  private folded = false;
  private stopped = false;
  /** Width over height of the stage. */
  aspect = 1.27;
  /** Front ids of the runs drawn in full in the last remembered picture; they keep that first claim on room. */
  private readonly kept = new Set<number>();
  /** The runs the last remembered picture was laid with. */
  private before: number[] = [];

  /** Writes the drawn picture of root into out, keeping the node of id focus and its path open. */
  lay(out: Laid, root: Hy, focus: number): void {
    this.count = 0;
    this.add(-1, root, 1);
    this.grow(0);
    const at = this.resolve(root, focus);
    this.choose(at, 0);
    const base = Math.max(0, this.depth[at] - F.window);
    if (this.folded && base >= 2 && this.stopped) this.choose(at, base);
    else if (this.folded && base >= 2) {
      this.emit(out, root);
      this.shape(out);
      const plain = this.span(out.buf);
      this.choose(at, base);
      this.emit(out, root);
      this.shape(out);
      if (this.span(out.buf) <= plain) return;
      this.choose(at, 0);
    }
    this.emit(out, root);
    this.shape(out);
  }

  /** Remembers which runs the last picture drew in full. */
  remember(): void {
    this.before = [...this.kept];
    this.kept.clear();
    for (let s = 1; s < this.count; s++) if (this.split[s]) this.kept.add(this.front[s]!.id);
  }

  /** Returns the runs the last remembered picture was laid with, so that an undo lays it again the same way. */
  keptIds(): number[] {
    return this.before;
  }

  /** Remembers the runs of an earlier picture again. */
  restore(ids: readonly number[]): void {
    this.kept.clear();
    for (const id of ids) this.kept.add(id);
  }

  private add(parent: number, front: Hy, run: number): number {
    if (this.count >= CAP) return -1;
    const s = this.count++;
    this.front[s] = front;
    this.parent[s] = parent;
    this.depth[s] = parent < 0 ? 0 : this.depth[parent] + 1;
    this.first[s] = this.last[s] = this.next[s] = -1;
    this.kids[s] = 0;
    this.run[s] = run;
    this.open[s] = this.split[s] = this.path[s] = this.bead[s] = 0;
    if (parent < 0) return s;
    if (this.last[parent] < 0) this.first[parent] = s;
    else this.next[this.last[parent]] = s;
    this.last[parent] = s;
    this.kids[parent]++;
    return s;
  }

  /** Adds one stacked node per run of identical children below s, recursing into each run's oldest member. */
  private grow(s: number): void {
    const kids = this.front[s]!.kids;
    for (let a = 0; a < kids.length; ) {
      const b = runEnd(kids, a);
      const c = this.add(s, eldest(kids, a, b), b - a);
      if (c < 0) return;
      this.grow(c);
      a = b;
    }
  }

  /** Returns the stacked node standing for the node of id focus, cut to the forced path depth. */
  private resolve(root: Hy, focus: number): number {
    const chain = focus === root.id ? null : chainTo(root, focus);
    let s = 0;
    for (let d = 1; chain && d < chain.length && d <= F.path; d++) {
      const key = chain[d]!.key;
      let c = this.first[s];
      while (c >= 0 && this.front[c]!.key !== key) c = this.next[c];
      if (c < 0) break;
      s = c;
    }
    return s;
  }

  private enqueue(s: number, d: number): number {
    const b = Math.min(BUCKETS - 1, d);
    this.dist[s] = b;
    this.queue[s] = -1;
    if (this.tail[b] < 0) this.head[b] = s;
    else this.queue[this.tail[b]] = s;
    this.tail[b] = s;
    return b;
  }

  /** Whether stacked node c shows below its open parent s: a bead shows its path child only. */
  private shows(s: number, c: number): boolean {
    return !this.bead[s] || this.path[c] === 1;
  }

  /** Opens the focus path above a trunk ending at depth base, then nodes nearest the focus within the limits, then splits stacks that still fit. */
  private choose(focus: number, base: number): void {
    const top = this.depth[focus];
    this.base = base;
    this.folded = false;
    this.stopped = false;
    this.open.fill(0, 0, this.count);
    this.split.fill(0, 0, this.count);
    this.path.fill(0, 0, this.count);
    this.bead.fill(0, 0, this.count);
    for (let s = focus; s >= 0; s = this.parent[s]) {
      this.path[s] = 1;
      this.bead[s] = s > 0 && this.depth[s] < this.base ? 1 : 0;
    }
    this.head.fill(-1);
    this.tail.fill(-1);
    this.ends = 1;
    this.nodes = 1;
    this.enqueue(0, 0);
    for (let d = 0; d < BUCKETS; ) {
      const s = this.head[d];
      if (s < 0) {
        d++;
        continue;
      }
      this.head[d] = this.queue[s];
      if (this.head[d] < 0) this.tail[d] = -1;
      const k = this.bead[s] ? 1 : this.kids[s];
      if (k === 0) continue;
      const deep = this.depth[s] >= DEEPEST || this.depth[s] - base >= F.reach;
      const over = !this.path[s] && (this.depth[s] <= base || this.ends + k - 1 > F.ends || this.nodes + k > F.nodes);
      if (deep || over) {
        this.folded ||= deep ? this.path[s] === 1 : over;
        this.stopped ||= deep && this.path[s] === 1;
        continue;
      }
      this.open[s] = 1;
      this.ends += k - 1;
      this.nodes += k;
      const off = s === focus || !this.path[s] ? this.dist[s] + 1 : 2 * (top - this.depth[s]) + 1;
      for (let c = this.first[s]; c >= 0; c = this.next[c]) if (this.shows(s, c)) d = Math.min(d, this.enqueue(c, this.path[c] ? 0 : off));
    }
    this.splitStacks();
  }

  private splitStacks(): void {
    let n = 0;
    this.seen[0] = 1;
    for (let s = 1; s < this.count; s++) {
      const p = this.parent[s];
      this.seen[s] = this.seen[p] && this.open[p] && this.shows(p, s) ? 1 : 0;
      if (this.seen[s] && !(this.path[s] && this.depth[s] <= this.base) && this.run[s] > 1 && this.run[s] <= F.splitMax) this.order[n++] = s;
    }
    const { depth, dist, kept, front } = this;
    this.order.subarray(0, n).sort((a, b) => Number(kept.has(front[b]!.id)) - Number(kept.has(front[a]!.id)) || depth[b] - depth[a] || dist[a] - dist[b] || a - b);
    for (let j = 0; j < n; j++) {
      const c = this.order[j];
      const more = this.run[c] - 1;
      const e = more * this.endsOf(c);
      const m = more * this.nodesOf(c);
      if (this.ends + e > F.ends || this.nodes + m > F.nodes) continue;
      this.split[c] = 1;
      this.ends += e;
      this.nodes += m;
    }
  }

  private endsOf(s: number): number {
    if (!this.open[s]) return 1;
    let e = 0;
    for (let c = this.first[s]; c >= 0; c = this.next[c]) if (this.shows(s, c)) e += (this.split[c] ? this.run[c] : 1) * this.endsOf(c);
    return e;
  }

  private nodesOf(s: number): number {
    if (!this.open[s]) return 1;
    let m = 1;
    for (let c = this.first[s]; c >= 0; c = this.next[c]) if (this.shows(s, c)) m += (this.split[c] ? this.run[c] : 1) * this.nodesOf(c);
    return m;
  }

  private emit(out: Laid, root: Hy): void {
    out.buf.reset();
    out.indexOf.clear();
    out.repOf.clear();
    out.ids[0] = root.id;
    out.indexOf.set(root.id, 0);
    out.repOf.set(root.id, 0);
    out.run[0] = 1;
    this.onPath[0] = 1;
    this.emitKids(out, 0, root, 0);
  }

  /** Emits the children of h, drawn at i and standing for stacked node s: split runs in full, others as their oldest member. */
  private emitKids(out: Laid, s: number, h: Hy, i: number): void {
    const kids = h.kids;
    for (let a = 0, c = this.first[s]; a < kids.length && c >= 0; c = this.next[c]) {
      const b = runEnd(kids, a);
      if (!this.shows(s, c)) {
        for (let k = a; k < b; k++) hide(out.repOf, kids[k]!, i);
        out.buf.stub[i] = 1;
      } else if (this.split[c]) for (let k = a; k < b; k++) this.place(out, c, kids[k]!, i, 1);
      else {
        const front = eldest(kids, a, b);
        const j = this.place(out, c, front, i, b - a);
        for (let k = a; k < b; k++) if (kids[k] !== front) hide(out.repOf, kids[k]!, j);
      }
      a = b;
    }
  }

  private place(out: Laid, s: number, h: Hy, parent: number, copies: number): number {
    const i = out.buf.child(parent, h.label);
    if (i < 0) {
      hide(out.repOf, h, parent);
      if (parent > 0) out.buf.stub[parent] = 1;
      return parent;
    }
    out.ids[i] = h.id;
    this.onPath[i] = this.path[s];
    out.indexOf.set(h.id, i);
    out.repOf.set(h.id, i);
    out.run[i] = copies;
    if (h.kids.length === 0 || this.open[s]) this.emitKids(out, s, h, i);
    else {
      out.buf.stub[i] = 1;
      for (const k of h.kids) hide(out.repOf, k, i);
    }
    return i;
  }

  /** Sets ring distances and sizes, shrinking the trunk toward the body, receding high levels, and shortening links deep in single-child chains, with room for stack shadows; then lays out. */
  private shape(out: Laid): void {
    const { buf, run, rings: g } = out;
    buf.rekey(true);
    g.ring[0] = 0;
    this.single[0] = 0;
    for (let i = 1; i < buf.count; i++) {
      const p = buf.parent[i];
      const chained = p > 0 && buf.kids[p] === 1 && buf.stub[p] === 0 && buf.kind[p] === 0;
      const d = buf.depth[i];
      const rel = d - this.base;
      const trunk = rel <= 0 && this.onPath[i] === 1;
      const level = rel > 0 ? rel : d;
      const size = trunk ? Math.max(F.trunkMin, F.trunk ** (1 - rel)) : Math.max(F.recedeMin, F.recede ** Math.max(0, level - F.recedeFrom));
      this.single[i] = chained ? this.single[p] + 1 : 0;
      g.scale[i] = size;
      g.ring[i] = g.ring[p] + (trunk ? ringStep(d) : ringStep(level) * (this.single[i] > F.chainFrom ? F.chain : 1)) * size;
      g.room[i] = Math.min(F.shadows, run[i] - 1) * F.step * size;
      g.width[i] = 0;
    }
    this.arrange(buf, g);
    for (let i = 1; i < buf.count; i++) if (buf.stub[i] && buf.kids[i] === 0) buf.radius[i] = VIEW.knotRadius * g.scale[i];
  }

  /** Returns the larger side of the box around a laid-out picture and its post, the height weighed by the stage's aspect. */
  private span(buf: TreeBuf): number {
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    for (let i = 1; i < buf.count; i++) {
      minX = Math.min(minX, buf.x[i]);
      maxX = Math.max(maxX, buf.x[i]);
      minY = Math.min(minY, buf.y[i]);
    }
    return Math.max(maxX - minX, (LOOK.post + LOOK.postWidth - minY) * this.aspect);
  }

  /** Lays out buf; with a trunk, the window above its tip fans out as a crown of its own around a centre one ring behind the tip, and the tip keeps the crown's width so the root's other branches make way. */
  private arrange(buf: TreeBuf, g: Rings): void {
    let tip = -1;
    for (let i = 1; i < buf.count && this.base > 0; i++) if (this.onPath[i] && buf.depth[i] === this.base) tip = i;
    if (tip < 0 || buf.kids[tip] === 0) return this.contour.place(buf, g, VIEW.fan);
    let end = tip + 1;
    while (end < buf.count && buf.depth[end] > buf.depth[tip]) end++;
    const { outer, inner, outerRings, innerRings, toOuter, toInner } = this;
    outer.reset();
    toOuter[0] = 0;
    for (let i = 1; i < buf.count; i++) {
      if (i > tip && i < end) continue;
      const o = (toOuter[i] = outer.child(toOuter[buf.parent[i]], buf.kind[i]));
      outer.stub[o] = buf.stub[i];
      outerRings.copy(g, i, o, 0);
    }
    inner.reset();
    toInner[tip] = 0;
    for (let i = tip + 1; i < end; i++) {
      const k = (toInner[i] = inner.child(toInner[buf.parent[i]], buf.kind[i]));
      inner.stub[k] = buf.stub[i];
      innerRings.copy(g, i, k, g.ring[tip] - VIEW.ring);
    }
    this.contour.place(inner, innerRings, F.crown);
    if (this.contour.stretch > 1) this.contour.place(inner, innerRings, Math.min(VIEW.fan, F.crown * this.contour.stretch));
    for (let k = 1; k < inner.count; k++) inner.y[k] += VIEW.ring * this.contour.stretch;
    let left = 0;
    let right = 0;
    for (let k = 1; k < inner.count; k++) {
      left = Math.min(left, inner.x[k] - inner.radius[k]);
      right = Math.max(right, inner.x[k] + inner.radius[k]);
    }
    outerRings.width[toOuter[tip]] = Math.min(right - left, Math.max(0, 1.5 * VIEW.fan * g.ring[tip] - 2 * VIEW.headRadius));
    this.contour.place(outer, outerRings, VIEW.fan);
    for (let i = 0; i < buf.count; i++) {
      if (i > tip && i < end) continue;
      const o = toOuter[i];
      buf.x[i] = outer.x[o];
      buf.y[i] = outer.y[o];
      buf.angle[i] = outer.angle[o];
      buf.radius[i] = outer.radius[o];
    }
    let low = Infinity;
    let high = -Infinity;
    for (let k = 1; k < inner.count; k++) {
      low = Math.min(low, inner.angle[k]);
      high = Math.max(high, inner.angle[k]);
    }
    const lo = -VIEW.fan - low;
    const hi = VIEW.fan - high;
    const turn = lo > hi ? (lo + hi) / 2 : clamp(buf.angle[tip], lo, hi);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (let i = tip + 1; i < end; i++) {
      const k = toInner[i];
      buf.x[i] = buf.x[tip] + inner.x[k] * c - inner.y[k] * s;
      buf.y[i] = buf.y[tip] + inner.x[k] * s + inner.y[k] * c;
      buf.angle[i] = inner.angle[k] + turn;
      buf.radius[i] = inner.radius[k];
    }
    buf.radius[tip] = VIEW.knotRadius * g.scale[tip];
  }
}
