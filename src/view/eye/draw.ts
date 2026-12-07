import { SOLARIZED } from "../../config";
import { TAU, clamp01, mix } from "../num";
import { IRIS, OUTLINE, RIM, type Pose, fit, glowPad, outline } from "./pose";

/** Drawing calls the eye needs; Pixi Graphics satisfies it. */
export interface Pen {
  ellipse(x: number, y: number, rx: number, ry: number): unknown;
  poly(points: number[]): unknown;
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number; cap?: "butt" | "round" | "square" }): unknown;
}

const HOT = mix(SOLARIZED.violet, SOLARIZED.base3, 0.42);
const CORE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.78);
const DEEP = mix(SOLARIZED.violet, 0x001c24, 0.52);
const BASE_LAYERS = [
  { sx: 1, sy: 1, pad: 1, color: SOLARIZED.violet, alpha: 0.16 },
  { sx: 1, sy: 1, pad: 0.48, color: SOLARIZED.violet, alpha: 0.3 },
  { sx: 1, sy: 1, pad: 0, color: SOLARIZED.violet, alpha: 1 },
] as const;
const ARC_LAYERS = [
  { sx: 0.72, sy: 0.68, color: HOT, alpha: 0.78 },
  { sx: 0.44, sy: 0.4, color: CORE, alpha: 0.72 },
] as const;
const WELL_LAYERS = [
  { sx: 0.86, sy: 0.86, color: HOT, alpha: 0.28 },
  { sx: 0.64, sy: 0.64, color: DEEP, alpha: 0.9 },
  { sx: 0.3, sy: 0.3, color: SOLARIZED.violet, alpha: 0.95 },
  { sx: 0.18, sy: 0.18, color: CORE, alpha: 0.95 },
] as const;
const HALO = 1.36;
const ARC_STEPS = 12;
const SHAPE = new Float64Array(OUTLINE);
const FILL = { color: 0, alpha: 1 };
const STROKE: { width: number; color: number; alpha: number; cap: "butt" | "round" } = { width: 1, color: 0, alpha: 1, cap: "round" };

function paint(color: number, alpha: number): typeof FILL {
  FILL.color = color;
  FILL.alpha = alpha;
  return FILL;
}

function line(width: number, color: number, alpha: number, cap: "butt" | "round" = "round"): typeof STROKE {
  STROKE.width = width;
  STROKE.color = color;
  STROKE.alpha = alpha;
  STROKE.cap = cap;
  return STROKE;
}

