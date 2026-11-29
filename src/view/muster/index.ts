import { clamp01, mix, smooth, smoother } from "../ease";
import { ARROWHEAD, BARE, BENDS, type Brush, type Figure, KNOT, UP } from "./figure";
import { Pairs } from "./pairs";

export { ARROWHEAD, BENDS, BUST, type Brush, Figure } from "./figure";
export { Tracer } from "./tracer";

const CROWD = 1200;
const LAG = 0.07;
const LAGGED = 3;
const STIFFEN = 0.45;
const FOLD = 0.6;
const FOLD_MOST = 0.85;
const SWEEP = 0.5;
const TUCK = 0.75;
const BLEND = 0.1;
const SWELL = 0.35;
const MARK = 0.25;

/** Changes one figure into another by pairing their necks in angular order. */
export class Muster extends Pairs {
  private under = 0;
  private soft = 0;
  /** Whether the change continues one in flight and starts at speed. */
  private flying = false;
  /** Shares of the change in which surplus necks fold and missing necks unfold. */
  private foldSpan = FOLD;
  private partSpan = FOLD;

  /** Pairs two figures; lift moves every root neck of the first onto one stem. */
  set(from: Figure, to: Figure, lift = false, flying = false): void {
    this.from = from;
    this.to = to;
    this.flying = flying;
    this.n = 0;
    this.groups = 0;
    const root = this.pair(0, 0, 0, 0, -1);
    if (lift && to.necks(0) === 1 && from.necks(0) > 0) {
      this.ak[root] = -1;
      const stem = this.pair(0, 1, to.kids[to.kidAt[0]], 0, root);
      this.ak[stem] = 0;
      this.bk[root] = -1;
      this.group(stem, stem + 1, 0);
    } else this.group(root, root + 1, 0);
    for (let g = 0; g < this.groups; g++) this.match(this.groupAt[g], this.groupTo[g], this.groupKind[g]);
    this.measure();
    let folds = 0;
    let parts = 0;
    for (let m = 1; m < this.n; m++) {
      if (this.extra[m] === 1) folds++;
      else if (this.extra[m] === 2) parts++;
    }
    const share = folds / Math.max(1, folds + parts);
    this.foldSpan = to.soft > from.soft ? FOLD : FOLD + (FOLD_MOST - FOLD) * share;
    this.partSpan = to.soft < from.soft ? FOLD : FOLD + (FOLD_MOST - FOLD) * (1 - share);
  }

  /** Draws the change at share t; under is the opacity of the same picture below. */
  draw(brush: Brush, t: number, under = 0): void {
    const { from, to, n, up, px, py, pd, pw } = this;
    if (n === 0) return;
    this.under = under;
    this.place(t);
    const soft = this.soft;
    const step = n > CROWD ? 2 : 1;
    for (let m = 1; m < n; m++) {
      if (pw[m] <= 0.01) continue;
      const p = up[m];
      const width = this.width(m);
      const tint = this.tint(m);
      const alpha = this.thru(this.alpha(m));
      const fig = this.bent(m);
      if (fig && soft > 0.004) {
        const i = fig === from ? this.an[m] : this.bn[m];
        this.curve(brush, fig.bends, i * BENDS * 3, fig.len[i], soft, step, px[p], py[p], px[m], py[m], width, tint, alpha);
        for (let j = 0; j < 2; j++) {
          const show = fig.strandAlpha[i * 2 + j];
          const at = (i * 2 + j) * BENDS * 3;
          if (show > 0.01) this.curve(brush, fig.strands, at, fig.len[i], soft, step, px[p], py[p], px[m], py[m], fig.strands[at + 2], tint, this.thru(show * pw[m] * Math.min(1, 3 * soft)));
        }
      } else brush.seg(px[p], py[p], px[m], py[m], width, tint, alpha);
      const r = this.bead(m);
      if (r > 0) brush.dot(px[p] + Math.cos(pd[m]) * this.beadAt(m), py[p] - Math.sin(pd[m]) * this.beadAt(m), r, this.beadTint(m), alpha);
    }
    for (let m = 1; m < n; m++) if (pw[m] > 0.01) this.knots(brush, m);
    for (let m = 1; m < n; m++) if (pw[m] > 0.01) this.heads(brush, m);
    this.knots(brush, 0);
    this.loose(brush, from, 1 - smooth(t / MARK));
    this.loose(brush, to, smooth((t - 1 + MARK) / MARK));
  }

