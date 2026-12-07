import { reducedMotion } from "../anim";
import { approach, clamp, clamp01, smooth } from "../num";
import { Spring } from "../spring";
import { type Act, Cue, FIX_W, MOOD, PRIORITY, PURSUE_W, look, perform, prepare } from "./acts";
import { beadPose, eagerPose, failedPose, petPose, watchPose } from "./emote";
import { type EyeInput, Pose, fit } from "./pose";

/** Machine events the lens eye reacts to. */
export type EyeEvent = "write" | "step" | "buy" | "arrive" | "fail" | "celebrate" | "hydra";

const GAZE = 0.3;
const MAX_DT = 0.1;
const DOZE = 0.5;
const PEEK_GAP = 4.5;
const WRITE_REST = 5;
const BUY_REST = 2.5;
const HYDRA_REST = 14;
const BUSY = 4;
const BUSY_TAU = 8;
const BEAD_HOLD = 0.45;
const BEAD_SPAN = 1.2;
const BEAD_CYCLE = 4.5;
const POKE_TAU = 4;
const POKE_ANNOY = 2.2;
const PET_UP = 0.6;
const PET_DOWN = 0.85;
const PET_MIN = 12;
const PET_MAX = 260;
const WHIP_SPEED = 1250;
const WHIP_HOLD = 0.45;
const SPRING_INIT = [0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0] as const;

