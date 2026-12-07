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
const HOOD_DARK = mix(SOLARIZED.base02, SOLARIZED.violet, 0.22);
const HOOD_LIGHT = mix(SOLARIZED.base02, SOLARIZED.violet, 0.3);
const HOOD_RIB = mix(SOLARIZED.base01, SOLARIZED.violet, 0.34);
const FIN_DARK = mix(SOLARIZED.base02, SOLARIZED.violet, 0.42);
const FIN_LIGHT = mix(SOLARIZED.base2, SOLARIZED.violet, 0.48);
const FIN_EDGE_LIGHT = mix(SOLARIZED.violet, SOLARIZED.base02, 0.28);
const FIN_TIP_LIGHT = mix(SOLARIZED.yellow, SOLARIZED.orange, 0.35);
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
const HOOD_R = 0.985;
const HOOD_ARC = 16;
const HOOD_EDGE = 14;
const HOOD_PTS = 2 * (HOOD_ARC + HOOD_EDGE);
const FIN_STEPS = 6;
const FIN_PTS = 2 * (2 * FIN_STEPS + 1);
const FIN_BETA_MIN = 0.16;
const FIN_BETA_MAX = Math.PI * 0.5 - 0.16;
const FIN_PIVOT_BETA = 0.32;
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
  private readonly topHood = new Array<number>(HOOD_PTS).fill(0);
  private readonly botHood = new Array<number>(HOOD_PTS).fill(0);
  private readonly finLBuf = new Array<number>(FIN_PTS).fill(0);
  private readonly finRBuf = new Array<number>(FIN_PTS).fill(0);
  private readonly finSpineX = new Float64Array(FIN_STEPS + 1);
  private readonly finSpineY = new Float64Array(FIN_STEPS + 1);
  private readonly finOutX = new Float64Array(FIN_STEPS + 1);
  private readonly finOutY = new Float64Array(FIN_STEPS + 1);
  private readonly finInX = new Float64Array(FIN_STEPS + 1);
  private readonly finInY = new Float64Array(FIN_STEPS + 1);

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

  private fillHood(g: Pen, buf: number[], isTop: boolean, yMid: number, yEnd: number, ct: number, st: number, cx: number, oy: number, ax: number, ay: number, color: number): void {
    const phi = Math.asin(clamp(yEnd / HOOD_R, -1, 1));
    const a0 = isTop ? -Math.PI - phi : phi;
    const a1 = isTop ? phi : Math.PI - phi;
    const xEnd = Math.sqrt(Math.max(0, HOOD_R * HOOD_R - yEnd * yEnd));
    let idx = 0;
    for (let i = 0; i <= HOOD_ARC; i++) {
      const a = a0 + ((a1 - a0) * i) / HOOD_ARC;
      const lx = Math.cos(a) * HOOD_R;
      const ly = Math.sin(a) * HOOD_R;
      buf[idx++] = cx + (lx * ct - ly * st) * ax;
      buf[idx++] = oy + (lx * st + ly * ct) * ay;
    }
    for (let j = 1; j < HOOD_EDGE; j++) {
      const u = j / HOOD_EDGE;
      const s = isTop ? 1 - 2 * u : -1 + 2 * u;
      const lx = s * xEnd;
      const ly = yMid + (yEnd - yMid) * s * s;
      buf[idx++] = cx + (lx * ct - ly * st) * ax;
      buf[idx++] = oy + (lx * st + ly * ct) * ay;
    }
    g.poly(buf);
    g.fill(paint(color, 0.98));
  }

  private strokeHoodEdge(g: Pen, yMid: number, yEnd: number, ct: number, st: number, cx: number, oy: number, ax: number, ay: number, sLim = 1): void {
    const xEnd = Math.sqrt(Math.max(0, HOOD_R * HOOD_R - yEnd * yEnd));
    for (let j = 0; j <= HOOD_EDGE; j++) {
      const s = (-1 + (2 * j) / HOOD_EDGE) * sLim;
      const lx = s * xEnd;
      const ly = yMid + (yEnd - yMid) * s * s;
      const px = cx + (lx * ct - ly * st) * ax;
      const py = oy + (lx * st + ly * ct) * ay;
      if (j === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
  }

  private drawShutters(g: Pen, p: Pose, cx: number, oy: number, ax: number, ay: number, L: number, glowCap: number, dark: boolean): void {
    const t = clamp01(p.lidTop);
    const b = clamp01(p.lidBot);
    if (t <= 0.005 && b <= 0.005) return;
    const tilt = clamp(p.lidTilt, -0.45, 0.45);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const sum = t + b;
    const close = smooth((sum - 0.52) / 0.44);
    const warmGate = 1 - smooth(t / 0.25);
    const seamK = sum >= 0.92 ? smooth((sum - 0.92) / 0.08) : 0;
    const fillCol = dark ? HOOD_DARK : HOOD_LIGHT;
    const rimW = Math.max(0.75, 0.036 * L);
    const ribW = Math.max(0.55, 0.02 * L);
    const seamGlowW = Math.max(1.1, 0.08 * L);
    const seamCoreW = Math.max(0.65, 0.035 * L);
    const rimLim = 0.995;
    const seamLim = 0.988;
    const rimA = (0.52 + 0.36 * glowCap) * (1 - seamK);

    const yMeet = sum > 1 ? clamp((HOOD_R * (t - b)) / sum, -HOOD_R + 0.005, HOOD_R - 0.005) : 0;
    const openSagTop = 0.14 * HOOD_R * Math.sin(Math.PI * clamp01(t / 0.65));
    const sagTop = (1 - close) * openSagTop - close * (0.04 * HOOD_R);
    const openSagBot = warmGate * (0.19 * HOOD_R * Math.sin(Math.PI * clamp01(b / 0.65))) - (1 - warmGate) * (0.11 * HOOD_R * Math.sin(Math.PI * clamp01(b / 0.65)));
    const rawSagBot = (1 - close) * openSagBot - close * (0.04 * HOOD_R);
    const sagBot = t > 0.005 && b > 0.005 ? Math.min(rawSagBot, sagTop) : rawSagBot;

    let yMidTop = -HOOD_R;
    let yEndTop = -HOOD_R;
    if (t > 0.005) {
      yMidTop = sum > 1 ? yMeet : clamp(-HOOD_R + 2 * HOOD_R * t, -HOOD_R + 0.005, HOOD_R - 0.005);
      yEndTop = clamp(yMidTop + sagTop, -HOOD_R + 0.005, HOOD_R - 0.005);
      this.fillHood(g, this.topHood, true, yMidTop, yEndTop, ct, st, cx, oy, ax, ay, fillCol);
      if (t > 0.12) {
        const yRibMid = clamp(yMidTop - 0.08 * HOOD_R, -HOOD_R + 0.01, HOOD_R - 0.01);
        const yRibEnd = clamp(yEndTop - 0.06 * HOOD_R, -HOOD_R + 0.01, HOOD_R - 0.01);
        this.strokeHoodEdge(g, yRibMid, yRibEnd, ct, st, cx, oy, ax, ay, rimLim);
        g.stroke(line(ribW, HOOD_RIB, 0.32, "butt"));
      }
      if (rimA > 0.01) {
        this.strokeHoodEdge(g, yMidTop, yEndTop, ct, st, cx, oy, ax, ay, rimLim);
        g.stroke(line(rimW, HOT, rimA, "butt"));
      }
    }

    let yMidBot = HOOD_R;
    let yEndBot = HOOD_R;
    if (b > 0.005) {
      yMidBot = sum > 1 ? yMeet : clamp(HOOD_R - 2 * HOOD_R * b, -HOOD_R + 0.005, HOOD_R - 0.005);
      yEndBot = clamp(yMidBot + sagBot, -HOOD_R + 0.005, HOOD_R - 0.005);
      this.fillHood(g, this.botHood, false, yMidBot, yEndBot, ct, st, cx, oy, ax, ay, fillCol);
      if (b > 0.12) {
        const yRibMid = clamp(yMidBot + 0.08 * HOOD_R, -HOOD_R + 0.01, HOOD_R - 0.01);
        const yRibEnd = clamp(yEndBot + 0.06 * HOOD_R, -HOOD_R + 0.01, HOOD_R - 0.01);
        this.strokeHoodEdge(g, yRibMid, yRibEnd, ct, st, cx, oy, ax, ay, rimLim);
        g.stroke(line(ribW, HOOD_RIB, 0.32, "butt"));
      }
      if (rimA > 0.01) {
        this.strokeHoodEdge(g, yMidBot, yEndBot, ct, st, cx, oy, ax, ay, rimLim);
        g.stroke(line(rimW, HOT, rimA, "butt"));
      }
    }

    if (seamK > 0.01) {
      const ySeamMid = 0.5 * (yMidTop + yMidBot);
      const ySeamEnd = 0.5 * (yEndTop + yEndBot);
      const seamA = (0.45 + 0.55 * glowCap) * seamK;
      this.strokeHoodEdge(g, ySeamMid, ySeamEnd, ct, st, cx, oy, ax, ay, seamLim);
      g.stroke(line(seamGlowW, SOLARIZED.violet, 0.3 * seamA, "butt"));
      this.strokeHoodEdge(g, ySeamMid, ySeamEnd, ct, st, cx, oy, ax, ay, seamLim);
      g.stroke(line(seamCoreW, CORE, 0.78 * seamA, "butt"));
    }
  }

  private clampFinPt(px: number, py: number, cx: number, cy: number, side: number, rLo: number, rHi: number, outX: Float64Array, outY: Float64Array, i: number): void {
    const mx = (px - cx) * side;
    const my = py - cy;
    const r = clamp(Math.hypot(mx, my), rLo, rHi);
    const beta = clamp(Math.atan2(my, mx) + Math.PI * 0.5, FIN_BETA_MIN, FIN_BETA_MAX);
    const a = -Math.PI * 0.5 + side * beta;
    outX[i] = cx + Math.cos(a) * r;
    outY[i] = cy + Math.sin(a) * r;
  }

  private drawFin(g: Pen, buf: number[], side: number, lift: number, splay: number, cx: number, cy: number, L: number, cR: number, rMax: number, glow: number, glowCap: number, dark: boolean): void {
    const band = Math.max(2, rMax - cR);
    const rLo = cR + 0.35;
    const rHi = Math.max(rLo + 0.5, rMax - 0.2);
    const pLift = clamp01((lift + 1) * 0.5);
    const r0 = Math.min(rHi - 0.35, cR + 0.6);
    const rTip = clamp(cR + band * (0.18 + 0.76 * Math.pow(pLift, 0.88)), rLo + 0.5, rHi);
    const betaTip = clamp(1.26 - 0.8 * smooth(pLift) + 0.24 * clamp(splay, -1, 1) * (0.2 + 0.8 * pLift), 0.36, 1.32);

    for (let i = 0; i <= FIN_STEPS; i++) {
      const u = i / FIN_STEPS;
      const archR = Math.sin(Math.PI * u) * band * (0.06 + 0.08 * pLift);
      const r = clamp(r0 + (rTip - r0) * Math.pow(u, 0.85) + archR, rLo, rHi);
      const beta = clamp(FIN_PIVOT_BETA + (betaTip - FIN_PIVOT_BETA) * Math.pow(u, 1.08), FIN_BETA_MIN, FIN_BETA_MAX);
      const a = -Math.PI * 0.5 + side * beta;
      this.finSpineX[i] = cx + Math.cos(a) * r;
      this.finSpineY[i] = cy + Math.sin(a) * r;
    }

    const wMax = clamp(Math.min(band * 0.21, L * 0.18), 0.9, 4.4);
    for (let i = 0; i <= FIN_STEPS; i++) {
      const i0 = i > 0 ? i - 1 : 0;
      const i1 = i < FIN_STEPS ? i + 1 : FIN_STEPS;
      const tx = this.finSpineX[i1] - this.finSpineX[i0];
      const ty = this.finSpineY[i1] - this.finSpineY[i0];
      const len = Math.hypot(tx, ty) || 1;
      const nx = (ty / len) * side;
      const ny = (-tx / len) * side;
      const u = i / FIN_STEPS;
      const env = 1 - u;
      const bulge = Math.sin(Math.PI * Math.pow(u, 0.62));
      const wOut = i === FIN_STEPS ? 0 : wMax * (0.48 * env + 0.66 * bulge * (1 - 0.35 * u));
      const wIn = i === FIN_STEPS ? 0 : wMax * (0.34 * env + 0.28 * bulge * (1 - 0.52 * u));
      const sx = this.finSpineX[i];
      const sy = this.finSpineY[i];
      this.clampFinPt(sx + nx * wOut, sy + ny * wOut, cx, cy, side, rLo, rHi, this.finOutX, this.finOutY, i);
      this.clampFinPt(sx - nx * wIn, sy - ny * wIn, cx, cy, side, rLo, rHi, this.finInX, this.finInY, i);
    }

    let idx = 0;
    for (let i = 0; i <= FIN_STEPS; i++) {
      buf[idx++] = this.finOutX[i];
      buf[idx++] = this.finOutY[i];
    }
    for (let i = FIN_STEPS - 1; i >= 0; i--) {
      buf[idx++] = this.finInX[i];
      buf[idx++] = this.finInY[i];
    }
    g.poly(buf);
    g.fill(paint(dark ? FIN_DARK : FIN_LIGHT, 0.96));

    const brassW = clamp(L * 0.052, 0.75, 1.55);
    const edgeW = clamp(L * 0.036, 0.55, 1.1);
    for (let i = 0; i <= FIN_STEPS; i++) {
      if (i === 0) g.moveTo(this.finOutX[i], this.finOutY[i]);
      else g.lineTo(this.finOutX[i], this.finOutY[i]);
    }
    g.stroke(line(brassW, SOLARIZED.yellow, 0.86 + 0.12 * glowCap));

    for (let i = 0; i <= FIN_STEPS; i++) {
      if (i === 0) g.moveTo(this.finInX[i], this.finInY[i]);
      else g.lineTo(this.finInX[i], this.finInY[i]);
    }
    const innerCol = dark ? (pLift > 0.55 ? CORE : HOT) : FIN_EDGE_LIGHT;
    const innerA = dark ? 0.36 + 0.48 * pLift * glowCap : 0.56 + 0.34 * pLift * glowCap;
    g.stroke(line(edgeW, innerCol, innerA));

    const mid = 3;
    const t0x = this.finInX[mid] + (this.finOutX[mid] - this.finInX[mid]) * 0.15;
    const t0y = this.finInY[mid] + (this.finOutY[mid] - this.finInY[mid]) * 0.15;
    const t1x = this.finInX[mid] + (this.finOutX[mid] - this.finInX[mid]) * 0.85;
    const t1y = this.finInY[mid] + (this.finOutY[mid] - this.finInY[mid]) * 0.85;
    g.moveTo(t0x, t0y);
    g.lineTo(t1x, t1y);
    g.stroke(line(edgeW * 0.85, dark ? SOLARIZED.yellow : FIN_EDGE_LIGHT, 0.6 + 0.3 * pLift));

    const aPivot = -Math.PI * 0.5 + side * FIN_PIVOT_BETA;
    const pinR = clamp(Math.min(L * 0.088, band * 0.24), 0.9, 2.3);
    const pinDist = clamp(cR + Math.min(0.85, pinR * 0.42), rLo, rHi);
    const px = cx + Math.cos(aPivot) * pinDist;
    const py = cy + Math.sin(aPivot) * pinDist;
    g.ellipse(px, py, pinR, pinR);
    g.fill(paint(dark ? SOLARIZED.base03 : SOLARIZED.base3, 0.96));
    g.ellipse(px, py, pinR, pinR);
    g.stroke(line(clamp(L * 0.044, 0.65, 1.25), SOLARIZED.yellow, 0.94));
    const dotR = pinR * 0.48;
    const dotCol = dark ? (pLift > 0.35 ? CORE : SOLARIZED.violet) : pLift > 0.35 ? FIN_EDGE_LIGHT : SOLARIZED.violet;
    g.ellipse(px, py, dotR, dotR);
    g.fill(paint(dotCol, 0.94));

    if (glow > 1.1 && pLift > 0.45) {
      const tipR = clamp(L * 0.04, 0.55, 1.2);
      g.ellipse(this.finOutX[FIN_STEPS], this.finOutY[FIN_STEPS], tipR, tipR);
      g.fill(paint(dark ? SOLARIZED.yellow : FIN_TIP_LIGHT, clamp01((glow - 1.05) * 1.6) * 0.92));
    }
  }

  private drawFins(g: Pen, p: Pose, cx: number, cy: number, L: number, dark: boolean, glowCap: number, coreR?: number, firstInner?: number): void {
    const cR = coreR ?? L / 0.62;
    const collarOut = firstInner ?? cR + 0.9 * L;
    const collarLimit = Math.max(cR + 2.5, collarOut - 2.0);
    const rMax = Math.min(collarLimit, cR + L * 0.95);
    this.drawFin(g, this.finLBuf, -1, p.finL, p.finSplay, cx, cy, L, cR, rMax, p.glow, glowCap, dark);
    this.drawFin(g, this.finRBuf, 1, p.finR, p.finSplay, cx, cy, L, cR, rMax, p.glow, glowCap, dark);
  }

  draw(g: Pen, p: Pose, cx: number, cy: number, L: number, dark: boolean, coreR?: number, firstInner?: number): void {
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
    this.drawShutters(g, p, cx, oy, ax, ay, L, glowCap, dark);
    g.ellipse(cx, oy, ax, ay);
    g.stroke(line(Math.max(1.15, 0.052 * L), violet, 0.56 + 0.18 * clamp01(glow - 0.5)));
    this.drawFins(g, p, cx, cy, L, dark, glowCap, coreR, firstInner);
  }
}
