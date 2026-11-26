import type { MotionMod } from "./challenge";
import { DYING, FREE, LIVE, SLOTS, Slots } from "./slots";
import { BRISK_GAIN } from "./mood";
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
const FALL_W = 5;
const FALL_G = 300;
const WAVE_W = TAU * 0.28;
const WAVE_K = 0.7;
const WAVE_M = 1.2;
const WAVE_AMP = 0.03;
const DEPTH_DAMP = 0.14;
const CONVERGE = 2;
const MAX_FAN = 1.48;
const CALM = new Float32Array(SLOTS);
const NEUTRAL: MotionMod = { fanScale: 1, lenScale: 1, droopBias: 0, swayScale: 1 };

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

/** Bends each joint and extends each neck toward its rest by critically damped springs. */
export class Motion {
  root = -1;
  /** Scales the travelling wave; 1 is the full sway. */
  calm = 1;
  private readonly activeKids = new Int16Array(SLOTS);

  /** Advances every used slot by step seconds; children ride their parent rigidly; lean and reach offset each joint's rest, and brisk stiffens a joint. */
  step(slots: Slots, step: number, time: number, lean: Float64Array, reach: Float32Array, brisk: Float32Array = CALM, mod: MotionMod = NEUTRAL): void {
    const { state, parent, x, y, radius, growth, restRadius, deathRadius, bend, vbend, len, vlen, turn, restSeg, restLen, fresh, depth, leaf, into, intoKey, fusing, fuseX, fuseY, key } = slots;
    this.root = -1;
    const wave = time * WAVE_W;
    const swayGain = this.calm * mod.swayScale;
    const kids = this.activeKids;
    kids.fill(0, 0, slots.extent);
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE) continue;
      const p = parent[s];
      if (p >= 0 && state[p] !== FREE) kids[p]++;
    }

    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] !== LIVE) continue;
      const p = parent[s];
      settle(radius, growth, s, restRadius[s], GROW_W, step);
      if (p < 0) {
        x[s] = 0;
        y[s] = 0;
        turn[s] = 0;
        this.root = s;
        continue;
      }
      const rootKid = parent[p] < 0;
      const base = rootKid ? 0 : restSeg[p];
      let goal = wrap(restSeg[s] - base);
      if (rootKid && mod.fanScale !== 1) goal = Math.max(-MAX_FAN, Math.min(MAX_FAN, goal * mod.fanScale));
      if (mod.droopBias !== 0) goal += mod.droopBias * Math.tanh(restSeg[s] * 2.5);
      if (fresh[s]) {
        bend[s] = goal;
        vbend[s] = 0;
        fresh[s] = 0;
      }
      const isHead = leaf[s] === 1;
      if (isHead) goal += lean[s];
      bend[s] = goal + wrap(bend[s] - goal);
      const stiff = 1 + BRISK_GAIN * brisk[s];
      settle(bend, vbend, s, goal, BEND_W * stiff, step);
      const reachGoal = restLen[s] * mod.lenScale * (isHead ? 1 + reach[s] : 1);
      settle(len, vlen, s, reachGoal, LEN_W * stiff, step);
      const phase = wave - WAVE_K * depth[s] + WAVE_M * restSeg[s];
      const sway = ((WAVE_AMP * swayGain) / (1 + DEPTH_DAMP * Math.max(0, depth[s] - 1))) * (Math.sin(phase) + 0.5 * Math.sin(PHI * phase));
      const a = turn[p] + bend[s] + sway;
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
    }

    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] !== DYING) continue;
      const p = parent[s];
      if (p >= 0 && state[p] === FREE) {
        slots.release(s);
        continue;
      }
      if (slots.falling[s] === 1) {
        this.fall(slots, s, step);
        continue;
      }
      const fuse = fusing[s] === 1;
      settle(radius, growth, s, 0, fuse ? FUSE_W : SHRINK_W, step);
      if (p < 0) {
        x[s] = 0;
        y[s] = 0;
        turn[s] = 0;
        continue;
      }
      const fuseRoot = fuse && state[p] === LIVE;
      if (fuseRoot) {
        let t = into[s];
        let tk = intoKey[s];
        for (let hops = 0; hops < 8 && t >= 0 && state[t] === DYING && key[t] === tk && into[t] >= 0; hops++) {
          tk = intoKey[t];
          t = into[t];
        }
        if (t >= 0 && state[t] !== FREE && key[t] === tk) {
          into[s] = t;
          intoKey[s] = tk;
          fuseX[s] = x[t];
          fuseY[s] = y[t];
        }
      }
      const base = parent[p] < 0 ? 0 : restSeg[p];
      let goal = fuseRoot ? bend[s] : wrap(restSeg[s] - base);
      let reachGoal = 0;
      if (fuseRoot) {
        const fx = fuseX[s] - x[p];
        const fy = fuseY[s] - y[p];
        reachGoal = Math.sqrt(fx * fx + fy * fy);
        if (reachGoal > CONVERGE) goal = Math.atan2(fx, -fy) - turn[p];
      } else if (fuse) {
        goal = bend[s];
      }
      bend[s] = goal + wrap(bend[s] - goal);
      settle(bend, vbend, s, goal, BEND_W, step);
      settle(len, vlen, s, reachGoal, fuse ? LEN_W : RETRACT_W, step);
      const fade = Math.min(1, Math.max(0, radius[s]) / Math.max(1e-3, deathRadius[s]));
      const phase = wave - WAVE_K * depth[s] + WAVE_M * restSeg[s];
      const sway = (WAVE_AMP * this.calm * fade / (1 + DEPTH_DAMP * Math.max(0, depth[s] - 1))) * (Math.sin(phase) + 0.5 * Math.sin(PHI * phase));
      const a = turn[p] + bend[s] + sway;
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
    }

    for (let n = slots.orderCount - 1; n >= 0; n--) {
      const s = slots.order[n];
      if (state[s] !== DYING || radius[s] >= GONE || kids[s] > 0) continue;
      const p = parent[s];
      slots.release(s);
      if (p >= 0 && kids[p] > 0) kids[p]--;
    }
  }

  /** Drops a falling piece from its cut under gravity while it fades; the rest of the piece rides it rigidly. */
  private fall(slots: Slots, s: number, step: number): void {
    const { state, parent, x, y, radius, growth, turn, bend, len, fallX, fallY, fallVX, fallVY } = slots;
    settle(radius, growth, s, 0, FALL_W, step);
    const p = parent[s];
    if (state[p] === DYING && slots.falling[p] === 1) {
      const a = turn[p] + bend[s];
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
      return;
    }
    fallVY[s] += FALL_G * step;
    const dx = fallVX[s] * step;
    const dy = fallVY[s] * step;
    fallX[s] += dx;
    fallY[s] += dy;
    x[s] += dx;
    y[s] += dy;
  }
}
