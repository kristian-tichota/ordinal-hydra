import { reducedMotion } from "../anim";
import { approach, clamp01, smooth } from "../num";
import { Spring } from "../spring";
import { type Act, Cue, FIX_W, MOOD, PRIORITY, PURSUE_W, look, perform, prepare } from "./acts";
import { type EyeInput, Pose, fit } from "./pose";

/** Machine events: a label write, a top dial step, a purchase, the camera's arrival. */
export type EyeEvent = "write" | "step" | "buy" | "arrive";

const GAZE = 0.3;
const MAX_DT = 0.1;
const DOZE = 0.5;
const PEEK_GAP = 4.5;
const WRITE_REST = 5;
const BUY_REST = 2.5;
const BUSY = 4;
const BUSY_TAU = 8;
const BORED = 15;
const BEAD_HOLD = 0.45;
const BEAD_SPAN = 1.2;
const BEAD_CYCLE = 4.5;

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
  private nextBlink = 2.2;
  private blinkAt = -9;
  private doubleBlink = false;
  private nextFix = 0;
  private fixX = 0;
  private fixY = 0;
  private lastPx = Number.NaN;
  private lastPy = Number.NaN;
  private lastMove = -9;
  private near = false;
  private watching = false;
  private lastEvent = 0;
  private busy = 0;
  private writeOk = 0;
  private buyOk = 0;
  private nextIdle = 9;
  private nextPeek = 6;
  private lastPeek = -9;
  private beadX = 0;
  private beadY = 0;
  private beadFrom = -9;
  private beadUntil = -9;
  private eager = 0;
  private quiver = 0;
  private shiver = 0;
  private reduced = reducedMotion();
  private dialRate = this.reduced ? 0 : 0.38;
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

  /** Reacts to a machine event; reactions rest, three times longer while events stream in. */
  event(e: EyeEvent): void {
    const t = this.t;
    this.lastEvent = t;
    if (e !== "arrive") this.busy += 1;
    if (this.sleeping) {
      if ((e === "buy" || e === "arrive") && !this.act && t - this.lastPeek > PEEK_GAP) this.peek();
      return;
    }
    if (e === "arrive") {
      this.start("arrive");
      return;
    }
    const rest = this.busy > BUSY ? 3 : 1;
    if (e === "buy") {
      if (t >= this.buyOk && this.start("buy")) this.buyOk = t + rest * BUY_REST;
    } else if ((t >= this.writeOk || (e === "write" && this.eager > 0.3)) && this.start("write")) {
      this.writeOk = t + rest * WRITE_REST;
    }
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
    this.nextPeek = this.t + 11 + this.rand() * 7;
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
    if (this.reduced) {
      this.dialRate = 0;
    } else {
      const dialGoal = this.sleeping ? 0 : this.act === "dizzy" ? 2.4 : this.act === "survey" || (this.watching && f.hoverRing) ? 0.95 : 0.38 + 1.8 * this.eager + 0.5 * f.spin;
      this.dialRate = approach(this.dialRate, dialGoal, 5, dt);
      this.pose.clock += this.dialRate * dt;
    }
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
    if (this.reduced && this.act === "dizzy") this.act = null;
    this.busy *= Math.exp(-dt / BUSY_TAU);
    if (Number.isNaN(this.lastPx)) {
      this.lastPx = f.pointerX;
      this.lastPy = f.pointerY;
    } else if (Math.abs(f.pointerX - this.lastPx) + Math.abs(f.pointerY - this.lastPy) > 1.5) {
      this.lastPx = f.pointerX;
      this.lastPy = f.pointerY;
      this.lastMove = t;
    }
    this.near = Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) < f.reach;
    this.watching = this.near && t - this.lastMove < 2.6;
    if (f.bead) {
      if (t > this.beadFrom + BEAD_CYCLE) this.beadFrom = t;
      if (t - this.beadFrom < BEAD_SPAN) {
        this.beadX = f.beadX - f.cx;
        this.beadY = f.beadY - f.cy;
        this.beadUntil = t + BEAD_HOLD;
      }
    }
    const ant = f.asleep ? 0 : clamp01(Math.max(f.anticipation, this.forceAnticipation) || 0);
    this.eager = approach(this.eager, ant, ant > this.eager ? 3 : 5, dt);
    this.drowse = f.asleep ? this.drowse + dt : 0;
    if (this.drowse > DOZE && !this.sleeping) {
      this.sleeping = true;
      this.act = null;
      this.blinkAt = -9;
      this.doubleBlink = false;
      this.nextPeek = t + 6 + this.rand() * 4;
    } else if (!f.asleep && this.sleeping) {
      this.sleeping = false;
      this.nextIdle = t + 5 + this.rand() * 5;
      this.nextBlink = t + 2 + this.rand() * 2;
      this.play("wake");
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
        const dizzy = f.spin > 0.5 && !this.reduced && r < 0.25;
        this.start(dizzy ? "dizzy" : t - this.lastEvent > BORED && r < 0.55 ? "yawn" : "survey");
        this.nextIdle = t + 11 + this.rand() * 9;
      }
    }
    if (this.act && this.actLen === 0) this.actLen = prepare(this.act, f, this.cue);
  }

  /** Writes the resting pose of the current state; returns the gaze stiffness. */
  private base(w: Pose, f: EyeInput, t: number): number {
    const breath = this.reduced ? 0 : 0.018 * Math.sin(t * 1.5);
    w.gx = 0;
    w.gy = 0;
    w.w = 1 + breath;
    w.h = 1 - breath * 0.6;
    w.smile = 0;
    w.tilt = 0;
    w.sx = 1;
    w.sy = 1;
    w.hop = 0;
    w.glow = this.reduced ? 1 : 1 + 0.055 * Math.sin(t * 1.5);
    w.ring = 0;
    this.quiver = 0;
    const e = this.eager;
    if (this.sleeping) {
      this.mood = "asleep";
      w.h = 0.56;
      w.w = 0.98;
      w.smile = -1;
      w.gy = 0.14;
      w.glow = this.reduced ? 0.45 : 0.36 + 0.18 * (0.5 + 0.5 * Math.sin(t * 1.1));
      return FIX_W;
    }
    if (this.watching) {
      this.mood = "watching the pointer";
      look(w, f, f.pointerX, f.pointerY);
      const still = t - this.lastMove;
      if (f.hoverRing) {
        this.mood = "inspecting a ring";
        w.h = 0.64;
        w.w = 1.08;
      } else if (still > 0.75) {
        const k = smooth((still - 0.75) / 0.45);
        this.mood = "curious";
        w.tilt = 0.24 * k * (f.pointerX < f.cx ? -1 : 1);
        w.w = 1 + 0.08 * k;
        w.h = 1 - 0.06 * k;
        w.hop = -0.025 * k;
      }
      return PURSUE_W;
    }
    if (t < this.beadUntil) {
      this.mood = "following a carry";
      look(w, f, f.cx + this.beadX, f.cy + this.beadY);
      w.tilt = 0.12;
      w.w = 1.06;
      w.h = 1.06;
      return PURSUE_W;
    }
    if (e > 0.02) {
      this.mood = "eager: the top dial is about to write";
      look(w, f, f.topX, f.topY);
      const pull = 1 - 0.45 * e;
      w.gx *= pull;
      w.gy *= pull;
      w.w = 1 + 0.08 * e;
      w.h = 1 + 0.08 * e;
      w.glow = 1 + 0.36 * e;
      w.ring = 0.65 * e;
      this.quiver = e * e;
      return PURSUE_W;
    }
    this.mood = "looking around";
    this.wander(w, f, t);
    return FIX_W;
  }

  /** Holds calm fixations on the view, a ring reader, or the cable with soft living drift. */
  private wander(w: Pose, f: EyeInput, t: number): void {
    if (t > this.nextFix) {
      const r = this.rand();
      const i = Math.floor(this.rand() * f.count);
      const view = r < 0.45 || f.count === 0;
      this.fixX = view ? 0 : (r > 0.87 ? f.eastX : f.points[2 * i]) - f.cx;
      this.fixY = view ? 0 : (r > 0.87 ? f.eastY : f.points[2 * i + 1]) - f.cy;
      this.nextFix = t + 2.2 + this.rand() * 3.0;
    }
    look(w, f, f.cx + this.fixX, f.cy + this.fixY);
    if (this.reduced) return;
    w.gx += 0.022 * Math.sin(t * 0.73) + 0.012 * Math.sin(t * 1.37);
    w.gy += 0.018 * Math.cos(t * 0.61);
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
      this.nextFix = t + 1.2;
      return gazeW;
    }
    this.mood = MOOD[a];
    c.gazeW = gazeW;
    c.blink = -1;
    c.watching = this.watching;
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

  /** Springs the pose toward w; reduced motion keeps the screen still and round. */
  private settle(w: Pose, gazeW: number, dt: number): void {
    const p = this.pose;
    const k = this.sleeping ? 0.5 : 1;
    const still = this.reduced;
    p.w = this.go(2, w.w, 15 * k, dt);
    p.h = this.go(3, w.h, 18 * k, dt);
    p.smile = this.go(4, w.smile, 14 * k, dt);
    p.tilt = this.go(5, w.tilt, 9, dt);
    p.sx = this.go(6, still ? 1 : w.sx, 15, dt);
    p.sy = this.go(7, still ? 1 : w.sy, 15, dt);
    p.hop = this.go(8, still ? 0 : w.hop, 13, dt);
    p.glow = this.go(9, w.glow, 7, dt);
    p.ring = this.go(10, w.ring, 9, dt);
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

  /** Adds blinks and the eager quiver over the settled pose. */
  private overlay(t: number): void {
    const p = this.pose;
    const expressive = this.act !== null && this.act !== "survey";
    if (!this.sleeping && t > this.nextBlink) {
      if (Math.abs(p.smile) > 0.3 || p.h < 0.45 || expressive || t - this.blinkAt < 1.2) this.nextBlink = t + 0.4;
      else {
        this.blinkAt = t;
        this.doubleBlink = this.rand() < 0.18;
        this.nextBlink = t + 2.6 + this.rand() * 3.6;
      }
    }
    if (this.shiver > 0.005) {
      p.gx += 0.012 * this.shiver * Math.sin(t * 19);
      p.gy += 0.009 * this.shiver * Math.sin(t * 15 + 1);
    }
    if (this.sleeping) return;
    let u = t - this.blinkAt;
    if (this.doubleBlink && u > 0.26) u -= 0.26;
    if (u < 0 || u > 0.22) return;
    const raw = u < 0.065 ? smooth(u / 0.065) : u < 0.09 ? 1 : 1 - smooth((u - 0.09) / 0.13);
    const b = raw * smooth((0.55 - Math.abs(p.smile)) / 0.25);
    if (b <= 0) return;
    p.h += (0.075 - p.h) * b;
    p.w *= 1 + 0.1 * b;
    p.smile *= 1 - b;
  }
}
