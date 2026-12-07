import { reducedMotion } from "../anim";
import { approach, clamp01, smooth } from "../num";
import { Spring } from "../spring";
import { type Act, Cue, FIX_W, MOOD, PRIORITY, PURSUE_W, look, perform, prepare } from "./acts";
import { type EyeInput, Pose, fit } from "./pose";

/** Machine events: a label write, a top dial step, a purchase, the camera's arrival. */
export type EyeEvent = "write" | "step" | "buy" | "arrive";

const GAZE = 0.34;
const MAX_DT = 0.1;
const DOZE = 0.5;
const PEEK_GAP = 4;
const WRITE_REST = 5;
const BUSY_REST = 16;
const BUSY = 4;
const BUSY_TAU = 8;
const BUY_REST = 2.5;
const BUY_BUSY_REST = 10;
const BORED = 14;
const BEAD_HOLD = 0.45;
const BEAD_SPAN = 1.2;
const BEAD_CYCLE = 4;
const VIEW = -1;
const EAST = -2;

/** Behaviour and motion of the Oracle lens eye. */
export class EyeBrain {
  readonly pose = new Pose();
  private readonly want = new Pose();
  private readonly cue = new Cue();
  private readonly springs = Array.from({ length: 11 }, () => new Spring());
  private t = 0;
  private seed = 0x9e3779b9;
  private act: Act | null = null;
  private actT = 0;
  private actLen = 0;
  private sleeping = false;
  private drowse = 0;
  private nextBlink = 1.6;
  private blinkAt = -9;
  private doubleBlink = false;
  private nextFix = 0;
  private fix = VIEW;
  private fixX = 0;
  private fixY = 0;
  private microX = 0;
  private microY = 0;
  private nextMicro = 0;
  private lastPx = -1;
  private lastPy = -1;
  private lastMove = -9;
  private near = false;
  private watching = false;
  private lastEvent = 0;
  private writeOk = 0;
  private buyOk = 0;
  private busy = 0;
  private buys = 0;
  private nextIdle = 7;
  private nextPeek = 5;
  private lastPeek = -9;
  private beadX = 0;
  private beadY = 0;
  private beadFrom = -9;
  private beadUntil = -9;
  private eager = 0;
  private quiver = 0;
  private shiver = 0;
  private reduced = reducedMotion();
  private recheck = 1;
  /** Name of the current behaviour, for previews. */
  mood = "";
  /** Film and preview hooks: 0..1 forced anticipation. */
  forceAnticipation = 0;

  constructor() {
    const init = [0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0];
    for (let i = 0; i < init.length; i++) this.springs[i].set(init[i]);
  }

  private rand(): number {
    let s = this.seed;
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s >>> 0;
    return this.seed / 4294967296;
  }

  /** Reacts to a machine event; writes and purchases rest between reactions. */
  event(e: EyeEvent): void {
    const t = this.t;
    this.lastEvent = t;
    if (e === "write" || e === "step") this.busy += 1;
    if (e === "buy") this.buys += 1;
    if (this.sleeping) {
      if (e !== "write" && e !== "step" && !this.act && t - this.lastPeek > PEEK_GAP) this.peek();
      return;
    }
    if (e === "buy") {
      if (t >= this.buyOk && this.start("buy")) this.buyOk = t + (this.buys > BUSY ? BUY_BUSY_REST : BUY_REST);
      return;
    }
    if (e === "arrive") {
      this.start("arrive");
      return;
    }
    const due = t >= this.writeOk || (e === "write" && this.eager > 0.3);
    if (due && this.start("write")) this.writeOk = t + (this.busy > BUSY ? BUSY_REST : WRITE_REST);
  }

  /** Blinks at once; preview hook. */
  blinkNow(): void {
    this.blinkAt = this.t;
    this.doubleBlink = false;
  }

  /** Starts a named act at once; film and preview hook. */
  play(a: Act): void {
    this.act = null;
    this.start(a);
  }

  private start(a: Act): boolean {
    if (this.act === a || (this.act && PRIORITY[this.act] > PRIORITY[a])) return false;
    this.act = a;
    this.actT = 0;
    this.actLen = 0;
    return true;
  }

  private peek(): void {
    this.start("peek");
    this.lastPeek = this.t;
    this.nextPeek = this.t + 7 + this.rand() * 5;
  }

  update(f: EyeInput, step: number): Pose {
    const dt = Math.min(MAX_DT, Math.max(0, step));
    this.t += dt;
    const t = this.t;
    this.sense(f, t, dt);
    this.schedule(f, t);
    const w = this.want;
    let gazeW = this.base(w, f, t);
    if (this.act) gazeW = this.perform(w, f, t, dt, gazeW);
    this.shiver = approach(this.shiver, this.reduced || this.act ? 0 : this.quiver, 10, dt);
    this.settle(w, gazeW, dt);
    this.overlay(t);
    return this.pose;
  }

