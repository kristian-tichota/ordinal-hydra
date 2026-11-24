import { VIEW } from "../config";
import { DYING, FREE, SLOTS, Slots } from "./slots";
import { settle } from "./spring";
import { BHO, OMEGA } from "./tree";

export const NEUTRAL = 0;
export const BLINK = 1;
export const HAPPY = 2;
export const EXCITED = 3;
export const ANGRY = 4;
export const SAD = 5;
export const SCARED = 6;
export const SLEEPY = 7;
export const WINCE = 8;
export const FEELS = 9;

export const CURIOUS = 0;
export const GROW = 1;
export const DREAD = 2;
export const FIGHT = 3;
export const MEH = 4;
export type Interest = typeof CURIOUS | typeof GROW | typeof DREAD | typeof FIGHT | typeof MEH;

const TAU = Math.PI * 2;
const LAG = 0.35;
const MAX_TURN = 0.75;
const HEAD_W = 4;
const EYE_W = 10;
const POSE_W = 6;
const ATTEND_W = 6;
const BASE = 0.3;
const HYSTERESIS = 0.12;
const DWELL = 0.4;
const BLINK_SECONDS = 0.13;
const IMPULSES = 16;
const WAVE = 700;
const ATTACK = 14;
const THREAT_R = 150;
const THREAT_FADE = 3;
const NEWBORN = 1.4;
const DOZE = 30;
const DOZE_SPAN = 25;
const ASLEEP = 0.92;
const PET_SPEED = 45;
const SWIPE_SPEED = 1100;
const KICK = 2.2;
const REACT_LAG = 0.18;
const MENACE = 0.9;
const MENACE_SWAY = 0.3;
const MENACE_REACH = 220;
/** Largest bend, in radians, and stretch, in neck lengths, of a lured head. */
export const LURE_BEND = 1.1;
export const LURE_REACH = 0.9;
/** Extra spring rate, as a multiple, of a head moving briskly. */
export const BRISK_GAIN = 2;
const LURE_SHRINK = -0.35;

/** Rows indexed by expression: posture and the two idle oscillations. */
const REACH = [0, 0, 0.04, 0.06, 0.1, -0.08, -0.16, -0.1, -0.12];
const FLARE = [1, 1, 1.02, 1.04, 1.14, 0.95, 0.9, 1, 0.94];
const SIZE = [1, 1, 1.02, 1.06, 1.02, 0.95, 0.9, 0.97, 0.94];
const LEAN = [0.03, 0, 0.05, 0.06, 0.12, 0, -0.16, 0, -0.1];
const DROOP = [0, 0, 0, 0, 0, 0.3, 0.08, 0.4, 0];
const SWAY_A = [0.03, 0, 0.1, 0.14, 0.1, 0.03, 0.035, 0.06, 0];
const SWAY_F = [0.35, 0.35, 0.9, 2.4, 0.7, 0.25, 9, 0.2, 0.35];
const BOB_A = [0, 0, 0.1, 0.18, 0.04, 0.04, 0.03, 0.05, 0];
const BOB_F = [0.3, 0.3, 1.8, 3.4, 0.7, 0.3, 8, 0.2, 0.3];
const BLINK_GAP = [1, 1, 1.4, 0.6, 1.6, 0.8, 4, 0.7, 1];

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function mix32(k: number): number {
  k ^= k >>> 16;
  k = Math.imul(k, 0x85ebca6b);
  k ^= k >>> 13;
  k = Math.imul(k, 0xc2b2ae35);
  k ^= k >>> 16;
  return k >>> 0;
}

/** Per-head temperament, expression, gaze and posture, driven by interface, pointer and duel stimuli. */
export class Moods {
  readonly feel = new Uint8Array(SLOTS);
  /** Absolute head rotation. */
  readonly face = new Float32Array(SLOTS);
  /** Head offset along its facing, in head radii. */
  readonly bob = new Float32Array(SLOTS);
  readonly flare = new Float32Array(SLOTS).fill(1);
  readonly size = new Float32Array(SLOTS).fill(1);
  /** Eye shift across and along the head, each in [−1, 1]. */
  readonly eyeX = new Float32Array(SLOTS);
  readonly eyeY = new Float32Array(SLOTS);
  /** Neck bend and length offsets read by the joint springs. */
  readonly lean = new Float64Array(SLOTS);
  readonly reach = new Float32Array(SLOTS);

  /** Makes every head glare at the pointer and stills its idle motion. */
  menace = false;