function drawArc(g: Pen, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, c: number, s: number, ax: number, ay: number): void {
  for (let i = 0; i <= ARC_STEPS; i++) {
    const a = a0 + ((a1 - a0) * i) / ARC_STEPS;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    const px = cx + (lx * c - ly * s) * ax;
    const py = cy + (lx * s + ly * c) * ay;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
}

/** Draws the lens eye: a dark astrolabe screen and a glowing clockwork pupil. */
export class EyeDraw {
  private readonly bufs = Array.from({ length: 9 }, () => new Array<number>(OUTLINE).fill(0));

  private fillShape(g: Pen, slot: number, p: Pose, sx: number, sy: number, pad: number, ix: number, iy: number, ax: number, ay: number, color: number, alpha: number): void {
    const buf = this.bufs[slot];
    outline(p, sx, sy, pad, SHAPE);
    for (let k = 0; k < OUTLINE; k += 2) {
      buf[k] = ix + SHAPE[k] * ax;
      buf[k + 1] = iy + SHAPE[k + 1] * ay;
    }
    g.poly(buf);
    g.fill(paint(color, Math.min(1, alpha)));
  }

  private drawReticle(g: Pen, cx: number, oy: number, ax: number, ay: number, L: number, phase: number, alpha: number): void {
    const hair = Math.max(0.65, L * 0.022);
    g.ellipse(cx, oy, 0.86 * ax, 0.86 * ay);
    g.stroke(line(hair, SOLARIZED.violet, 0.18 * alpha, "butt"));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const major = i % 3 === 0;
      const r0 = major ? 0.82 : 0.85;
      const r1 = major ? 0.95 : 0.91;
      g.moveTo(cx + ca * r0 * ax, oy + sa * r0 * ay);
      g.lineTo(cx + ca * r1 * ax, oy + sa * r1 * ay);
      g.stroke(line(major ? hair * 1.35 : hair * 0.9, major ? SOLARIZED.yellow : SOLARIZED.violet, (major ? 0.36 : 0.2) * alpha, "butt"));
    }
    for (let i = 0; i < 2; i++) {
      const a0 = phase * 0.45 + i * Math.PI;
      drawArc(g, cx, oy, 0.77, 0.77, a0, a0 + 0.72, 1, 0, ax, ay);
      g.stroke(line(hair * 1.15, i === 0 ? SOLARIZED.cyan : SOLARIZED.violet, 0.26 * alpha));
    }
  }

  draw(g: Pen, p: Pose, cx: number, cy: number, L: number, dark: boolean): void {
    const violet = SOLARIZED.violet;
    const oy = cy + p.hop * L;
    const ax = L * p.sx;
    const ay = L * p.sy;
    const glow = p.glow;
    const glowCap = Math.min(1, glow);
    g.ellipse(cx, oy, ax, ay);
    g.fill(paint(dark ? 0x001c24 : SOLARIZED.base02, 1));
    this.drawReticle(g, cx, oy, ax, ay, L, p.clock, 0.45 + 0.55 * glowCap);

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
    const shine = clamp01(1 - Math.abs(p.smile) * 2.5) * clamp01((p.h - 0.34) * 2.6) * glowCap;
    const coreBoost = 1 - shine;
    const bodyA = 0.35 + 0.65 * glowCap;

    if (p.ring > 0.01) {
      const k = Math.min(HALO, (RIM - Math.hypot(gx, gy)) / Math.max(rw, rh));
      const a = 0.62 * p.ring * glowCap * clamp01((k - 1.06) / 0.18);
      if (a > 0.01) {
        g.ellipse(ix, iy, rw * k * ax, rh * k * ay);
        g.stroke(line(Math.max(1, 0.045 * L), violet, a));
      }
    }
    for (let l = 0; l < BASE_LAYERS.length; l++) {
      const layer = BASE_LAYERS[l];
      const pad = layer.pad > 0 ? glowPad(p, layer.pad) : 0;
      const alpha = layer.pad > 0 ? layer.alpha * glow : bodyA;
      this.fillShape(g, l, p, layer.sx, layer.sy, pad, ix, iy, ax, ay, layer.color, alpha);
    }
    if (coreBoost > 0.02) {
      for (let l = 0; l < ARC_LAYERS.length; l++) {
        const layer = ARC_LAYERS[l];
        this.fillShape(g, 3 + l, p, layer.sx, layer.sy, 0, ix, iy, ax, ay, layer.color, layer.alpha * coreBoost * bodyA);
      }
    }
    if (shine > 0.02) {
      const rMin = Math.min(rw, rh);
      const strokeW = Math.max(0.75, 0.024 * L);
      const phase = p.clock;
      this.fillShape(g, 5, p, WELL_LAYERS[0].sx, WELL_LAYERS[0].sy, 0, ix, iy, ax, ay, WELL_LAYERS[0].color, WELL_LAYERS[0].alpha * shine);
      this.fillShape(g, 6, p, WELL_LAYERS[1].sx, WELL_LAYERS[1].sy, 0, ix, iy, ax, ay, WELL_LAYERS[1].color, WELL_LAYERS[1].alpha * shine);
      for (let i = 0; i < 3; i++) {
        const baseA = phase * 0.65 + (i / 3) * TAU;
        drawArc(g, ix, iy, rw * 0.72, rh * 0.72, baseA, baseA + 1.48, c, s, ax, ay);
        g.stroke(line(strokeW, CORE, 0.74 * shine));
        const gapA = baseA + 1.79;
        const cg = Math.cos(gapA);
        const sg = Math.sin(gapA);
        const x0 = cg * rw * 0.64;
        const y0 = sg * rh * 0.64;
        const x1 = cg * rw * 0.9;
        const y1 = sg * rh * 0.9;
        g.moveTo(ix + (x0 * c - y0 * s) * ax, iy + (x0 * s + y0 * c) * ay);
        g.lineTo(ix + (x1 * c - y1 * s) * ax, iy + (x1 * s + y1 * c) * ay);
        g.stroke(line(strokeW * 0.95, SOLARIZED.yellow, 0.85 * shine));
      }
      for (let i = 0; i < 2; i++) {
        const a0 = -phase * 1.15 + i * Math.PI;
        drawArc(g, ix, iy, rw * 0.44, rh * 0.44, a0, a0 + 1.05, c, s, ax, ay);
        g.stroke(line(strokeW * 0.95, SOLARIZED.cyan, 0.84 * shine));
      }
      this.fillShape(g, 7, p, WELL_LAYERS[2].sx, WELL_LAYERS[2].sy, 0, ix, iy, ax, ay, WELL_LAYERS[2].color, WELL_LAYERS[2].alpha * shine);
      this.fillShape(g, 8, p, WELL_LAYERS[3].sx, WELL_LAYERS[3].sy, 0, ix, iy, ax, ay, WELL_LAYERS[3].color, WELL_LAYERS[3].alpha * shine);

      const boost = 1 + 0.12 * clamp01(glow - 1);
      const lx = -0.34 * rw;
      const ly = -0.34 * rh;
      const r1 = 0.19 * rMin * boost;
      g.ellipse(ix + (lx * c - ly * s) * ax, iy + (lx * s + ly * c) * ay, r1 * ax, r1 * ay);
      g.fill(paint(SOLARIZED.base3, 0.92 * shine));
      const mx = 0.28 * rw;
      const my = 0.28 * rh;
      const r2 = 0.085 * rMin * boost;
      g.ellipse(ix + (mx * c - my * s) * ax, iy + (mx * s + my * c) * ay, r2 * ax, r2 * ay);
      g.fill(paint(SOLARIZED.base3, 0.55 * shine));
    }
    g.ellipse(cx, oy, ax, ay);
    g.stroke(line(1.2, violet, 0.6));
  }
}
