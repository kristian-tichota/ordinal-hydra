import { VIEW } from "../../config";
import type { TreeBuf } from "../tree";

const MAX = VIEW.maxNodes;
const LEVELS = 64;
/** Factor on each node's own width, for air between siblings. */
const LOOSE = 1.15;
/** Width a labelled knot keeps on its clockwise side for its mini-hydra, per unit of size. */
const KNOT_LABEL = 3 * VIEW.headRadius;
/** Most a root fan spreads beyond its packed width, as a factor of that width. */
const ROOT_LOOSE = 1.9;
/** Radial width of the bands that outlines compare, in world units. */
const BAND = 40;
/** Half the width a rod keeps clear in the bands it crosses, in world units. */
const ROD_HALF = 9;

/** Returns the ring spacing between depth d − 1 and depth d, as on the main hydra. */
export function ringStep(d: number): number {
  return VIEW.ring * Math.max(VIEW.ringMin, VIEW.ringShrink ** (Math.max(1, d) - 1));
}

/** Per-node layout inputs of a dummy picture: ring distance from the body, size factor, extra width on the clockwise side, and extra width centred. */
export class Rings {
  readonly ring = new Float32Array(MAX);
  readonly scale = new Float32Array(MAX).fill(1);
  readonly room = new Float32Array(MAX);
  readonly width = new Float32Array(MAX);

  /** Copies node i of src to node k. */
  copy(src: Rings, i: number, k: number, minus: number): void {
    this.ring[k] = src.ring[i] - minus;
    this.scale[k] = src.scale[i];
    this.room[k] = src.room[i];
    this.width[k] = src.width[i];
  }
}

/** Lays out a tree on rings around its root, packing sibling subtrees by their angular outline on each level so that children stay close to their parent. */
export class ContourLayout {
  private readonly end = new Int16Array(MAX);
  private readonly off = new Float64Array(MAX);
  private readonly acc = new Float64Array(MAX);
  private readonly band = new Int16Array(MAX);
  private readonly ringOf = new Float64Array(MAX);
  private readonly left = new Float64Array(MAX);
  private readonly right = new Float64Array(MAX);
  private readonly placed = new Float64Array(LEVELS);
  private readonly lowest = new Float64Array(LEVELS);
  private readonly kids: number[] = [];
  /** Factor the last layout scaled its rings by to keep the root fan within its spread. */
  stretch = 1;

  /** Writes positions, angles, and radii of buf from rings g, keeping the root's children within ±spread. */
  place(buf: TreeBuf, g: Rings, spread: number): void {
    const n = buf.count;
    this.measure(buf, g, n);
    for (let p = n - 1; p >= 0; p--) if (buf.kids[p] > 0) this.pack(buf, p);
    const [low, high] = this.extent(buf, 0);
    const half = Math.max(this.middle() - low, high - this.middle());
    const f = half > spread ? half / spread : 1;
    this.stretch = f;
    if (f === 1) this.loosen(spread, half);
    const mid = this.middle();
    buf.angle[0] = 0;
    buf.x[0] = 0;
    buf.y[0] = 0;
    for (let i = 1; i < n; i++) {
      const p = buf.parent[i];
      buf.angle[i] = (p === 0 ? (this.off[i] - mid) / f : buf.angle[p] + this.off[i] / f);
      const r = g.ring[i] * f;
      buf.x[i] = Math.sin(buf.angle[i]) * r;
      buf.y[i] = -Math.cos(buf.angle[i]) * r;
    }
  }

  /** Sets each node's radius, half-widths in angle at its ring, and subtree end. */
  private measure(buf: TreeBuf, g: Rings, n: number): void {
    buf.radius[0] = VIEW.bodyRadius;
    for (let i = n - 1; i >= 0; i--) {
      this.end[i] = i + 1;
      this.off[i] = 0;
    }
    for (let i = n - 1; i > 0; i--) {
      const p = buf.parent[i];
      if (this.end[i] > this.end[p]) this.end[p] = this.end[i];
      const leaf = buf.kids[i] === 0;
      const s = g.scale[i];
      const r = (leaf ? VIEW.headRadius : VIEW.knotRadius) * s;
      buf.radius[i] = r;
      const ring = Math.max(1, g.ring[i]);
      this.band[i] = Math.round(g.ring[i] / BAND);
      this.ringOf[i] = ring;
      const half = (r * LOOSE + VIEW.gap * 0.5 * s + g.width[i] * 0.5 + (leaf ? buf.kind[i] * r * 0.5 : 0)) / ring;
      this.left[i] = half;
      this.right[i] = half + (g.room[i] + (!leaf && buf.kind[i] > 0 ? KNOT_LABEL * s : 0)) / ring;
    }
  }

