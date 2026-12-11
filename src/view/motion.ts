import type { MotionMod } from "./challenge";
import { TAU, wrap } from "./num";
import { DYING, FREE, LANDED, LIVE, MERGE, SLOTS, Slots } from "./slots";
import { BRISK_GAIN } from "./mood";
import { settle } from "./spring";
import { PLAIN } from "./tree";

const PHI = (1 + Math.sqrt(5)) / 2;
const GONE = 0.4;
const GROW_W = 11;
/** Share of its rest radius and length at which a joint stops growing in. */
const YOUNG_DONE = 0.98;
const SHRINK_W = 16;
const BEND_W = 7;
const RELAX_W = 2.6;
const LEN_W = 9;
const RETRACT_W = 14;
const FUSE_W = 6;
const SLIDE_W = 9;
const LAND = 0.3;
const FUSE_MAX = 2.1;
const QUEUE_LAG = 0.45;
const LAG_W = 4;
const SPROUT_GONE = 0.02;
const WAVE_W = TAU * 0.28;
const WAVE_K = 0.7;
const WAVE_M = 1.2;
const WAVE_AMP = 0.03;
const DEPTH_DAMP = 0.14;
const CONVERGE = 2;
const MAX_FAN = 1.48;
const CALM = new Float32Array(SLOTS);
const NEUTRAL: MotionMod = { fanScale: 1, lenScale: 1, droopBias: 0, swayScale: 1 };

/** Radians per second of the slow wave that travels across the fan. */
export const WAVE_RATE = WAVE_W;

/** Returns the turn the slow wave gives a joint at depth whose segment points at seg, at wave radians; gain scales it. */
export function waveTurn(wave: number, depth: number, seg: number, gain: number): number {
  const phase = wave - WAVE_K * depth + WAVE_M * seg;
  return ((WAVE_AMP * gain) / (1 + DEPTH_DAMP * Math.max(0, depth - 1))) * (Math.sin(phase) + 0.5 * Math.sin(PHI * phase));
}

/** Bends each joint and extends each neck toward its rest by critically damped springs. */
export class Motion {
  root = -1;
  /** Scales the travelling wave; 1 is the full sway. */
  calm = 1;
  /** Scales the speed of every spring; 1 is the game's. */
  pace = 1;
  /** Whether a changed label shrinks away and grows back instead of switching at once. */
  sprouting = false;
  /** Scales the growth of joints that are still growing in after they appeared; 1 keeps the pace. */
  grow = 1;
  /** Scales how fast removed joints shrink away; 1 keeps the pace. */
  shrink = 1;
  private readonly activeKids = new Int16Array(SLOTS);
  /** Joints still growing in since they appeared. */
  private readonly young = new Uint8Array(SLOTS);

  /** Advances every used slot; lean and reach offset each rest, and brisk stiffens joints. */
  step(slots: Slots, step: number, time: number, lean: Float64Array, reach: Float32Array, brisk: Float32Array = CALM, mod: MotionMod = NEUTRAL): void {
    this.root = -1;
    const wave = time * WAVE_W;
    this.countKids(slots);
    this.stepLive(slots, step * this.pace, wave, this.calm * mod.swayScale, lean, reach, brisk, mod);
    this.stepDying(slots, step * this.pace * this.shrink, wave);
    this.releaseGone(slots);
  }

