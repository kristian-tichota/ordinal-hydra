import { clamp, clamp01, smooth } from "../num";
import { type Cue, FIX_W, PURSUE_W, finsAsym, look, neutral } from "./acts";
import type { EyeInput, Pose } from "./pose";

export type EmoteAct = "poke" | "annoyed" | "fail" | "celebrate";

/** Writes interactive and emotional act keyframes over the base pose. */
export function performEmote(w: Pose, f: EyeInput, a: EmoteAct, c: Cue): void {
  const u = c.u;
  switch (a) {
    case "poke": {
      neutral(w);
      const dir = c.watching && Math.abs(f.pointerX - f.cx) > f.L * 0.25 ? (f.pointerX < f.cx ? -1 : 1) : c.side;
      if (u < 0.24) {
        const pop = Math.sin(Math.PI * clamp01(u / 0.24));
        const k = smooth(u / 0.14);
        if (c.watching) {
          look(w, f, f.pointerX, f.pointerY);
          w.gx *= 0.65;
          w.gy *= 0.65;
        } else {
          w.gx = 0.12 * dir * k;
          w.gy = -0.05 * k;
        }
        w.w = 1 - 0.16 * pop;
        w.h = 1 - 0.14 * pop;
        w.sy = 1 + 0.028 * pop;
        w.sx = 1 - 0.018 * pop;
        w.hop = -0.032 * pop;
        w.glow = 1 + 0.34 * pop;
        w.ring = 0.55 * pop;
        w.lidBot = 0.08 * k;
        w.finL = 0.88 * k;
        w.finR = 0.88 * k;
        w.finSplay = 0.34 * k;
        c.gazeW = 24;
        return;
      }
      c.blinkAt(0.24);
      if (u < 1.12) {
        const kIn = smooth((u - 0.24) / 0.2);
        const hold = kIn * (1 - smooth((u - 0.92) / 0.2));
        const prev = 1 - kIn;
        if (c.watching) look(w, f, f.pointerX, f.pointerY);
        else {
          w.gx = 0.28 * dir * hold;
          w.gy = -0.1 * hold;
        }
        const flut = c.reduced ? 0 : 0.24 * Math.sin((u - 0.24) * 14) * hold;
        w.w = 1 + 0.08 * hold;
        w.h = 1 + 0.03 * hold;
        w.tilt = 0.26 * dir * hold;
        w.hop = -0.024 * hold;
        w.glow = 1 + 0.26 * hold;
        w.ring = 0.28 * hold;
        w.lidBot = 0.08 * prev + 0.3 * hold;
        w.lidTilt = -0.16 * dir * hold;
        finsAsym(w, dir, clamp(0.88 * prev + 0.76 * hold + flut, -1, 1), clamp(0.88 * prev + 0.42 * hold - 0.7 * flut, -1, 1), 0.34 * prev + 0.46 * hold);
        c.gazeW = PURSUE_W;
        return;
      }
      c.gazeW = FIX_W;
      return;
    }
    case "annoyed": {
      neutral(w);
      const dir = c.watching && Math.abs(f.pointerX - f.cx) > f.L * 0.2 ? (f.pointerX < f.cx ? -1 : 1) : c.side;
      if (c.asleep) {
        const k = u < 0.22 ? smooth(u / 0.14) : u < 0.88 ? 1 : 1 - smooth((u - 0.88) / 0.52);
        const rest = 1 - k;
        const recoil = u < 0.22 ? Math.sin(Math.PI * clamp01(u / 0.22)) : 0;
        const trem = c.reduced || u > 0.3 ? 0 : 0.036 * Math.sin(u * 58) * (1 - u / 0.3);
        if (c.watching) {
          look(w, f, f.pointerX, f.pointerY);
          w.gx = w.gx * k + trem;
          w.gy = 0.04 * rest + w.gy * k;
        } else {
          w.gx = 0.42 * dir * k + trem;
          w.gy = 0.04 * rest + 0.02 * k;
        }
        w.w = 1 - 0.12 * k;
        w.h = 1 - 0.12 * k;
        w.sx = 1 + 0.018 * recoil;
        w.sy = 1 - 0.018 * recoil;
        w.hop = 0.018 * recoil + 0.008 * k;
        w.glow = 0.48 * rest + 0.92 * k;
        w.tilt = -0.14 * dir * k;
        w.lidTop = 0.56 * rest + 0.34 * k;
        w.lidBot = 0.46 * rest + 0.26 * k;
        w.lidTilt = 0.22 * dir * k;
        w.finL = -rest - 0.72 * k;
        w.finR = -rest - 0.74 * k;
        w.finSplay = -0.3 * rest + 0.42 * k;
        c.gazeW = 18;
        return;
      }
      if (u < 0.22) {
        const k = smooth(u / 0.14);
        const recoil = Math.sin(Math.PI * clamp01(u / 0.22));
        const trem = c.reduced ? 0 : 0.055 * Math.sin(u * 62) * (1 - u / 0.22);
        if (c.watching) look(w, f, f.pointerX, f.pointerY);
        else {
          w.gx = 0.52 * dir * k;
          w.gy = 0.05 * k;
        }
        w.gx += trem;
        w.w = 1 - 0.15 * k;
        w.h = 1 - 0.15 * k;
        w.sx = 1 + 0.024 * recoil;
        w.sy = 1 - 0.024 * recoil;
        w.hop = 0.022 * recoil;
        w.glow = 1 + 0.24 * k;
        w.tilt = -0.14 * dir * k;
        w.lidTop = 0.26 * k;
        w.lidBot = 0.19 * k;
        w.lidTilt = 0.2 * dir * k;
        w.finL = -0.64 * k;
        w.finR = -0.66 * k;
        w.finSplay = 0.58 * k;
        c.gazeW = 24;
        return;
      }
      if (u < 1.05) {
        const out = 1 - smooth((u - 0.88) / 0.17);
        const trem = c.reduced || u > 0.34 ? 0 : 0.028 * Math.sin(u * 55) * (1 - (u - 0.22) / 0.12);
        if (c.watching) look(w, f, f.pointerX, f.pointerY);
        else {
          w.gx = 0.56 * dir * out;
          w.gy = 0.05 * out;
        }
        w.gx += trem;
        w.w = 1 - 0.15 * out;
        w.h = 1 - 0.15 * out;
        w.tilt = -0.16 * dir * out;
        w.hop = 0.012 * out;
        w.glow = 1 + 0.24 * out;
        w.lidTop = 0.26 * out;
        w.lidBot = 0.19 * out;
        w.lidTilt = 0.2 * dir * out;
        w.finL = -0.64 * out;
        w.finR = -0.66 * out;
        w.finSplay = 0.58 * out;
        c.gazeW = 18;
        return;
      }
      c.blinkAt(1.06);
      c.gazeW = FIX_W;
      return;
    }
    case "fail": {
      neutral(w);
      const k = u < 0.48 ? smooth(u / 0.34) : u < 1.55 ? 1 : f.failed ? 1 : 1 - smooth((u - 1.55) / 0.35);
      const sigh = u >= 0.48 && u < 1.55 ? Math.sin(Math.PI * clamp01((u - 0.48) / 1.07)) : 0;
      c.blinkAt(0.56);
      w.gx = 0.14 * c.side * k;
      w.gy = (0.58 + 0.08 * sigh) * k;
      w.w = 1 - 0.06 * k;
      w.h = 1 - 0.04 * k;
      w.tilt = -0.12 * c.side * k;
      w.hop = (0.018 + 0.008 * sigh) * k;
      w.glow = 1 - (0.28 + 0.04 * sigh) * k;
      w.lidTop = (0.26 + 0.02 * sigh) * k;
      w.lidBot = 0.04 * k;
      w.lidTilt = 0.1 * c.side * k;
      w.finL = -0.68 * k;
      w.finR = -0.62 * k;
      w.finSplay = 0.48 * k;
      c.gazeW = 11;
      return;
    }
    case "celebrate": {
      neutral(w);
      if (u < 0.42) {
        const k = smooth(u / 0.16);
        const pop = Math.sin(Math.PI * clamp01(u / 0.42));
        look(w, f, f.topX, f.topY);
        w.gx *= 0.65 * k;
        w.gy *= 0.65 * k;
        w.w = 1 + 0.14 * k;
        w.h = 1 + 0.14 * k;
        w.sy = 1 + 0.032 * pop;
        w.sx = 1 - 0.02 * pop;
        w.hop = -0.042 * pop - 0.018 * k;
        w.glow = 1 + 0.55 * k;
        w.ring = k;
        w.lidBot = 0.14 * k;
        w.finL = 0.96 * k;
        w.finR = 0.96 * k;
        w.finSplay = 0.72 * k;
        c.gazeW = 20;
        return;
      }
      if (u < 1.65) {
        const kIn = smooth((u - 0.42) / 0.2);
        const kOut = 1 - smooth((u - 1.42) / 0.23);
        const hold = kIn * kOut;
        const prev = 1 - kIn;
        const v = u - 0.42;
        const wave = c.reduced ? 0 : Math.sin(v * 11.5);
        const bounce = c.reduced ? 0 : Math.abs(Math.sin(v * 5.8));
        if (c.watching) {
          look(w, f, f.pointerX, f.pointerY);
          w.gx *= hold;
          w.gy *= hold;
        } else {
          w.gx = 0.06 * wave * hold;
          w.gy = -0.05 * hold;
        }
        w.w = 1 + 0.14 * prev + 0.12 * hold;
        w.h = 1 + 0.14 * prev + 0.06 * hold;
        w.tilt = (0.18 * c.side + (c.reduced ? 0 : 0.1 * wave)) * hold;
        w.hop = -0.018 * prev - (0.026 + 0.018 * bounce) * hold;
        w.glow = 1 + 0.55 * prev + 0.45 * hold;
        w.ring = prev + 0.45 * hold;
        w.lidBot = 0.14 * prev + 0.34 * hold;
        w.lidTilt = -0.14 * c.side * hold;
        w.finL = clamp(0.96 * prev + (0.68 + 0.28 * wave) * hold, -1, 1);
        w.finR = clamp(0.96 * prev + (0.68 - 0.28 * wave) * hold, -1, 1);
        w.finSplay = 0.72 * prev + (0.58 + 0.22 * bounce) * hold;
        c.gazeW = 16;
        return;
      }
      c.blinkAt(1.66);
      c.gazeW = FIX_W;
      return;
    }
  }
}

