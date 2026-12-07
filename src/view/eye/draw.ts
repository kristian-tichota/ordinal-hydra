import { SOLARIZED } from "../../config";
import { mix } from "../num";
import type { Pose } from "./brain";

/** Drawing calls the eye needs; Pixi Graphics satisfies it. */
export interface Pen {
  ellipse(x: number, y: number, rx: number, ry: number): unknown;
  poly(points: number[]): unknown;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number }): unknown;
}

const N = 18;
const IRIS = 0.44;
const BAND = 0.46;
const HOT = mix(SOLARIZED.violet, SOLARIZED.base3, 0.45);
const CORE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.85);
const LAYERS = [
  { scale: 1.3, color: SOLARIZED.violet, alpha: 0.18 },
  { scale: 1.12, color: SOLARIZED.violet, alpha: 0.34 },
  { scale: 1, color: SOLARIZED.violet, alpha: 1 },
  { scale: 0.56, color: HOT, alpha: 1 },
  { scale: 0.24, color: CORE, alpha: 1 },
] as const;

/** Draws the lens eye: a dark screen and a glowing pupil that morphs between round, flat, and crescent. */
export class EyeDraw {
  private readonly bufs = LAYERS.map(() => new Array<number>(4 * (N + 1)).fill(0));

  draw(g: Pen, p: Pose, cx: number, cy: number, L: number, dark: boolean): void {
    const screen = dark ? 0x001c24 : SOLARIZED.base02;
    const violet = SOLARIZED.violet;
    const oy = cy + p.hop * L;
    const ax = L * p.sx;
    const ay = L * p.sy;
    g.ellipse(cx, oy, ax, ay);
    g.fill({ color: screen });

    const rw = IRIS * p.w;
    const rh = IRIS * Math.max(0.04, p.h);
    const smile = Math.max(-1, Math.min(1, p.smile));
    const up = Math.max(0, smile);
    const down = Math.max(0, -smile);
    const mid = rh * (1 - BAND / 2) * (down - up);
    const ix = cx + p.gx * ax;
    const iy = oy + (p.gy - mid * 0.8) * ay;
    const c = Math.cos(p.tilt);
    const s = Math.sin(p.tilt);
    const glow = p.glow;
    if (p.ring > 0.01) {
      const k = Math.min(1.55, (0.95 - Math.hypot(ix - cx, iy - oy) / L) / Math.max(rw, rh));
      g.ellipse(ix, iy, rw * k * ax, rh * k * ay);
      g.stroke({ width: Math.max(1, 0.05 * L), color: violet, alpha: 0.6 * p.ring * Math.min(1, glow) });
    }
    for (let l = 0; l < LAYERS.length; l++) {
      const { scale, color, alpha } = LAYERS[l];
      const buf = this.bufs[l];
      const w = rw * scale;
      const h = rh * scale;
      const dy = mid * (1 - scale);
      let k = 0;
      for (let i = 0; i <= N; i++) {
        const q = Math.PI - (Math.PI * i) / N;
        const x = Math.cos(q) * w;
        const y = -Math.sin(q) * h * (1 - down * (2 - BAND)) + dy;
        buf[k++] = ix + (x * c - y * s) * ax;
        buf[k++] = iy + (x * s + y * c) * ay;
      }
      for (let i = N; i >= 0; i--) {
        const q = Math.PI - (Math.PI * i) / N;
        const x = Math.cos(q) * w;
        const y = Math.sin(q) * h * (1 - up * (2 - BAND)) + dy;
        buf[k++] = ix + (x * c - y * s) * ax;
        buf[k++] = iy + (x * s + y * c) * ay;
      }
      g.poly(buf);
      g.fill({ color, alpha: Math.min(1, alpha * (l < 2 ? glow : 0.35 + 0.65 * glow)) });
    }
    const shine = Math.max(0, 1 - Math.abs(smile) * 2.5) * Math.min(1, (p.h - 0.3) * 2.5) * Math.min(1, glow);
    if (shine > 0.02) {
      const lx = -0.36 * rw;
      const ly = -0.4 * rh;
      g.ellipse(ix + (lx * c - ly * s) * ax, iy + (lx * s + ly * c) * ay, 0.17 * rw * ax, 0.17 * rw * ay);
      g.fill({ color: SOLARIZED.base3, alpha: 0.85 * shine });
      const mx = 0.3 * rw;
      const my = 0.3 * rh;
      g.ellipse(ix + (mx * c - my * s) * ax, iy + (mx * s + my * c) * ay, 0.08 * rw * ax, 0.08 * rw * ay);
      g.fill({ color: SOLARIZED.base3, alpha: 0.55 * shine });
    }
    g.ellipse(cx, oy, ax, ay);
    g.stroke({ width: 1.2, color: violet, alpha: 0.55 });
  }
}
