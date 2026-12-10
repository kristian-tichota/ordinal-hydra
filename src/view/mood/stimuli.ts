import { VIEW } from "../../config";
import { clamp01, smooth } from "../num";
import { DYING, FREE, SLOTS, Slots } from "../slots";
import { BHO, OMEGA } from "../tree";
import { BLINK, BOB_F, CURIOUS, EXCITED, type Interest, NEUTRAL, SLEEPY, SWAY_F } from "./feels";

export const IMPULSES = 16;
export const NEIGHBOR = -2;
const DOZE = 30;
const DOZE_SPAN = 25;
const ASLEEP = 0.92;
export const KICK = 2.2;

function mix32(k: number): number {
  k ^= k >>> 16;
  k = Math.imul(k, 0x85ebca6b);
  k ^= k >>> 13;
  k = Math.imul(k, 0xc2b2ae35);
  k ^= k >>> 16;
  return k >>> 0;
}

/** Per-head temperament and the stimuli that heads feel: impulses, lures, attention, threats, and pokes. */
export class Stimuli {
  readonly feel = new Uint8Array(SLOTS);
  readonly flare = new Float32Array(SLOTS).fill(1);
  readonly size = new Float32Array(SLOTS).fill(1);
  /** Eye shift across and along the head, each in [−1, 1]. */
  readonly eyeX = new Float32Array(SLOTS);
  readonly eyeY = new Float32Array(SLOTS);
  /** Neck bend and length offsets read by the joint springs. */
  readonly lean = new Float64Array(SLOTS);
  readonly reach = new Float32Array(SLOTS);
  readonly bold = new Float32Array(SLOTS);
  readonly pep = new Float32Array(SLOTS);
  readonly warm = new Float32Array(SLOTS);
  readonly nosy = new Float32Array(SLOTS);
  protected readonly lag = new Float32Array(SLOTS);
  protected readonly known = new Int32Array(SLOTS);
  protected readonly born = new Float64Array(SLOTS);
  protected readonly dwell = new Float32Array(SLOTS);
  protected readonly blink = new Float32Array(SLOTS);
  protected readonly look = new Float64Array(SLOTS);
  protected readonly vlook = new Float64Array(SLOTS);
  protected readonly veyeX = new Float32Array(SLOTS);
  protected readonly veyeY = new Float32Array(SLOTS);
  protected readonly vflare = new Float32Array(SLOTS);
  protected readonly vsize = new Float32Array(SLOTS);
  protected readonly vreach = new Float32Array(SLOTS);
  protected readonly leanGoal = new Float64Array(SLOTS);
  protected readonly vlean = new Float64Array(SLOTS);
  protected readonly swayA = new Float32Array(SLOTS);
  protected readonly vswayA = new Float32Array(SLOTS);
  protected readonly swayF = new Float32Array(SLOTS);
  protected readonly vswayF = new Float32Array(SLOTS);
  protected readonly swayPh = new Float32Array(SLOTS);
  protected readonly bobA = new Float32Array(SLOTS);
  protected readonly vbobA = new Float32Array(SLOTS);
  protected readonly bobF = new Float32Array(SLOTS);
  protected readonly vbobF = new Float32Array(SLOTS);
  protected readonly bobPh = new Float32Array(SLOTS);
  /** Each head's layout angle, eased toward its rest after a rebuild. */
  protected readonly rest = new Float64Array(SLOTS);
  protected readonly vrest = new Float64Array(SLOTS);
  protected readonly poke = new Float32Array(SLOTS);
  protected readonly pet = new Float32Array(SLOTS);
  protected readonly flinch = new Float32Array(SLOTS);
  protected readonly glanceT = new Float32Array(SLOTS);
  protected readonly glanceWait = new Float32Array(SLOTS);
  protected readonly glanceSlot = new Int16Array(SLOTS).fill(-1);
  protected readonly kind = new Uint8Array(IMPULSES);
  protected readonly ix = new Float32Array(IMPULSES);
  protected readonly iy = new Float32Array(IMPULSES);
  protected readonly t0 = new Float64Array(IMPULSES);
  protected readonly amp = new Float32Array(IMPULSES);
  protected readonly life = new Float32Array(IMPULSES);
  protected readonly range = new Float32Array(IMPULSES);
  private nextImpulse = 0;
  protected time = 0;
  protected idle = 0;
  protected attendX = 0;
  protected attendY = 0;
  protected interest: Interest = CURIOUS;
  protected attending = false;
  protected neighborX = 0;
  protected neighborY = 0;
  protected neighborActive = false;
  protected threatX = 0;
  protected threatY = 0;
  protected threatSlot = -1;
  protected threat = 0;
  protected strained = false;
  protected extraStrain = 0;
  protected weary = 0;
  protected readyEase = 0;
  protected timeScale = 1;
  protected readonly lureX = new Float32Array(SLOTS);
  protected readonly lureY = new Float32Array(SLOTS);
  protected readonly lurePull = new Float32Array(SLOTS);
  protected readonly lureGX = new Float32Array(SLOTS);
  protected readonly lureGY = new Float32Array(SLOTS);
  protected readonly lureLook = new Float32Array(SLOTS);
  protected readonly lureJoy = new Float32Array(SLOTS);
  /** How briskly each neck follows its lure, from 0 calm to 1 a throw. */
  readonly brisk = new Float32Array(SLOTS);

  /** Gives each new or respawned head a temperament; siblings glance at newborns. */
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
      this.rest[s] = angle[s];
      this.vrest[s] = 0;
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

  /** Records a felt event at a world point, or everywhere when x is NaN. */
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

  /** Draws a head toward a world point and turns its gaze; joy cheers or saddens. */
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

  /** Sets the screen position of a neighbor target that idle heads may glance toward. */
  setNeighbor(x: number, y: number, active: boolean): void {
    this.neighborX = x;
    this.neighborY = y;
    const was = this.neighborActive;
    this.neighborActive = active;
    if (was && !active) {
      for (let s = 0; s < SLOTS; s++) {
        if (this.glanceSlot[s] === NEIGHBOR) {
          this.glanceSlot[s] = -1;
          this.glanceT[s] = 0;
        }
      }
    }
  }

  /** Turns up to count live heads to glance curiously toward the active neighbor. */
  glanceNeighbor(slots: Slots, count = 2): void {
    if (!this.neighborActive || count <= 0) return;
    const { state, leaf, parent, x } = slots;
    for (let k = 0; k < count; k++) {
      let best = -1;
      let bestScore = -1;
      for (let n = 0; n < slots.orderCount; n++) {
        const s = slots.order[n];
        if (state[s] === FREE || state[s] === DYING || !leaf[s] || parent[s] < 0 || this.glanceSlot[s] === NEIGHBOR) continue;
        const score = this.nosy[s] + (x[s] < 0 ? 0.45 : 0) + Math.random() * 0.5;
        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
      }
      if (best < 0) break;
      this.glanceSlot[best] = NEIGHBOR;
      this.glanceT[best] = 1.4 + Math.random() * 1.1;
      this.glanceWait[best] = this.glanceT[best] + 2.5 + Math.random() * 3;
    }
  }

  /** Marks the opponent and the slot it cuts next; fades unless renewed each frame. */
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

  protected drowse(s: number): number {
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