  /** Reads the pointer, carries, anticipation, and halts. */
  private sense(f: EyeInput, t: number, dt: number): void {
    this.recheck -= dt;
    if (this.recheck <= 0) {
      this.recheck = 1;
      this.reduced = reducedMotion();
    }
    const fade = Math.exp(-dt / BUSY_TAU);
    this.busy *= fade;
    this.buys *= fade;
    if (Math.abs(f.pointerX - this.lastPx) + Math.abs(f.pointerY - this.lastPy) > 1.5) {
      this.lastPx = f.pointerX;
      this.lastPy = f.pointerY;
      this.lastMove = t;
    }
    this.near = Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) < f.reach;
    this.watching = this.near && t - this.lastMove < 2.6;
    if (f.bead) {
      if (t > this.beadFrom + BEAD_CYCLE) this.beadFrom = t;
      if (t - this.beadFrom < BEAD_SPAN) {
        this.beadX = f.beadX;
        this.beadY = f.beadY;
        this.beadUntil = t + BEAD_HOLD;
      }
    }
    const ant = f.asleep ? 0 : clamp01(Math.max(f.anticipation, this.forceAnticipation) || 0);
    this.eager = approach(this.eager, ant, ant > this.eager ? 3 : 5, dt);
    this.drowse = f.asleep ? this.drowse + dt : 0;
    if (this.drowse > DOZE && !this.sleeping) {
      this.sleeping = true;
      this.act = null;
      this.nextPeek = t + 4 + this.rand() * 4;
    } else if (!f.asleep && this.sleeping) {
      this.sleeping = false;
      this.act = null;
      this.start("wake");
    }
  }

  /** Starts peeks and idle acts; idle acts yield to the pointer and to eagerness. */
  private schedule(f: EyeInput, t: number): void {
    if (this.act && PRIORITY[this.act] <= 1 && (this.watching || this.eager > 0.3)) this.act = null;
    if (!this.act) {
      if (this.sleeping) {
        if (t > this.nextPeek || (this.near && t - this.lastMove < 0.1 && t - this.lastPeek > PEEK_GAP)) this.peek();
      } else if (t > this.nextIdle && !f.asleep && !this.watching && t > this.beadUntil && this.eager < 0.05) {
        const r = this.rand();
        const dizzy = f.spin > 0.5 && !this.reduced && r < 0.3;
        this.start(dizzy ? "dizzy" : t - this.lastEvent > BORED && r < 0.55 ? "yawn" : "survey");
        this.nextIdle = t + 9 + this.rand() * 9;
      }
    }
    if (this.act && this.actLen === 0) this.actLen = prepare(this.act, f, this.cue);
  }

  /** Writes the resting pose of the current state; returns the gaze stiffness. */
  private base(w: Pose, f: EyeInput, t: number): number {
    w.gx = 0;
    w.gy = 0;
    w.w = 1;
    w.h = 1;
    w.smile = 0;
    w.tilt = 0;
    w.sx = 1;
    w.sy = 1;
    w.hop = 0;
    w.glow = 1 + 0.07 * Math.sin(t * 1.9);
    w.ring = 0;
    this.quiver = 0;
    const e = this.eager;
    if (this.sleeping) {
      this.mood = "asleep";
      w.h = 0.55;
      w.w = 0.95;
      w.smile = -1;
      w.gy = 0.3;
      w.glow = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.25));
      return FIX_W;
    }
    if (this.watching) {
      this.mood = "watching the pointer";
      look(w, f, f.pointerX, f.pointerY);
      const still = t - this.lastMove;
      if (f.hoverRing) {
        this.mood = "inspecting a ring";
        w.h = 0.55;
        w.w = 1.12;
      } else if (still > 0.7) {
        const k = smooth((still - 0.7) / 0.4);
        this.mood = "curious";
        w.tilt = 0.3 * k * (f.pointerX < f.cx ? -1 : 1);
        w.w = 1 + 0.14 * k;
        w.h = 1 - 0.12 * k;
        w.hop = -0.05 * k;
      }
      return PURSUE_W;
    }
    if (t < this.beadUntil) {
      this.mood = "following a carry";
      look(w, f, this.beadX, this.beadY);
      w.tilt = 0.14;
      w.w = 1.1;
      w.h = 1.1;
      return PURSUE_W;
    }
    if (e > 0.02) {
      this.mood = "eager: the top dial is about to write";
      look(w, f, f.topX, f.topY);
      w.w = 1 + 0.28 * e;
      w.h = 1 + 0.28 * e;
      w.glow = 1 + 0.5 * e;
      w.ring = 0.7 * e;
      this.quiver = e;
      return PURSUE_W;
    }
    this.mood = "looking around";
    this.wander(w, f, t);
    return FIX_W;
  }

  private wander(w: Pose, f: EyeInput, t: number): void {
    if (t > this.nextFix) {
      const r = this.rand();
      this.fix = r < 0.35 || f.count === 0 ? VIEW : r > 0.85 ? EAST : Math.floor(this.rand() * f.count);
      this.fixX = this.fix === EAST ? f.eastX : this.fix >= 0 ? f.points[2 * this.fix] : f.cx;
      this.fixY = this.fix === EAST ? f.eastY : this.fix >= 0 ? f.points[2 * this.fix + 1] : f.cy;
      this.nextFix = t + 1 + this.rand() * 2.6;
    }
    if (this.fix !== VIEW) look(w, f, this.fixX, this.fixY);
    if (this.reduced) return;
    if (t > this.nextMicro) {
      this.microX = (this.rand() - 0.5) * 0.12;
      this.microY = (this.rand() - 0.5) * 0.1;
      this.nextMicro = t + 0.4 + this.rand() * 0.8;
    }
    w.gx += this.microX;
    w.gy += this.microY;
  }

  /** Advances the act clock and writes its keyframes; returns the gaze stiffness. */
  private perform(w: Pose, f: EyeInput, t: number, dt: number, gazeW: number): number {
    const a = this.act;
    if (!a) return gazeW;
    const c = this.cue;
    c.u0 = this.actT;
    this.actT += dt;
    c.u = this.actT;
    if (this.actT >= this.actLen) {
      this.act = null;
      this.nextFix = t;
      return gazeW;
    }
    this.mood = MOOD[a];
    c.gazeW = gazeW;
    c.blink = -1;
    c.reduced = this.reduced;
    c.watching = this.near && t - this.lastMove < 3;
    perform(w, f, a, c);
    if (c.blink >= 0) {
      this.blinkAt = t - c.blink;
      this.doubleBlink = c.double;
    }
    return c.gazeW;
  }

  /** Steps spring i toward goal without overshoot. */
  private go(i: number, goal: number, omega: number, dt: number): number {
    const s = this.springs[i];
    s.clamp(goal, omega);
    return s.step(goal, omega, dt);
  }

  private settle(w: Pose, gazeW: number, dt: number): void {
    const p = this.pose;
    const k = this.sleeping ? 0.5 : 1;
    p.w = this.go(2, w.w, 18 * k, dt);
    p.h = this.go(3, w.h, 22 * k, dt);
    p.smile = this.go(4, w.smile, 18 * k, dt);
    p.tilt = this.go(5, w.tilt, 10, dt);
    p.sx = this.go(6, w.sx, 18, dt);
    p.sy = this.go(7, w.sy, 18, dt);
    p.hop = this.go(8, w.hop, 14, dt);
    p.glow = this.go(9, w.glow, 8, dt);
    p.ring = this.go(10, w.ring, 10, dt);
    const len = Math.hypot(w.gx, w.gy);
    let gx = 0;
    let gy = 0;
    if (len > 1e-6) {
      const dx = w.gx / len;
      const dy = w.gy / len;
      const m = Math.min(Math.min(1, len) * GAZE, fit(w, dx, dy), fit(p, dx, dy));
      gx = dx * m;
      gy = dy * m;
    }
    p.gx = this.go(0, gx, gazeW, dt);
    p.gy = this.go(1, gy, gazeW, dt);
  }

  /** Adds blinks and the eager shiver over the settled pose. */
  private overlay(t: number): void {
    const p = this.pose;
    if (!this.sleeping && t > this.nextBlink) {
      if (Math.abs(p.smile) > 0.3 || p.h < 0.4 || this.act === "dizzy" || t - this.blinkAt < 1) this.nextBlink = t + 0.35;
      else {
        this.blinkAt = t;
        this.doubleBlink = this.rand() < 0.22;
        this.nextBlink = t + 1.8 + this.rand() * 3.8;
      }
    }
    if (this.shiver > 0.005) {
      p.gx += 0.03 * this.shiver * Math.sin(t * 47);
      p.gy += 0.024 * this.shiver * Math.sin(t * 39 + 1);
    }
    let u = t - this.blinkAt;
    if (this.doubleBlink && u > 0.24) u -= 0.24;
    if (u < 0 || u > 0.2) return;
    const b = u < 0.06 ? smooth(u / 0.06) : u < 0.08 ? 1 : 1 - smooth((u - 0.08) / 0.12);
    p.h += (0.08 - p.h) * b;
    p.w *= 1 + 0.15 * b;
    p.smile *= 1 - b;
  }
}
