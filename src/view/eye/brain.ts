import { clamp, smooth } from "../num";
import { Spring } from "../spring";

export interface EyeInput {
  cx: number;
  cy: number;
  /** Screen radius in pixels. */
  L: number;
  asleep: boolean;
  /** 0..1 as the top dial nears its write. */
  anticipation: number;
  /** 0..1 inner ring flow. */
  spin: number;
  pointerX: number;
  pointerY: number;
  /** Radius around the eye in which the pointer draws its attention. */
  reach: number;
  hoverRing: boolean;
  bead: boolean;
  beadX: number;
  beadY: number;
  topX: number;
  topY: number;
  eastX: number;
  eastY: number;
  /** Interest points as x, y pairs: ring readers from inner to outer, then the label tape. */
  points: Float64Array;
  count: number;
}

export type EyeEvent = "write" | "buy" | "arrive";
type Act = "write" | "buy" | "arrive" | "wake" | "peek" | "dizzy" | "yawn" | "survey";

const PRIORITY: Record<Act, number> = { wake: 5, write: 4, buy: 3, arrive: 3, peek: 2, dizzy: 1, yawn: 1, survey: 1 };
const LENGTH: Record<Act, number> = { write: 1.8, buy: 1.15, arrive: 1.5, wake: 1.4, peek: 2.6, dizzy: 2.2, yawn: 2.1, survey: 3.2 };
const MOOD: Record<Act, string> = {
  write: "delighted: it wrote",
  buy: "startled by a purchase",
  arrive: "greeting",
  wake: "waking up",
  peek: "peeking",
  dizzy: "dizzy from the spinning ring",
  yawn: "yawning",
  survey: "checking the dials",
};
const GAZE = 0.34;
const FIX_W = 30;
const PURSUE_W = 15;

/** Pose of the eye in screen-radius units. */
export class Pose {
  gx = 0;
  gy = 0;
  w = 1;
  h = 1;
  smile = 0;
  tilt = 0;
  sx = 1;
  sy = 1;
  hop = 0;
  glow = 1;
  ring = 0;
}

/** Behaviour and motion of the Oracle lens eye. */
export class EyeBrain {
  readonly pose = new Pose();
  private readonly want = new Pose();
  private readonly springs = Array.from({ length: 11 }, () => new Spring());
  private t = 0;
  private seed = 0x9e3779b9;
  private act: Act | null = null;
  private actT = 0;
  private sleeping = false;
  private nextBlink = 1.6;
  private blinkAt = -9;
  private doubleBlink = false;
  private nextFix = 0;
  private fixX = 0;
  private fixY = 0;
  private fixView = true;
  private microX = 0;
  private microY = 0;
  private nextMicro = 0;
  private lastPx = -1;
  private lastPy = -1;
  private lastMove = -9;
  private lastEvent = 0;
  private nextIdle = 7;
  private nextPeek = 5;
  private lastPeek = -9;
  private pursuing = false;
  /** Name of the current behaviour, for previews. */
  mood = "";
  /** Film and preview hooks: 0..1 forced anticipation. */
  forceAnticipation = 0;