  /** Records the change at share t as a figure that keeps its look. */
  bake(fig: Figure, t: number): void {
    const { from, to, n, up, px, py, pw, node } = this;
    this.place(t);
    fig.begin(px[0], py[0]);
    fig.soft = this.soft;
    node[0] = 0;
    this.cap(fig, 0, 0);
    for (let m = 1; m < n; m++) {
      const i = pw[m] > 0.01 ? fig.add(node[up[m]], px[m], py[m], this.width(m), this.tint(m), this.alpha(m)) : -1;
      node[m] = i >= 0 ? i : this.lead[m] >= 0 ? node[this.lead[m]] : node[up[m]];
      if (i < 0) continue;
      const src = this.bent(m);
      const j = src === from ? this.an[m] : this.bn[m];
      if (src && src.len[j] > 1e-3) fig.curve(i, src, j, Math.hypot(px[m] - px[up[m]], py[m] - py[up[m]]) / src.len[j]);
      if (this.bead(m) > 0) {
        fig.bead[i] = this.bead(m);
        fig.beadAt[i] = this.beadAt(m);
        fig.beadTint[i] = this.beadTint(m);
      }
      this.cap(fig, i, m);
    }
    for (const [src, show] of [
      [from, 1 - smooth(t / MARK)],
      [to, smooth((t - 1 + MARK) / MARK)],
    ] as [Figure, number][]) {
      const at = src.markAt;
      for (let i = 0; i < src.marks; i++) fig.loose(px[0] + at[i * 5], py[0] + at[i * 5 + 1], px[0] + at[i * 5 + 2], py[0] + at[i * 5 + 3], at[i * 5 + 4], src.markTint[i], src.markAlpha[i] * show);
    }
    fig.link();
  }

  /** Sets the place, look share, and opacity of every pair at share t. */
  private place(t: number): void {
    const { from, to, n, up, px, py, pd, pe, pw, lenA, lenB, relA, relB, extra } = this;
    const fold = this.foldSpan;
    const part = this.partSpan;
    const stiffen = to.soft < from.soft ? smooth(t / STIFFEN) : smooth((t - 1 + STIFFEN) / STIFFEN);
    this.soft = from.soft + (to.soft - from.soft) * stiffen;
    const e0 = this.flying ? t * (2 - t) : smooth(t);
    px[0] = from.x[0] + (to.x[0] - from.x[0]) * e0;
    py[0] = from.y[0] + (to.y[0] - from.y[0]) * e0;
    pd[0] = UP;
    pe[0] = e0;
    pw[0] = 1;
    for (let m = 1; m < n; m++) {
      const p = up[m];
      const u = clamp01((t - LAG * Math.min(LAGGED, this.depth[m] - 1)) / (1 - LAG * LAGGED));
      const e = this.flying ? u * (2 - u) : smooth(u);
      const q = this.lead[m];
      const wait = SWEEP * (1 - this.far[m]);
      let turn = relA[m] + (relB[m] - relA[m]) * e;
      let l = lenA[m] + (lenB[m] - lenA[m]) * e;
      pe[m] = e;
      pw[m] = 1;
      if (extra[m] === 1) {
        turn = this.turned[q] + (relA[m] - relA[q]) * (1 - smoother((u / fold - wait) / (1 - wait)));
        l = this.reach[q] + (lenA[m] - lenA[q]) * (1 - smooth(u / fold / TUCK));
        pw[m] = 1 - smooth((u - fold) / BLEND);
      } else if (extra[m] === 2) {
        const s = (u - 1 + part) / part;
        turn = this.turned[q] + (relB[m] - relB[q]) * smoother(s / (1 - wait));
        l = this.reach[q] + (lenB[m] - lenB[q]) * smooth((s - 1 + TUCK) / TUCK);
        pe[m] = 1;
        pw[m] = smooth((u - 1 + part + BLEND) / BLEND);
      }
      if (this.shade[m] === 1) pe[m] = 0;
      else if (this.shade[m] === 3) {
        turn = relA[m];
        l = lenA[m];
        pe[m] = 0;
        pw[m] = 1 - smooth((u - fold) / BLEND);
      } else if (this.shade[m] === 4) {
        turn = relB[m];
        l = lenB[m];
        pe[m] = 1;
        pw[m] = smooth((u - 1 + part + BLEND) / BLEND);
      }
      this.turned[m] = turn;
      this.reach[m] = l;
      const d = pd[p] + turn;
      pd[m] = d;
      px[m] = px[p] + Math.cos(d) * l;
      py[m] = py[p] - Math.sin(d) * l;
    }
  }

  private width(m: number): number {
    const a = this.av[m] ? this.to.width[this.bn[m]] : this.from.width[this.an[m]];
    const b = this.bv[m] ? a : this.to.width[this.bn[m]];
    return a + (b - a) * this.pe[m];
  }

  private tint(m: number): number {
    const a = this.av[m] ? this.to.tint[this.bn[m]] : this.from.tint[this.an[m]];
    const b = this.bv[m] ? a : this.to.tint[this.bn[m]];
    return a === b ? a : mix(a, b, this.pe[m]);
  }

