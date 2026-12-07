import { TAU, clamp, smooth } from "../num";
import type { EyeInput, Pose } from "./pose";

export type Act = "write" | "buy" | "arrive" | "wake" | "peek" | "track" | "ponder" | "survey";

export const PRIORITY: Record<Act, number> = { wake: 5, write: 4, buy: 3, arrive: 3, peek: 2, track: 1, ponder: 1, survey: 1 };
const LENGTH: Record<Act, number> = { write: 1.75, buy: 1.25, arrive: 1.65, wake: 1.6, peek: 2.6, track: 2.35, ponder: 2.55, survey: 0 };
export const MOOD: Record<Act, string> = {
  write: "fascinated: it wrote",
  buy: "intrigued by a change",
  arrive: "curious greeting",
  wake: "waking up",
  peek: "peeking",
  track: "mesmerized by the spinning ring",
  ponder: "studying a dial",
  survey: "checking the dials",
};
export const FIX_W = 20;
export const PURSUE_W = 13;
const BURST = 0.24;
const ORBIT = 1.55;
const REFOCUS = 0.43;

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
  side = 1;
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
export function prepare(a: Act, f: EyeInput, c: Cue, rand: number): number {
  c.side = rand < 0.5 ? -1 : 1;
  if (a === "ponder") {
    const useEast = f.count === 0 || rand > 0.8;
    const idx = f.count > 0 ? Math.min(f.count - 1, Math.floor((rand / 0.8) * f.count)) : 0;
    c.spotX = (useEast ? f.eastX : f.points[2 * idx]) - f.cx;
    c.spotY = (useEast ? f.eastY : f.points[2 * idx + 1]) - f.cy;
    return LENGTH.ponder;
  }
  if (a !== "survey") return LENGTH[a];
  c.count = f.count;
  c.hold = clamp(3.6 / Math.max(1, f.count), 0.55, 0.72);
  c.spot = -1;
  return c.count * c.hold + 0.95;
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

function neutral(w: Pose): void {
  w.w = 1;
  w.h = 1;
  w.smile = 0;
  w.tilt = 0;
  w.sx = 1;
  w.sy = 1;
  w.hop = 0;
  w.glow = 1;
  w.ring = 0;
}

function tiltPose(w: Pose, dir: number, k: number, boost = 0.18): void {
  w.tilt = dir * k;
  w.w = 1 + 0.11 * k;
  w.h = 1 - 0.11 * k;
  w.hop = -0.028 * k;
  w.glow = 1 + boost * k;
}

/** Writes act a's keyframes over the base pose. */
export function perform(w: Pose, f: EyeInput, a: Act, c: Cue): void {
  const u = c.u;
  switch (a) {
    case "write": {
      neutral(w);
      if (u < BURST) {
        const k = smooth(u / 0.1);
        const pop = Math.sin(Math.PI * clamp(u / BURST, 0, 1));
        look(w, f, f.topX, f.topY);
        w.gx *= 0.55;
        w.gy *= 0.55;
        w.w = 1 + 0.14 * k;
        w.h = 1 + 0.14 * k;
        w.sy = 1 + 0.028 * pop;
        w.sx = 1 - 0.018 * pop;
        w.hop = -0.04 * pop;
        w.glow = 1 + 0.58 * k;
        w.ring = Math.max(0, 1 - smooth((u - 0.15) / 0.08));
        c.gazeW = 22;
        return;
      }
      if (u < 0.78) {
        const k = smooth((u - BURST) / 0.16);
        look(w, f, f.eastX, f.eastY);
        w.w = 1.1;
        w.h = 1.02;
        w.tilt = 0.22 * k;
        w.hop = -0.024;
        w.glow = 1.32;
        c.gazeW = 18;
        return;
      }
      if (u < 1.42) {
        const k = smooth((u - 0.78) / 0.18) * (1 - smooth((u - 1.24) / 0.18));
        if (f.count > 0) {
          const last = 2 * (f.count - 1);
          look(w, f, f.points[last], f.points[last + 1]);
        } else {
          w.gx = 0;
          w.gy = -0.7;
        }
        tiltPose(w, -0.3 * c.side, k, 0.24);
        c.gazeW = 16;
        return;
      }
      c.blinkAt(1.42);
      c.gazeW = FIX_W;
      return;
    }
    case "buy": {
      neutral(w);
      if (u < 0.32) {
        w.w = 0.72;
        w.h = 0.74;
        w.sy = 1.025;
        w.sx = 0.985;
        w.hop = -0.025;
        w.glow = 1.42;
        w.ring = 1;
        w.gx = 0;
        w.gy = -0.06;
        c.gazeW = 28;
        return;
      }
      c.blinkAt(0.32);
      if (u < 1.08) {
        const k = smooth((u - 0.44) / 0.18) * (1 - smooth((u - 0.9) / 0.18));
        const tx = c.watching ? f.pointerX : f.count > 0 ? f.points[0] : f.topX;
        const ty = c.watching ? f.pointerY : f.count > 0 ? f.points[1] : f.topY;
        look(w, f, tx, ty);
        const dir = Math.abs(tx - f.cx) > f.L * 0.4 ? (tx < f.cx ? -1 : 1) : c.side;
        tiltPose(w, 0.28 * dir, k, 0.18);
        w.ring = 0.26 * k;
        c.gazeW = 16;
        return;
      }
      c.gazeW = FIX_W;
      return;
    }
    case "arrive": {
      neutral(w);
      if (u < 0.38) {
        const k = smooth(u / 0.16);
        w.gx = 0.34 * k;
        w.gy = -0.04 * k;
        w.w = 1 + 0.11 * k;
        w.h = 1 + 0.11 * k;
        w.hop = -0.032 * k;
        w.glow = 1 + 0.28 * k;
        w.ring = 0.58 * k;
        c.gazeW = 18;
        return;
      }
      if (c.watching) look(w, f, f.pointerX, f.pointerY);
      else w.gy = -0.03;
      if (u < 0.95) {
        const k = smooth((u - 0.38) / 0.18);
        tiltPose(w, -0.32 * c.side, k, 0.24);
        w.ring = 0.26 * k;
        c.gazeW = 16;
        return;
      }
      if (u < 1.35) {
        const k = smooth((u - 0.95) / 0.18) * (1 - smooth((u - 1.18) / 0.17));
        tiltPose(w, 0.2 * c.side, k, 0.14);
        c.gazeW = 16;
        return;
      }
      c.blinkAt(1.36);
      c.gazeW = FIX_W;
      return;
    }
    case "wake": {
      neutral(w);
      if (u < 0.38) {
        const sOpen = smooth(u / 0.2);
        const k = smooth(u / 0.38);
        const arc = Math.sin(Math.PI * k);
        w.smile = -(1 - sOpen);
        w.h = 0.56 + 0.52 * k;
        w.w = 1 + 0.06 * k - 0.05 * arc;
        w.sy = 1 + 0.025 * arc;
        w.sx = 1 - 0.015 * arc;
        w.hop = -0.026 * arc;
        w.glow = 0.45 + 0.77 * k;
        w.ring = 0.45 * arc;
        w.gy = 0.14 * (1 - k) - 0.04 * arc;
        c.gazeW = FIX_W;
        return;
      }
      c.blinkAt(0.38, true);
      if (u >= 0.72 && u < 1.34) {
        const k = smooth((u - 0.72) / 0.18) * (1 - smooth((u - 1.14) / 0.2));
        look(w, f, f.topX, f.topY);
        const dir = Math.abs(f.topX - f.cx) > f.L * 0.4 ? (f.topX < f.cx ? -1 : 1) : c.side;
        tiltPose(w, 0.28 * dir, k, 0.18);
        c.gazeW = 16;
        return;
      }
      c.gazeW = 16;
      return;
    }
    case "peek": {
      neutral(w);
      const open = smooth(u / 0.24) * (1 - smooth((u - 2.1) / 0.34));
      const unbend = smooth(u / 0.2) * (1 - smooth((u - 2.12) / 0.28));
      w.h = 0.56 + 0.33 * open;
      w.smile = -(1 - unbend);
      w.w = 0.98 + 0.1 * open;
      w.glow = 0.44 + 0.64 * open;
      w.hop = -0.018 * open;
      if (c.watching) {
        look(w, f, f.pointerX, f.pointerY);
        w.gx *= open;
        w.gy = 0.14 * (1 - open) + w.gy * open;
        w.tilt = 0.26 * open * (f.pointerX < f.cx ? -1 : 1);
        w.ring = 0.22 * open;
        c.gazeW = PURSUE_W;
        return;
      }
      const dir = u < 0.28 ? 0 : u < 1.12 ? -1 : u < 1.92 ? 1 : 0;
      w.gx = dir * 0.54 * open;
      w.gy = 0.14 * (1 - open) + 0.02 * open;
      w.tilt = dir * 0.26 * open;
      c.gazeW = 16;
      return;
    }
    case "track": {
      neutral(w);
      if (u < ORBIT) {
        const env = smooth(u / 0.3) * (1 - smooth((u - ORBIT + 0.3) / 0.3));
        const ang = TAU * 0.85 * u;
        w.gx = Math.cos(ang) * 0.58 * env;
        w.gy = Math.sin(ang) * 0.58 * env;
        w.w = 1 + 0.1 * env;
        w.h = 1 + 0.1 * env;
        w.tilt = 0.2 * Math.sin(u * 2.8) * env;
        w.hop = -0.02 * env;
        w.glow = 1 + 0.28 * env;
        w.ring = 0.48 * env;
        c.gazeW = 18;
        return;
      }
      if (u < ORBIT + REFOCUS) {
        const v = (u - ORBIT) / REFOCUS;
        const snap = Math.sin(Math.PI * v);
        w.w = 1 - 0.16 * snap;
        w.h = 1 - 0.14 * snap;
        w.glow = 1 + 0.2 * snap;
        w.ring = 0.52 * snap;
        c.gazeW = 24;
      }
      c.blinkAt(ORBIT + 0.07, true);
      return;
    }
    case "ponder": {
      neutral(w);
      const side = Math.abs(c.spotX) > f.L * 0.4 ? (c.spotX < 0 ? -1 : 1) : c.side;
      if (u < 2.08) look(w, f, f.cx + c.spotX, f.cy + c.spotY);
      if (u < 0.4) {
        const k = smooth(u / 0.18);
        w.w = 1 - 0.22 * k;
        w.h = 1 - 0.2 * k;
        w.glow = 1 + 0.26 * k;
        w.ring = 0.65 * k;
        w.hop = -0.022 * k;
        c.gazeW = 20;
        return;
      }
      if (u < 1.25) {
        const k = smooth((u - 0.4) / 0.22);
        w.w = 0.78 + 0.33 * k;
        w.h = 0.8 + 0.09 * k;
        w.tilt = 0.32 * side * k;
        w.glow = 1.26 - 0.06 * k;
        w.ring = 0.65 - 0.42 * k;
        w.hop = -0.028;
        c.gazeW = 15;
        return;
      }
      if (u < 2.08) {
        const k = smooth((u - 1.25) / 0.26);
        w.w = 1.11;
        w.h = 0.89;
        w.tilt = side * (0.32 - 0.6 * k);
        w.glow = 1.2;
        w.ring = 0.23 + 0.1 * Math.sin(Math.PI * k);
        w.hop = -0.032;
        c.gazeW = 15;
        return;
      }
      c.blinkAt(2.08, true);
      c.gazeW = FIX_W;
      return;
    }
    case "survey": {
      neutral(w);
      const n = Math.min(c.count, f.count);
      const i = Math.floor(u / c.hold);
      if (i < n) {
        if (i !== c.spot) {
          c.spot = i;
          c.spotX = f.points[2 * i] - f.cx;
          c.spotY = f.points[2 * i + 1] - f.cy;
        }
        const uSpot = u - i * c.hold;
        const rack = 1 - smooth(uSpot / 0.14);
        look(w, f, f.cx + c.spotX, f.cy + c.spotY);
        const dir = Math.abs(c.spotX) > f.L * 0.45 ? (c.spotX < 0 ? -1 : 1) : i % 2 === 0 ? 1 : -1;
        w.w = 1.09 - 0.16 * rack;
        w.h = 0.91 - 0.06 * rack;
        w.tilt = 0.26 * dir;
        w.hop = -0.018;
        w.glow = 1.14;
        w.ring = 0.22 * (1 - 0.5 * rack);
        c.gazeW = 18;
        return;
      }
      const v = u - n * c.hold;
      const k = smooth(v / 0.18) * (1 - smooth((v - 0.55) / 0.28));
      w.gy = -0.02 * k;
      tiltPose(w, -0.26 * c.side, k, 0.16);
      c.blinkAt(n * c.hold + 0.58);
      c.gazeW = FIX_W;
      return;
    }
  }
}
