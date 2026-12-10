import { approach, clamp } from "./num";
import { DEPTHS } from "./slots";

const PULSE = 0.6;
const MIN_HZ = 3;
const MAX_HZ = 5;
const RATE_W = 1.5;
const FADE_W = 2;
const IDLE = 1;
const TRAVEL = 0.35;

/** A soft swell that runs from the heads to the body at 3 to 5 cycles a second while reset cycles keep coming. */
export class CollapseBeat {
  readonly pulse = new Float64Array(DEPTHS);
  private phase = 0;
  private hz = MIN_HZ;
  private goalHz = MIN_HZ;
  private amp = 0;
  private quiet = Infinity;

  /** Notes a reset cycle that came span seconds after the last one. */
  start(span: number): void {
    this.goalHz = clamp(1 / span, MIN_HZ, MAX_HZ);
    this.quiet = 0;
  }

  /** Advances the swell and writes it per depth. */
  step(dt: number, maxDepth: number): void {
    this.quiet += dt;
    this.hz = approach(this.hz, this.goalHz, RATE_W, dt);
    this.amp = approach(this.amp, this.quiet < IDLE ? 1 : 0, FADE_W, dt);
    this.phase = (this.phase + this.hz * dt) % 1;
    const deep = Math.max(1, maxDepth);
    const k = PULSE * this.amp;
    for (let d = 0; d < DEPTHS; d++) {
      const lag = TRAVEL * (1 - Math.min(d, deep) / deep);
      this.pulse[d] = k * (0.5 - 0.5 * Math.cos(2 * Math.PI * (this.phase - lag)));
    }
  }
}
