import { DEPTHS } from "./slots";

const PULSE = 0.8;
const TRAVEL = 0.7;

/** Smooth bump over [0, 1], zero outside. */
function bump(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const s = Math.sin(Math.PI * t);
  return s * s;
}

/** One beat of a fast reset cycle: a small swell travels from the heads to the body. */
export class CollapseBeat {
  readonly pulse = new Float64Array(DEPTHS);
  private age = Infinity;
  private span = 1;

  /** Starts a beat that lasts span seconds. */
  start(span: number): void {
    this.age = 0;
    this.span = span;
  }

  /** Advances the beat and writes the inward swell per depth. */
  step(dt: number, maxDepth: number): void {
    this.age += dt;
    const t = this.age / this.span;
    const deep = Math.max(1, maxDepth);
    for (let d = 0; d < DEPTHS; d++) this.pulse[d] = t < 1 ? PULSE * bump((t - (1 - TRAVEL) * (1 - Math.min(d, deep) / deep)) / TRAVEL) : 0;
  }
}