  private alpha(m: number): number {
    const a = this.av[m] ? this.to.alpha[this.bn[m]] : this.from.alpha[this.an[m]];
    const b = this.bv[m] ? a : this.to.alpha[this.bn[m]];
    return (a + (b - a) * this.pe[m]) * this.pw[m];
  }

  /** Returns the figure whose curve the neck of pair m follows, or null. */
  private bent(m: number): Figure | null {
    if (!this.av[m] && this.from.bent[this.an[m]]) return this.from;
    return !this.bv[m] && this.to.bent[this.bn[m]] ? this.to : null;
  }

  private bead(m: number): number {
    const a = this.av[m] ? 0 : this.from.bead[this.an[m]];
    const b = this.bv[m] ? 0 : this.to.bead[this.bn[m]];
    return a + (b - a) * this.pe[m];
  }

  private beadAt(m: number): number {
    const a = this.av[m] ? 0 : this.from.bead[this.an[m]];
    const b = this.bv[m] ? 0 : this.to.bead[this.bn[m]];
    const at = this.from.beadAt[this.an[m]];
    return a > 0 && b > 0 ? at + (this.to.beadAt[this.bn[m]] - at) * this.pe[m] : a > 0 ? at : this.to.beadAt[this.bn[m]];
  }

  private beadTint(m: number): number {
    return !this.av[m] && this.from.bead[this.an[m]] > 0 ? this.from.beadTint[this.an[m]] : this.to.beadTint[this.bn[m]];
  }

  /** Writes the cap that pair m shows now onto node i of a figure. */
  private cap(fig: Figure, i: number, m: number): void {
    const { from, to } = this;
    const a = this.an[m];
    const b = this.bn[m];
    const e = this.pe[m];
    const kind = this.ca[m] === this.cb[m] || this.cb[m] === BARE ? this.ca[m] : this.ca[m] === BARE || e > 0.5 ? this.cb[m] : this.ca[m];
    if (kind === KNOT) {
      fig.knot(i, this.knotSize(m), this.capTint(m, KNOT), this.capAlpha(m, KNOT));
      const iA = this.ca[m] === KNOT ? from.inner[a] : 0;
      const iB = this.cb[m] === KNOT ? to.inner[b] : 0;
      if (iA > 0 || iB > 0) fig.core(i, iA + (iB - iA) * e, iA > 0 && iB > 0 ? mix(from.innerTint[a], to.innerTint[b], e) : iA > 0 ? from.innerTint[a] : to.innerTint[b]);
    } else if (kind === ARROWHEAD) {
      const size = this.headSize(m);
      const src = from.soft > 0 && this.ca[m] === ARROWHEAD ? from : to.soft > 0 && this.cb[m] === ARROWHEAD ? to : null;
      const j = src === from ? a : b;
      fig.head(i, size, this.headTurn(m), this.capTint(m, ARROWHEAD), this.capAlpha(m, ARROWHEAD));
      if (!src) return;
      const k = size / src.size[j];
      if (src.shadeAt[j] > 0) fig.shade(i, src.shadeAt[j] * k, src.shadeSize[j] * k, src.shadeTint[j], src.shadeAlpha[j]);
      if (src.look[j] > 0) fig.gaze(i, src.look[j] - 1, src.lookX[j] * k, src.lookY[j] * k, src.lookTint[j]);
    }
  }

  private knotSize(m: number): number {
    const e = this.pe[m];
    const hasA = this.ca[m] === KNOT;
    const hasB = this.cb[m] === KNOT;
    if (hasA && hasB) return this.from.size[this.an[m]] + (this.to.size[this.bn[m]] - this.from.size[this.an[m]]) * e;
    return hasA ? this.from.size[this.an[m]] * (1 - smooth((e - 1 + SWELL) / SWELL)) : this.to.size[this.bn[m]] * smooth(e / SWELL);
  }

  private headSize(m: number): number {
    const a = this.ca[m] === ARROWHEAD ? this.from.size[this.an[m]] : 0;
    const b = this.cb[m] === ARROWHEAD ? this.to.size[this.bn[m]] : 0;
    return a + (b - a) * this.pe[m];
  }

  private headTurn(m: number): number {
    const hasA = this.ca[m] === ARROWHEAD;
    const hasB = this.cb[m] === ARROWHEAD;
    return this.pd[m] + (hasA && hasB ? this.turnA[m] + (this.turnB[m] - this.turnA[m]) * this.pe[m] : hasA ? this.turnA[m] : this.turnB[m]);
  }

  private capTint(m: number, kind: number): number {
    const hasA = this.ca[m] === kind;
    const hasB = this.cb[m] === kind;
    return hasA && hasB ? mix(this.from.capTint[this.an[m]], this.to.capTint[this.bn[m]], this.pe[m]) : hasA ? this.from.capTint[this.an[m]] : this.to.capTint[this.bn[m]];
  }