  readonly bold = new Float32Array(SLOTS);
  readonly pep = new Float32Array(SLOTS);
  readonly warm = new Float32Array(SLOTS);
  readonly nosy = new Float32Array(SLOTS);
  private readonly lag = new Float32Array(SLOTS);
  private readonly known = new Int32Array(SLOTS);
  private readonly born = new Float64Array(SLOTS);
  private readonly dwell = new Float32Array(SLOTS);
  private readonly blink = new Float32Array(SLOTS);
  private readonly look = new Float64Array(SLOTS);
  private readonly vlook = new Float64Array(SLOTS);
  private readonly veyeX = new Float32Array(SLOTS);
  private readonly veyeY = new Float32Array(SLOTS);
  private readonly vflare = new Float32Array(SLOTS);
  private readonly vsize = new Float32Array(SLOTS);
  private readonly vreach = new Float32Array(SLOTS);
  private readonly leanGoal = new Float64Array(SLOTS);
  private readonly vlean = new Float64Array(SLOTS);
  private readonly swayA = new Float32Array(SLOTS);
  private readonly vswayA = new Float32Array(SLOTS);
  private readonly swayF = new Float32Array(SLOTS);
  private readonly vswayF = new Float32Array(SLOTS);
  private readonly swayPh = new Float32Array(SLOTS);
  private readonly bobA = new Float32Array(SLOTS);
  private readonly vbobA = new Float32Array(SLOTS);
  private readonly bobF = new Float32Array(SLOTS);
  private readonly vbobF = new Float32Array(SLOTS);
  private readonly bobPh = new Float32Array(SLOTS);
  private readonly poke = new Float32Array(SLOTS);
  private readonly pet = new Float32Array(SLOTS);
  private readonly flinch = new Float32Array(SLOTS);
  private readonly glanceT = new Float32Array(SLOTS);
  private readonly glanceWait = new Float32Array(SLOTS);
  private readonly glanceSlot = new Int16Array(SLOTS).fill(-1);
  private readonly glanceA = new Float32Array(SLOTS);
  private readonly gazeX = new Float32Array(SLOTS);
  private readonly gazeY = new Float32Array(SLOTS);
  private readonly gazeW = new Float32Array(SLOTS);
  private readonly gazeAway = new Float32Array(SLOTS);
  private readonly score = new Float32Array(FEELS);

  private readonly kind = new Uint8Array(IMPULSES);
  private readonly ix = new Float32Array(IMPULSES);
  private readonly iy = new Float32Array(IMPULSES);
  private readonly t0 = new Float64Array(IMPULSES);
  private readonly amp = new Float32Array(IMPULSES);
  private readonly life = new Float32Array(IMPULSES);
  private readonly range = new Float32Array(IMPULSES);
  private nextImpulse = 0;

  private time = 0;
  private idle = 0;
  private attendX = 0;
  private attendY = 0;
  private interest: Interest = CURIOUS;
  private attending = false;
  private readonly attention = new Float64Array(1);
  private readonly vattention = new Float64Array(1);
  private threatX = 0;
  private threatY = 0;
  private threatSlot = -1;
  private threat = 0;
  private strain = 0;
  private strained = false;
  private extraStrain = 0;
  private weary = 0;
  private readyEase = 0;
  private timeScale = 1;
  private lastPX = NaN;
  private readonly lureX = new Float32Array(SLOTS);
  private readonly lureY = new Float32Array(SLOTS);
  private readonly lurePull = new Float32Array(SLOTS);
  private readonly lureGX = new Float32Array(SLOTS);
  private readonly lureGY = new Float32Array(SLOTS);
  private readonly lureLook = new Float32Array(SLOTS);
  private readonly lureJoy = new Float32Array(SLOTS);
  /** How briskly each head's neck follows its lure, 0 calm to 1 a throw; the joints read it too. */
  readonly brisk = new Float32Array(SLOTS);
  private lastPY = NaN;
  private speed = 0;

