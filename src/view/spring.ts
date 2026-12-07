type Values = Float32Array | Float64Array;

/** Advances entry i of a critically damped spring toward goal exactly over dt. */
export function settle(x: Values, v: Values, i: number, goal: number, omega: number, dt: number): void {
  const e = Math.exp(-omega * dt);
  const y = x[i] - goal;
  const c = v[i] + omega * y;
  x[i] = goal + (y + c * dt) * e;
  v[i] = (v[i] - omega * c * dt) * e;
}

/** A scalar critically damped spring stepped by its exact solution. */
export class Spring {
  private readonly x = new Float64Array(1);
  private readonly v = new Float64Array(1);

  get value(): number {
    return this.x[0];
  }

  get velocity(): number {
    return this.v[0];
  }

  set(value: number): void {
    this.x[0] = value;
    this.v[0] = 0;
  }

  /** Caps inward velocity so lowering omega cannot overshoot goal. */
  clamp(goal: number, omega: number): void {
    const y = this.x[0] - goal;
    const v = this.v[0];
    if (v * y < 0 && Math.abs(v) > omega * Math.abs(y)) this.v[0] = -Math.sign(y) * omega * Math.abs(y);
  }

  step(goal: number, omega: number, dt: number): number {
    settle(this.x, this.v, 0, goal, omega, dt);
    return this.x[0];
  }
}