  private capAlpha(m: number, kind: number): number {
    const hasA = this.ca[m] === kind;
    const hasB = this.cb[m] === kind;
    const a = this.from.capAlpha[this.an[m]];
    const b = this.to.capAlpha[this.bn[m]];
    return (hasA && hasB ? a + (b - a) * this.pe[m] : hasA ? a : b) * this.pw[m];
  }

  /** Returns opacity a lowered so that it shows as a over the same picture below. */
  private thru(a: number): number {
    const w = this.under;
    return w <= 0 || a >= 0.999 ? a : (a * (1 - w)) / (1 - a * w);
  }

  private curve(brush: Brush, b: Float32Array, at: number, len0: number, bow: number, step: number, x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-3) return;
    const nx = dy / len;
    const ny = -dx / len;
    const scale = len0 > 1e-3 ? (len / len0) * bow : 0;
    let qx = x0 + dx * b[at] * bow + nx * b[at + 1] * scale;
    let qy = y0 + dy * b[at] * bow + ny * b[at + 1] * scale;
    let qw = width + (b[at + 2] - width) * bow;
    for (let k = step; k < BENDS; k += step) {
      const s = at + k * 3;
      const along = b[s] + (k / (BENDS - 1) - b[s]) * (1 - bow);
      const rx = x0 + dx * along + nx * b[s + 1] * scale;
      const ry = y0 + dy * along + ny * b[s + 1] * scale;
      const rw = width + (b[s + 2] - width) * bow;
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
    const hasA = this.ca[m] === KNOT;
    const hasB = this.cb[m] === KNOT;
    if (!hasA && !hasB) return;
    const e = this.pe[m];
    const x = this.px[m];
    const y = this.py[m];
    const size = this.knotSize(m);
    const iA = hasA ? from.inner[a] : 0;
    const iB = hasB ? to.inner[b] : 0;
    brush.dot(x, y, size, this.capTint(m, KNOT), this.thru(this.capAlpha(m, KNOT)));
    if (iA <= 0 && iB <= 0) return;
    const inner = hasA && hasB ? iA + (iB - iA) * e : ((iA + iB) * size) / (hasA ? from.size[a] : to.size[b]);
    brush.dot(x, y, inner, iA > 0 && iB > 0 ? mix(from.innerTint[a], to.innerTint[b], e) : iA > 0 ? from.innerTint[a] : to.innerTint[b], this.thru(this.pw[m]));
  }

  private heads(brush: Brush, m: number): void {
    const { from, to, soft } = this;
    const hasA = this.ca[m] === ARROWHEAD;
    const hasB = this.cb[m] === ARROWHEAD;
    if (!hasA && !hasB) return;
    const size = this.headSize(m);
    const turn = this.headTurn(m);
    const tint = this.capTint(m, ARROWHEAD);
    const alpha = this.thru(this.capAlpha(m, ARROWHEAD));
    const x = this.px[m];
    const y = this.py[m];
    const fig = from.soft > 0 && hasA ? from : to.soft > 0 && hasB ? to : null;
    const i = fig === from ? this.an[m] : this.bn[m];
    const live = Math.min(1, 2 * soft);
    const ax = Math.cos(turn);
    const ay = -Math.sin(turn);
    const k = fig ? size / fig.size[i] : 1;
    if (fig && soft > 0 && fig.shadeAt[i] > 0) {
      const back = fig.shadeAt[i] * soft * k;
      brush.bust(x - ax * back, y - ay * back, turn, fig.shadeSize[i] * k, fig.shadeTint[i], this.thru(fig.shadeAlpha[i] * this.pw[m] * live));
    }
    if (soft < 1) brush.arrow(x, y, turn, size, tint, alpha * Math.min(1, 2 - 2 * soft));
    if (soft > 0) brush.bust(x, y, turn, size, tint, alpha * live);
    if (fig && soft > 0 && fig.look[i] > 0) brush.eyes(x - ay * fig.lookX[i] * k + ax * fig.lookY[i] * k, y + ax * fig.lookX[i] * k + ay * fig.lookY[i] * k, turn, size, fig.look[i] - 1, fig.lookTint[i], alpha * live);
  }

  private loose(brush: Brush, fig: Figure, show: number): void {
    if (show <= 0.01) return;
    const x = this.px[0];
    const y = this.py[0];
    const at = fig.markAt;
    for (let i = 0; i < fig.marks; i++) brush.bar(x + at[i * 5], y + at[i * 5 + 1], x + at[i * 5 + 2], y + at[i * 5 + 3], at[i * 5 + 4], fig.markTint[i], fig.markAlpha[i] * show);
  }
}