  constructor() {
    const p = this.pose;
    const init = [p.gx, p.gy, p.w, p.h, p.smile, p.tilt, p.sx, p.sy, p.hop, p.glow, p.ring];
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

  event(e: EyeEvent): void {
    this.lastEvent = this.t;
    if (this.sleeping) return;
    this.start(e);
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

  private start(a: Act): void {
    if (this.act && PRIORITY[this.act] > PRIORITY[a]) return;
    this.act = a;
    this.actT = 0;
  }

  update(f: EyeInput, dt: number): Pose {
    this.t += dt;
    const t = this.t;
    if (Math.abs(f.pointerX - this.lastPx) + Math.abs(f.pointerY - this.lastPy) > 1.5) {
      this.lastPx = f.pointerX;
      this.lastPy = f.pointerY;
      this.lastMove = t;
    }
    const pointerNear = Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) < f.reach;
    const pointerOn = pointerNear && t - this.lastMove < 2.6;

    if (f.asleep && !this.sleeping) {
      this.sleeping = true;
      this.act = null;
      this.nextPeek = t + 4 + this.rand() * 4;
    } else if (!f.asleep && this.sleeping) {
      this.sleeping = false;
      this.act = null;
      this.start("wake");
    }
    if (this.act) {
      this.actT += dt;
      if (this.actT >= LENGTH[this.act]) {
        this.act = null;
        this.nextFix = t;
      }
    }
    if (!this.act) {
      if (this.sleeping) {
        if (t > this.nextPeek || (pointerOn && t - this.lastMove < 0.1 && t - this.lastPeek > 4)) {
          this.start("peek");
          this.lastPeek = t;
          this.nextPeek = t + 7 + this.rand() * 5;
        }
      } else if (t > this.nextIdle && !pointerOn && f.anticipation < 0.05) {
        const r = this.rand();
        const bored = t - this.lastEvent > 14;
        this.start(f.spin > 0.5 && r < 0.3 ? "dizzy" : bored && r < 0.55 ? "yawn" : "survey");
        this.nextIdle = t + 9 + this.rand() * 9;
      }
    }

    const w = this.want;
    this.neutral(w, t);
    let gazeW = FIX_W;
    const ant = Math.max(f.anticipation, this.forceAnticipation);
    this.mood = "looking around";
    if (this.sleeping) {
      this.mood = "asleep";
      this.asleep(w, t);
    } else if (pointerOn) {
      this.mood = "watching the pointer";
      this.lookAt(w, f, f.pointerX, f.pointerY);
      gazeW = PURSUE_W;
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
    } else if (f.bead) {
      this.mood = "following a carry";
      this.lookAt(w, f, f.beadX, f.beadY);
      gazeW = PURSUE_W;
      w.tilt = 0.14;
      w.w = 1.1;
      w.h = 1.1;
    } else if (ant > 0.02) {
      this.mood = "eager: the top dial is about to write";
      this.lookAt(w, f, f.topX, f.topY);
      gazeW = PURSUE_W;
      w.w = 1 + 0.28 * ant;
      w.h = 1 + 0.28 * ant;
      w.glow = 1 + 0.5 * ant;
      w.ring = 0.7 * ant;
      w.gx += 0.06 * ant * Math.sin(t * 71);
      w.gy += 0.05 * ant * Math.cos(t * 63);
    } else {
      this.wander(w, f, t);
    }
    if (this.act) {
      this.mood = MOOD[this.act];
      gazeW = this.perform(w, f, this.act, this.actT, gazeW);
    }
    this.pursuing = gazeW !== FIX_W;
    this.settle(w, gazeW, dt);
    this.blink(t);
    return this.pose;
  }

  private neutral(w: Pose, t: number): void {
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
  }

  private asleep(w: Pose, t: number): void {
    w.h = 0.55;
    w.w = 0.95;
    w.smile = -1;
    w.gy = 0.3;
    w.glow = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.25));
  }

  private happy(w: Pose, k: number): void {
    w.smile = k;
    w.h = 1 + 0.3 * k;
    w.w = 1 - 0.02 * k;
  }

  private lookAt(w: Pose, f: EyeInput, x: number, y: number): void {
    const dx = x - f.cx;
    const dy = y - f.cy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const m = clamp(d / (f.L * 3), 0, 1);
    w.gx = (dx / d) * m;
    w.gy = (dy / d) * m;
  }

  private wander(w: Pose, f: EyeInput, t: number): void {
    if (t > this.nextFix) {
      const r = this.rand();
      this.fixView = r < 0.35 || f.count === 0;
      if (!this.fixView) {
        const east = r > 0.85;
        const i = Math.floor(this.rand() * f.count);
        this.fixX = east ? f.eastX : f.points[2 * i];
        this.fixY = east ? f.eastY : f.points[2 * i + 1];
      }
      this.nextFix = t + 0.8 + this.rand() * 2.2;
    }
    if (t > this.nextMicro) {
      this.microX = (this.rand() - 0.5) * 0.12;
      this.microY = (this.rand() - 0.5) * 0.1;
      this.nextMicro = t + 0.4 + this.rand() * 0.8;
    }
    if (!this.fixView) this.lookAt(w, f, this.fixX, this.fixY);
    w.gx += this.microX;
    w.gy += this.microY;
  }

  /** Writes the act's keyframes over the base pose; returns the gaze stiffness. */
  private perform(w: Pose, f: EyeInput, a: Act, u: number, gazeW: number): number {
    switch (a) {
      case "write": {
        if (u < 0.16) {
          const k = smooth(u / 0.16);
          w.sy = 1 - 0.16 * k;
          w.sx = 1 + 0.08 * k;
          w.h = 1 - 0.45 * k;
          w.w = 1 + 0.1 * k;
          w.gx = 0;
          w.gy = 0.3;
          return FIX_W;
        }
        if (u < 1.45) {
          const k = smooth((u - 0.16) / 0.1);
          this.happy(w, k);
          const v = u - 0.16;
          const bounce = Math.exp(-v * 3) * Math.sin(v * 15);
          w.sy = 1 + 0.12 * bounce;
          w.sx = 1 - 0.06 * bounce;
          w.hop = -0.16 * k + 0.07 * bounce;
          w.glow = 1.7;
          w.gx = 0.5;
          w.gy = 0;
          w.tilt = 0.16 * k;
          return 20;
        }
        return gazeW;
      }
      case "buy": {
        if (u < 0.6) {
          const fade = 1 - u / 0.6;
          w.w = 0.62;
          w.h = 0.62;
          w.sy = 1.14;
          w.sx = 0.94;
          w.glow = 1.5;
          w.ring = 1;
          w.hop = -0.08;
          w.gx = 0.07 * fade * Math.sin(u * 60);
          w.gy = -0.05;
          return 40;
        }
        if ((u > 0.66 && u < 0.7) || (u > 0.86 && u < 0.9)) this.blinkAt = this.t - 0.03;
        return gazeW;
      }
      case "arrive": {
        w.gx = 0;
        w.gy = 0.05;
        if ((u > 0.15 && u < 0.19) || (u > 0.4 && u < 0.44)) this.blinkAt = this.t - 0.03;
        const k = smooth((u - 0.62) / 0.15) * (1 - smooth((u - 1.15) / 0.2));
        this.happy(w, 0.85 * k);
        w.hop = -0.06 * k;
        w.tilt = -0.12 * k;
        return FIX_W;
      }
      case "wake": {
        if (u < 0.5) {
          const k = smooth(u / 0.5);
          w.h = 0.55 + 0.45 * k;
          w.smile = -1 + k;
          w.w = 0.95 - 0.25 * Math.sin(Math.PI * k);
          w.sy = 1 + 0.14 * Math.sin(Math.PI * k);
          w.sx = 1 - 0.06 * Math.sin(Math.PI * k);
          w.glow = 0.4 + 0.9 * k;
          w.gy = -0.2;
          return FIX_W;
        }
        if ((u > 0.52 && u < 0.56) || (u > 0.72 && u < 0.76)) this.blinkAt = this.t - 0.03;
        w.gx = u < 0.95 ? -0.8 : u < 1.25 ? 0.8 : 0;
        return 34;
      }
      case "peek": {
        const open = smooth(u / 0.3) * (1 - smooth((u - 1.95) / 0.55));
        w.h = 0.55 - 0.05 * open;
        w.smile = -1 + open;
        w.w = 0.95 + 0.15 * open;
        w.glow = 0.35 + 0.55 * open;
        w.tilt = -0.1 * open;
        if (Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) < f.reach && this.t - this.lastMove < 3) {
          this.lookAt(w, f, f.pointerX, f.pointerY);
          return PURSUE_W;
        }
        w.gx = u < 0.4 ? 0 : u < 1.05 ? -0.85 : u < 1.75 ? 0.85 : 0;
        w.gy = 0.15;
        return FIX_W;
      }
      case "dizzy": {
        if (u < 1.3) {
          const ang = Math.PI * 2 * 1.8 * u;
          const r = 0.9 * smooth(u / 0.25);
          w.gx = Math.cos(ang) * r;
          w.gy = Math.sin(ang) * r;
          w.tilt = 0.35 * Math.sin(u * 6);
          w.h = 0.85;
          w.w = 1.05;
          return 24;
        }
        if (u < 1.8) {
          const s = Math.sin(Math.PI * 2 * 6.5 * (u - 1.3));
          w.gx = 0.6 * s;
          w.tilt = 0.1 * s;
          w.h = 0.5;
          w.w = 1.15;
          return 60;
        }
        if (u < 1.86) this.blinkAt = this.t - 0.03;
        return gazeW;
      }
      case "yawn": {
        if (u < 0.25) {
          const k = smooth(u / 0.25);
          w.sy = 1 - 0.08 * k;
          w.sx = 1 + 0.04 * k;
          return gazeW;
        }
        if (u < 1.1) {
          const k = smooth((u - 0.25) / 0.25);
          w.sy = 1 + 0.16 * k;
          w.sx = 1 - 0.07 * k;
          w.smile = -0.95 * k;
          w.h = 1 - 0.2 * k;
          w.w = 1 + 0.22 * k;
          w.tilt = 0.18 * k;
          w.gx = 0;
          w.gy = -0.15;
          return FIX_W;
        }
        if (u < 1.6) {
          w.h = 0.5;
          w.w = 1.05;
          w.gx = 0;
          w.gy = 0.15;
          if (u > 1.38 && u < 1.42) this.blinkAt = this.t - 0.03;
          return FIX_W;
        }
        return gazeW;
      }
      case "survey": {
        const hold = 0.5;
        const i = Math.floor(u / hold);
        if (i < f.count) {
          this.lookAt(w, f, f.points[2 * i], f.points[2 * i + 1]);
          w.h = 0.72;
          w.w = 1.05;
          return FIX_W;
        }
        const k = smooth((u - f.count * hold) / 0.15) * (1 - smooth((u - f.count * hold - 0.55) / 0.2));
        this.happy(w, 0.8 * k);
        w.gx = 0;
        w.gy = 0;
        w.hop = -0.04 * k;
        return FIX_W;
      }
    }
  }

  private settle(w: Pose, gazeW: number, dt: number): void {
    const p = this.pose;
    const s = this.springs;
    const room = Math.max(0, 0.96 - 1.3 * 0.44 * Math.max(w.w, w.h));
    const gm = Math.min(GAZE, room);
    const len = Math.hypot(w.gx, w.gy);
    const lim = len > 1 ? 1 / len : 1;
    p.gx = s[0].step(w.gx * lim * gm, gazeW, dt);
    p.gy = s[1].step(w.gy * lim * gm, gazeW, dt);
    p.w = s[2].step(w.w, 18, dt);
    p.h = s[3].step(w.h, 22, dt);
    p.smile = s[4].step(w.smile, 18, dt);
    p.tilt = s[5].step(w.tilt, 10, dt);
    p.sx = s[6].step(w.sx, 18, dt);
    p.sy = s[7].step(w.sy, 18, dt);
    p.hop = s[8].step(w.hop, 14, dt);
    p.glow = s[9].step(w.glow, 8, dt);
    p.ring = s[10].step(w.ring, 10, dt);
  }

  private blink(t: number): void {
    if (!this.sleeping && t > this.nextBlink) {
      this.blinkAt = t;
      this.doubleBlink = this.rand() < 0.22;
      this.nextBlink = t + 1.8 + this.rand() * 3.8;
    }
    let u = t - this.blinkAt;
    if (this.doubleBlink && u > 0.24) u -= 0.24;
    if (u < 0 || u > 0.2) return;
    const b = u < 0.06 ? smooth(u / 0.06) : u < 0.08 ? 1 : 1 - smooth((u - 0.08) / 0.12);
    const p = this.pose;
    p.h += (0.08 - p.h) * b;
    p.w += (p.w * 1.15 - p.w) * b;
    p.smile *= 1 - b;
  }

  get tracking(): boolean {
    return this.pursuing;
  }
}