  /** Counts the live children of every slot. */
  private countKids(slots: Slots): void {
    const { state, parent } = slots;
    const kids = this.activeKids;
    kids.fill(0, 0, slots.extent);
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE) continue;
      const p = parent[s];
      if (p >= 0 && state[p] !== FREE) kids[p]++;
    }
  }

  /** Springs every live joint toward its rest and places it on its parent. */
  private stepLive(slots: Slots, step: number, wave: number, swayGain: number, lean: Float64Array, reach: Float32Array, brisk: Float32Array, mod: MotionMod): void {
    const { state, parent, x, y, radius, growth, restRadius, width, vwidth, thickness, lag, vlag, bend, vbend, len, vlen, turn, restSeg, restLen, fresh, depth, leaf, recede } = slots;
    if (slots.rightReserve > 0) {
      if (slots.rightHold > 0) slots.rightHold = Math.max(0, slots.rightHold - step);
      else {
        slots.rightReserve *= Math.exp(-RELAX_W * step);
        if (slots.rightReserve < 1e-3) slots.rightReserve = 0;
      }
    }
    const res = slots.smooth ? slots.rightReserve : 0;
    const fan = slots.rootFan;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] !== LIVE) continue;
      const p = parent[s];
      if (fresh[s]) this.young[s] = 1;
      const grown = this.young[s] ? step * this.grow : step;
      const rGoal = Math.max(0.25, restRadius[s]);
      const radBoost = recede[s] > 0 && radius[s] > rGoal * 1.5 ? 1 + Math.min(2.5, (radius[s] / rGoal - 1.5) * 0.5) : 1;
      const wRad = GROW_W * radBoost;
      if (recede[s] > 0 && radius[s] > restRadius[s] && growth[s] < -wRad * (radius[s] - restRadius[s])) growth[s] = -wRad * (radius[s] - restRadius[s]);
      settle(radius, growth, s, restRadius[s], wRad, grown);
      if (recede[s] > 0 && width[s] > thickness[s] && vwidth[s] < -wRad * (width[s] - thickness[s])) vwidth[s] = -wRad * (width[s] - thickness[s]);
      settle(width, vwidth, s, thickness[s], wRad, grown);
      settle(lag, vlag, s, recede[s], LAG_W, step);
      this.stepSprout(slots, s, step);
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
      if (rootKid && res > 0) goal -= res * ((goal + fan) / (2 * fan));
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
      const lGoal = Math.max(0.5, reachGoal);
      const lenBoost = recede[s] > 0 && len[s] > lGoal * 1.5 ? 1 + Math.min(2.5, (len[s] / lGoal - 1.5) * 0.5) : 1;
      const wLen = LEN_W * stiff * lenBoost;
      if (recede[s] > 0 && len[s] > reachGoal && vlen[s] < -wLen * (len[s] - reachGoal)) vlen[s] = -wLen * (len[s] - reachGoal);
      settle(len, vlen, s, reachGoal, wLen, grown);
      if (this.young[s] && radius[s] >= rGoal * YOUNG_DONE && len[s] >= lGoal * YOUNG_DONE) this.young[s] = 0;
      const a = turn[p] + bend[s] + waveTurn(wave - QUEUE_LAG * lag[s], depth[s], restSeg[s], swayGain);
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
    }
  }

  /** Grows the mini-hydra of slot s toward its label, first shrinking away a label that changed. */
  private stepSprout(slots: Slots, s: number, step: number): void {
    const { kind, shownKind, sprout, vsprout } = slots;
    if (!this.sprouting) {
      shownKind[s] = kind[s];
      sprout[s] = 1;
      vsprout[s] = 0;
      return;
    }
    if (kind[s] === shownKind[s]) return settle(sprout, vsprout, s, 1, GROW_W, step);
    if (shownKind[s] !== PLAIN) settle(sprout, vsprout, s, 0, SHRINK_W, step);
    if (shownKind[s] === PLAIN || sprout[s] < SPROUT_GONE) {
      shownKind[s] = kind[s];
      sprout[s] = 0;
      vsprout[s] = 0;
    }
  }

  /** Shrinks every dying joint into its parent or into the node it fuses with. */
  private stepDying(slots: Slots, step: number, wave: number): void {
    const { state, parent, x, y, radius, growth, deathRadius, bend, vbend, len, vlen, turn, restSeg, depth, into, intoKey, fusing, fuseX, fuseY, key } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] !== DYING) continue;
      const p = parent[s];
      if (p >= 0 && state[p] === FREE) {
        slots.release(s);
        continue;
      }
      if (fusing[s] >= MERGE) {
        if (p >= 0 && this.stepMerge(slots, s, p, step)) continue;
        into[s] = -1;
        fusing[s] = 0;
      }
      const fuse = fusing[s] === 1;
      if (p < 0) {
        settle(radius, growth, s, 0, fuse ? FUSE_W : SHRINK_W, step);
        x[s] = 0;
        y[s] = 0;
        turn[s] = 0;
        continue;
      }
      const track = fuse && (state[p] === LIVE || into[s] !== into[p]);
      settle(radius, growth, s, 0, fuse ? FUSE_W : SHRINK_W, step);
      let t = into[s];
      if (track) {
        let tk = intoKey[s];
        const maxD = depth[s] + (slots.leaf[s] ? 1 : 0);
        for (let hops = 0; hops < 8 && t >= 0 && state[t] === DYING && key[t] === tk && into[t] >= 0; hops++) {
          const u = into[t];
          if (u < 0 || state[u] === FREE || key[u] !== intoKey[t] || depth[u] > maxD) break;
          tk = intoKey[t];
          t = u;
        }
        if (t >= 0 && state[t] !== FREE && key[t] === tk && depth[t] <= maxD) {
          into[s] = t;
          intoKey[s] = tk;
          const pt = parent[t];
          if (state[t] === LIVE && pt >= 0 && len[t] < slots.restLen[t] * 0.85) {
            const rt = slots.restLen[t] * 0.85;
            fuseX[s] = x[pt] + rt * Math.sin(turn[t]);
            fuseY[s] = y[pt] - rt * Math.cos(turn[t]);
          } else {
            fuseX[s] = x[t];
            fuseY[s] = y[t];
          }
        }
      }
      const base = parent[p] < 0 ? 0 : restSeg[p];
      let goal = track ? bend[s] : wrap(restSeg[s] - base);
      let reachGoal = 0;
      if (track) {
        const fx = fuseX[s] - x[p];
        const fy = fuseY[s] - y[p];
        const raw = Math.sqrt(fx * fx + fy * fy);
        const cap = Math.max(len[s], slots.restLen[s] * FUSE_MAX, t >= 0 && state[t] === LIVE ? slots.restLen[t] * 1.25 : 0);
        reachGoal = Math.min(raw, cap);
        if (raw > CONVERGE) goal = Math.atan2(fx, -fy) - turn[p];
      } else if (fuse) {
        goal = bend[s];
      }
      bend[s] = goal + wrap(bend[s] - goal);
      settle(bend, vbend, s, goal, BEND_W, step);
      settle(len, vlen, s, reachGoal, fuse ? LEN_W : RETRACT_W, step);
      const fade = Math.min(1, Math.max(0, radius[s]) / Math.max(1e-3, deathRadius[s]));
      const a = turn[p] + bend[s] + waveTurn(wave, depth[s], restSeg[s], this.calm * fade);
      turn[s] = a;
      x[s] = x[p] + len[s] * Math.sin(a);
      y[s] = y[p] - len[s] * Math.cos(a);
    }
  }

  /** Slides a merging joint onto its partner in joint space, then shrinks it; false once the partner is freed. */
  private stepMerge(slots: Slots, s: number, p: number, step: number): boolean {
    const { state, parent, key, into, intoKey, fusing, fuseX, fuseY, slide, vslide, x, y, radius, growth, width, vwidth, bend, vbend, len, vlen, turn } = slots;
    let t = into[s];
    let tk = intoKey[s];
    if (t < 0 || state[t] === FREE || key[t] !== tk) return false;
    for (let hops = 0; hops < 8 && state[t] === DYING && fusing[t] >= MERGE; hops++) {
      const u = into[t];
      if (u < 0 || state[u] === FREE || key[u] !== intoKey[t]) break;
      tk = intoKey[t];
      t = u;
    }
    if (state[t] === DYING && fusing[t] === 1) return false;
    const pt = parent[t];
    if (pt >= 0 && state[pt] === FREE) return false;
    const tAng = turn[t] - (pt >= 0 ? turn[pt] : 0);
    if (t !== into[s]) {
      fuseX[s] = wrap(turn[s] - turn[p] - tAng);
      fuseY[s] = len[s] - len[t];
      slide[s] = 1;
      vslide[s] = 0;
    }
    into[s] = t;
    intoKey[s] = tk;
    const pMerge = state[p] === DYING && fusing[p] >= MERGE;
    if (pMerge && slide[s] <= slide[p] + 1e-3) {
      slide[s] = slide[p];
      vslide[s] = vslide[p];
    } else {
      settle(slide, vslide, s, 0, SLIDE_W, step);
    }
    const locAng = tAng + slide[s] * fuseX[s];
    turn[s] = turn[p] + locAng;
    bend[s] = locAng;
    len[s] = Math.max(0, len[t] + slide[s] * fuseY[s]);
    x[s] = x[p] + len[s] * Math.sin(turn[s]);
    y[s] = y[p] - len[s] * Math.cos(turn[s]);
    vlen[s] = 0;
    vbend[s] = 0;
    settle(width, vwidth, s, width[t], GROW_W, step);
    const dx = x[s] - x[t];
    const dy = y[s] - y[t];
    const near = Math.max(CONVERGE, LAND * radius[t]);
    if (pMerge) {
      if (fusing[p] === LANDED && slide[s] <= 0.04) fusing[s] = LANDED;
    } else if (slide[s] <= 0.04 && dx * dx + dy * dy <= near * near) {
      fusing[s] = LANDED;
    }
    if (fusing[s] === LANDED) settle(radius, growth, s, 0, SHRINK_W, step);
    else settle(radius, growth, s, radius[t], GROW_W, step);
    return true;
  }

  /** Frees dying slots that have shrunk away and carry no children. */
  private releaseGone(slots: Slots): void {
    const kids = this.activeKids;
    const { state, parent, radius } = slots;
    for (let n = slots.orderCount - 1; n >= 0; n--) {
      const s = slots.order[n];
      if (state[s] !== DYING || radius[s] >= GONE || kids[s] > 0) continue;
      const p = parent[s];
      slots.release(s);
      if (p >= 0 && kids[p] > 0) kids[p]--;
    }
  }
}
