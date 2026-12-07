import { TAU, clamp, clamp01, smooth } from "../num";
import type { EyeInput, Pose } from "./pose";

export type Act = "write" | "buy" | "arrive" | "wake" | "peek" | "track" | "ponder" | "survey";

export const PRIORITY: Record<Act, number> = { wake: 5, write: 4, buy: 3, arrive: 3, peek: 2, track: 1, ponder: 1, survey: 1 };
const LENGTH: Record<Act, number> = { write: 1.75, buy: 1.25, arrive: 1.65, wake: 1.64, peek: 2.6, track: 2.35, ponder: 2.75, survey: 0 };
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
  reduced = false;
  hold = 0.6;
  count = 0;
  spot = -1;
  spotX = 0;
  spotY = 0;
  lastDir = 1;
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
  c.lastDir = c.side;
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
  w.lidTop = 0;
  w.lidBot = 0;
  w.lidTilt = 0;
  w.finL = 0;
  w.finR = 0;
  w.finSplay = 0;
}

function finsAsym(w: Pose, side: number, hi: number, lo: number, splay: number): void {
  w.finL = side < 0 ? hi : lo;
  w.finR = side < 0 ? lo : hi;
  w.finSplay = splay;
}

function tiltPose(w: Pose, dir: number, k: number, boost = 0.18): void {
  w.tilt = dir * k;
  w.w = 1 + 0.04 * k;
  w.h = 1 - 0.02 * k;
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
        const pop = Math.sin(Math.PI * clamp(u / BURST, 0, 1));
        look(w, f, f.topX, f.topY);
        w.gx *= 0.55;
        w.gy *= 0.55;
        w.w = 1.12;
        w.h = 1.12;
        w.sy = 1 + 0.028 * pop;
        w.sx = 1 - 0.018 * pop;
        w.hop = -0.04 * pop;
        w.glow = 1.58;
        w.ring = Math.max(0, 1 - smooth((u - 0.15) / 0.08));
        w.finL = 0.96;
        w.finR = 0.96;
        w.finSplay = 0.86;
        c.gazeW = 22;
        return;
      }
      if (u < 0.78) {
        const k = smooth((u - BURST) / 0.16);
        const prev = 1 - k;
        const bob = c.reduced ? 0 : 0.22 * Math.sin(TAU * clamp((u - BURST) / 0.54, 0, 1));
        look(w, f, f.eastX, f.eastY);
        w.w = 1.12 * prev + 1.06 * k;
        w.h = 1.12 * prev + 1.04 * k;
        w.tilt = 0.22 * k;
        w.hop = -0.024 * k;
        w.glow = 1.58 * prev + 1.32 * k;
        w.lidBot = 0.16 * k;
        w.lidTilt = -0.14 * k;
        w.finL = clamp(0.96 * prev + 0.68 * k + bob, -1, 1);
        w.finR = clamp(0.96 * prev + 0.84 * k - 0.35 * bob, -1, 1);
        w.finSplay = 0.86 * prev + 0.47 * k;
        c.gazeW = 18;
        return;
      }
      if (u < 1.42) {
        const kIn = smooth((u - 0.78) / 0.18);
        const kOut = 1 - smooth((u - 1.24) / 0.18);
        const hold = kIn * kOut;
        const prev = 1 - kIn;
        if (f.count > 0) {
          const last = 2 * (f.count - 1);
          look(w, f, f.points[last], f.points[last + 1]);
        } else {
          w.gx = 0;
          w.gy = -0.7;
        }
        w.w = 1 + 0.06 * prev + 0.04 * hold;
        w.h = 1 + 0.04 * prev - 0.02 * hold;
        w.tilt = 0.22 * prev - 0.26 * c.side * hold;
        w.hop = -0.024 * prev - 0.028 * hold;
        w.glow = 1 + 0.32 * prev + 0.26 * hold;
        w.lidBot = 0.16 * prev + 0.33 * hold;
        w.lidTilt = -0.14 * prev + 0.16 * c.side * hold;
        const hi = 0.72 * hold;
        const lo = 0.28 * hold;
        w.finL = 0.68 * prev + (-c.side < 0 ? hi : lo);
        w.finR = 0.84 * prev + (-c.side < 0 ? lo : hi);
        w.finSplay = 0.47 * prev + 0.48 * hold;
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
        w.w = 0.78;
        w.h = 0.8;
        w.sy = 1.025;
        w.sx = 0.985;
        w.hop = -0.025;
        w.glow = 1.42;
        w.ring = 1;
        w.gx = 0;
        w.gy = -0.06;
        w.lidTop = 0.16;
        w.lidBot = 0.12;
        w.finL = 0.95;
        w.finR = 0.95;
        w.finSplay = 0.24;
        c.gazeW = 28;
        return;
      }
      c.blinkAt(0.32);
      if (u < 1.08) {
        const k = smooth((u - 0.44) / 0.18) * (1 - smooth((u - 0.9) / 0.18));
        const tx = c.watching ? f.pointerX : f.count > 0 ? f.points[0] : f.topX;
        const ty = c.watching ? f.pointerY : f.count > 0 ? f.points[1] : f.topY;
        look(w, f, tx, ty);
        const upFade = 1 - 0.45 * clamp01(-w.gy);
        const dir = Math.abs(tx - f.cx) > f.L * 0.4 ? (tx < f.cx ? -1 : 1) : c.side;
        tiltPose(w, 0.26 * dir, k, 0.18);
        w.ring = 0.26 * k;
        w.lidTop = 0.11 * k * upFade;
        w.lidBot = 0.07 * k;
        w.lidTilt = -0.24 * dir * k;
        finsAsym(w, dir, 0.74 * k, -0.22 * k, 0.22 * k);
        c.gazeW = 16;
        return;
      }
      c.gazeW = FIX_W;
      return;
    }
    case "arrive": {
      neutral(w);
      const fL1 = c.side < 0 ? 0.76 : 0.44;
      const fR1 = c.side < 0 ? 0.44 : 0.76;
      const fL2 = -c.side < 0 ? 0.8 : -0.14;
      const fR2 = -c.side < 0 ? -0.14 : 0.8;
      if (u < 0.38) {
        const k = smooth(u / 0.16);
        w.gx = 0.34 * k;
        w.gy = -0.04 * k;
        w.w = 1 + 0.08 * k;
        w.h = 1 + 0.08 * k;
        w.hop = -0.032 * k;
        w.glow = 1 + 0.28 * k;
        w.ring = 0.58 * k;
        w.lidBot = 0.12 * k;
        w.lidTilt = -0.12 * c.side * k;
        w.finL = fL1 * k;
        w.finR = fR1 * k;
        w.finSplay = 0.42 * k;
        c.gazeW = 18;
        return;
      }
      if (c.watching) look(w, f, f.pointerX, f.pointerY);
      else w.gy = -0.03;
      if (u < 0.95) {
        const k = smooth((u - 0.38) / 0.18);
        const prev = 1 - k;
        w.w = 1.08 * prev + 1.04 * k;
        w.h = 1.08 * prev + 0.98 * k;
        w.tilt = -0.28 * c.side * k;
        w.hop = -0.032 * prev - 0.028 * k;
        w.glow = 1.28 * prev + 1.24 * k;
        w.ring = 0.58 * prev + 0.26 * k;
        w.lidBot = 0.12 * prev + 0.32 * k;
        w.lidTilt = -0.12 * c.side * prev + 0.24 * c.side * k;
        w.finL = fL1 * prev + fL2 * k;
        w.finR = fR1 * prev + fR2 * k;
        w.finSplay = 0.42 * prev + 0.36 * k;
        c.gazeW = 16;
        return;
      }
      if (u < 1.35) {
        const kIn = smooth((u - 0.95) / 0.16);
        const kOut = 1 - smooth((u - 1.18) / 0.17);
        const hold = kIn * kOut;
        const prev = 1 - kIn;
        w.w = 1 + 0.04 * prev + 0.04 * hold;
        w.h = 1 - 0.02 * prev - 0.02 * hold;
        w.tilt = -0.28 * c.side * prev + 0.2 * c.side * hold;
        w.hop = -0.028 * prev - 0.024 * hold;
        w.glow = 1 + 0.24 * prev + 0.16 * hold;
        w.ring = 0.26 * prev;
        w.lidBot = 0.32 * prev + 0.26 * hold;
        w.lidTilt = 0.24 * c.side * prev - 0.18 * c.side * hold;
        const fL3 = c.side < 0 ? 0.58 : 0.12;
        const fR3 = c.side < 0 ? 0.12 : 0.58;
        w.finL = fL2 * prev + fL3 * hold;
        w.finR = fR2 * prev + fR3 * hold;
        w.finSplay = 0.36 * prev + 0.24 * hold;
        c.gazeW = 16;
        return;
      }
      c.blinkAt(1.36);
      c.gazeW = FIX_W;
      return;
    }
    case "wake": {
      neutral(w);
      if (u < 0.32) {
        const k = smooth(u / 0.32);
        const fK = smooth(u / 0.2);
        const arc = Math.sin(Math.PI * k);
        w.w = 1 + 0.04 * k;
        w.h = 1 + 0.03 * k;
        w.sy = 1 + 0.024 * arc;
        w.sx = 1 - 0.014 * arc;
        w.hop = -0.024 * arc;
        w.glow = 0.48 + 0.72 * k;
        w.ring = 0.45 * arc;
        w.gy = 0.04 * (1 - k) - 0.03 * arc;
        w.lidTop = 0.56 * (1 - k);
        w.lidBot = 0.46 * (1 - k);
        w.finL = -1 + 1.54 * fK;
        w.finR = -1 + 1.5 * fK;
        w.finSplay = -0.3 + 0.58 * fK;
        c.gazeW = FIX_W;
        return;
      }
      c.blinkAt(0.54, true);
      if (u < 1.04) {
        const hK = smooth((u - 0.32) / 0.22);
        w.w = 1.04 - 0.04 * hK;
        w.h = 1.03 - 0.03 * hK;
        w.glow = 1.2 - 0.08 * hK;
        w.finL = 0.54 - 0.08 * hK;
        w.finR = 0.5 - 0.04 * hK;
        w.finSplay = 0.28 - 0.06 * hK;
        c.gazeW = FIX_W;
        return;
      }
      if (u < 1.58) {
        const kIn = smooth((u - 1.04) / 0.16);
        const kOut = 1 - smooth((u - 1.4) / 0.18);
        const hold = kIn * kOut;
        const prev = 1 - kIn;
        look(w, f, f.topX, f.topY);
        const upFade = 1 - 0.45 * clamp01(-w.gy);
        const dir = Math.abs(f.topX - f.cx) > f.L * 0.4 ? (f.topX < f.cx ? -1 : 1) : c.side;
        tiltPose(w, 0.24 * dir, hold, 0.18);
        w.glow = 1 + 0.12 * prev + 0.18 * hold;
        w.lidTop = 0.1 * hold * upFade;
        w.lidBot = 0.07 * hold;
        w.lidTilt = -0.24 * dir * hold;
        const hi = 0.72 * hold;
        const lo = -0.16 * hold;
        w.finL = 0.46 * prev + (dir < 0 ? hi : lo);
        w.finR = 0.46 * prev + (dir < 0 ? lo : hi);
        w.finSplay = 0.22 * prev + 0.22 * hold;
        c.gazeW = 16;
        return;
      }
      c.gazeW = 16;
      return;
    }
    case "peek": {
      neutral(w);
      const open = smooth(u / 0.24) * (1 - smooth((u - 2.1) / 0.34));
      w.w = 1 + 0.04 * open;
      w.h = 1;
      w.glow = 0.44 + 0.68 * open;
      w.hop = -0.018 * open;
      if (c.watching) {
        const dir = f.pointerX < f.cx ? -1 : 1;
        look(w, f, f.pointerX, f.pointerY);
        w.gx *= open;
        w.gy = 0.04 * (1 - open) + w.gy * open;
        const upFade = 1 - 0.2 * open * clamp01(-w.gy);
        w.lidTop = (0.56 - 0.4 * open) * upFade;
        w.lidBot = 0.46 - 0.24 * open;
        w.tilt = 0.22 * open * dir;
        w.lidTilt = -0.26 * open * dir;
        w.ring = 0.22 * open;
        finsAsym(w, dir, -1 + 1.68 * open, -1 + 0.32 * open, -0.3 + 0.48 * open);
        c.gazeW = PURSUE_W;
        return;
      }
      const dir = u < 0.28 ? 0 : u < 1.12 ? -1 : u < 1.92 ? 1 : 0;
      w.gx = dir * 0.54 * open;
      w.gy = 0.04 * (1 - open) + 0.02 * open;
      w.lidTop = 0.56 - 0.4 * open;
      w.lidBot = 0.46 - 0.24 * open;
      w.tilt = dir * 0.22 * open;
      w.lidTilt = -dir * 0.26 * open;
      if (dir === 0) {
        w.finL = -1 + 0.45 * open;
        w.finR = -1 + 0.45 * open;
        w.finSplay = -0.3 + 0.3 * open;
      } else {
        finsAsym(w, dir, -1 + 1.68 * open, -1 + 0.32 * open, -0.3 + 0.48 * open);
      }
      c.gazeW = 16;
      return;
    }
    case "track": {
      neutral(w);
      if (u < ORBIT) {
        const env = smooth(u / 0.3) * (1 - smooth((u - ORBIT + 0.3) / 0.3));
        const ang = TAU * 0.85 * u;
        const sway = Math.sin(u * 2.8);
        w.gx = Math.cos(ang) * 0.58 * env;
        w.gy = Math.sin(ang) * 0.58 * env;
        w.w = 1 + 0.08 * env;
        w.h = 1 + 0.08 * env;
        w.tilt = 0.2 * sway * env;
        w.hop = -0.02 * env;
        w.glow = 1 + 0.28 * env;
        w.ring = 0.48 * env;
        w.lidTop = 0.04 * env;
        w.lidBot = 0.04 * env;
        w.lidTilt = -0.18 * sway * env;
        w.finL = (0.48 + 0.32 * sway) * env;
        w.finR = (0.48 - 0.32 * sway) * env;
        w.finSplay = 0.32 * env;
        c.gazeW = 18;
        return;
      }
      if (u < ORBIT + REFOCUS) {
        const v = (u - ORBIT) / REFOCUS;
        const snap = Math.sin(Math.PI * v);
        w.w = 1 - 0.14 * snap;
        w.h = 1 - 0.14 * snap;
        w.glow = 1 + 0.2 * snap;
        w.ring = 0.52 * snap;
        w.lidTop = 0.14 * snap;
        w.lidBot = 0.1 * snap;
        w.finL = 0.66 * snap;
        w.finR = 0.66 * snap;
        c.gazeW = 24;
      }
      c.blinkAt(ORBIT + 0.07, true);
      return;
    }
    case "ponder": {
      neutral(w);
      const side = Math.abs(c.spotX) > f.L * 0.4 ? (c.spotX < 0 ? -1 : 1) : c.side;
      if (u < 2.08) look(w, f, f.cx + c.spotX, f.cy + c.spotY);
      const upFade = 1 - 0.45 * clamp01(-w.gy);
      if (u < 0.4) {
        const k = smooth(u / 0.18);
        w.w = 1 - 0.18 * k;
        w.h = 1 - 0.18 * k;
        w.glow = 1 + 0.26 * k;
        w.ring = 0.65 * k;
        w.hop = -0.022 * k;
        w.lidTop = 0.13 * k * upFade;
        w.lidBot = 0.1 * k;
        w.finL = 0.56 * k;
        w.finR = 0.56 * k;
        w.finSplay = -0.22 * k;
        c.gazeW = 20;
        return;
      }
      if (u < 1.25) {
        const k = smooth((u - 0.4) / 0.22);
        w.w = 0.82 + 0.22 * k;
        w.h = 0.82 + 0.16 * k;
        w.tilt = 0.3 * side * k;
        w.glow = 1.26 - 0.06 * k;
        w.ring = 0.65 - 0.42 * k;
        w.hop = -0.028;
        w.lidTop = (0.13 - 0.02 * k) * upFade;
        w.lidBot = 0.1 - 0.05 * k;
        w.lidTilt = -0.28 * side * k;
        finsAsym(w, side, 0.56 + 0.3 * k, 0.56 - 0.84 * k, -0.22 + 0.48 * k);
        c.gazeW = 15;
        return;
      }
      if (u < 2.08) {
        const k = smooth((u - 1.25) / 0.26);
        w.w = 1.04;
        w.h = 0.98;
        w.tilt = side * (0.3 - 0.58 * k);
        w.glow = 1.2;
        w.ring = 0.23 + 0.1 * Math.sin(Math.PI * k);
        w.hop = -0.032;
        w.lidTop = 0.11 * upFade;
        w.lidBot = 0.05;
        w.lidTilt = -side * (0.28 - 0.56 * k);
        finsAsym(w, side, 0.86 - 1.14 * k, -0.28 + 1.14 * k, 0.26);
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
        const upFade = 1 - 0.45 * clamp01(-w.gy);
        const dir = Math.abs(c.spotX) > f.L * 0.45 ? (c.spotX < 0 ? -1 : 1) : i % 2 === 0 ? 1 : -1;
        c.lastDir = dir;
        w.w = 1.04 - 0.14 * rack;
        w.h = 0.98 - 0.12 * rack;
        w.tilt = 0.24 * dir;
        w.hop = -0.018;
        w.glow = 1.14;
        w.ring = 0.22 * (1 - 0.5 * rack);
        w.lidTop = 0.11 * upFade;
        w.lidBot = 0.07;
        w.lidTilt = -0.24 * dir;
        finsAsym(w, dir, 0.74, -0.18, 0.18);
        c.gazeW = 18;
        return;
      }
      const v = u - n * c.hold;
      const kIn = smooth(v / 0.18);
      const kOut = 1 - smooth((v - 0.55) / 0.28);
      const hold = kIn * kOut;
      const prev = 1 - kIn;
      const d0 = c.lastDir;
      w.gy = -0.02 * hold;
      w.w = 1 + 0.04 * prev + 0.04 * hold;
      w.h = 1 - 0.02 * prev - 0.02 * hold;
      w.tilt = 0.24 * d0 * prev - 0.22 * c.side * hold;
      w.hop = -0.018 * prev - 0.028 * hold;
      w.glow = 1 + 0.14 * prev + 0.18 * hold;
      w.ring = 0.22 * prev;
      w.lidTop = 0.11 * prev;
      w.lidBot = 0.07 * prev + 0.32 * hold;
      w.lidTilt = -0.24 * d0 * prev + 0.2 * c.side * hold;
      const fL0 = d0 < 0 ? 0.74 : -0.18;
      const fR0 = d0 < 0 ? -0.18 : 0.74;
      const fL1 = -c.side < 0 ? 0.58 : 0.32;
      const fR1 = -c.side < 0 ? 0.32 : 0.58;
      w.finL = fL0 * prev + fL1 * hold;
      w.finR = fR0 * prev + fR1 * hold;
      w.finSplay = 0.18 * prev + 0.42 * hold;
      c.blinkAt(n * c.hold + 0.58);
      c.gazeW = FIX_W;
      return;
    }
  }
}
