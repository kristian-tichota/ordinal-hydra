import { TAU, clamp, smooth } from "../num";
import type { EyeInput, Pose } from "./pose";

export type Act = "write" | "buy" | "arrive" | "wake" | "peek" | "dizzy" | "yawn" | "survey";

export const PRIORITY: Record<Act, number> = { wake: 5, write: 4, buy: 3, arrive: 3, peek: 2, dizzy: 1, yawn: 1, survey: 1 };
const LENGTH: Record<Act, number> = { write: 1.9, buy: 1.2, arrive: 1.5, wake: 1.4, peek: 2.6, dizzy: 2.3, yawn: 2.1, survey: 0 };
export const MOOD: Record<Act, string> = {
  write: "delighted: it wrote",
  buy: "startled by a purchase",
  arrive: "greeting",
  wake: "waking up",
  peek: "peeking",
  dizzy: "dizzy from the spinning ring",
  yawn: "yawning",
  survey: "checking the dials",
};
export const FIX_W = 30;
export const PURSUE_W = 15;
const WIND = 0.22;
const ORBIT = 1.35;
const SHAKE = 0.6;

/** Per-frame exchange between the brain and the playing act. */
export class Cue {
  u = 0;
  u0 = 0;
  reduced = false;
  watching = false;
  hold = 0.5;
  count = 0;
  spot = -1;
  spotX = 0;
  spotY = 0;
  gazeW = FIX_W;
  blink = -1;
  double = false;

  /** Asks for a blink once the act's clock passes at. */
  blinkAt(at: number, double = false): void {
    if (this.u0 > at || this.u <= at) return;
    this.blink = this.u - at;
    this.double = double;
  }
}

/** Readies act a against the input; returns its length in seconds. */
export function prepare(a: Act, f: EyeInput, c: Cue): number {
  if (a !== "survey") return LENGTH[a];
  c.count = f.count;
  c.hold = clamp(2.8 / Math.max(1, f.count), 0.34, 0.5);
  c.spot = -1;
  return c.count * c.hold + 0.95;
}

/** Turns w toward screen point (x, y), farther for distant points. */
export function look(w: Pose, f: EyeInput, x: number, y: number): void {
  const dx = x - f.cx;
  const dy = y - f.cy;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const m = clamp(d / (f.L * 3), 0, 1);
  w.gx = (dx / d) * m;
  w.gy = (dy / d) * m;
}

function happy(w: Pose, k: number): void {
  w.smile = k;
  w.h = 1 + 0.24 * k;
  w.w = 1 + 0.12 * k;
}

