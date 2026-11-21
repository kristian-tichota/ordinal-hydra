import { VIEW } from "../config";
import { DEPTHS, DYING, FREE, LIVE, Slots } from "./slots";

const K = VIEW.spring;
const DAMP = 1.4 * Math.sqrt(K);
const GROW_K = K * 2;
const GROW_DAMP = 1.3 * Math.sqrt(GROW_K);
const SHRINK_K = K * 5;
const SHRINK_DAMP = 2 * Math.sqrt(SHRINK_K);
const GONE = 0.4;
const INHERIT = 0.9;
const PULL = 0.22;
const REACH = 1.15;
const PUSH = VIEW.spring * 6;
const KICK = 30;
const SWAY = new Float64Array(DEPTHS);
for (let d = 0; d < DEPTHS; d++) SWAY[d] = VIEW.wander * (0.6 + 0.25 * Math.min(5, d));

/** Moves nodes as damped springs toward their swaying rest points and releases retracted ones. */
export class Motion {
  root = -1;

  /** Advances every used slot by step seconds toward its rest point. */
  step(slots: Slots, step: number, time: number, px: number, py: number): void {
    const { state, parent, x, y, vx, vy, radius, growth, restRadius } = slots;
    this.separate(slots, step);
    this.root = -1;
    const slow = time * 2.1;
    const bobT = time * 1.6;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE) continue;
      const p = parent[s];
      if (p >= 0 && state[p] === FREE) {
        slots.release(s);
        continue;
      }
      const dying = state[s] === DYING;
      const kr = dying ? SHRINK_K : GROW_K;
      growth[s] += (-(dying ? SHRINK_DAMP : GROW_DAMP) * growth[s] - kr * (radius[s] - restRadius[s])) * step;
      radius[s] += growth[s] * step;
      if (dying && radius[s] < GONE) {
        slots.release(s);
        continue;
      }
      if (p < 0) {
        x[s] = 0;
        y[s] = 0;
        this.root = s;
        continue;
      }
      let gx = x[p];
      let gy = y[p];
      if (!dying) {
        const ux = slots.outX[s];
        const uy = slots.outY[s];
        const ph = slots.phase[s];
        const amp = SWAY[slots.depth[s]];
        const sway = amp * (Math.sin(time * slots.swayHz[s] + ph) + 0.45 * Math.sin(slow + 2 * ph));
        const bob = amp * 0.35 * Math.sin(bobT + 3 * ph);
        gx = slots.restX[s] + (x[p] - slots.restX[p]) * INHERIT - uy * sway + ux * bob;
        gy = slots.restY[s] + (y[p] - slots.restY[p]) * INHERIT + ux * sway + uy * bob;
        if (slots.leaf[s]) {
          const dx = px - x[s];
          const dy = py - y[s];
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < VIEW.curiosity) {
            const pull = PULL * (1 - dist / VIEW.curiosity);
            gx += dx * pull;
            gy += dy * pull;
          }
        }
      }
      vx[s] += (K * (gx - x[s]) - DAMP * vx[s]) * step;
      vy[s] += (K * (gy - y[s]) - DAMP * vy[s]) * step;
      x[s] += vx[s] * step;
      y[s] += vy[s] * step;
    }
  }

  /** Jolts every neck sideways, deeper necks harder. */
  kick(slots: Slots, strength: number): void {
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (slots.parent[s] < 0) continue;
      const m = strength * KICK * Math.sin(slots.phase[s] * 3) * (1 + 0.25 * Math.min(6, slots.depth[s]));
      slots.vx[s] -= slots.outY[s] * m;
      slots.vy[s] += slots.outX[s] * m;
    }
  }

  /** Pushes overlapping heads apart through their velocities. */
  private separate(slots: Slots, step: number): void {
    const { state, ends, x, y, vx, vy, radius } = slots;
    for (let i = 0; i < slots.endCount; i++) {
      const a = ends[i];
      if (state[a] !== LIVE) continue;
      for (let j = i + 1; j < slots.endCount; j++) {
        const b = ends[j];
        if (state[b] !== LIVE) continue;
        const dx = x[b] - x[a];
        const dy = y[b] - y[a];
        const reach = (radius[a] + radius[b]) * REACH;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) + 1e-3;
        const push = (PUSH * (reach - d) * step) / d;
        vx[a] -= dx * push;
        vy[a] -= dy * push;
        vx[b] += dx * push;
        vy[b] += dy * push;
      }
    }
  }
}
