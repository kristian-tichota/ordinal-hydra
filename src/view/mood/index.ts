import { VIEW } from "../../config";
import { TAU, approach, clamp01, smooth, wrap } from "../num";
import { DYING, FREE, SLOTS, Slots } from "../slots";
import { settle } from "../spring";
import { ANGRY, BLINK_GAP, BOB_A, BOB_F, BRISK_GAIN, DREAD, DROOP, EXCITED, FEELS, FIGHT, FLARE, GROW, HAPPY, LEAN, LURE_BEND, LURE_REACH, MEH, NEUTRAL, REACH, SAD, SCARED, SIZE, SLEEPY, SWAY_A, SWAY_F, WINCE } from "./feels";
import { IMPULSES, KICK, NEIGHBOR, Stimuli } from "./stimuli";

export { ANGRY, BLINK, BRISK_GAIN, CURIOUS, DREAD, EXCITED, FEELS, FIGHT, GROW, HAPPY, type Interest, LURE_BEND, LURE_REACH, MEH, NEUTRAL, SAD, SCARED, SLEEPY, WINCE } from "./feels";

const LAG = 0.35;
const REST_W = 7;
const MAX_TURN = 0.75;
const HEAD_W = 4;
const EYE_W = 10;
const POSE_W = 6;
const ATTEND_W = 6;
const BASE = 0.3;
const HYSTERESIS = 0.12;
const DWELL = 0.4;
const BLINK_SECONDS = 0.13;
const WAVE = 700;
const ATTACK = 14;
const THREAT_R = 150;
const THREAT_FADE = 3;
const NEWBORN = 1.4;
const PET_SPEED = 45;
const SWIPE_SPEED = 1100;
const REACT_LAG = 0.18;
const MENACE = 0.9;
const MENACE_SWAY = 0.3;
const MENACE_REACH = 220;
const LURE_SHRINK = -0.35;

/** Per-head temperament, expression, gaze and posture, driven by interface, pointer and duel stimuli. */
export class Moods extends Stimuli {
  /** Absolute head rotation. */
  readonly face = new Float32Array(SLOTS);
  /** Head offset along its facing, in head radii. */
  readonly bob = new Float32Array(SLOTS);
  /** Makes every head glare at the pointer and stills its idle motion. */
  menace = false;
  private readonly glanceA = new Float32Array(SLOTS);
  private readonly gazeX = new Float32Array(SLOTS);
  private readonly gazeY = new Float32Array(SLOTS);
  private readonly gazeW = new Float32Array(SLOTS);
  private readonly gazeAway = new Float32Array(SLOTS);
  private readonly score = new Float32Array(FEELS);
  private readonly attention = new Float64Array(1);
  private readonly vattention = new Float64Array(1);
  private strain = 0;
  private lastPX = NaN;
  /** Per frame: pointer, attended point, threat point, and attention weight in world units. */
  private px = 0;
  private py = 0;
  private ax = 0;
  private ay = 0;
  private tx = 0;
  private ty = 0;
  private nx = 0;
  private ny = 0;
  private att = 0;
  /** Per head: its threat, strongest impulse and where, pointer distance, and gaze target. */
  private threatNow = 0;
  private hitBest = 0;
  private hitX = NaN;
  private hitY = NaN;
  private pointD = 0;
  private lookX = NaN;
  private lookY = NaN;
  private lookW = 0;
  private lastPY = NaN;
  private speed = 0;