/** Writes the content petting pose onto w. */
export function petPose(w: Pose, f: EyeInput, t: number, pet: number, reduced: boolean): void {
  const k = smooth((pet - 0.25) / 0.35);
  const side = Math.abs(f.pointerX - f.cx) > f.L * 0.25 ? (f.pointerX < f.cx ? -1 : 1) : 1;
  const flut = reduced ? 0 : 0.1 * Math.sin(t * 5.2);
  look(w, f, f.pointerX, f.pointerY);
  w.gx *= 0.55;
  w.gy *= 0.55;
  w.w = 1 + 0.05 * k;
  w.h = 1 + 0.02 * k;
  w.tilt = 0.16 * side * k;
  w.hop = -0.022 * k;
  w.glow = 1 + 0.24 * k;
  w.ring = 0.22 * k;
  w.lidBot = 0.35 * k;
  w.lidTilt = -0.1 * side * k;
  w.finL = clamp((0.56 + flut) * k, -1, 1);
  w.finR = clamp((0.56 - flut) * k, -1, 1);
  w.finSplay = 0.42 * k;
}

/** Writes the disappointed or comforted pose when a Challenge has failed. */
export function failedPose(w: Pose, f: EyeInput, t: number, breath: number, finBreath: number, wist: number, watching: boolean, pet: number, prox: number, reduced: boolean): string {
  if (watching || pet > 0.25) {
    const c = clamp01(Math.max(pet > 0.25 ? smooth((pet - 0.25) / 0.5) : 0, watching ? 0.48 + 0.42 * prox : 0));
    const side = watching && Number.isFinite(f.pointerX) ? (f.pointerX < f.cx ? -1 : 1) : 1;
    if (watching) look(w, f, f.pointerX, f.pointerY);
    else {
      w.gx = 0;
      w.gy = 0.58 * (1 - c) - 0.1 * c;
    }
    w.w = 0.94 + 0.08 * c;
    w.h = 0.96 + 0.04 * c;
    w.tilt = 0.18 * side * c;
    w.hop = 0.018 * (1 - c) - 0.012 * c;
    w.glow = 0.72 + 0.35 * c + (pet > 0.25 ? 0.1 * pet : 0);
    w.lidTop = 0.26 * (1 - 0.85 * c);
    w.lidBot = 0.04 + 0.24 * clamp01((pet - 0.2) / 0.6);
    w.lidTilt = 0.09 * (1 - c) - 0.14 * side * c;
    finsAsym(w, side, -0.25 + 0.45 * c, -0.6 + 0.32 * c, 0.48 - 0.14 * c);
    return pet > 0.25 ? "cheering up" : "hopeful: watching the pointer";
  }
  if (wist > 0.01) {
    look(w, f, f.topX, f.topY);
    w.gx *= 0.65 * wist;
    w.gy = 0.58 * (1 - wist) + w.gy * 0.65 * wist;
  } else {
    w.gx = reduced ? 0 : 0.08 * Math.sin(t * 0.45);
    w.gy = 0.58;
  }
  w.w = 0.94 + breath * 0.6;
  w.h = 0.96 - breath * 0.4;
  w.hop = 0.018;
  w.glow = reduced ? 0.72 : 0.72 + 0.04 * Math.sin(t * 1.1);
  w.lidTop = 0.26 - 0.06 * wist;
  w.lidBot = 0.04;
  w.lidTilt = 0.09;
  w.finL = -0.66 + finBreath * 0.5 + 0.1 * wist;
  w.finR = -0.6 + finBreath * 0.5 + 0.1 * wist;
  w.finSplay = 0.48;
  return "disappointed: challenge failed";
}

