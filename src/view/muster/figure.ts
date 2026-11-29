import { wrap } from "../ease";

const NODES = 4096;
const MARKS = 32;
export const UP = Math.PI / 2;
/** Samples along a curved neck. */
export const BENDS = 7;
/** Length of a head in arrowhead units per unit of its living radius. */
export const BUST = 2.5;
export const BARE = 0;
export const ARROWHEAD = 1;
export const KNOT = 2;

/** Draws hydra parts in explicit colors. */
export interface Brush {
  seg(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void;
  /** Draws a line with round ends. */
  bar(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void;
  dot(x: number, y: number, r: number, tint: number, alpha: number): void;
  arrow(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void;
  /** Draws a head as the living silhouette. */
  bust(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void;
  /** Draws the eyes of a living head in expression look. */
  eyes(x: number, y: number, angle: number, size: number, look: number, tint: number, alpha: number): void;
}

/** A drawn hydra as a tree of capped necks in screen pixels. */
export class Figure {
  count = 0;
  /** Share by which the necks curve and the heads carry the living silhouette and eyes. */
  soft = 0;
  readonly parent = new Int16Array(NODES);
  readonly x = new Float64Array(NODES);
  readonly y = new Float64Array(NODES);
  readonly width = new Float32Array(NODES);
  readonly tint = new Uint32Array(NODES);
  readonly alpha = new Float32Array(NODES);
  readonly cap = new Uint8Array(NODES);
  /** Knot radius, or head length in arrowhead units. */
  readonly size = new Float32Array(NODES);
  readonly turn = new Float64Array(NODES);
  readonly capTint = new Uint32Array(NODES);
  readonly capAlpha = new Float32Array(NODES);
  readonly inner = new Float32Array(NODES);
  readonly innerTint = new Uint32Array(NODES);
  readonly bead = new Float32Array(NODES);
  readonly beadAt = new Float32Array(NODES);
  readonly beadTint = new Uint32Array(NODES);
  /** Per head: distance, size, color, and opacity of the copy behind it; 0 for none. */
  readonly shadeAt = new Float32Array(NODES);
  readonly shadeSize = new Float32Array(NODES);
  readonly shadeTint = new Uint32Array(NODES);
  readonly shadeAlpha = new Float32Array(NODES);
  /** Per head: eye expression plus 1, its offsets across and along, and its color. */
  readonly look = new Uint8Array(NODES);
  readonly lookX = new Float32Array(NODES);
  readonly lookY = new Float32Array(NODES);
  readonly lookTint = new Uint32Array(NODES);
  /** Per neck: whether it queues behind the neck before it in angular order. */
  readonly tails = new Uint8Array(NODES);
  readonly bent = new Uint8Array(NODES);
  /** Per bent neck: share along the chord, offset across it, and width of each sample. */
  readonly bends = new Float32Array(NODES * BENDS * 3);
  /** Per bent neck: two side strands as curves, and their opacity; 0 means none. */
  readonly strands = new Float32Array(NODES * 2 * BENDS * 3);
  readonly strandAlpha = new Float32Array(NODES * 2);
  /** Loose round-ended marks around the body: ends relative to it, width, color, and opacity. */
  marks = 0;
  readonly markAt = new Float32Array(MARKS * 5);
  readonly markTint = new Uint32Array(MARKS);
  readonly markAlpha = new Float32Array(MARKS);
  readonly len = new Float64Array(NODES);
  readonly dir = new Float64Array(NODES);
  readonly kidAt = new Int16Array(NODES + 1);
  readonly kids = new Int16Array(NODES);
  private readonly placed = new Int16Array(NODES);

  /** Starts an empty figure with its body at (x, y). */
  begin(x: number, y: number): void {
    this.count = 0;
    this.marks = 0;
    this.soft = 0;
    this.add(-1, x, y, 0, 0, 1);
  }

  /** Adds a neck from a node to (x, y); returns its node or -1. */
  add(parent: number, x: number, y: number, width: number, tint: number, alpha: number): number {
    const i = this.count;
    if (i >= NODES) return -1;
    this.count++;
    this.parent[i] = parent;
    this.x[i] = x;
    this.y[i] = y;
    this.width[i] = width;
    this.tint[i] = tint;
    this.alpha[i] = alpha;
    this.cap[i] = BARE;
    this.size[i] = 0;
    this.inner[i] = 0;
    this.bead[i] = 0;
    this.bent[i] = 0;
    this.tails[i] = 0;
    this.shadeAt[i] = 0;
    this.look[i] = 0;
    this.strandAlpha[i * 2] = this.strandAlpha[i * 2 + 1] = 0;
    return i;
  }

  head(i: number, size: number, turn: number, tint: number, alpha: number): void {
    this.cap[i] = ARROWHEAD;
    this.size[i] = size;
    this.turn[i] = turn;
    this.capTint[i] = tint;
    this.capAlpha[i] = alpha;
  }

  knot(i: number, r: number, tint: number, alpha: number): void {
    this.cap[i] = KNOT;
    this.size[i] = r;
    this.capTint[i] = tint;
    this.capAlpha[i] = alpha;
  }

  core(i: number, r: number, tint: number): void {
    this.inner[i] = r;
    this.innerTint[i] = tint;
  }

  /** Sets the copy that shows behind head i. */
  shade(i: number, at: number, size: number, tint: number, alpha: number): void {
    this.shadeAt[i] = at;
    this.shadeSize[i] = size;
    this.shadeTint[i] = tint;
    this.shadeAlpha[i] = alpha;
  }

  /** Sets the eyes of head i. */
  gaze(i: number, look: number, across: number, along: number, tint: number): void {
    this.look[i] = look + 1;
    this.lookX[i] = across;
    this.lookY[i] = along;
    this.lookTint[i] = tint;
  }

  /** Sets curve sample k of neck i from a point and its width. */
  bend(i: number, k: number, x: number, y: number, width: number): void {
    this.bent[i] = 1;
    this.sample(this.bends, (i * BENDS + k) * 3, i, k, x, y, width);
  }

  /** Sets curve sample k of side strand j of neck i, and the strand opacity. */
  strand(i: number, j: number, k: number, x: number, y: number, width: number, alpha: number): void {
    this.strandAlpha[i * 2 + j] = alpha;
    this.sample(this.strands, ((i * 2 + j) * BENDS + k) * 3, i, k, x, y, width);
  }

  /** Copies the curve and strands of neck j of another figure onto neck i, stretched. */
  curve(i: number, from: Figure, j: number, stretch: number): void {
    if (!from.bent[j]) return;
    const size = BENDS * 3;
    this.bent[i] = 1;
    for (let k = 0; k < size; k++) this.bends[i * size + k] = from.bends[j * size + k] * (k % 3 === 1 ? stretch : 1);
    for (let k = 0; k < size * 2; k++) this.strands[i * size * 2 + k] = from.strands[j * size * 2 + k] * (k % 3 === 1 ? stretch : 1);
    this.strandAlpha[i * 2] = from.strandAlpha[j * 2];
    this.strandAlpha[i * 2 + 1] = from.strandAlpha[j * 2 + 1];
  }

  /** Adds a loose mark between two screen points. */
  loose(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    const i = this.marks;
    if (i >= MARKS) return;
    this.marks++;
    this.markAt[i * 5] = x0 - this.x[0];
    this.markAt[i * 5 + 1] = y0 - this.y[0];
    this.markAt[i * 5 + 2] = x1 - this.x[0];
    this.markAt[i * 5 + 3] = y1 - this.y[0];
    this.markAt[i * 5 + 4] = width;
    this.markTint[i] = tint;
    this.markAlpha[i] = alpha;
  }

  /** Measures every neck and orders the necks of each node by angle. */
  link(): void {
    const { parent, x, y, len, dir, kidAt, kids, count } = this;
    kidAt.fill(0, 0, count + 1);
    len[0] = 0;
    dir[0] = UP;
    for (let i = 1; i < count; i++) {
      const p = parent[i];
      const dx = x[i] - x[p];
      const dy = y[p] - y[i];
      len[i] = Math.sqrt(dx * dx + dy * dy);
      dir[i] = len[i] > 1e-6 ? Math.atan2(dy, dx) : dir[p];
      kidAt[p + 1]++;
    }
    for (let i = 0; i < count; i++) kidAt[i + 1] += kidAt[i];
    this.placed.fill(0, 0, count);
    for (let i = 1; i < count; i++) kids[kidAt[parent[i]] + this.placed[parent[i]]++] = i;
    for (let p = 0; p < count; p++) {
      for (let a = kidAt[p] + 1; a < kidAt[p + 1]; a++) {
        const k = kids[a];
        const key = wrap(dir[k] - dir[p]);
        let b = a - 1;
        for (; b >= kidAt[p] && wrap(dir[kids[b]] - dir[p]) > key; b--) kids[b + 1] = kids[b];
        kids[b + 1] = k;
      }
      if (kidAt[p] < kidAt[p + 1]) this.tails[kids[kidAt[p]]] = 0;
    }
  }

  /** Returns the number of necks on node i. */
  necks(i: number): number {
    return this.kidAt[i + 1] - this.kidAt[i];
  }

  private sample(out: Float32Array, at: number, i: number, k: number, x: number, y: number, width: number): void {
    const p = this.parent[i];
    const dx = this.x[i] - this.x[p];
    const dy = this.y[i] - this.y[p];
    const d2 = dx * dx + dy * dy;
    const rx = x - this.x[p];
    const ry = y - this.y[p];
    out[at] = d2 > 1e-6 ? (rx * dx + ry * dy) / d2 : k / (BENDS - 1);
    out[at + 1] = d2 > 1e-6 ? (rx * dy - ry * dx) / Math.sqrt(d2) : 0;
    out[at + 2] = width;
  }
}
