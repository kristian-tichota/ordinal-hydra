import { SOLARIZED } from "../../config";
import { clamp01, mix } from "../num";
import { IRIS, OUTLINE, RIM, type Pose, fit, glowPad, outline } from "./pose";

/** Drawing calls the eye needs; Pixi Graphics satisfies it. */
export interface Pen {
  ellipse(x: number, y: number, rx: number, ry: number): unknown;
  poly(points: number[]): unknown;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number }): unknown;
}

const HOT = mix(SOLARIZED.violet, SOLARIZED.base3, 0.42);
const CORE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.78);
const LAYERS = [
  { sx: 1, sy: 1, pad: 1, color: SOLARIZED.violet, alpha: 0.16, boost: 0 },
  { sx: 1, sy: 1, pad: 0.48, color: SOLARIZED.violet, alpha: 0.3, boost: 0 },
  { sx: 1, sy: 1, pad: 0, color: SOLARIZED.violet, alpha: 1, boost: 0 },
  { sx: 0.72, sy: 0.68, pad: 0, color: HOT, alpha: 0.58, boost: 0.22 },
  { sx: 0.44, sy: 0.4, pad: 0, color: CORE, alpha: 0.34, boost: 0.4 },
] as const;
const HALO = 1.34;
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

/** Draws the lens eye: a dark screen and a glowing pupil that morphs its shape. */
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
    const rw = IRIS * p.w;
    const rh = IRIS * Math.max(0.06, p.h);
    const c = Math.cos(p.tilt);
    const s = Math.sin(p.tilt);
    const glow = p.glow;
    const glowCap = Math.min(1, glow);
    const shine = clamp01(1 - Math.abs(p.smile) * 2.5) * clamp01((p.h - 0.34) * 2.6) * glowCap;
    const coreBoost = 1 - shine;
    const bodyA = 0.35 + 0.65 * glowCap;

    if (p.ring > 0.01) {
      const k = Math.min(HALO, (RIM - Math.hypot(gx, gy)) / Math.max(rw, rh));
      const a = 0.56 * p.ring * glowCap * clamp01((k - 1.06) / 0.18);
      if (a > 0.01) {
        g.ellipse(ix, iy, rw * k * ax, rh * k * ay);
        g.stroke(line(Math.max(1, 0.048 * L), violet, a));
      }
    }
    for (let l = 0; l < LAYERS.length; l++) {
      const layer = LAYERS[l];
      const buf = this.bufs[l];
      const pad = layer.pad > 0 ? glowPad(p, layer.pad) : 0;
      outline(p, layer.sx, layer.sy, pad, SHAPE);
      for (let k = 0; k < OUTLINE; k += 2) {
        buf[k] = ix + SHAPE[k] * ax;
        buf[k + 1] = iy + SHAPE[k + 1] * ay;
      }
      g.poly(buf);
      const alpha = layer.pad > 0 ? layer.alpha * glow : (layer.alpha + layer.boost * coreBoost) * bodyA;
      g.fill(paint(layer.color, Math.min(1, alpha)));
    }
    if (shine > 0.02) {
      const rMin = Math.min(rw, rh);
      const boost = 1 + 0.12 * clamp01(glow - 1);
      const lx = -0.32 * rw;
      const ly = -0.32 * rh;
      const r1 = 0.21 * rMin * boost;
      g.ellipse(ix + (lx * c - ly * s) * ax, iy + (lx * s + ly * c) * ay, r1 * ax, r1 * ay);
      g.fill(paint(SOLARIZED.base3, 0.92 * shine));
      const mx = 0.28 * rw;
      const my = 0.28 * rh;
      const r2 = 0.095 * rMin * boost;
      g.ellipse(ix + (mx * c - my * s) * ax, iy + (mx * s + my * c) * ay, r2 * ax, r2 * ay);
      g.fill(paint(SOLARIZED.base3, 0.55 * shine));
    }
    g.ellipse(cx, oy, ax, ay);
    g.stroke(line(1.2, violet, 0.56));
  }
}