/** Writes the pointer-tracking, curious, or ring-inspection pose onto w. */
export function watchPose(w: Pose, f: EyeInput, still: number, perk: number, prox: number, reduced: boolean): string {
  look(w, f, f.pointerX, f.pointerY);
  const upFade = 1 - 0.45 * clamp01(-w.gy);
  const side = f.pointerX < f.cx ? -1 : 1;
  if (f.hoverRing) {
    w.w = 1.04 + 0.03 * prox;
    w.h = 0.98 + 0.02 * prox;
    w.tilt = 0.24 * side;
    w.hop = -0.024 - 0.012 * perk;
    w.glow = 1.2 + 0.12 * prox + 0.14 * perk;
    w.ring = Math.max(0.36, 0.44 * perk);
    w.lidTop = 0.11 * upFade;
    w.lidBot = 0.08;
    w.lidTilt = -0.24 * side;
    finsAsym(w, side, clamp(0.76 + 0.2 * perk, -1, 1), clamp(-0.18 + 0.72 * perk, -1, 1), 0.16 + 0.2 * perk);
    return "inspecting a ring";
  }
  if (still > 0.45) {
    const k = smooth((still - 0.45) / 0.36);
    const sway = !reduced && still > 1.75 ? 0.07 * Math.sin((still - 1.75) * 2.2) : 0;
    w.tilt = (0.28 * k + sway) * side;
    w.w = 1 + 0.04 * k + 0.03 * prox;
    w.h = 1 - 0.02 * k + 0.02 * prox;
    w.hop = -0.03 * k - 0.01 * perk;
    w.glow = 1 + 0.2 * k + 0.14 * prox + 0.14 * perk;
    w.ring = Math.max(0.26 * k, 0.3 * prox, 0.38 * perk);
    w.lidTop = 0.1 * k * upFade;
    w.lidBot = 0.05 * k;
    w.lidTilt = -(0.28 * k + sway) * side;
    finsAsym(w, side, clamp(0.84 * k + 0.2 * perk, -1, 1), clamp(-0.24 * k + 0.65 * perk, -1, 1), 0.26 * k + 0.18 * perk);
    return "curious";
  }
  const dx = clamp((f.pointerX - f.cx) / Math.max(1, f.L * 3), -1, 1);
  w.tilt = 0.15 * dx;
  w.w = 1 + 0.04 * prox + 0.04 * perk;
  w.h = 1 + 0.03 * prox + 0.04 * perk;
  w.hop = -0.024 * perk - 0.01 * prox;
  w.glow = 1 + 0.16 * prox + 0.18 * perk;
  w.ring = Math.max(0.28 * prox, 0.38 * perk);
  w.lidTop = 0.05 * prox * upFade;
  w.lidBot = 0.06 * prox;
  w.lidTilt = -0.16 * dx;
  w.finL = clamp(0.82 * perk + 0.34 * prox - 0.26 * dx, -1, 1);
  w.finR = clamp(0.82 * perk + 0.34 * prox + 0.26 * dx, -1, 1);
  w.finSplay = 0.24 * perk + 0.14 * prox;
  return "watching the pointer";
}

