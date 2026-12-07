import { TAU, clamp, smooth } from "../num";
import type { EyeInput, Pose } from "./pose";

export type Act = "write" | "buy" | "arrive" | "wake" | "peek" | "dizzy" | "yawn" | "survey";

export const PRIORITY: Record<Act, number> = { wake: 5, write: 4, buy: 3, arrive: 3, peek: 2, dizzy: 1, yawn: 1, survey: 1 };
const LENGTH: Record<Act, number> = { write: 1.85, buy: 1.15, arrive: 1.55, wake: 1.55, peek: 2.7, dizzy: 2.45, yawn: 2.25, survey: 0 };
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
export const FIX_W = 19;
export const PURSUE_W = 12;
const WIND = 0.18;
const ORBIT = 1.55;
const SHAKE = 0.62;

/** Per-frame exchange between the brain and the playing act. */
export class Cue {
  u = 0;
  u0 = 0;
  watching = false;
  hold = 0.6;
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
  c.hold = clamp(3.6 / Math.max(1, f.count), 0.5, 0.7);
  c.spot = -1;
  return c.count * c.hold + 1.05;
}

/** Turns w toward screen point (x, y), farther for distant points. */
export function look(w: Pose, f: EyeInput, x: number, y: number): void {
  const dx = x - f.cx;
  const dy = y - f.cy;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const m = clamp(d / (f.L * 3.2), 0, 1);
  w.gx = (dx / d) * m;
  w.gy = (dy / d) * m;
}

function happy(w: Pose, k: number): void {
  w.smile = k;
  w.h = 1 + 0.08 * k;
  w.w = 1 + 0.12 * k;
}