/** Writes act a's keyframes over the base pose. */
export function perform(w: Pose, f: EyeInput, a: Act, c: Cue): void {
  const u = c.u;
  const calm = c.reduced ? 0 : 1;
  switch (a) {
    case "write": {
      if (u < WIND) {
        const k = smooth(u / WIND);
        w.sy = 1 - 0.14 * k * calm;
        w.sx = 1 + 0.07 * k * calm;
        w.h = 1 - 0.42 * k;
        w.w = 1 + 0.1 * k;
        w.gx = 0;
        w.gy = 0.3;
        c.gazeW = FIX_W;
      } else if (u < 1.5) {
        const v = u - WIND;
        const k = smooth(v / 0.12);
        const rise = Math.sin(Math.PI * clamp(v / 0.45, 0, 1));
        happy(w, k);
        w.sy = 1 + 0.1 * rise * calm;
        w.sx = 1 - 0.05 * rise * calm;
        w.hop = -0.15 * k * (1 - smooth((u - 1.05) / 0.4)) * calm;
        w.glow = 1.7;
        w.gx = 0.5;
        w.gy = -0.05;
        w.tilt = 0.16 * k;
        c.gazeW = 20;
      }
      return;
    }
    case "buy": {
      if (u < 0.55) {
        w.w = 0.62;
        w.h = 0.62;
        w.sy = 1 + 0.12 * calm;
        w.sx = 1 - 0.06 * calm;
        w.hop = -0.08 * calm;
        w.glow = 1.5;
        w.ring = 1;
        w.gx = 0;
        w.gy = -0.05;
        c.gazeW = 40;
      }
      c.blinkAt(0.64, true);
      return;
    }
    case "arrive": {
      const k = smooth((u - 0.62) / 0.15) * (1 - smooth((u - 1.15) / 0.2));
      c.blinkAt(0.15, true);
      happy(w, k);
      w.hop = -0.06 * k * calm;
      w.tilt = -0.12 * k;
      w.gx = 0;
      w.gy = 0.05;
      c.gazeW = FIX_W;
      return;
    }
    case "wake": {
      if (u < 0.5) {
        const k = smooth(u / 0.5);
        const arc = Math.sin(Math.PI * k);
        w.h = 0.55 + 0.45 * k;
        w.smile = -1 + k;
        w.w = 0.95 - 0.25 * arc;
        w.sy = 1 + 0.14 * arc * calm;
        w.sx = 1 - 0.06 * arc * calm;
        w.glow = 0.4 + 0.9 * k;
        w.gy = -0.2;
        c.gazeW = FIX_W;
        return;
      }
      c.blinkAt(0.52, true);
      const side = c.reduced ? 0.5 : 0.8;
      w.gx = u < 0.95 ? -side : u < 1.25 ? side : 0;
      c.gazeW = 34;
      return;
    }
    case "peek": {
      const open = smooth(u / 0.3) * (1 - smooth((u - 1.95) / 0.55));
      w.h = 0.55 - 0.05 * open;
      w.smile = -1 + open;
      w.w = 0.95 + 0.15 * open;
      w.glow = 0.35 + 0.55 * open;
      w.tilt = -0.1 * open;
      if (c.watching) {
        look(w, f, f.pointerX, f.pointerY);
        c.gazeW = PURSUE_W;
        return;
      }
      w.gx = u < 0.4 ? 0 : u < 1.05 ? -0.85 : u < 1.75 ? 0.85 : 0;
      w.gy = 0.15;
      c.gazeW = FIX_W;
      return;
    }
    case "dizzy": {
      if (c.reduced) {
        w.h = 0.75;
        w.w = 1.08;
        w.tilt = 0.12 * Math.sin(Math.PI * clamp(u / 2, 0, 1));
        return;
      }
      if (u < ORBIT) {
        const env = smooth(u / 0.3) * (1 - smooth((u - ORBIT + 0.3) / 0.3));
        const ang = TAU * 1.5 * u;
        w.gx = Math.cos(ang) * 0.9 * env;
        w.gy = Math.sin(ang) * 0.9 * env;
        w.tilt = 0.3 * Math.sin(u * 5) * env;
        w.h = 0.85;
        w.w = 1.05;
        c.gazeW = 24;
        return;
      }
      if (u < ORBIT + SHAKE) {
        const v = (u - ORBIT) / SHAKE;
        const s = Math.sin(TAU * 2.5 * v) * Math.sin(Math.PI * v);
        w.gx = 0.6 * s;
        w.tilt = 0.1 * s;
        w.h = 0.5;
        w.w = 1.15;
        c.gazeW = 50;
        return;
      }
      c.blinkAt(ORBIT + SHAKE + 0.03);
      return;
    }
    case "yawn": {
      if (u < 0.25) {
        const k = smooth(u / 0.25);
        w.sy = 1 - 0.08 * k * calm;
        w.sx = 1 + 0.04 * k * calm;
        return;
      }
      if (u < 1.1) {
        const k = smooth((u - 0.25) / 0.25);
        w.sy = 1 + 0.16 * k * calm;
        w.sx = 1 - 0.07 * k * calm;
        w.smile = -0.95 * k;
        w.h = 1 - 0.2 * k;
        w.w = 1 + 0.22 * k;
        w.tilt = 0.18 * k;
        w.gx = 0;
        w.gy = -0.15;
        c.gazeW = FIX_W;
        return;
      }
      if (u < 1.6) {
        w.h = 0.5;
        w.w = 1.05;
        w.gx = 0;
        w.gy = 0.15;
        c.blinkAt(1.38);
        c.gazeW = FIX_W;
      }
      return;
    }
    case "survey": {
      const i = Math.floor(u / c.hold);
      if (i < c.count && i < f.count) {
        if (i !== c.spot) {
          c.spot = i;
          c.spotX = f.points[2 * i];
          c.spotY = f.points[2 * i + 1];
        }
        look(w, f, c.spotX, c.spotY);
        w.h = 0.72;
        w.w = 1.05;
        c.gazeW = FIX_W;
        return;
      }
      const v = u - c.count * c.hold;
      const k = smooth(v / 0.15) * (1 - smooth((v - 0.55) / 0.2));
      happy(w, 0.95 * k);
      w.hop = -0.04 * k * calm;
      w.gx = 0;
      w.gy = 0;
      c.gazeW = FIX_W;
      return;
    }
  }
}