  /** Places the children of p side by side as tight as their outlines allow, centred under p. */
  private pack(buf: TreeBuf, p: number): void {
    const kids = this.kids;
    kids.length = 0;
    for (let c = p + 1; c < this.end[p]; c = this.end[c]) kids.push(c);
    this.placed.fill(-Infinity);
    let last = 0;
    for (let j = 0; j < kids.length; j++) {
      const c = kids[j]!;
      let shift = j === 0 ? 0 : last;
      if (j > 0) {
        this.outline(buf, c, true);
        shift = Math.max(shift, this.clearance());
      }
      this.off[c] = shift;
      last = shift;
      this.outline(buf, c, false);
      for (let k = 0; k < LEVELS; k++) if (Number.isFinite(this.lowest[k])) this.placed[k] = Math.max(this.placed[k], shift + this.lowest[k]);
    }
    if (p === 0) return;
    const mid = (this.off[kids[0]!] + this.off[kids[kids.length - 1]!]) / 2;
    for (const c of kids) this.off[c] -= mid;
  }

  /** Returns the least shift that keeps the left outline in lowest clear of the placed outline on its band and the bands beside it. */
  private clearance(): number {
    const { placed, lowest } = this;
    let shift = -Infinity;
    for (let k = 0; k < LEVELS; k++) {
      const low = lowest[k];
      if (!Number.isFinite(low)) continue;
      for (let q = Math.max(0, k - 1); q <= Math.min(LEVELS - 1, k + 1); q++) if (Number.isFinite(placed[q])) shift = Math.max(shift, placed[q] - low);
    }
    return shift;
  }

  /** Returns the middle between the root's first and last child. */
  private middle(): number {
    let lastKid = 1;
    for (let c = 1; c < this.end[0]; c = this.end[c]) lastKid = c;
    return (this.off[1] + this.off[lastKid]) / 2;
  }

  /** Writes into lowest the left (or right) outline of the subtree of c per ring band, relative to c's angle and band, with each rod marked in the bands it crosses. */
  private outline(buf: TreeBuf, c: number, isLeft: boolean): void {
    this.lowest.fill(isLeft ? Infinity : -Infinity);
    const top = this.band[c];
    this.acc[c] = 0;
    for (let u = c; u < this.end[c]; u++) {
      if (u > c) this.acc[u] = this.acc[buf.parent[u]] + this.off[u];
      const k = this.band[u] - top;
      if (k < 0 || k >= LEVELS) continue;
      this.lowest[k] = isLeft ? Math.min(this.lowest[k], this.acc[u] - this.left[u]) : Math.max(this.lowest[k], this.acc[u] + this.right[u]);
      if (u === c) continue;
      const p = buf.parent[u];
      for (let q = Math.max(0, this.band[p] - top + 1); q < k; q++) {
        const r = (q + top) * BAND;
        const a = this.rodAt(p, u, r);
        const half = ROD_HALF / Math.max(1, r);
        this.lowest[q] = isLeft ? Math.min(this.lowest[q], a - half) : Math.max(this.lowest[q], a + half);
      }
    }
    if (isLeft) return;
    for (let k = 0; k < LEVELS; k++) if (this.lowest[k] === -Infinity) this.lowest[k] = Infinity;
  }

  /** Returns the angle, relative to the outline's root, of the point at distance r from the body on the straight rod from p to u. */
  private rodAt(p: number, u: number, r: number): number {
    const r0 = this.ringOf[p];
    const r1 = this.ringOf[u];
    const x0 = Math.sin(this.acc[p]) * r0;
    const y0 = Math.cos(this.acc[p]) * r0;
    const dx = Math.sin(this.acc[u]) * r1 - x0;
    const dy = Math.cos(this.acc[u]) * r1 - y0;
    const a = dx * dx + dy * dy;
    const b = 2 * (x0 * dx + y0 * dy);
    const c = x0 * x0 + y0 * y0 - r * r;
    const t = a > 0 ? Math.min(1, Math.max(0, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a))) : 0;
    return Math.atan2(x0 + dx * t, y0 + dy * t);
  }

  /** Returns the angular extent of the whole tree below p relative to p's children's offsets. */
  private extent(buf: TreeBuf, p: number): [number, number] {
    let low = Infinity;
    let high = -Infinity;
    for (let c = p + 1; c < this.end[p]; c = this.end[c]) {
      this.acc[c] = this.off[c];
      for (let u = c; u < this.end[c]; u++) {
        if (u > c) this.acc[u] = this.acc[buf.parent[u]] + this.off[u];
        low = Math.min(low, this.acc[u] - this.left[u]);
        high = Math.max(high, this.acc[u] + this.right[u]);
      }
    }
    return Number.isFinite(low) ? [low, high] : [0, 0];
  }

  /** Spreads the root's children apart while the fan has room, as the hydra's root fan does. */
  private loosen(spread: number, half: number): void {
    const kids = this.kids;
    kids.length = 0;
    for (let c = 1; c < this.end[0]; c = this.end[c]) kids.push(c);
    if (kids.length < 2 || half >= spread) return;
    const extra = (2 * Math.min(spread - half, half * (ROOT_LOOSE - 1))) / (kids.length - 1);
    for (let j = 1; j < kids.length; j++) this.off[kids[j]!] += extra * j;
  }
}
