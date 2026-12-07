import { SOLARIZED } from "../../config";
import { clamp01, mix } from "../num";
import { GLOW, IRIS, OUTLINE, type Pose, fit, lift, outline } from "./pose";

/** Drawing calls the eye needs; Pixi Graphics satisfies it. */
export interface Pen {
  ellipse(x: number, y: number, rx: number, ry: number): unknown;
  poly(points: number[]): unknown;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number }): unknown;
}

const HOT = mix(SOLARIZED.violet, SOLARIZED.base3, 0.45);
const CORE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.85);
const LAYERS = [
  { scale: GLOW, color: SOLARIZED.violet, alpha: 0.18 },
  { scale: 1.12, color: SOLARIZED.violet, alpha: 0.34 },
  { scale: 1, color: SOLARIZED.violet, alpha: 1 },
  { scale: 0.56, color: HOT, alpha: 1 },
  { scale: 0.24, color: CORE, alpha: 1 },
] as const;
const HALO = 1.55;
const SHAPE = new Float64Array(OUTLINE);
const FILL = { color: 0, alpha: 1 };
const STROKE = { width: 1, color: 0, alpha: 1 };

function paint(color: number, alpha: number): typeof FILL {
  FILL.color = color;
  FILL.alpha = alpha;
  return FILL;
}

function line(width: number, color: number, alpha: number): typeof STROKE {
  STROKE.width = width;
  STROKE.color = color;
  STROKE.alpha = alpha;
  return STROKE;
}

/** Draws the lens eye: a dark screen and a glowing pupil that morphs between round, flat, and crescent. */
export class EyeDraw {
  private readonly bufs = LAYERS.map(() => new Array<number>(OUTLINE).fill(0));

  draw(g: Pen, p: Pose, cx: number, cy: number, L: number, dark: boolean): void {
    const violet = SOLARIZED.violet;
    const oy = cy + p.hop * L;
    const ax = L * p.sx;
    const ay = L * p.sy;
    g.ellipse(cx, oy, ax, ay);
    g.fill(paint(dark ? 0x001c24 : SOLARIZED.base02, 1));

    let gx = p.gx;
    let gy = p.gy;
    const m = Math.hypot(gx, gy);
    if (m > 1e-6) {
      const k = Math.min(1, fit(p, gx / m, gy / m) / m);
      gx *= k;
      gy *= k;
    }
    const ix = cx + gx * ax;
    const iy = oy + gy * ay;
    const up = lift(p);
    const px = ix;
    const py = iy + up * ay;
    const rw = IRIS * p.w;
    const rh = IRIS * Math.max(0.04, p.h);
    const c = Math.cos(p.tilt);
    const s = Math.sin(p.tilt);
    const glow = p.glow;
    if (p.ring > 0.01) {
      const k = Math.min(HALO, (0.95 - Math.hypot(gx, gy + up)) / Math.max(rw, rh));
      const a = 0.6 * p.ring * Math.min(1, glow) * clamp01((k - 1.05) / 0.2);
      if (a > 0.01) {
        g.ellipse(px, py, rw * k * ax, rh * k * ay);
        g.stroke(line(Math.max(1, 0.05 * L), violet, a));
      }
    }
    for (let l = 0; l < LAYERS.length; l++) {
      const layer = LAYERS[l];
      const buf = this.bufs[l];
      outline(p, layer.scale, SHAPE);
      for (let k = 0; k < OUTLINE; k += 2) {
        buf[k] = ix + SHAPE[k] * ax;
        buf[k + 1] = iy + SHAPE[k + 1] * ay;
      }
      g.poly(buf);
      g.fill(paint(layer.color, Math.min(1, layer.alpha * (l < 2 ? glow : 0.35 + 0.65 * glow))));
    }
    const smile = Math.abs(p.smile);
    const shine = Math.max(0, 1 - smile * 2.5) * Math.min(1, (p.h - 0.3) * 2.5) * Math.min(1, glow);
    if (shine > 0.02) {
      const lx = -0.36 * rw;
      const ly = -0.4 * rh;
      g.ellipse(px + (lx * c - ly * s) * ax, py + (lx * s + ly * c) * ay, 0.17 * rw * ax, 0.17 * rw * ay);
      g.fill(paint(SOLARIZED.base3, 0.85 * shine));
      const mx = 0.3 * rw;
      const my = 0.3 * rh;
      g.ellipse(px + (mx * c - my * s) * ax, py + (mx * s + my * c) * ay, 0.08 * rw * ax, 0.08 * rw * ay);
      g.fill(paint(SOLARIZED.base3, 0.55 * shine));
    }
    g.ellipse(cx, oy, ax, ay);
    g.stroke(line(1.2, violet, 0.55));
  }
}
