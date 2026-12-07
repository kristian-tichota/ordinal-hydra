import { SOLARIZED } from "../../config";
import { TAU, clamp, clamp01, mix, smooth } from "../num";
import { ARCH, BEND, IRIS, OUTLINE, type Pose, fit, glowPad, outline } from "./pose";

/** Drawing calls the eye needs; Pixi Graphics satisfies it. */
export interface Pen {
  ellipse(x: number, y: number, rx: number, ry: number): unknown;
  poly(points: number[]): unknown;
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number; cap?: "butt" | "round" | "square" }): unknown;
}

const SCREEN_DARK = 0x001c24;
const WELL_DARK = mix(SCREEN_DARK, 0x000000, 0.32);
const RETICLE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.24);
const HOT = mix(SOLARIZED.violet, SOLARIZED.base3, 0.42);
const CORE = mix(SOLARIZED.violet, SOLARIZED.base3, 0.78);
const DEEP = mix(SOLARIZED.violet, SCREEN_DARK, 0.52);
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
  { sx: 0.64, sy: 0.64, color: DEEP, alpha: 0.92 },
  { sx: 0.3, sy: 0.3, color: SOLARIZED.violet, alpha: 0.95 },
  { sx: 0.18, sy: 0.18, color: CORE, alpha: 0.95 },
] as const;
const HALO = 1.46;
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