  /** Assigns a temperament to every head that is new to its slot or respawned; siblings glance at newborns. */
  dress(slots: Slots): void {
    const { state, key, leaf, depth, kind, angle, parent, fresh } = slots;
    let newborns = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (state[s] === FREE || !leaf[s] || (this.known[s] === key[s] && !fresh[s])) continue;
      this.known[s] = key[s];
      const h = mix32(key[s]);
      const young = clamp01((depth[s] - 1) / 4);
      const flank = clamp01(Math.abs(angle[s]) / VIEW.fan);
      const crowned = kind[s] === OMEGA ? 1 : 0;
      const rose = kind[s] === BHO ? 1 : 0;
      this.bold[s] = clamp01(0.2 + 0.55 * (h & 255) / 255 - 0.2 * young + 0.15 * flank + 0.3 * crowned);
      this.pep[s] = clamp01(0.25 + 0.5 * ((h >>> 8) & 255) / 255 + 0.25 * young - 0.25 * rose);
      this.warm[s] = clamp01(0.15 + 0.7 * ((h >>> 16) & 255) / 255 + 0.2 * crowned + 0.1 * rose);
      this.nosy[s] = clamp01(0.25 + 0.5 * (h >>> 24) / 255 + 0.2 * flank + 0.1 * young);
      this.lag[s] = ((h >>> 4) & 15) / 15;
      this.born[s] = this.time;
      this.feel[s] = NEUTRAL;
      this.dwell[s] = 0;
      this.blink[s] = 0.5 + Math.random() * VIEW.blinkEvery;
      this.look[s] = this.vlook[s] = 0;
      this.eyeX[s] = this.eyeY[s] = this.veyeX[s] = this.veyeY[s] = 0;
      this.flare[s] = this.size[s] = 1;
      this.vflare[s] = this.vsize[s] = 0;
      this.reach[s] = this.vreach[s] = 0;
      this.lean[s] = this.leanGoal[s] = this.vlean[s] = 0;
      this.swayA[s] = this.bobA[s] = this.vswayA[s] = this.vbobA[s] = 0;
      this.swayF[s] = SWAY_F[NEUTRAL];
      this.bobF[s] = BOB_F[NEUTRAL];
      this.vswayF[s] = this.vbobF[s] = 0;
      this.swayPh[s] = (h & 1023) / 163;
      this.bobPh[s] = ((h >>> 10) & 1023) / 163;
      this.poke[s] = this.pet[s] = this.flinch[s] = 0;
      this.lurePull[s] = this.lureLook[s] = this.lureJoy[s] = this.brisk[s] = 0;
      this.glanceT[s] = 0;
      this.glanceWait[s] = 1 + Math.random() * 3;
      this.glanceSlot[s] = -1;
      if (newborns++ < 8 && parent[s] >= 0) this.greet(slots, s);
    }
  }

  /** Records a felt event at a world point, or everywhere when x is NaN; range 0 reaches every head. */
  impulse(feel: number, amp: number, x: number, y: number, life: number, range = 0): void {
    const i = this.nextImpulse;
    this.nextImpulse = (i + 1) % IMPULSES;
    this.kind[i] = feel;
    this.ix[i] = x;
    this.iy[i] = y;
    this.t0[i] = this.time;
    this.amp[i] = amp;
    this.life[i] = life;
    this.range[i] = range;
  }

  /** Draws one head toward a world point by pull and turns its gaze to another by look; positive joy cheers it, negative saddens it. */
  lure(s: number, x: number, y: number, pull: number, gazeX: number, gazeY: number, look: number, joy: number, brisk = 0): void {
    this.brisk[s] = brisk;
    this.lureX[s] = x;
    this.lureY[s] = y;
    this.lurePull[s] = pull;
    this.lureGX[s] = gazeX;
    this.lureGY[s] = gazeY;
    this.lureLook[s] = look;
    this.lureJoy[s] = joy;
  }

  /** Points every curious head at an interface element, in screen coordinates. */
  attend(x: number, y: number, interest: Interest): void {
    this.attendX = x;
    this.attendY = y;
    this.interest = interest;
    this.attending = true;
  }

  unattend(): void {
    this.attending = false;
  }

  /** Marks the opponent at a screen point and the slot it cuts next; fades unless renewed each frame. */
  threaten(x: number, y: number, slot: number): void {
    this.threatX = x;
    this.threatY = y;
    this.threatSlot = slot;
    this.threat = 1;
    this.idle = 0;
  }

  /** Pokes the head nearest a world point; it bounces and reacts by temperament. */
  prod(slots: Slots, x: number, y: number): void {
    const s = this.nearest(slots, x, y, 2.2);
    if (s < 0) return;
    this.poke[s] = 1;
    this.vreach[s] = Math.min(3.5, this.vreach[s] + KICK);
  }

  setStrain(on: boolean): void {
    this.strained = on;
  }

  /** Sets Challenge mood modifiers: added strain, fatigue bias, readiness relief, and animation pace. */
  setChallengeMood(extraStrain: number, weary: number, readyEase: number, timeScale: number): void {
    this.extraStrain = extraStrain;
    this.weary = weary;
    this.readyEase = readyEase;
    this.timeScale = timeScale;
  }

  wake(): void {
    if (this.idle > DOZE) this.impulse(EXCITED, 0.8, NaN, NaN, 1.2);
    this.idle = 0;
  }

  /** Returns the eye texture index of slot s this frame. */
  eye(s: number): number {
    const f = this.feel[s];
    if (this.blink[s] < 0) return BLINK;
    if (f === SLEEPY && this.drowse(s) > ASLEEP) return BLINK;
    return f;
  }

  /** Advances stimuli, expressions, and neck posture from screen-space pointer coordinates. */
  stepPose(slots: Slots, dt: number, time: number, camX: number, camY: number, scale: number, screenPX: number, screenPY: number): void {
    const idleDt = dt * this.timeScale;
    this.time = time;
    this.idle += idleDt;
    if (Number.isFinite(this.lastPX) && dt > 0) {
      const v = Math.hypot(screenPX - this.lastPX, screenPY - this.lastPY) / dt;
      this.speed += (v - this.speed) * (1 - Math.exp(-dt * 12));
    }
    this.lastPX = screenPX;
    this.lastPY = screenPY;
    const px = (screenPX - camX) / scale;
    const py = (screenPY - camY) / scale;
    this.threat *= Math.exp(-dt * THREAT_FADE);
    if (this.threat < 0.01) this.threatSlot = -1;
    this.strain += ((this.strained ? 1 : 0) - this.strain) * (1 - Math.exp(-dt * 2));
    settle(this.attention, this.vattention, 0, this.attending ? 1 : 0, ATTEND_W, dt);
    const att = Math.max(0, this.attention[0]);
    const ax = (this.attendX - camX) / scale;
    const ay = (this.attendY - camY) / scale;
    const tx = (this.threatX - camX) / scale;
    const ty = (this.threatY - camY) / scale;
    const { state, parent, leaf, x, y, radius, angle, turn, restLen, restSeg } = slots;
    const sc = this.score;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      const p = parent[s];
      if (state[s] === FREE || p < 0 || !leaf[s]) continue;
      const hx = x[s];
      const hy = y[s];
      const r = Math.max(1, radius[s]);
      const menace = this.menace;
      const bold = menace ? 1 : this.bold[s];
      const pep = this.pep[s];
      const warm = menace ? 0 : this.warm[s];
      const nosy = this.nosy[s];
      sc.fill(0);
      sc[NEUTRAL] = BASE;
      if (menace) sc[ANGRY] += MENACE;

      let gx = NaN;
      let gy = NaN;
      let gw = 0;
      let away = 1;
      let threat = 0;
      if (this.threat > 0.01) {
        threat = this.threat * clamp01(1.3 - Math.hypot(tx - hx, ty - hy) / THREAT_R);
        if (s === this.threatSlot) threat = this.threat;
        else if (this.threatSlot >= 0 && parent[this.threatSlot] === p) threat = Math.max(threat, this.threat * 0.6);
        sc[ANGRY] += threat * bold * 1.3;
        sc[SCARED] += threat * (1 - bold) * 1.3;
      }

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
          if (o >= 0 && state[o] !== FREE) {
            gx = x[o];
            gy = y[o];
          } else {
            const a = turn[s] + this.glanceA[s];
            gx = hx + Math.sin(a) * 200;
            gy = hy - Math.cos(a) * 200;
          }
          gw = 0.8;
        }
      }
      this.gazeX[s] = gx;
      this.gazeY[s] = gy;
      this.gazeW[s] = gw;
      this.gazeAway[s] = away;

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
  }

  /** Updates head facing, eyes, and bob from current-frame positions and neck tangents. */
  stepFace(slots: Slots, dt: number): void {
    const { state, parent, leaf, x, y, radius, tangentX, tangentY, angle } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || parent[s] < 0 || !leaf[s]) continue;
      let base = Math.atan2(tangentX[s], -tangentY[s]);
      base += wrap(angle[s] - base) * LAG;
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

  private drowse(s: number): number {
    return smooth((this.idle - DOZE * (1 + 0.6 * this.pep[s])) / DOZE_SPAN);
  }

  /** Turns the newborn's sibling heads toward it for a moment. */
  private greet(slots: Slots, born: number): void {
    const { state, parent, leaf } = slots;
    const p = parent[born];
    for (let s = 0; s < SLOTS; s++) {
      if (s === born || state[s] === FREE || !leaf[s] || parent[s] !== p || this.known[s] !== slots.key[s]) continue;
      this.glanceSlot[s] = born;
      this.glanceT[s] = 1.2;
      this.glanceWait[s] = 1.2 + Math.random() * 2;
    }
  }

  /** Chooses the next idle glance: a nearby head, the body, or a look aside. */
  private pickGlance(slots: Slots, s: number): void {
    const nosy = this.nosy[s];
    this.glanceT[s] = 0.6 + Math.random() * 1.4;
    this.glanceWait[s] = this.glanceT[s] + (2 + Math.random() * 5) / (0.5 + nosy);
    this.glanceSlot[s] = -1;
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

  private nearest(slots: Slots, x: number, y: number, radii: number): number {
    const { state, leaf, parent, radius } = slots;
    let found = -1;
    let bestD = Infinity;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || state[s] === DYING || !leaf[s] || parent[s] < 0) continue;
      const d = Math.hypot(slots.x[s] - x, slots.y[s] - y);
      if (d < radius[s] * radii && d < bestD) {
        bestD = d;
        found = s;
      }
    }
    return found;
  }
}
