import { DYING, FREE, Slots } from "./slots";
import { settle } from "./spring";

const TAU = Math.PI * 2;
const PHI = (1 + Math.sqrt(5)) / 2;
const GONE = 0.4;
const GROW_W = 11;
const SHRINK_W = 16;
const BEND_W = 7;
const LEN_W = 9;
const RETRACT_W = 14;
const FUSE_W = 6;
const WAVE_W = TAU * 0.28;
const WAVE_K = 0.7;
const WAVE_M = 1.2;
const WAVE_AMP = 0.03;

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

/** Bends each joint and extends each neck toward its rest by critically damped springs. */
export class Motion {
  root = -1;

  /** Advances every used slot by step seconds; children ride their parent rigidly; lean and reach offset each joint's rest. */
  step(slots: Slots, step: number, time: number, lean: Float64Array, reach: Float32Array): void {
    const { state, parent, x, y, radius, growth, restRadius, bend, vbend, len, vlen, turn, restSeg, restLen, fresh, depth, leaf, into, intoKey, key } = slots;
    this.root = -1;
    const wave = time * WAVE_W;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE) continue;
      const p = parent[s];
      if (p >= 0 && state[p] === FREE) {
        slots.release(s);
        continue;
      }
      const dying = state[s] === DYING;
      const t = dying ? into[s] : -1;
      const fusing = t >= 0 && state[t] !== FREE && key[t] === intoKey[s];
      settle(radius, growth, s, restRadius[s], fusing ? FUSE_W : dying ? SHRINK_W : GROW_W, step);
      if (dying && radius[s] < GONE) {
        slots.release(s);
        continue;
      }
      if (p < 0) {
        x[s] = 0;
        y[s] = 0;
        turn[s] = 0;
        this.root = s;
        continue;
      }
      const base = parent[p] < 0 ? 0 : restSeg[p];
      const fx = fusing ? x[t] - x[p] : 0;
      const fy = fusing ? y[t] - y[p] : 0;
      let goal = fusing ? Math.atan2(fx, -fy) - turn[p] : wrap(restSeg[s] - base);
      if (fresh[s]) {
        bend[s] = goal;
        vbend[s] = 0;
        fresh[s] = 0;
      }
      const live = !dying && leaf[s] === 1;
      if (live) goal += lean[s];
      bend[s] = goal + wrap(bend[s] - goal);
      settle(bend, vbend, s, goal, BEND_W, step);
      const reachGoal = fusing ? Math.sqrt(fx * fx + fy * fy) : dying ? 0 : restLen[s] * (live ? 1 + reach[s] : 1);
      settle(len, vlen, s, reachGoal, fusing ? LEN_W : dying ? RETRACT_W : LEN_W, step);
      const phase = wave - WAVE_K * depth[s] + WAVE_M * restSeg[s];
      const sway = dying ? 0 : WAVE_AMP * (Math.sin(phase) + 0.5 * Math.sin(PHI * phase));
      const a = turn[p] + bend[s] + sway;
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
    }
  }
}