  /** Advances stimuli, expressions, and neck posture from screen-space pointer coordinates. */
  stepPose(slots: Slots, dt: number, time: number, camX: number, camY: number, scale: number, screenPX: number, screenPY: number): void {
    const idleDt = dt * this.timeScale;
    this.time = time;
    this.idle += idleDt;
    if (Number.isFinite(this.lastPX) && dt > 0) {
      const v = Math.hypot(screenPX - this.lastPX, screenPY - this.lastPY) / dt;
      this.speed = approach(this.speed, v, 12, dt);
    }
    this.lastPX = screenPX;
    this.lastPY = screenPY;
    this.px = (screenPX - camX) / scale;
    this.py = (screenPY - camY) / scale;
    this.threat *= Math.exp(-dt * THREAT_FADE);
    if (this.threat < 0.01) this.threatSlot = -1;
    this.strain = approach(this.strain, this.strained ? 1 : 0, 2, dt);
    settle(this.attention, this.vattention, 0, this.attending ? 1 : 0, ATTEND_W, dt);
    this.att = Math.max(0, this.attention[0]);
    this.ax = (this.attendX - camX) / scale;
    this.ay = (this.attendY - camY) / scale;
    this.tx = (this.threatX - camX) / scale;
    this.ty = (this.threatY - camY) / scale;
    this.nx = (this.neighborX - camX) / scale;
    this.ny = (this.neighborY - camY) / scale;
    const { state, parent, leaf } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      const p = parent[s];
      if (state[s] === FREE || p < 0 || !leaf[s]) continue;
      const f = this.express(slots, s, p, dt, idleDt, time);
      this.gaze(slots, s, f, idleDt);
      this.pose(slots, s, p, f, dt, idleDt);
    }
  }

  /** Scores every expression for head s and returns the one it shows. */
  private express(slots: Slots, s: number, p: number, dt: number, idleDt: number, time: number): number {
    const { x, y, radius } = slots;
    const hx = x[s];
    const hy = y[s];
    const r = Math.max(1, radius[s]);
    const menace = this.menace;
    const bold = menace ? 1 : this.bold[s];
    const pep = this.pep[s];
    const warm = menace ? 0 : this.warm[s];
    const nosy = this.nosy[s];
    const sc = this.score;
    sc.fill(0);
    sc[NEUTRAL] = BASE;
    if (menace) sc[ANGRY] += MENACE;
    this.threatNow = this.scoreThreat(slots, s, p, hx, hy, bold);
    this.scoreImpulses(s, hx, hy, time);
    this.scoreMood(s, time, bold, pep, warm, nosy);
    this.pointD = this.scorePointer(s, hx, hy, r, dt, menace, warm, pep);
    return this.chooseFeel(slots, s, dt, idleDt);
  }

  /** Adds the threat that head s feels to its anger or fear; returns that threat. */
  private scoreThreat(slots: Slots, s: number, p: number, hx: number, hy: number, bold: number): number {
    const { parent } = slots;
    const { tx, ty } = this;
    const sc = this.score;
    let threat = 0;
    if (this.threat > 0.01) {
      threat = this.threat * clamp01(1.3 - Math.hypot(tx - hx, ty - hy) / THREAT_R);
      if (s === this.threatSlot) threat = this.threat;
      else if (this.threatSlot >= 0 && parent[this.threatSlot] === p) threat = Math.max(threat, this.threat * 0.6);
      sc[ANGRY] += threat * bold * 1.3;
      sc[SCARED] += threat * (1 - bold) * 1.3;
    }

    return threat;
  }

  /** Adds the impulses that reach head s and keeps the strongest local one. */
  private scoreImpulses(s: number, hx: number, hy: number, time: number): void {
    const sc = this.score;
    let best = 0;
    let bx = NaN;
    let by = NaN;
    const lagged = time - this.lag[s] * REACT_LAG;
    for (let i = 0; i < IMPULSES; i++) {
      if (this.amp[i] <= 0) continue;
      let fall = 1;
      let delay = 0;
      const local = !Number.isNaN(this.ix[i]);
      if (local) {
        const d = Math.hypot(this.ix[i] - hx, this.iy[i] - hy);
        delay = d / WAVE;
        if (this.range[i] > 0) fall = clamp01(1 - d / this.range[i]);
      }
      const age = lagged - this.t0[i] - delay;
      if (age < 0 || fall <= 0) continue;
      if (age > this.life[i] * 5) {
        if (time - this.t0[i] > this.life[i] * 8) this.amp[i] = 0;
        continue;
      }
      const v = this.amp[i] * fall * (1 - Math.exp(-age * ATTACK)) * Math.exp(-age / this.life[i]);
      sc[this.kind[i]] += v;
      if (local && v > best) {
        best = v;
        bx = this.ix[i];
        by = this.iy[i];
      }
    }

    this.hitBest = best;
    this.hitX = bx;
    this.hitY = by;
  }

  /** Adds attention, strain, weariness, readiness, and newborn excitement to the scores of head s. */
  private scoreMood(s: number, time: number, bold: number, pep: number, warm: number, nosy: number): void {
    const sc = this.score;
    const att = this.att;
    if (att > 0.02) {
      const a = att * (0.35 + 0.65 * nosy);
      switch (this.interest) {
        case GROW:
          sc[HAPPY] += a * 0.6 * (0.5 + warm);
          sc[EXCITED] += a * 0.4 * pep;
          break;
        case DREAD:
          sc[SCARED] += a * (1 - bold) * 1.1;
          sc[ANGRY] += a * bold * 0.8;
          break;
        case FIGHT:
          sc[ANGRY] += a * bold;
          sc[SCARED] += a * (1 - bold) * 0.6;
          break;
        case MEH:
          sc[SAD] += a * 0.35;
          break;
        default:
          sc[EXCITED] += a * 0.55 * nosy;
      }
    }

    const strain = this.strain * (1 - 0.85 * this.readyEase) + this.extraStrain;
    sc[ANGRY] += strain * bold * 0.35;
    sc[SAD] += strain * (1 - bold) * 0.3 + this.weary * 0.65;
    sc[HAPPY] += this.readyEase * 0.25 * (0.4 + 0.6 * warm);
    const nb = 1 - (time - this.born[s]) / NEWBORN;
    if (nb > 0) sc[this.threat > 0.2 ? ANGRY : EXCITED] += nb * (0.5 + 0.5 * pep);

  }

  /** Adds petting, flinching, pokes, and lure joy to head s; returns its pointer distance. */
  private scorePointer(s: number, hx: number, hy: number, r: number, dt: number, menace: boolean, warm: number, pep: number): number {
    const sc = this.score;
    const { px, py } = this;
    const pd = Math.hypot(px - hx, py - hy);
    const near = pd < r * 1.6;
    this.pet[s] = clamp01(this.pet[s] + (near && this.speed < PET_SPEED ? dt * 1.5 : -dt * 2));
    if (pd < r * 2 && this.speed > SWIPE_SPEED && this.flinch[s] < 0.2) {
      this.flinch[s] = 1;
      this.vreach[s] -= KICK;
    }
    this.poke[s] = Math.max(0, this.poke[s] - dt * 1.2);
    this.flinch[s] = Math.max(0, this.flinch[s] - dt * 3);
    sc[EXCITED] += this.poke[s] * (0.4 + 0.8 * warm);
    sc[ANGRY] += this.poke[s] * (1 - warm) * 0.9;
    if (!menace) {
      sc[HAPPY] += this.pet[s] > 0.4 ? this.pet[s] * 1.2 : 0;
      sc[SLEEPY] += this.drowse(s) * 1.2;
    }
    sc[WINCE] += this.flinch[s];
    const joy = this.lureJoy[s];
    if (joy > 0) {
      sc[HAPPY] += joy * (0.4 + 0.6 * warm);
      sc[EXCITED] += joy * (0.2 + 0.7 * pep);
    } else if (joy < 0) sc[SAD] -= joy * 1.3;

    return pd;
  }

  /** Picks the expression of head s from its scores, with hysteresis and a blink. */
  private chooseFeel(slots: Slots, s: number, dt: number, idleDt: number): number {
    const { state } = slots;
    const sc = this.score;
    let f = this.feel[s];
    if (state[s] === DYING) {
      f = WINCE;
    } else {
      let top = NEUTRAL;
      for (let k = HAPPY; k < FEELS; k++) if (sc[k] > sc[top]) top = k;
      this.dwell[s] += dt;
      if (top !== f && (top === WINCE || (sc[top] > sc[f] + HYSTERESIS && this.dwell[s] > DWELL))) {
        f = top;
        this.dwell[s] = 0;
        if (top !== WINCE && this.blink[s] > 0) this.blink[s] = -1e-3;
      }
    }
    this.feel[s] = f;
    this.blink[s] -= idleDt;
    const shut = BLINK_SECONDS * (f === SLEEPY ? 3 : 1);
    if (this.blink[s] < -shut) this.blink[s] = VIEW.blinkEvery * (0.5 + Math.random()) * BLINK_GAP[f];

    return f;
  }

  /** Chooses and stores what head s looks at, keeping the target for its pose. */
  private gaze(slots: Slots, s: number, f: number, idleDt: number): void {
    const { state, x, y, turn } = slots;
    const { px, py, ax, ay, tx, ty, att } = this;
    const threat = this.threatNow;
    const best = this.hitBest;
    const bx = this.hitX;
    const by = this.hitY;
    const pd = this.pointD;
    const menace = this.menace;
    const nosy = this.nosy[s];
    const hx = x[s];
    const hy = y[s];
    let gx = NaN;
    let gy = NaN;
    let gw = 0;
    let away = 1;
    if (threat > 0.12) {
      gx = tx;
      gy = ty;
      gw = 1;
      if (f === SCARED) away = -0.6;
    } else if (best > 0.25) {
      gx = bx;
      gy = by;
      gw = Math.min(1, best * 1.5);
    } else if (att * (0.3 + nosy) > 0.35) {
      gx = ax;
      gy = ay;
      gw = att * (0.4 + 0.6 * nosy);
      if (f === SCARED) away = -0.6;
    } else if (this.lureLook[s] > 0.05) {
      gx = this.lureGX[s];
      gy = this.lureGY[s];
      gw = this.lureLook[s];
    } else if (menace) {
      gx = px;
      gy = py;
      gw = 1;
    } else if (pd < VIEW.curiosity * 1.3) {
      gx = px;
      gy = py;
      gw = (1 - pd / (VIEW.curiosity * 1.3)) * (0.5 + 0.5 * nosy);
    } else {
      this.glanceWait[s] -= idleDt;
      this.glanceT[s] -= idleDt;
      if (this.glanceWait[s] <= 0) this.pickGlance(slots, s);
      if (this.glanceT[s] > 0) {
        const o = this.glanceSlot[s];
        if (o === NEIGHBOR && this.neighborActive) {
          gx = this.nx;
          gy = this.ny;
          gw = 0.85;
        } else if (o >= 0 && state[o] !== FREE) {
          gx = x[o];
          gy = y[o];
          gw = 0.8;
        } else {
          const a = turn[s] + this.glanceA[s];
          gx = hx + Math.sin(a) * 200;
          gy = hy - Math.cos(a) * 200;
          gw = 0.8;
        }
      }
    }
    this.gazeX[s] = gx;
    this.gazeY[s] = gy;
    this.gazeW[s] = gw;
    this.gazeAway[s] = away;

    this.lookX = gx;
    this.lookY = gy;
    this.lookW = gw;
  }

  /** Springs the sway, bob, flare, size, lean, and reach of head s toward expression f. */
  private pose(slots: Slots, s: number, p: number, f: number, dt: number, idleDt: number): void {
    const { parent, x, y, radius, angle, turn, restLen, restSeg } = slots;
    const hx = x[s];
    const hy = y[s];
    const r = Math.max(1, radius[s]);
    const menace = this.menace;
    const pep = this.pep[s];
    const pd = this.pointD;
    const gx = this.lookX;
    const gy = this.lookY;
    const gw = this.lookW;
    let relP = 0;
    let leanW = gw;
    if (leanW > 0) {
      leanW *= smooth(Math.hypot(gx - hx, gy - hy) / (r * 2.5));
      relP = wrap(Math.atan2(gx - x[p], y[p] - gy) - turn[s]);
    }
    const lively = (menace ? MENACE_SWAY : 0.7 + 0.6 * pep) * this.timeScale;
    settle(this.swayA, this.vswayA, s, SWAY_A[f] * lively, POSE_W, dt);
    settle(this.swayF, this.vswayF, s, SWAY_F[f] * (0.85 + 0.3 * pep), POSE_W, dt);
    settle(this.bobA, this.vbobA, s, BOB_A[f] * lively, POSE_W, dt);
    settle(this.bobF, this.vbobF, s, BOB_F[f] * (0.85 + 0.3 * pep), POSE_W, dt);
    this.swayPh[s] = (this.swayPh[s] + idleDt * TAU * this.swayF[s]) % TAU;
    this.bobPh[s] = (this.bobPh[s] + idleDt * TAU * this.bobF[s]) % TAU;
    settle(this.flare, this.vflare, s, FLARE[f], POSE_W, dt);
    settle(this.size, this.vsize, s, SIZE[f], POSE_W, dt);
    const lunge = menace ? 0.14 * clamp01(1 - pd / MENACE_REACH) : 0;
    let reachGoal = REACH[f] + lunge + (f === HAPPY ? this.pet[s] * 0.08 : 0);
    const bias = (this.known[s] & 1 ? 1 : -1) * 0.04;
    const out = Math.tanh((angle[s] + bias) * 3);
    this.leanGoal[s] = LEAN[f] * leanW * Math.sin(relP) + DROOP[f] * out;
    const pull = this.lurePull[s];
    if (pull > 0) {
      const dx = this.lureX[s] - x[p];
      const dy = this.lureY[s] - y[p];
      const rest = turn[p] + wrap(restSeg[s] - (parent[p] < 0 ? 0 : restSeg[p]));
      const bend = Math.max(-LURE_BEND, Math.min(LURE_BEND, wrap(Math.atan2(dx, -dy) - rest)));
      const stretch = Math.max(LURE_SHRINK, Math.min(LURE_REACH, Math.hypot(dx, dy) / Math.max(1, restLen[s]) - 1));
      this.leanGoal[s] += (bend - this.leanGoal[s]) * pull;
      reachGoal += (stretch - reachGoal) * pull;
    }
    const poseW = POSE_W * (1 + BRISK_GAIN * this.brisk[s]);
    settle(this.reach, this.vreach, s, reachGoal, poseW, dt);
    settle(this.lean, this.vlean, s, this.leanGoal[s], poseW, dt);
  }

  /** Updates head facing, eyes, and bob from current-frame positions and neck tangents. */
  stepFace(slots: Slots, dt: number): void {
    const { state, parent, leaf, x, y, radius, tangentX, tangentY, angle } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || parent[s] < 0 || !leaf[s]) continue;
      let base = Math.atan2(tangentX[s], -tangentY[s]);
      this.rest[s] = angle[s] + wrap(this.rest[s] - angle[s]);
      settle(this.rest, this.vrest, s, angle[s], REST_W, dt);
      base += wrap(this.rest[s] - base) * LAG;
      let gw = this.gazeW[s];
      let rel = 0;
      if (gw > 0) {
        const dx = this.gazeX[s] - x[s];
        const dy = this.gazeY[s] - y[s];
        gw *= smooth(Math.hypot(dx, dy) / (Math.max(1, radius[s]) * 2.5));
        rel = wrap(Math.atan2(dx, -dy) - base);
      }
      settle(this.look, this.vlook, s, gw * MAX_TURN * Math.sin(rel) * this.gazeAway[s], HEAD_W, dt);
      settle(this.eyeX, this.veyeX, s, gw * Math.sin(rel), EYE_W, dt);
      settle(this.eyeY, this.veyeY, s, gw * Math.cos(rel), EYE_W, dt);
      this.face[s] = base + this.look[s] + this.swayA[s] * Math.sin(this.swayPh[s]);
      this.bob[s] = this.bobA[s] * Math.sin(this.bobPh[s]);
    }
  }

  /** Advances posture and facing from world pointer coordinates. */
  step(slots: Slots, dt: number, time: number, camX: number, camY: number, scale: number, px: number, py: number): void {
    this.stepPose(slots, dt, time, camX, camY, scale, camX + px * scale, camY + py * scale);
    this.stepFace(slots, dt);
  }

  /** Chooses the next idle glance: the neighbor machine, a nearby head, the body, or a look aside. */
  private pickGlance(slots: Slots, s: number): void {
    const nosy = this.nosy[s];
    this.glanceT[s] = 0.6 + Math.random() * 1.4;
    this.glanceWait[s] = this.glanceT[s] + (2 + Math.random() * 5) / (0.5 + nosy);
    this.glanceSlot[s] = -1;
    if (this.neighborActive) {
      const leftBias = slots.x[s] < 0 ? 0.1 : 0;
      if (Math.random() < 0.2 + 0.14 * nosy + leftBias) {
        this.glanceSlot[s] = NEIGHBOR;
        this.glanceT[s] = 1.2 + Math.random() * 1.3;
        this.glanceWait[s] = this.glanceT[s] + (2 + Math.random() * 5) / (0.5 + nosy);
        return;
      }
    }
    const roll = Math.random();
    if (roll < 0.45 && slots.orderCount > 1) {
      const o = slots.order[Math.floor(Math.random() * slots.orderCount)];
      if (o !== s && slots.state[o] !== FREE && Math.hypot(slots.x[o] - slots.x[s], slots.y[o] - slots.y[s]) < 220) {
        this.glanceSlot[s] = o;
        return;
      }
    }
    if (roll < 0.6) {
      this.glanceSlot[s] = slots.orderCount > 0 ? slots.order[0] : -1;
      return;
    }
    this.glanceA[s] = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.7);
  }
}
