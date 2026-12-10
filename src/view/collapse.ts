import { DEPTHS } from "./slots";

const DRAW_IN = 0.12;
const PULSE = 4;
const TRAVEL = 0.7;

/** Smooth bump over [0, 1], zero outside. */
function bump(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const s = Math.sin(Math.PI * t);
  return s * s;
}

/** One beat of an automatic Collapse: the necks draw in while a swell travels from the heads to the body. */
export class CollapseBeat {
  readonly pulse = new Float64Array(DEPTHS);
  private age = Infinity;
  private span = 1;

  /** Starts a beat that lasts span seconds. */
  start(span: number): void {
    this.age = 0;
    this.span = span;
  }

  /** Advances the beat and writes the inward swell per depth; returns the neck length factor. */
  step(dt: number, maxDepth: number): number {
    this.age += dt;
    const t = this.age / this.span;
    const deep = Math.max(1, maxDepth);
    for (let d = 0; d < DEPTHS; d++) this.pulse[d] = t < 1 ? PULSE * bump((t - (1 - TRAVEL) * (1 - Math.min(d, deep) / deep)) / TRAVEL) : 0;
    return 1 - DRAW_IN * bump(t);
  }
}