/** Writes act a's keyframes over the base pose. */
export function perform(w: Pose, f: EyeInput, a: Act, c: Cue): void {
  const u = c.u;
  switch (a) {
    case "write": {
      if (u < WIND) {
        const k = smooth(u / WIND);
        w.sy = 1 - 0.03 * k;
        w.sx = 1 + 0.02 * k;
        w.h = 1 - 0.34 * k;
        w.w = 1 + 0.08 * k;
        w.gx = 0;
        w.gy = 0.16 * k;
        c.gazeW = FIX_W;
      } else if (u < 1.45) {
        const v = u - WIND;
        const k = smooth(v / 0.14);
        const rise = Math.sin(Math.PI * clamp(v / 0.45, 0, 1));
        happy(w, k);
        w.sy = 1 + 0.035 * rise;
        w.sx = 1 - 0.02 * rise;
        w.hop = -0.04 * k * (1 - smooth((u - 1.0) / 0.4));
        w.glow = 1.45;
        w.gx = 0.28;
        w.gy = -0.08 * k;
        w.tilt = 0.11 * k;
        c.gazeW = 16;
      }
      return;
    }
    case "buy": {
      if (u < 0.5) {
        w.w = 0.64;
        w.h = 0.7;
        w.sy = 1.03;
        w.sx = 0.98;
        w.hop = -0.025;
        w.glow = 1.38;
        w.ring = 1;
        w.gx = 0;
        w.gy = -0.07;
        c.gazeW = 28;
      }
      c.blinkAt(0.58, true);
      return;
    }
    case "arrive": {
      const k = smooth((u - 0.62) / 0.16) * (1 - smooth((u - 1.15) / 0.22));
      c.blinkAt(0.16, true);
      happy(w, k);
      w.hop = -0.03 * k;
      w.tilt = -0.1 * k;
      w.gx = 0;
      w.gy = -0.04 * k;
      c.gazeW = FIX_W;
      return;
    }
    case "wake": {
      if (u < 0.28) {
        const k = smooth(u / 0.28);
        w.h = 0.54;
        w.smile = -1 + k;
        w.w = 1.02;
        w.glow = 0.45 + 0.3 * k;
        w.gy = 0.14 * (1 - k);
        c.gazeW = FIX_W;
        return;
      }
      if (u < 0.62) {
        const k = smooth((u - 0.28) / 0.34);
        const arc = Math.sin(Math.PI * k);
        w.h = 0.54 + 0.48 * k;
        w.smile = 0;
        w.w = 1.02 - 0.08 * arc;
        w.sy = 1 + 0.03 * arc;
        w.sx = 1 - 0.015 * arc;
        w.glow = 0.75 + 0.35 * k;
        w.gy = -0.06 * arc;
        c.gazeW = FIX_W;
        return;
      }
      c.blinkAt(0.65, true);
      w.gx = u < 1.15 ? -0.45 : 0;
      c.gazeW = 16;
      return;
    }
    case "peek": {
      const open = smooth(u / 0.38) * (1 - smooth((u - 2.0) / 0.6));
      w.h = 0.54 + 0.02 * open;
      w.smile = -1 + open;
      w.w = 0.98 + 0.1 * open;
      w.glow = 0.42 + 0.48 * open;
      w.tilt = -0.08 * open;
      if (c.watching) {
        look(w, f, f.pointerX, f.pointerY);
        c.gazeW = PURSUE_W;
        return;
      }
      w.gx = u < 0.45 ? 0 : u < 1.2 ? -0.58 : u < 1.9 ? 0.58 : 0;
      w.gy = 0.14 * (1 - open) + 0.04 * open;
      c.gazeW = 14;
      return;
    }
    case "dizzy": {
      if (u < ORBIT) {
        const env = smooth(u / 0.32) * (1 - smooth((u - ORBIT + 0.32) / 0.32));
        const ang = TAU * 0.95 * u;
        w.gx = Math.cos(ang) * 0.62 * env;
        w.gy = Math.sin(ang) * 0.62 * env;
        w.tilt = 0.22 * Math.sin(u * 4.2) * env;
        w.h = 0.88;
        w.w = 1.04;
        c.gazeW = 18;
        return;
      }
      if (u < ORBIT + SHAKE) {
        const v = (u - ORBIT) / SHAKE;
        const s = Math.sin(TAU * 1.5 * v) * Math.sin(Math.PI * v);
        w.gx = 0.42 * s;
        w.tilt = 0.1 * s;
        w.h = 0.58;
        w.w = 1.08;
        c.gazeW = 30;
        return;
      }
      c.blinkAt(ORBIT + SHAKE + 0.04);
      return;
    }
    case "yawn": {
      if (u < 0.3) {
        const k = smooth(u / 0.3);
        w.h = 1 - 0.18 * k;
        w.w = 1 + 0.04 * k;
        w.sy = 1 + 0.02 * k;
        w.sx = 1 - 0.01 * k;
        w.gy = -0.06 * k;
        return;
      }
      if (u < 1.2) {
        const k = smooth((u - 0.3) / 0.28);
        w.sy = 1 + 0.035 * k;
        w.sx = 1 - 0.02 * k;
        w.smile = -0.95 * k;
        w.h = 0.82 + 0.04 * k;
        w.w = 1.04 + 0.08 * k;
        w.tilt = 0.12 * k;
        w.glow = 1 - 0.18 * k;
        w.gx = 0;
        w.gy = -0.06;
        c.gazeW = FIX_W;
        return;
      }
      if (u < 1.85) {
        const k = smooth((u - 1.2) / 0.22);
        w.smile = -0.95 * (1 - k);
        w.h = 0.58;
        w.w = 1.04;
        w.gx = 0;
        w.gy = 0.06 * k;
        c.blinkAt(1.56);
        c.gazeW = FIX_W;
      }
      return;
    }
    case "survey": {
      const i = Math.floor(u / c.hold);
      if (i < c.count && i < f.count) {
        if (i !== c.spot) {
          c.spot = i;
          c.spotX = f.points[2 * i] - f.cx;
          c.spotY = f.points[2 * i + 1] - f.cy;
        }
        look(w, f, f.cx + c.spotX, f.cy + c.spotY);
        w.h = 0.78;
        w.w = 1.04;
        c.gazeW = 16;
        return;
      }
      const v = u - c.count * c.hold;
      const k = smooth(v / 0.18) * (1 - smooth((v - 0.6) / 0.22));
      happy(w, 0.95 * k);
      w.hop = -0.025 * k;
      w.gx = 0;
      w.gy = 0;
      c.gazeW = FIX_W;
      return;
    }
  }
}
