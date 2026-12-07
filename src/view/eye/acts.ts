import { TAU, clamp, clamp01, smooth } from "../num";
import { type EmoteAct, performEmote } from "./emote";
import { type IdleAct, performIdle } from "./idle";
import type { EyeInput, Pose } from "./pose";

export type Act = "write" | "buy" | "arrive" | "wake" | EmoteAct | IdleAct;

export const PRIORITY: Record<Act, number> = {
  wake: 5,
  celebrate: 5,
  write: 4,
  annoyed: 4,
  fail: 4,
  buy: 3,
  arrive: 3,
  poke: 3,
  peek: 2,
  track: 1,
  ponder: 1,
  survey: 1,
  hydra: 1,
};
const LENGTH: Record<Act, number> = {
  write: 1.75,
  buy: 1.25,
  arrive: 1.65,
  wake: 1.64,
  poke: 1.35,
  annoyed: 1.55,
  fail: 1.9,
  celebrate: 2.1,
  peek: 2.6,
  track: 2.35,
  ponder: 2.75,
  survey: 0,
  hydra: 2.45,
};
export const MOOD: Record<Act, string> = {
  write: "fascinated: it wrote",
  buy: "intrigued by a change",
  arrive: "curious greeting",
  wake: "waking up",
  poke: "poked: playfully surprised",
  annoyed: "mildly annoyed",
  fail: "disappointed: challenge failed",
  celebrate: "celebrating: challenge completed",
  peek: "peeking",
  track: "mesmerized by the spinning ring",
  ponder: "studying a dial",
  survey: "checking the dials",
  hydra: "checking on the hydra",
};
export const FIX_W = 20;
export const PURSUE_W = 13;
const BURST = 0.24;

/** Per-frame exchange between the brain and the playing act. */
export class Cue {
  u = 0;
  u0 = 0;
  watching = false;
  asleep = false;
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
  if ((a === "poke" || a === "annoyed") && Math.hypot(f.pointerX - f.cx, f.pointerY - f.cy) < f.reach && Math.abs(f.pointerX - f.cx) > f.L * 0.2) {
    c.side = f.pointerX < f.cx ? -1 : 1;
  }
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
  if (!Number.isFinite(d) || d < 1e-6) return;
  const m = clamp(d / (f.L * 3.2), 0, 1);
  w.gx = (dx / d) * m;
  w.gy = (dy / d) * m;
}

/** Resets pose fields that acts override. */
export function neutral(w: Pose): void {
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

/** Sets asymmetric left and right fin lifts oriented toward side. */
export function finsAsym(w: Pose, side: number, hi: number, lo: number, splay: number): void {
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
    case "poke":
    case "annoyed":
    case "fail":
    case "celebrate":
      performEmote(w, f, a, c);
      return;
    default:
      performIdle(w, f, a, c);
  }
}