/** Writes the carry-tracking pose onto w. */
export function beadPose(w: Pose, f: EyeInput, bx: number, by: number): void {
  const side = bx < 0 ? -1 : 1;
  look(w, f, f.cx + bx, f.cy + by);
  w.tilt = 0.16 * side;
  w.w = 1.05;
  w.h = 1.04;
  w.hop = -0.018;
  w.glow = 1.16;
  w.ring = 0.28;
  w.lidTop = 0.08 * (1 - 0.45 * clamp01(-w.gy));
  w.lidBot = 0.05;
  w.lidTilt = -0.18 * side;
  w.finL = side < 0 ? 0.68 : 0.12;
  w.finR = side < 0 ? 0.12 : 0.68;
  w.finSplay = 0.18;
}

/** Writes the eager top-dial anticipation pose onto w. */
export function eagerPose(w: Pose, f: EyeInput, e: number): void {
  look(w, f, f.topX, f.topY);
  const pull = 1 - 0.45 * e;
  w.gx *= pull;
  w.gy *= pull;
  w.w = w.h = 1 + 0.09 * e;
  w.tilt = 0.08 * e * (f.topX < f.cx ? -1 : 1);
  w.hop = -0.018 * e;
  w.glow = 1 + 0.38 * e;
  w.ring = 0.68 * e;
  w.finL = w.finR = 0.92 * e;
  w.finSplay = -0.55 * e;
}
