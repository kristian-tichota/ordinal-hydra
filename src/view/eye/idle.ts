import { TAU, clamp, clamp01, smooth } from "../num";
import { type Cue, FIX_W, PURSUE_W, finsAsym, look, neutral } from "./acts";
import type { EyeInput, Pose } from "./pose";

export type IdleAct = "peek" | "track" | "ponder" | "survey" | "hydra";

const ORBIT = 1.55;
const REFOCUS = 0.43;

/** Writes an idle or social act's keyframes over the base pose. */
export function performIdle(w: Pose, f: EyeInput, a: IdleAct, c: Cue): void {
  const u = c.u;
  switch (a) {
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
    case "hydra": {
      neutral(w);
      if (u < 0.38) {
        const k = smooth(u / 0.24);
        look(w, f, f.eastX, f.eastY);
        w.gx *= k;
        w.gy *= k;
        w.w = 1 + 0.06 * k;
        w.h = 1 + 0.02 * k;
        w.tilt = 0.26 * k;
        w.hop = -0.022 * k;
        w.glow = 1 + 0.22 * k;
        w.ring = 0.28 * k;
        w.lidTop = 0.05 * k;
        w.lidBot = 0.25 * k;
        w.lidTilt = -0.2 * k;
        w.finR = 0.84 * k;
        w.finL = -0.16 * k;
        w.finSplay = 0.34 * k;
        c.gazeW = 16;
        return;
      }
      if (u < 2.02) {
        const kOut = 1 - smooth((u - 1.76) / 0.26);
        const v = clamp01((u - 0.5) / 1.05);
        const bob = c.reduced ? 0 : Math.sin(TAU * 2 * v) * Math.sin(Math.PI * v);
        look(w, f, f.eastX, f.eastY);
        w.gx *= kOut;
        w.gy *= kOut;
        w.w = 1 + 0.06 * kOut;
        w.h = 1 + 0.02 * kOut;
        w.tilt = (0.26 + 0.04 * bob) * kOut;
        w.hop = (-0.022 - 0.01 * Math.abs(bob)) * kOut;
        w.glow = 1 + (0.22 + 0.06 * Math.abs(bob)) * kOut;
        w.ring = 0.28 * kOut;
        w.lidTop = 0.05 * kOut;
        w.lidBot = 0.25 * kOut;
        w.lidTilt = -0.2 * kOut;
        w.finR = clamp((0.84 + 0.14 * bob) * kOut, -1, 1);
        w.finL = clamp((-0.16 + 0.22 * bob) * kOut, -1, 1);
        w.finSplay = (0.34 + 0.14 * Math.abs(bob)) * kOut;
        c.gazeW = 15;
        return;
      }
      c.blinkAt(2.04);
      c.gazeW = FIX_W;
      return;
    }
  }
}