function drawArc(g: Pen, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, c: number, s: number, ax: number, ay: number, steps = ARC_STEPS): void {
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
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

  private drawReticle(g: Pen, cx: number, oy: number, ax: number, ay: number, L: number, phase: number, alpha: number, dark: boolean): void {
    const hair = Math.max(0.65, L * 0.022);
    g.ellipse(cx, oy, 0.86 * ax, 0.86 * ay);
    g.stroke(line(hair, RETICLE, 0.24 * alpha, "butt"));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const major = i % 3 === 0;
      const r0 = major ? 0.82 : 0.85;
      const r1 = major ? 0.95 : 0.91;
      g.moveTo(cx + ca * r0 * ax, oy + sa * r0 * ay);
      g.lineTo(cx + ca * r1 * ax, oy + sa * r1 * ay);
      g.stroke(line(major ? hair * 1.35 : hair * 0.9, major ? SOLARIZED.yellow : RETICLE, (major ? 0.42 : 0.26) * alpha, "butt"));
    }
    for (let i = 0; i < 2; i++) {
      const a0 = phase * 0.45 + i * Math.PI;
      drawArc(g, cx, oy, 0.77, 0.77, a0, a0 + 0.72, 1, 0, ax, ay);
      g.stroke(line(hair * 1.15, i === 0 ? SOLARIZED.cyan : RETICLE, (i === 0 ? 0.3 : 0.32) * alpha));
    }
    drawArc(g, cx, oy, 0.9, 0.9, -2.42, -1.72, 1, 0, ax, ay);
    g.stroke(line(hair * 1.2, SOLARIZED.base3, dark ? 0.11 : 0.14));
  }

  private drawHalo(g: Pen, ix: number, iy: number, rw: number, rh: number, k: number, c: number, s: number, ax: number, ay: number, strokeW: number, phase: number, alpha: number): void {
    drawArc(g, ix, iy, rw * k, rh * k, 0, TAU, c, s, ax, ay, 32);
    g.stroke(line(strokeW * 0.75, SOLARIZED.violet, 0.35 * alpha, "butt"));
    const spin = -phase * 0.8;
    for (let i = 0; i < 4; i++) {
      const a0 = spin + (i / 4) * TAU;
      drawArc(g, ix, iy, rw * k, rh * k, a0, a0 + 0.92, c, s, ax, ay);
      g.stroke(line(strokeW, HOT, 0.78 * alpha));
      const ta = a0 + 1.245;
      const ct = Math.cos(ta);
      const st = Math.sin(ta);
      const x0 = ct * rw * k * 0.91;
      const y0 = st * rh * k * 0.91;
      const x1 = ct * rw * k;
      const y1 = st * rh * k;
      g.moveTo(ix + (x0 * c - y0 * s) * ax, iy + (x0 * s + y0 * c) * ay);
      g.lineTo(ix + (x1 * c - y1 * s) * ax, iy + (x1 * s + y1 * c) * ay);
      g.stroke(line(strokeW * 0.9, SOLARIZED.yellow, 0.75 * alpha));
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
    g.fill(paint(dark ? SCREEN_DARK : SOLARIZED.base02, 1));
    g.ellipse(cx, oy, 0.8 * ax, 0.8 * ay);
    g.fill(paint(dark ? WELL_DARK : SOLARIZED.base03, dark ? 0.55 : 0.65));
    this.drawReticle(g, cx, oy, ax, ay, L, p.clock, 0.45 + 0.55 * glowCap, dark);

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
    const sm = clamp(p.smile, -1, 1);
    const rw = IRIS * p.w;
    const rh = IRIS * Math.max(0.06, p.h);
    const rhEff = rh * (1 - (1 - ARCH) * Math.abs(sm));
    const c = Math.cos(p.tilt);
    const s = Math.sin(p.tilt);
    const open = smooth((0.46 - Math.abs(sm)) / 0.24) * smooth((p.h - 0.22) / 0.24);
    const bodyA = 0.35 + 0.65 * glowCap;
    const irisA = open * (0.45 + 0.55 * glowCap);
    const arcA = (1 - open) * (1 - open) * bodyA;
    const cyOff = -0.25 * sm * BEND * rw;
    const hx = gx - cyOff * s;
    const hy = gy + cyOff * c;
    const ox = cx + hx * ax;
    const oyIris = oy + hy * ay;

    if (p.ring > 0.01 && open > 0.02) {
      const haloW = Math.max(0.85, 0.032 * L);
      const haloLimit = 0.815 - (0.5 * haloW) / Math.max(1, Math.min(ax, ay));
      const k = Math.min(HALO, (haloLimit - Math.hypot(hx, hy)) / Math.max(rw, rhEff));
      const a = p.ring * open * glowCap * clamp01((k - 1.05) / 0.16);
      if (a > 0.01) this.drawHalo(g, ox, oyIris, rw, rhEff, k, c, s, ax, ay, haloW, p.clock, a);
    }
    for (let l = 0; l < BASE_LAYERS.length; l++) {
      const layer = BASE_LAYERS[l];
      const pad = layer.pad > 0 ? glowPad(p, layer.pad) : 0;
      const alpha = layer.pad > 0 ? layer.alpha * glow : bodyA;
      this.fillShape(g, l, p, layer.sx, layer.sy, pad, ix, iy, ax, ay, layer.color, alpha);
    }
    if (arcA > 0.02) {
      for (let l = 0; l < ARC_LAYERS.length; l++) {
        const layer = ARC_LAYERS[l];
        this.fillShape(g, 3 + l, p, layer.sx, layer.sy, 0, ix, iy, ax, ay, layer.color, layer.alpha * arcA);
      }
    }
    if (irisA > 0.02) {
      const rMin = Math.min(rw, rhEff);
      const strokeW = Math.max(0.75, 0.024 * L);
      const phase = p.clock;
      const clockA = irisA;
      this.fillShape(g, 5, p, WELL_LAYERS[0].sx, WELL_LAYERS[0].sy, 0, ix, iy, ax, ay, WELL_LAYERS[0].color, WELL_LAYERS[0].alpha * irisA);
      this.fillShape(g, 6, p, WELL_LAYERS[1].sx, WELL_LAYERS[1].sy, 0, ix, iy, ax, ay, WELL_LAYERS[1].color, WELL_LAYERS[1].alpha * irisA);
      for (let i = 0; i < 3; i++) {
        const baseA = phase * 0.65 + (i / 3) * TAU;
        drawArc(g, ox, oyIris, rw * 0.72, rhEff * 0.72, baseA, baseA + 1.48, c, s, ax, ay);
        g.stroke(line(strokeW, CORE, 0.76 * clockA));
        const gapA = baseA + 1.79;
        const cg = Math.cos(gapA);
        const sg = Math.sin(gapA);
        const x0 = cg * rw * 0.64;
        const y0 = sg * rhEff * 0.64;
        const x1 = cg * rw * 0.9;
        const y1 = sg * rhEff * 0.9;
        g.moveTo(ox + (x0 * c - y0 * s) * ax, oyIris + (x0 * s + y0 * c) * ay);
        g.lineTo(ox + (x1 * c - y1 * s) * ax, oyIris + (x1 * s + y1 * c) * ay);
        g.stroke(line(strokeW * 0.95, SOLARIZED.yellow, 0.86 * clockA));
      }
      for (let i = 0; i < 2; i++) {
        const a0 = -phase * 1.15 + i * Math.PI;
        drawArc(g, ox, oyIris, rw * 0.44, rhEff * 0.44, a0, a0 + 1.05, c, s, ax, ay);
        g.stroke(line(strokeW * 0.95, SOLARIZED.cyan, 0.86 * clockA));
      }
      const spark = clamp01(glow - 1);
      const coreScale = 1 + 0.16 * spark;
      this.fillShape(g, 7, p, WELL_LAYERS[2].sx * coreScale, WELL_LAYERS[2].sy * coreScale, 0, ix, iy, ax, ay, WELL_LAYERS[2].color, WELL_LAYERS[2].alpha * irisA);
      this.fillShape(g, 8, p, WELL_LAYERS[3].sx * coreScale, WELL_LAYERS[3].sy * coreScale, 0, ix, iy, ax, ay, WELL_LAYERS[3].color, WELL_LAYERS[3].alpha * irisA);

      const boost = 1 + 0.16 * spark;
      const lx = -0.33 * rw;
      const ly = -0.33 * rhEff;
      const r1 = 0.175 * rMin * boost;
      g.ellipse(ox + (lx * c - ly * s) * ax, oyIris + (lx * s + ly * c) * ay, r1 * ax, r1 * ay);
      g.fill(paint(SOLARIZED.base3, 0.94 * clockA));
      const mx = 0.28 * rw;
      const my = 0.28 * rhEff;
      const r2 = 0.08 * rMin * boost;
      g.ellipse(ox + (mx * c - my * s) * ax, oyIris + (mx * s + my * c) * ay, r2 * ax, r2 * ay);
      g.fill(paint(SOLARIZED.base3, 0.58 * clockA));
    }
    g.ellipse(cx, oy, ax, ay);
    g.stroke(line(Math.max(1.15, 0.052 * L), violet, 0.56 + 0.18 * clamp01(glow - 0.5)));
  }
}