/** Behaviour and motion of the Oracle lens eye. */
export class EyeBrain {
  readonly pose = new Pose();
  private readonly want = new Pose();
  private readonly cue = new Cue();
  private readonly springs = Array.from({ length: 17 }, () => new Spring());
  private t = 0;
  private seed = 0x9e3779b9;
  private act: Act | null = null;
  private actT = 0;
  private actLen = 0;
  private sleeping = false;
  private failed = false;
  private drowse = 0;
  private nextBlink = 2.2;
  private blinkAt = -9;
  private doubleBlink = false;
  private nextFix = 0;
  private fixX = 0;
  private fixY = 0;
  private lastPx = Number.NaN;
  private lastPy = Number.NaN;
  private speedPx = Number.NaN;
  private speedPy = Number.NaN;
  private ptrSpeed = 0;
  private lastMove = -9;
  private noticeAt = -9;
  private near = false;
  private prox = 0;
  private watching = false;
  private pokeHeat = 0;
  private pet = 0;
  private pester = 0;
  private busy = 0;
  private writeOk = 0;
  private buyOk = 0;
  private hydraOk = 0;
  private nextIdle = 8;
  private nextPeek = 6;
  private lastPeek = -9;
  private sadGlanceAt = 5;
  private sadGlanceEnd = 0;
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
    for (let i = 0; i < SPRING_INIT.length; i++) this.springs[i].set(SPRING_INIT[i]);
  }

  /** Resets eye behaviour, timers, gestures, and springs to neutral. */
  reset(): void {
    for (let i = 0; i < SPRING_INIT.length; i++) this.springs[i].set(SPRING_INIT[i]);
    this.pose.gx = this.pose.gy = this.pose.smile = this.pose.tilt = this.pose.hop = this.pose.ring = this.pose.clock = 0;
    this.pose.w = this.pose.h = this.pose.sx = this.pose.sy = this.pose.glow = 1;
    this.pose.lidTop = this.pose.lidBot = this.pose.lidTilt = this.pose.finL = this.pose.finR = this.pose.finSplay = 0;
    this.t = this.actT = this.actLen = this.drowse = this.nextFix = this.fixX = this.fixY = 0;
    this.act = null;
    this.sleeping = this.failed = this.doubleBlink = this.near = this.watching = false;
    this.nextBlink = 2.2;
    this.blinkAt = this.lastMove = this.noticeAt = this.lastPeek = this.beadFrom = this.beadUntil = -9;
    this.lastPx = this.lastPy = this.speedPx = this.speedPy = Number.NaN;
    this.ptrSpeed = this.prox = this.pokeHeat = this.pet = this.pester = this.busy = 0;
    this.writeOk = this.buyOk = this.hydraOk = this.sadGlanceEnd = this.beadX = this.beadY = 0;
    this.eager = this.quiver = this.shiver = 0;
    this.nextIdle = 8;
    this.nextPeek = 6;
    this.sadGlanceAt = 5;
    this.dialRate = this.reduced ? 0 : 0.38;
    this.mood = "";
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

  /** Reacts to a direct poke on the lens core. */
  poke(): void {
    this.pokeHeat += 1;
    this.pet = Math.max(0, this.pet - 0.35);
    if (this.pokeHeat >= POKE_ANNOY) {
      if (this.act && PRIORITY[this.act] <= PRIORITY.annoyed) this.act = null;
      this.start("annoyed");
      return;
    }
    if (this.sleeping) {
      if (this.act === "peek") this.act = null;
      this.peek();
      return;
    }
    if (this.act === "poke") this.act = null;
    this.start("poke");
  }

  /** Reacts to a machine event; reactions rest, three times longer while events stream in. */
  event(e: EyeEvent): void {
    const t = this.t;
    if (e === "write" || e === "step" || e === "buy") this.busy += 1;
    if (e === "celebrate" || e === "fail") return void this.start(e);
    if (this.sleeping) {
      if ((e === "buy" || e === "arrive") && !this.act && t - this.lastPeek > PEEK_GAP) this.peek();
      return;
    }
    if (e === "arrive") return void this.start("arrive");
    if (e === "hydra") {
      if (!this.failed && !this.watching && this.eager < 0.2 && t >= this.hydraOk && this.start("hydra")) this.hydraOk = t + HYDRA_REST;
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
    const dt = Number.isFinite(step) ? Math.min(MAX_DT, Math.max(0, step)) : 0;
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
      const a = this.act;
      const petting = this.pet > 0.25 && this.near && !f.hoverRing;
      const goal = this.sleeping ? 0
        : a === "celebrate" ? 2.4
        : a === "track" || a === "write" ? 2.1
        : a === "buy" ? 1.7
        : a === "annoyed" ? 1.5
        : a === "poke" ? 1.35
        : a === "fail" || (this.failed && !a && !this.watching && !petting) ? 0.14
        : a === "hydra" || a === "survey" || a === "ponder" || (this.watching && f.hoverRing) ? 1.05
        : petting ? 0.52
        : this.watching ? 0.65 + 0.35 * this.prox
        : 0.38 + 1.8 * this.eager + 0.5 * f.spin;
      this.dialRate = approach(this.dialRate, goal, 5, dt);
      this.pose.clock += this.dialRate * dt;
    }
    this.settle(w, gazeW, dt);
    this.overlay(t);
    return this.pose;
  }

  /** Reads the pointer, gestures, carries, anticipation, and halts. */
  private sense(f: EyeInput, t: number, dt: number): void {
    this.recheck -= dt;
    if (this.recheck <= 0) {
      this.recheck = 1;
      this.reduced = reducedMotion();
    }
    if (this.reduced && this.act === "track") this.act = null;
    this.busy *= Math.exp(-dt / BUSY_TAU);
    this.pokeHeat *= Math.exp(-dt / POKE_TAU);
    this.failed = Boolean(f.failed);
    const ptrOk = Number.isFinite(f.pointerX) && Number.isFinite(f.pointerY);
    if (!ptrOk) {
      this.ptrSpeed = approach(this.ptrSpeed, 0, 10, dt);
    } else if (Number.isNaN(this.lastPx)) {
      this.lastPx = this.speedPx = f.pointerX;
      this.lastPy = this.speedPy = f.pointerY;
    } else {
      if (Math.abs(f.pointerX - this.lastPx) + Math.abs(f.pointerY - this.lastPy) > 1.5) {
        this.lastPx = f.pointerX;
        this.lastPy = f.pointerY;
        this.lastMove = t;
      }
      if (dt > 0) {
        const v = Math.hypot(f.pointerX - this.speedPx, f.pointerY - this.speedPy) / dt;
        this.ptrSpeed = approach(this.ptrSpeed, Math.min(v, 5000), 12, dt);
      }
      this.speedPx = f.pointerX;
      this.speedPy = f.pointerY;
    }
    const dist = ptrOk ? Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) : Infinity;
    const wasNear = this.near;
    this.near = dist < f.reach;
    this.prox = this.near && f.reach > 0 ? smooth(1 - dist / f.reach) : 0;
    this.watching = this.near && t - this.lastMove < 3.6;
    if (this.watching && !wasNear) this.noticeAt = t;
    const petZone = !this.sleeping && !f.hoverRing && dist < f.L * 3;
    if (petZone && this.ptrSpeed >= PET_MIN && this.ptrSpeed <= PET_MAX) this.pet = clamp01(this.pet + dt / PET_UP);
    else this.pet = clamp01(this.pet - dt * (!this.near || f.hoverRing ? 5 : 1 / PET_DOWN));
    if (!this.sleeping && dist < f.L * 2.4 && this.ptrSpeed > WHIP_SPEED) {
      this.pester += dt;
      if (this.pester >= WHIP_HOLD) {
        this.pester = 0;
        this.pet = 0;
        if (this.act && PRIORITY[this.act] <= PRIORITY.annoyed) this.act = null;
        this.start("annoyed");
      }
    } else {
      this.pester = Math.max(0, this.pester - dt * 1.4);
    }
    if (f.bead) {
      if (t > this.beadFrom + BEAD_CYCLE) this.beadFrom = t;
      if (t - this.beadFrom < BEAD_SPAN) {
        this.beadX = f.beadX - f.cx;
        this.beadY = f.beadY - f.cy;
        this.beadUntil = t + BEAD_HOLD;
      }
    }
    const ant = f.asleep || this.failed ? 0 : clamp01(Math.max(f.anticipation, this.forceAnticipation) || 0);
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

  /** Starts peeks and idle acts; idle acts yield to the pointer, petting, and eagerness. */
  private schedule(f: EyeInput, t: number): void {
    const petting = this.pet > 0.25 && this.near && !f.hoverRing;
    if (this.act && PRIORITY[this.act] <= 1 && (this.watching || petting || this.failed || this.eager > 0.3)) this.act = null;
    if (!this.act) {
      if (this.sleeping) {
        if (t > this.nextPeek || (this.near && t - this.lastMove < 0.1 && t - this.lastPeek > PEEK_GAP)) this.peek();
      } else if (t > this.nextIdle && !f.asleep && !this.failed && !this.watching && !petting && t > this.beadUntil && this.eager < 0.05) {
        const r = this.rand();
        const next: Act = f.spin > 0.5 && !this.reduced && r < 0.22 ? "track" : r < 0.46 ? "ponder" : r < 0.72 ? "hydra" : "survey";
        this.start(next);
        this.nextIdle = t + 9 + this.rand() * 8;
      }
    }
    if (this.act && this.actLen === 0) this.actLen = prepare(this.act, f, this.cue, this.rand());
  }

  /** Writes the resting pose of the current state; returns the gaze stiffness. */
  private base(w: Pose, f: EyeInput, t: number): number {
    const breath = this.reduced ? 0 : 0.018 * Math.sin(t * 1.5);
    const finBreath = this.reduced ? 0 : 0.045 * Math.sin(t * 1.5);
    w.gx = w.gy = w.smile = w.tilt = w.hop = w.ring = w.lidTop = w.lidBot = w.lidTilt = w.finSplay = 0;
    w.w = 1 + breath;
    w.h = 1 - breath * 0.6;
    w.sx = w.sy = 1;
    w.glow = this.reduced ? 1 : 1 + 0.055 * Math.sin(t * 1.5);
    w.finL = w.finR = finBreath;
    this.quiver = 0;
    if (this.sleeping) {
      this.mood = "asleep";
      w.h = w.w = 1;
      w.gy = 0.04;
      w.lidTop = 0.56;
      w.lidBot = 0.46;
      w.finL = w.finR = -1;
      w.finSplay = -0.3;
      w.glow = this.reduced ? 0.48 : 0.4 + 0.18 * (0.5 + 0.5 * Math.sin(t * 1.1));
      return FIX_W;
    }
    const activePet = this.near && !f.hoverRing ? this.pet : 0;
    if (this.failed) {
      if (t > this.sadGlanceAt) {
        this.sadGlanceEnd = t + 1.4;
        this.sadGlanceAt = t + 6 + this.rand() * 4;
      }
      const wist = t < this.sadGlanceEnd ? smooth((t - (this.sadGlanceEnd - 1.4)) / 0.3) * (1 - smooth((t - (this.sadGlanceEnd - 0.35)) / 0.35)) : 0;
      this.mood = failedPose(w, f, t, breath, finBreath, wist, this.watching, activePet, this.prox, this.reduced);
      return this.watching || activePet > 0.25 ? PURSUE_W : 12;
    }
    if (activePet > 0.25) {
      this.mood = "enjoying being petted";
      petPose(w, f, t, activePet, this.reduced);
      return PURSUE_W;
    }
    if (this.watching) {
      const perk = t - this.noticeAt < 0.42 ? Math.sin(Math.PI * clamp01((t - this.noticeAt) / 0.42)) : 0;
      this.mood = watchPose(w, f, t - this.lastMove, perk, this.prox, this.reduced);
      return PURSUE_W;
    }
    if (t < this.beadUntil) {
      this.mood = "following a carry";
      beadPose(w, f, this.beadX, this.beadY);
      return PURSUE_W;
    }
    const e = this.eager;
    if (e > 0.02) {
      this.mood = "eager: the top dial is about to write";
      eagerPose(w, f, e);
      this.quiver = e * e;
      return PURSUE_W;
    }
    this.mood = "looking around";
    this.wander(w, f, t);
    return FIX_W;
  }

  /** Holds curious fixations on the view, a ring reader, or the cable with soft living drift. */
  private wander(w: Pose, f: EyeInput, t: number): void {
    if (t > this.nextFix) {
      const r = this.rand();
      const i = Math.floor(this.rand() * f.count);
      const view = r < 0.26 || f.count === 0;
      this.fixX = view ? 0 : (r > 0.84 ? f.eastX : f.points[2 * i]) - f.cx;
      this.fixY = view ? 0 : (r > 0.84 ? f.eastY : f.points[2 * i + 1]) - f.cy;
      this.nextFix = t + 2 + this.rand() * 2.6;
    }
    look(w, f, f.cx + this.fixX, f.cy + this.fixY);
    if (this.fixX !== 0 || this.fixY !== 0) {
      const dx = clamp(this.fixX / Math.max(1, f.L * 3.2), -1, 1);
      w.tilt = 0.16 * dx;
      w.w += 0.02;
      w.h -= 0.01;
      w.glow += 0.05;
      w.lidTop = 0.05 * (1 - 0.45 * clamp01(-w.gy));
      w.lidTilt = -0.14 * dx;
      w.finL = clamp(w.finL - 0.18 * dx + 0.12, -1, 1);
      w.finR = clamp(w.finR + 0.18 * dx + 0.12, -1, 1);
    }
    if (this.reduced) return;
    w.gx += 0.022 * Math.sin(t * 0.73) + 0.012 * Math.sin(t * 1.37);
    w.gy += 0.018 * Math.cos(t * 0.61);
  }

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
    c.asleep = this.sleeping;
    c.reduced = this.reduced;
    perform(w, f, a, c);
    if (c.blink >= 0) {
      this.blinkAt = t - c.blink;
      this.doubleBlink = c.double;
    }
    return c.gazeW;
  }

  private go(i: number, goal: number, omega: number, dt: number): number {
    const s = this.springs[i];
    s.clamp(goal, omega);
    return s.step(goal, omega, dt);
  }

  private settle(w: Pose, gazeW: number, dt: number): void {
    const p = this.pose;
    const k = this.sleeping ? 0.5 : 1;
    const still = this.reduced;
    p.w = this.go(2, w.w, 15 * k, dt);
    p.h = this.go(3, w.h, 18 * k, dt);
    p.smile = this.go(4, w.smile, 14 * k, dt);
    p.tilt = this.go(5, w.tilt, 12, dt);
    p.sx = this.go(6, still ? 1 : w.sx, 15, dt);
    p.sy = this.go(7, still ? 1 : w.sy, 15, dt);
    p.hop = this.go(8, still ? 0 : w.hop, 13, dt);
    p.glow = this.go(9, w.glow, 7, dt);
    p.ring = this.go(10, w.ring, 9, dt);
    p.lidTop = clamp01(this.go(11, clamp01(w.lidTop), 16 * k, dt));
    p.lidBot = clamp01(this.go(12, clamp01(w.lidBot), 15 * k, dt));
    p.lidTilt = clamp(this.go(13, clamp(w.lidTilt, -0.45, 0.45), 13, dt), -0.45, 0.45);
    p.finL = clamp(this.go(14, clamp(w.finL, -1, 1), 14 * k, dt), -1, 1);
    p.finR = clamp(this.go(15, clamp(w.finR, -1, 1), 13.4 * k, dt), -1, 1);
    p.finSplay = clamp(this.go(16, clamp(w.finSplay, -1, 1), 12 * k, dt), -1, 1);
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

  private overlay(t: number): void {
    const p = this.pose;
    const expressive = this.act !== null && this.act !== "survey";
    if (!this.sleeping && t > this.nextBlink) {
      if (p.lidTop > 0.35 || Math.abs(p.smile) > 0.3 || p.h < 0.45 || expressive || t - this.blinkAt < 1.2) this.nextBlink = t + 0.4;
      else {
        this.blinkAt = t;
        this.doubleBlink = this.rand() < 0.18;
        this.nextBlink = t + 2.6 + this.rand() * 3.6;
      }
    }
    if (this.shiver > 0.005) {
      p.gx += 0.012 * this.shiver * Math.sin(t * 19);
      p.gy += 0.009 * this.shiver * Math.sin(t * 15 + 1);
      p.finL = clamp(p.finL + 0.09 * this.shiver * Math.sin(t * 27), -1, 1);
      p.finR = clamp(p.finR + 0.09 * this.shiver * Math.sin(t * 27 + 0.9), -1, 1);
      p.finSplay = clamp(p.finSplay + 0.06 * this.shiver * Math.sin(t * 23 + 0.4), -1, 1);
    }
    if (this.sleeping) return;
    let u = t - this.blinkAt;
    if (this.doubleBlink && u > 0.31) u -= 0.31;
    if (u < 0 || u > 0.22) return;
    const raw = u < 0.065 ? smooth(u / 0.065) : u < 0.095 ? 1 : 1 - smooth((u - 0.095) / 0.125);
    const b = raw * smooth((0.55 - Math.abs(p.smile)) / 0.25);
    if (b <= 0) return;
    p.lidTop = Math.max(p.lidTop, clamp01(p.lidTop + (0.56 - p.lidTop) * b));
    p.lidBot = Math.max(p.lidBot, clamp01(p.lidBot + (0.48 - p.lidBot) * b));
  }
}
