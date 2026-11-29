import { HEAD, type Pen, WATER } from "../duel/pen";
import { BARE, type Figure, KNOT } from "./figure";

/** Records the parts that a duel hydra draws as a figure. */
export class Tracer implements Pen {
  private fig!: Figure;
  private rank = 0;

  constructor(private readonly ink: (role: number, fade: number, depth: number) => number) {}

  begin(fig: Figure, x: number, y: number): void {
    this.fig = fig;
    this.rank = 0;
    fig.begin(x, y);
  }

  queue(u: number): void {
    this.rank = u;
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number, depth = 0): void {
    const rank = this.rank;
    this.rank = 0;
    if (alpha <= 0.01) return;
    const p = this.at(x0, y0);
    const i = p < 0 ? -1 : this.fig.add(p, x1, y1, width, this.ink(role, fade, depth), alpha);
    if (i >= 0 && rank > 0) this.fig.tails[i] = 1;
  }

  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number, depth = 0): void {
    const fig = this.fig;
    const tint = this.ink(role, fade, depth);
    const i = role === WATER ? fig.count - 1 : this.at(x, y);
    if (alpha <= 0.01 || i < 0) return;
    if (role === WATER) {
      if (i < 1) return;
      fig.bead[i] = r;
      fig.beadAt[i] = Math.hypot(x - fig.x[fig.parent[i]], y - fig.y[fig.parent[i]]);
      fig.beadTint[i] = tint;
    } else if (fig.cap[i] === KNOT) fig.core(i, r, tint);
    else if (fig.cap[i] === BARE) fig.knot(i, r, tint, alpha);
  }

  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number, depth = 0): void {
    if (alpha <= 0.01 || size < 0.6) return;
    const i = this.at(x, y);
    if (i > 0 && this.fig.cap[i] === BARE) this.fig.head(i, size, angle, this.ink(HEAD, fade, depth), alpha);
  }

  stroke(x0: number, y0: number, x1: number, y1: number, width: number, role: number, alpha: number): void {
    if (role === WATER && alpha > 0.01) this.fig.loose(x0, y0, x1, y1, width, this.ink(role, 0, 0), alpha);
  }

  /** Returns the newest node whose tip is (x, y), or -1. */
  private at(x: number, y: number): number {
    const fig = this.fig;
    for (let i = fig.count - 1; i >= 0; i--) if (fig.x[i] === x && fig.y[i] === y) return i;
    return -1;
  }
}
