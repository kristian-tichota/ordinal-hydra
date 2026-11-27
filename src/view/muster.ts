import { HEAD, type Pen, WATER } from "./frond";
import { mix } from "./textures";

const NODES = 2048;
const PAIRS = 4096;
const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const LAG = 0.07;
const LAGGED = 3;
const STIFFEN = 0.45;
const JOIN = 0.5;
const BLEND = 0.16;
const SWELL = 0.35;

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
  dot(x: number, y: number, r: number, tint: number, alpha: number): void;
  arrow(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void;
  /** Draws a head as the living silhouette. */
  bust(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function ease(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function smoother(t: number): number {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

/** A drawn hydra as a tree of capped necks in screen pixels. */
export class Figure {
  count = 0;
  /** Whether the necks curve and the heads carry the living silhouette. */
  soft = false;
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
  readonly bent = new Uint8Array(NODES);
  /** Per bent neck: share along the chord, offset across it, and width of each sample. */
  readonly bends = new Float32Array(NODES * BENDS * 3);
  readonly len = new Float64Array(NODES);
  readonly dir = new Float64Array(NODES);
  readonly kidAt = new Int16Array(NODES + 1);
  readonly kids = new Int16Array(NODES);
  private readonly placed = new Int16Array(NODES);

  /** Starts an empty figure with its body at (x, y). */
  begin(x: number, y: number): void {
    this.count = 0;
    this.soft = false;
    this.add(-1, x, y, 0, 0, 1);
  }

  /** Adds a neck from a node to (x, y); returns its node, or -1 when full. */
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

  /** Sets curve sample k of neck i from a point and its width. */
  bend(i: number, k: number, x: number, y: number, width: number): void {
    const p = this.parent[i];
    const dx = this.x[i] - this.x[p];
    const dy = this.y[i] - this.y[p];
    const d2 = dx * dx + dy * dy;
    const at = (i * BENDS + k) * 3;
    const rx = x - this.x[p];
    const ry = y - this.y[p];
    this.bent[i] = 1;
    this.bends[at] = d2 > 1e-6 ? (rx * dx + ry * dy) / d2 : k / (BENDS - 1);
    this.bends[at + 1] = d2 > 1e-6 ? (rx * dy - ry * dx) / Math.sqrt(d2) : 0;
    this.bends[at + 2] = width;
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
    }
  }

  /** Returns the number of necks on node i. */
  necks(i: number): number {
    return this.kidAt[i + 1] - this.kidAt[i];
  }
}

/** Records the parts of a drawn hydra as a figure. */
export class Tracer implements Pen, Brush {
  private fig!: Figure;

  constructor(private readonly ink: (role: number, fade: number, depth: number) => number) {}

  begin(fig: Figure, x: number, y: number): void {
    this.fig = fig;
    fig.begin(x, y);
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number, depth = 0): void {
    this.seg(x0, y0, x1, y1, width, this.ink(role, fade, depth), alpha);
  }

  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number, depth = 0): void {
    if (alpha <= 0.01) return;
    if (role === WATER) this.drop(x, y, r, this.ink(role, fade, depth));
    else this.top(this.at(x, y), r, this.ink(role, fade, depth), alpha);
  }

  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number, depth = 0): void {
    this.arrow(x, y, angle, size, this.ink(HEAD, fade, depth), alpha);
  }

  stroke(): void {}

  seg(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    if (alpha <= 0.01) return;
    const p = this.at(x0, y0);
    if (p >= 0) this.fig.add(p, x1, y1, width, tint, alpha);
  }

  dot(x: number, y: number, r: number, tint: number, alpha: number): void {
    if (alpha <= 0.01) return;
    const i = this.at(x, y);
    if (i < 0) this.drop(x, y, r, tint);
    else this.top(i, r, tint, alpha);
  }

  arrow(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void {
    if (alpha <= 0.01 || size < 0.6) return;
    const i = this.at(x, y);
    if (i > 0 && this.fig.cap[i] === BARE) this.fig.head(i, size, angle, tint, alpha);
  }

  bust(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void {
    this.arrow(x, y, angle, size, tint, alpha);
  }

  /** Sets a disc on node i: the knot, then its core. */
  private top(i: number, r: number, tint: number, alpha: number): void {
    const fig = this.fig;
    if (i < 0) return;
    if (fig.cap[i] === KNOT) fig.core(i, r, tint);
    else if (fig.cap[i] === BARE) fig.knot(i, r, tint, alpha);
  }

  /** Puts a bead on the newest neck at its distance from the start of that neck. */
  private drop(x: number, y: number, r: number, tint: number): void {
    const fig = this.fig;
    const i = fig.count - 1;
    if (i < 1) return;
    const p = fig.parent[i];
    fig.bead[i] = r;
    fig.beadAt[i] = Math.hypot(x - fig.x[p], y - fig.y[p]);
    fig.beadTint[i] = tint;
  }

  /** Returns the newest node whose tip is (x, y), or -1. */
  private at(x: number, y: number): number {
    const fig = this.fig;
    for (let i = fig.count - 1; i >= 0; i--) if (fig.x[i] === x && fig.y[i] === y) return i;
    return -1;
  }
}

/** Changes one figure into another by pairing their necks in angular order. */
export class Muster {
  private from!: Figure;
  private to!: Figure;
  private n = 0;
  /** Per pair: its node in each figure, and whether it stands for that tip. */
  private readonly an = new Int16Array(PAIRS);
  private readonly bn = new Int16Array(PAIRS);
  private readonly av = new Uint8Array(PAIRS);
  private readonly bv = new Uint8Array(PAIRS);
  /** Per pair: the node whose necks hang on it in each figure, or -1. */
  private readonly ak = new Int16Array(PAIRS);
  private readonly bk = new Int16Array(PAIRS);
  private readonly ca = new Uint8Array(PAIRS);
  private readonly cb = new Uint8Array(PAIRS);
  private readonly up = new Int16Array(PAIRS);
  private readonly depth = new Uint8Array(PAIRS);
  /** Per pair: 1 joins its lead pair early, 2 parts from it late. */
  private readonly extra = new Uint8Array(PAIRS);
  private readonly lead = new Int16Array(PAIRS);
  private readonly turned = new Float64Array(PAIRS);
  private readonly reach = new Float64Array(PAIRS);
  private readonly lenA = new Float64Array(PAIRS);
  private readonly lenB = new Float64Array(PAIRS);
  private readonly relA = new Float64Array(PAIRS);
  private readonly relB = new Float64Array(PAIRS);
  private readonly da = new Float64Array(PAIRS);
  private readonly db = new Float64Array(PAIRS);
  private readonly turnA = new Float64Array(PAIRS);
  private readonly turnB = new Float64Array(PAIRS);
  private readonly px = new Float64Array(PAIRS);
  private readonly py = new Float64Array(PAIRS);
  private readonly pd = new Float64Array(PAIRS);
  private readonly pe = new Float32Array(PAIRS);
  private readonly groupAt = new Int16Array(PAIRS);
  private readonly groupTo = new Int16Array(PAIRS);
  private readonly groupKind = new Uint8Array(PAIRS);
  private groups = 0;
  private readonly poolA = new Int16Array(PAIRS);
  private readonly poolB = new Int16Array(PAIRS);
  private readonly tipA = new Uint8Array(PAIRS);
  private readonly tipB = new Uint8Array(PAIRS);
  private readonly ownA = new Int16Array(PAIRS);
  private readonly ownB = new Int16Array(PAIRS);

  /** Pairs two figures; lift moves every root neck of the first onto one stem. */
  set(from: Figure, to: Figure, lift = false): void {
    this.from = from;
    this.to = to;
    this.n = 0;
    this.groups = 0;
    const root = this.pair(0, 0, 0, 0, -1, 0);
    if (lift && to.necks(0) === 1 && from.necks(0) > 0) {
      this.ak[root] = -1;
      const stem = this.pair(0, 1, to.kids[to.kidAt[0]], 0, root, 0);
      this.ak[stem] = 0;
      this.bk[root] = -1;
      this.group(stem, stem + 1, 0);
    } else this.group(root, root + 1, 0);
    for (let g = 0; g < this.groups; g++) this.match(this.groupAt[g], this.groupTo[g], this.groupKind[g]);
    this.measure();
  }

  /** Draws the change at share t; straight draws every neck as one stiff line. */
  draw(brush: Brush, t: number, straight = false): void {
    const { from, to, n, an, bn, av, bv, up, px, py, pd, pe, lenA, lenB, relA, relB } = this;
    if (n === 0) return;
    const softA = straight || !from.soft ? 0 : to.soft ? 1 : 1 - ease(t / STIFFEN);
    const softB = straight || !to.soft ? 0 : from.soft ? 1 : ease((t - (1 - STIFFEN)) / STIFFEN);
    const soft = from.soft ? softA : softB;
    const e0 = smoother(t);
    px[0] = from.x[0] + (to.x[0] - from.x[0]) * e0;
    py[0] = from.y[0] + (to.y[0] - from.y[0]) * e0;
    pd[0] = UP;
    pe[0] = e0;
    for (let m = 1; m < n; m++) {
      const p = up[m];
      const e = smoother((t - LAG * Math.min(LAGGED, this.depth[m] - 1)) / (1 - LAG * LAGGED));
      const q = this.lead[m];
      let turn = relA[m] + (relB[m] - relA[m]) * e;
      let l = lenA[m] + (lenB[m] - lenA[m]) * e;
      if (this.extra[m] === 1) {
        const g = 1 - ease(e / JOIN);
        turn = this.turned[q] + (relA[m] - relA[q]) * g;
        l = this.reach[q] + (lenA[m] - lenA[q]) * g;
      } else if (this.extra[m] === 2) {
        const g = ease((e - (1 - JOIN)) / JOIN);
        turn = this.turned[q] + (relB[m] - relB[q]) * g;
        l = this.reach[q] + (lenB[m] - lenB[q]) * g;
      }
      this.turned[m] = turn;
      this.reach[m] = l;
      const d = pd[p] + turn;
      pd[m] = d;
      pe[m] = e;
      px[m] = px[p] + Math.cos(d) * l;
      py[m] = py[p] - Math.sin(d) * l;
    }
    for (let m = 1; m < n; m++) {
      const e = pe[m];
      const a = an[m];
      const b = bn[m];
      const realA = av[m] === 0;
      const realB = bv[m] === 0;
      const show = this.weight(m, e);
      const wA = realA ? from.width[a] : to.width[b];
      const wB = realB ? to.width[b] : wA;
      const tA = realA ? from.tint[a] : to.tint[b];
      const tB = realB ? to.tint[b] : tA;
      const oA = realA ? from.alpha[a] : to.alpha[b];
      const oB = realB ? to.alpha[b] : oA;
      const width = wA + (wB - wA) * e;
      const tint = tA === tB ? tA : mix(tA, tB, e);
      const alpha = (oA + (oB - oA) * e) * show;
      const p = up[m];
      const fig = realA && from.bent[a] && softA > 0.004 ? from : realB && to.bent[b] && softB > 0.004 ? to : null;
      if (fig) this.curve(brush, fig, fig === from ? a : b, fig === from ? softA : softB, px[p], py[p], px[m], py[m], width, tint, alpha);
      else brush.seg(px[p], py[p], px[m], py[m], width, tint, alpha);
      const rA = realA ? from.bead[a] : 0;
      const rB = realB ? to.bead[b] : 0;
      if (rA > 0 || rB > 0) {
        const at = rA > 0 && rB > 0 ? from.beadAt[a] + (to.beadAt[b] - from.beadAt[a]) * e : rA > 0 ? from.beadAt[a] : to.beadAt[b];
        brush.dot(px[p] + Math.cos(pd[m]) * at, py[p] - Math.sin(pd[m]) * at, rA + (rB - rA) * e, rA > 0 ? from.beadTint[a] : to.beadTint[b], alpha);
      }
    }
    for (let m = 0; m < n; m++) this.knots(brush, m);
    for (let m = 1; m < n; m++) this.heads(brush, m, soft);
  }

  /** Records the change at share t as a figure of stiff necks. */
  bake(tracer: Tracer, fig: Figure, t: number): void {
    const e = smoother(t);
    tracer.begin(fig, this.from.x[0] + (this.to.x[0] - this.from.x[0]) * e, this.from.y[0] + (this.to.y[0] - this.from.y[0]) * e);
    this.draw(tracer, t, true);
    fig.link();
  }

  private pair(a: number, tipA: number, b: number, tipB: number, parent: number, extra: number, lead = -1): number {
    const m = this.n;
    if (m >= PAIRS) return -1;
    this.lead[m] = lead;
    this.n++;
    this.an[m] = a;
    this.bn[m] = b;
    this.av[m] = tipA;
    this.bv[m] = tipB;
    this.ak[m] = tipA ? -1 : a;
    this.bk[m] = tipB ? -1 : b;
    this.ca[m] = tipA && a === 0 ? BARE : this.from.cap[a];
    this.cb[m] = tipB && b === 0 ? BARE : this.to.cap[b];
    this.up[m] = parent;
    this.depth[m] = parent < 0 ? 0 : Math.min(255, this.depth[parent] + 1);
    this.extra[m] = extra;
    return m;
  }

  private group(at: number, to: number, kind: number): void {
    if (this.groups >= PAIRS) return;
    this.groupAt[this.groups] = at;
    this.groupTo[this.groups] = to;
    this.groupKind[this.groups++] = kind;
  }

  /** Pairs the necks under one group; kind names the figure whose node the group shares. */
  private match(at: number, to: number, kind: number): void {
    const { from, to: goal, poolA, poolB, tipA, tipB, ownA, ownB } = this;
    let na = 0;
    let nb = 0;
    let real = false;
    for (let m = at; m < to; m++) {
      if (kind !== 1 || m === at) {
        const k = this.ak[m];
        const c = k < 0 ? 0 : from.necks(k);
        real ||= c > 0;
        for (let j = 0; j < Math.max(1, c) && na < PAIRS; j++, na++) {
          poolA[na] = c > 0 ? from.kids[from.kidAt[k] + j] : this.an[m];
          tipA[na] = c > 0 ? 0 : 1;
          ownA[na] = m;
        }
      }
      if (kind !== 2 || m === at) {
        const k = this.bk[m];
        const c = k < 0 ? 0 : goal.necks(k);
        real ||= c > 0;
        for (let j = 0; j < Math.max(1, c) && nb < PAIRS; j++, nb++) {
          poolB[nb] = c > 0 ? goal.kids[goal.kidAt[k] + j] : this.bn[m];
          tipB[nb] = c > 0 ? 0 : 1;
          ownB[nb] = m;
        }
      }
    }
    if (!real) return;
    for (let i = 0; i < na; i++) if (tipA[i]) for (let m = kind === 1 ? at : ownA[i]; m < (kind === 1 ? to : ownA[i] + 1); m++) if (m > 0) this.ca[m] = BARE;
    for (let j = 0; j < nb; j++) if (tipB[j]) for (let m = kind === 2 ? at : ownB[j]; m < (kind === 2 ? to : ownB[j] + 1); m++) if (m > 0) this.cb[m] = BARE;
    const wide = na >= nb;
    const count = wide ? na : nb;
    let run = -1;
    let last = -1;
    for (let c = 0; c < count; c++) {
      const i = wide ? c : Math.floor((c * na) / nb);
      const j = wide ? Math.floor((c * nb) / na) : c;
      const shared = wide ? j : i;
      const loose = wide ? tipB[j] === 1 && poolB[j] === 0 : tipA[i] === 1 && poolA[i] === 0;
      const m = this.pair(poolA[i], tipA[i], poolB[j], tipB[j], kind === 1 ? ownB[j] : ownA[i], shared !== last || loose ? 0 : wide ? 1 : 2, run);
      if (m < 0) break;
      if (shared !== last) {
        if (run >= 0) this.group(run, m, wide ? 2 : 1);
        run = m;
        last = shared;
      }
    }
    if (run >= 0) this.group(run, this.n, wide ? 2 : 1);
  }

  /** Sets the length and the turn of every pair at both ends of the change. */
  private measure(): void {
    const { from, to, n, an, bn, av, bv, up, da, db } = this;
    da[0] = db[0] = UP;
    this.lenA[0] = this.lenB[0] = 0;
    for (let m = 1; m < n; m++) {
      const p = up[m];
      const a = an[m];
      const b = bn[m];
      this.lenA[m] = av[m] ? 0 : from.len[a];
      this.lenB[m] = bv[m] ? 0 : to.len[b];
      da[m] = av[m] ? da[p] : from.dir[a];
      db[m] = bv[m] ? db[p] : to.dir[b];
      if (av[m] && a === 0) da[m] = da[p] + wrap(db[m] - db[p]);
      if (bv[m] && b === 0) db[m] = db[p] + wrap(da[m] - da[p]);
      this.relA[m] = wrap(da[m] - da[p]);
      this.relB[m] = wrap(db[m] - db[p]);
      this.turnA[m] = this.ca[m] === ARROWHEAD ? wrap(from.turn[a] - da[m]) : 0;
      this.turnB[m] = this.cb[m] === ARROWHEAD ? wrap(to.turn[b] - db[m]) : 0;
    }
  }

  /** Returns the opacity of pair m, which shows only apart from its lead. */
  private weight(m: number, e: number): number {
    const x = this.extra[m];
    return x === 1 ? 1 - ease((e - JOIN + BLEND) / BLEND) : x === 2 ? ease((e - (1 - JOIN)) / BLEND) : 1;
  }

  private curve(brush: Brush, fig: Figure, i: number, bow: number, x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-3) return;
    const nx = dy / len;
    const ny = -dx / len;
    const b = fig.bends;
    const scale = fig.len[i] > 1e-3 ? (len / fig.len[i]) * bow : 0;
    let qx = x0;
    let qy = y0;
    let qw = width + (b[i * BENDS * 3 + 2] - width) * bow;
    for (let k = 1; k < BENDS; k++) {
      const at = (i * BENDS + k) * 3;
      const along = b[at] + (k / (BENDS - 1) - b[at]) * (1 - bow);
      const rx = x0 + dx * along + nx * b[at + 1] * scale;
      const ry = y0 + dy * along + ny * b[at + 1] * scale;
      const rw = width + (b[at + 2] - width) * bow;
      brush.seg(qx, qy, rx, ry, (qw + rw) / 2, tint, alpha);
      qx = rx;
      qy = ry;
      qw = rw;
    }
  }

  private knots(brush: Brush, m: number): void {
    const { from, to } = this;
    const a = this.an[m];
    const b = this.bn[m];
    const e = this.pe[m];
    const hasA = this.ca[m] === KNOT;
    const hasB = this.cb[m] === KNOT;
    if (!hasA && !hasB) return;
    const show = this.weight(m, e);
    const x = this.px[m];
    const y = this.py[m];
    if (hasA && hasB) {
      brush.dot(x, y, from.size[a] + (to.size[b] - from.size[a]) * e, mix(from.capTint[a], to.capTint[b], e), (from.capAlpha[a] + (to.capAlpha[b] - from.capAlpha[a]) * e) * show);
      const iA = from.inner[a];
      const iB = to.inner[b];
      if (iA > 0 || iB > 0) brush.dot(x, y, iA + (iB - iA) * e, iA > 0 && iB > 0 ? mix(from.innerTint[a], to.innerTint[b], e) : iA > 0 ? from.innerTint[a] : to.innerTint[b], show);
      return;
    }
    const fig = hasA ? from : to;
    const i = hasA ? a : b;
    const k = hasA ? 1 - ease((e - 1 + SWELL) / SWELL) : ease(e / SWELL);
    brush.dot(x, y, fig.size[i] * k, fig.capTint[i], fig.capAlpha[i] * show);
    if (fig.inner[i] > 0) brush.dot(x, y, fig.inner[i] * k, fig.innerTint[i], show);
  }

  private heads(brush: Brush, m: number, soft: number): void {
    const { from, to } = this;
    const a = this.an[m];
    const b = this.bn[m];
    const e = this.pe[m];
    const hasA = this.ca[m] === ARROWHEAD;
    const hasB = this.cb[m] === ARROWHEAD;
    if (!hasA && !hasB) return;
    const show = this.weight(m, e);
    const sA = hasA ? from.size[a] : 0;
    const sB = hasB ? to.size[b] : 0;
    const size = sA + (sB - sA) * e;
    const turn = this.pd[m] + (hasA && hasB ? this.turnA[m] + (this.turnB[m] - this.turnA[m]) * e : hasA ? this.turnA[m] : this.turnB[m]);
    const tint = hasA && hasB ? mix(from.capTint[a], to.capTint[b], e) : hasA ? from.capTint[a] : to.capTint[b];
    const alpha = (hasA && hasB ? from.capAlpha[a] + (to.capAlpha[b] - from.capAlpha[a]) * e : hasA ? from.capAlpha[a] : to.capAlpha[b]) * show;
    const x = this.px[m];
    const y = this.py[m];
    if (soft < 1) brush.arrow(x, y, turn, size, tint, alpha * Math.min(1, 2 - 2 * soft));
    if (soft > 0) brush.bust(x, y, turn, size, tint, alpha * Math.min(1, 2 * soft));
  }
}
