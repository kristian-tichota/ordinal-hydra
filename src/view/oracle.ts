import { BitmapText, Container, Graphics } from "pixi.js";
import { ORACLE, SOLARIZED } from "../config";
import { carryBase, cycleRate, focusUnlocked, focusZone, oracleProgress, ringSpeed } from "../game/oracle";
import type { Oracle } from "../game/state";
import type { Box } from "../ui/contract";
import { TAU } from "./num";

interface Pulse {
  t: number;
}

const PULSE_SPEED = 1.05;
const PULSE_MIN_GAP = 0.28;
const MAX_PULSES = 8;
const ALIGN_FADE = 2.6;
const WIDE_MIN_W = 540;
const WIDE_RATIO = 0.85;
const MACHINE_SHARE = 0.35;
const TOP_SHARE = 0.34;
const FLOW_LO = 0.85;
const FLOW_HI = 3.0;
const OMEGA_STEPS = 28;
const ECHO_RINGS = 4;
const CABLE_PTS = 48;
const CABLE_RIBS = 24;
const TRICKLE_COUNT = 4;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(lo: number, hi: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

function cubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/** Concentric Limit Rings and alive floor-routed ψ₀ cable beside the main hydra. */
export class OracleShow {
  readonly layer = new Container();
  private readonly gfx = new Graphics();
  private readonly coreLabel: BitmapText;
  private readonly psiLabel: BitmapText;
  private readonly pulses: Pulse[] = [];
  private readonly cableX = new Float32Array(CABLE_PTS + 1);
  private readonly cableY = new Float32Array(CABLE_PTS + 1);
  private readonly cableDist = new Float32Array(CABLE_PTS + 1);
  private dark = false;
  private onStage = false;
  private vx = 0;
  private vy = 0;
  private vw = 0;
  private vh = 0;
  private wide = true;
  private cx = 0;
  private cy = 0;
  private minR = 24;
  private maxR = 120;
  private bandW = 12;
  private ringCount: number = ORACLE.startRings;
  private lastCollapses = -1;
  private lastAlignments = -1;
  private alignFlash = 0;
  private visualTime = 0;
  private pulseCooldown = 0;
  private hoverRing = 0;
  private cursor = "";

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.coreLabel = new BitmapText({ text: "Ω₃", style: { fontFamily: "sans-serif", fontSize: 14, fontWeight: "700", fill: 0xffffff } });
    this.coreLabel.anchor.set(0.5);
    this.psiLabel = new BitmapText({ text: "ψ₀", style: { fontFamily: "sans-serif", fontSize: 13, fontWeight: "700", fill: 0xffffff } });
    this.psiLabel.anchor.set(0.5);
    this.layer.addChild(this.gfx, this.coreLabel, this.psiLabel);
    this.layer.visible = false;
    this.setTheme(false);
  }

  get shown(): boolean {
    return this.onStage;
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.coreLabel.tint = SOLARIZED.violet;
    this.psiLabel.tint = dark ? SOLARIZED.base1 : SOLARIZED.base01;
  }

  setShown(on: boolean): void {
    if (on === this.onStage) return;
    this.onStage = on;
    this.layer.visible = on;
    if (!on) {
      this.pulses.length = 0;
      this.hoverRing = 0;
      if (this.cursor) this.canvas.style.cursor = this.cursor = "";
    }
  }

  reset(): void {
    this.pulses.length = 0;
    this.lastCollapses = -1;
    this.lastAlignments = -1;
    this.alignFlash = 0;
    this.pulseCooldown = 0;
  }

  /** Stores the stage bounds and returns the companion rectangle for the main hydra. */
  setViewport(v: Box): Box {
    this.vx = v.x;
    this.vy = v.y;
    this.vw = v.w;
    this.vh = v.h;
    this.wide = v.w >= WIDE_MIN_W && v.w >= v.h * WIDE_RATIO;
    if (this.wide) {
      const mw = v.w * MACHINE_SHARE;
      this.cx = v.x + mw * 0.46;
      this.cy = v.y + v.h * 0.52;
      this.maxR = Math.max(42, Math.min(mw * 0.37, v.h * 0.27));
      this.minR = Math.max(18, this.maxR * 0.26);
      return { x: v.x + mw, y: v.y, w: v.w - mw, h: v.h };
    }
    const mh = v.h * TOP_SHARE;
    this.cx = v.x + v.w * 0.5;
    this.cy = v.y + mh * 0.5;
    this.maxR = Math.max(36, Math.min(v.w * 0.26, mh * 0.37));
    this.minR = Math.max(16, this.maxR * 0.26);
    return { x: v.x, y: v.y + mh, w: v.w, h: v.h - mh };
  }

  private radiusOf(k: number, count: number): number {
    if (count <= 1) return lerp(this.minR + 14, this.maxR, 0.5);
    const frac = (k - 1) / (count - 1);
    return lerp(this.minR + 14, this.maxR, Math.pow(frac, 0.9));
  }

  /** Returns the 1-indexed ring under screen point (px, py), or 0 when outside. */
  ringAt(px: number, py: number): number {
    if (!this.onStage || this.ringCount < 1) return 0;
    const d = Math.hypot(px - this.cx, py - this.cy);
    if (d < this.minR || d > this.maxR + this.bandW) return 0;
    let best = 0;
    let bestDist = Infinity;
    for (let k = 1; k <= this.ringCount; k++) {
      const dist = Math.abs(d - this.radiusOf(k, this.ringCount));
      if (dist < bestDist) {
        bestDist = dist;
        best = k;
      }
    }
    return bestDist <= Math.max(10, this.bandW * 0.85) ? best : 0;
  }

  private sampleCable(outX: number, outY: number, hydraX: number, hydraY: number): { midFrac: number; midX: number; midY: number } {
    const floorY = Math.min(this.vy + this.vh - 28, hydraY - 2);
    const sway = Math.sin(this.visualTime * 1.15) * 2.0;
    const endX = hydraX - 8;
    const endY = hydraY + 2;

    let dropX: number;
    if (this.wide) {
      dropX = Math.min(outX + 24, Math.max(outX + 12, hydraX - 130));
    } else {
      dropX = Math.min(this.vx + this.vw - 24, Math.max(outX + 20, this.cx + this.maxR + 28));
    }

    const seg1 = Math.floor(CABLE_PTS * 0.44);
    const seg2 = Math.floor(CABLE_PTS * 0.88);
    const joinX = this.wide ? dropX + 34 : dropX - 34;
    const entryX = this.wide ? Math.max(joinX + 36, endX - 28) : endX + 28;
    const midY = floorY + sway;

    for (let i = 0; i <= CABLE_PTS; i++) {
      if (i <= seg1) {
        const t = i / seg1;
        this.cableX[i] = cubic(outX, dropX + (this.wide ? 8 : 10), dropX - (this.wide ? 6 : -6), joinX, t);
        this.cableY[i] = cubic(outY, outY + 6, midY, midY, t);
      } else if (i <= seg2) {
        const t = (i - seg1) / (seg2 - seg1);
        const sag = Math.sin(t * Math.PI) * 2.5;
        this.cableX[i] = lerp(joinX, entryX, t);
        this.cableY[i] = midY + sag;
      } else {
        const t = (i - seg2) / (CABLE_PTS - seg2);
        const sx = this.cableX[seg2];
        const sy = this.cableY[seg2];
        this.cableX[i] = cubic(sx, lerp(sx, endX, 0.55), endX - (this.wide ? 6 : -6), endX, t);
        this.cableY[i] = cubic(sy, sy, endY + 2, endY, t);
      }
    }

    this.cableDist[0] = 0;
    for (let i = 1; i <= CABLE_PTS; i++) {
      this.cableDist[i] = this.cableDist[i - 1] + Math.hypot(this.cableX[i] - this.cableX[i - 1], this.cableY[i] - this.cableY[i - 1]);
    }
    const total = Math.max(1, this.cableDist[CABLE_PTS]);
    for (let i = 1; i <= CABLE_PTS; i++) this.cableDist[i] /= total;

    const midIdx = Math.round((seg1 + seg2) * 0.5);
    return { midFrac: this.cableDist[midIdx], midX: this.cableX[midIdx], midY: this.cableY[midIdx] };
  }

  private cablePointAt(frac: number): { x: number; y: number; tx: number; ty: number } {
    const f = Math.max(0, Math.min(1, frac));
    let i = 1;
    while (i < CABLE_PTS && this.cableDist[i] < f) i++;
    const d0 = this.cableDist[i - 1];
    const d1 = this.cableDist[i];
    const u = d1 > d0 ? (f - d0) / (d1 - d0) : 0;
    const x = lerp(this.cableX[i - 1], this.cableX[i], u);
    const y = lerp(this.cableY[i - 1], this.cableY[i], u);
    const dx = this.cableX[i] - this.cableX[i - 1];
    const dy = this.cableY[i] - this.cableY[i - 1];
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len };
  }

  private strokeCableRange(g: Graphics, fromIdx: number, toIdx: number, width: number, color: number, alpha: number, offY = 0): void {
    g.moveTo(this.cableX[fromIdx], this.cableY[fromIdx] + offY);
    for (let i = fromIdx + 1; i <= toIdx; i++) g.lineTo(this.cableX[i], this.cableY[i] + offY);
    g.stroke({ width, color, alpha, cap: "round", join: "round" });
  }

  /** Draws harmonic infinite concentric rings, ω-meridian, and floor-routed alive ψ₀ cable. */
  update(o: Oracle, dt: number, speedScale: number, pointerX: number, pointerY: number, hydraX: number, hydraY: number, onArrive?: (x: number, y: number) => void): void {
    if (!this.onStage || this.vw <= 0 || this.vh <= 0) return;
    this.ringCount = o.rings;
    this.visualTime += dt;
    if (this.pulseCooldown > 0) this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);

    if (this.lastCollapses < 0) {
      this.lastCollapses = o.collapses;
      this.lastAlignments = o.alignments;
    } else {
      if (o.collapses > this.lastCollapses && this.pulses.length < MAX_PULSES && this.pulseCooldown <= 0) {
        this.pulses.push({ t: 0 });
        this.pulseCooldown = PULSE_MIN_GAP;
      }
      if (o.alignments > this.lastAlignments) {
        this.alignFlash = 1;
      }
      this.lastCollapses = o.collapses;
      this.lastAlignments = o.alignments;
    }

    if (this.alignFlash > 0) this.alignFlash = Math.max(0, this.alignFlash - dt * ALIGN_FADE);

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      this.pulses[i].t += dt * PULSE_SPEED;
      if (this.pulses[i].t >= 1) {
        this.pulses.splice(i, 1);
        onArrive?.(hydraX, hydraY);
      }
    }

    const canFocus = focusUnlocked(o);
    this.hoverRing = canFocus ? this.ringAt(pointerX, pointerY) : 0;
    const nextCursor = this.hoverRing > 0 ? "pointer" : "";
    if (nextCursor !== this.cursor) this.canvas.style.cursor = this.cursor = nextCursor;

    const g = this.gfx;
    g.clear();

    const bg = this.dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const track = this.dark ? SOLARIZED.base02 : SOLARIZED.base2;
    const line = this.dark ? SOLARIZED.base01 : SOLARIZED.base1;
    const jacket = this.dark ? SOLARIZED.base02 : SOLARIZED.base00;
    const jacketEdge = this.dark ? SOLARIZED.base01 : SOLARIZED.base01;
    const bandW = Math.max(6, Math.min(17, (this.maxR - this.minR) / (o.rings + 1.8)));
    this.bandW = bandW;
    const innerHalf = bandW * 0.5;
    const strokeW = Math.max(2, bandW - 3.5);
    const outX = this.cx + this.maxR + innerHalf + 15;
    const outY = this.cy;

    const coreR = this.minR * 0.72;
    g.circle(this.cx, this.cy, coreR);
    g.fill({ color: SOLARIZED.violet, alpha: this.dark ? 0.22 : 0.14 });
    g.stroke({ width: 1.8, color: o.folded ? SOLARIZED.yellow : SOLARIZED.violet, alpha: 0.9 });

    if (o.folded) {
      g.circle(this.cx, this.cy, coreR + 5);
      g.stroke({ width: 1.2, color: SOLARIZED.violet, alpha: 0.55 });
    }

    const coreText = o.folded ? "Ωω" : `Ω${o.rings}`;
    if (this.coreLabel.text !== coreText) this.coreLabel.text = coreText;
    this.coreLabel.position.set(this.cx, this.cy);

    const zone = focusZone(o);
    const prog = oracleProgress(o);

    for (let e = 1; e <= ECHO_RINGS; e++) {
      const er = this.maxR + innerHalf + 11 * (1 - Math.pow(0.56, e));
      g.circle(this.cx, this.cy, er);
      g.stroke({ width: Math.max(0.55, 1.2 - e * 0.18), color: SOLARIZED.violet, alpha: Math.max(0.05, 0.30 - e * 0.065) });
    }

    for (let k = 1; k <= o.rings; k++) {
      const r = this.radiusOf(k, o.rings);
      const isOuter = k === o.rings;
      const isFocus = canFocus && o.focus === k;
      const isHover = this.hoverRing === k;
      const ticks = carryBase(o, k);
      const phase = o.phases[k - 1] ?? 0;
      const revRate = ringSpeed(o, k) * Math.max(0, speedScale);
      const flow = smoothstep(FLOW_LO, FLOW_HI, revRate);
      const logPower = Math.min(3.5, Math.log10(1 + revRate));
      const arcCol = k === 1 ? SOLARIZED.blue : isOuter ? SOLARIZED.cyan : SOLARIZED.violet;

      g.circle(this.cx, this.cy, r);
      g.stroke({ width: bandW, color: track, alpha: 0.9 });

      const borderCol = isFocus ? (zone === "inner" ? SOLARIZED.blue : zone === "outer" ? SOLARIZED.cyan : SOLARIZED.yellow) : isHover ? SOLARIZED.blue : isOuter ? SOLARIZED.violet : line;
      const borderW = isFocus ? 2 : isHover ? 1.5 : 1;
      const borderAlpha = isFocus ? 0.95 : isHover ? 0.75 : isOuter ? 0.65 : 0.4;

      g.circle(this.cx, this.cy, r + innerHalf);
      g.stroke({ width: borderW, color: borderCol, alpha: borderAlpha });
      g.circle(this.cx, this.cy, r - innerHalf);
      g.stroke({ width: 1, color: line, alpha: 0.35 });

      const horizonStart = TAU - 0.55;
      g.moveTo(this.cx + Math.cos(horizonStart) * r, this.cy + Math.sin(horizonStart) * r);
      g.arc(this.cx, this.cy, r, horizonStart, TAU - 0.01);
      g.stroke({ width: Math.max(1.5, strokeW * 0.75), color: SOLARIZED.yellow, alpha: 0.13 + this.alignFlash * 0.18 });

      for (let m = 1; m <= OMEGA_STEPS; m++) {
        const u = 1 - Math.pow(0.8, m);
        const ang = u * TAU;
        const cm = Math.cos(ang);
        const sm = Math.sin(ang);
        const nearLimit = m >= 10;
        const reach = nearLimit ? 0.92 : 0.55 + m * 0.03;
        g.moveTo(this.cx + cm * (r - innerHalf * reach), this.cy + sm * (r - innerHalf * reach));
        g.lineTo(this.cx + cm * (r + innerHalf * reach), this.cy + sm * (r + innerHalf * reach));
        const col = nearLimit ? SOLARIZED.yellow : line;
        const alpha = nearLimit ? Math.min(0.75, 0.20 + (m - 9) * 0.032) : Math.max(0.18, 0.45 - m * 0.02);
        g.stroke({ width: nearLimit ? 0.7 : 0.85, color: col, alpha });
      }

      const segSpan = TAU / ticks;
      for (let t = 0; t < ticks; t++) {
        const a0 = t * segSpan;
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        g.moveTo(this.cx + c0 * (r - innerHalf), this.cy + s0 * (r - innerHalf));
        g.lineTo(this.cx + c0 * (r + innerHalf + (t === 0 ? 0 : 1.5)), this.cy + s0 * (r + innerHalf + (t === 0 ? 0 : 1.5)));
        g.stroke({ width: t === 0 ? 2 : 1.35, color: t === 0 ? SOLARIZED.yellow : borderCol, alpha: t === 0 ? 0.92 : 0.72 });
      }

      if (flow > 0.01) {
        const baseAlpha = (0.24 + 0.1 * logPower) * flow;
        g.circle(this.cx, this.cy, r);
        g.stroke({ width: strokeW, color: arcCol, alpha: baseAlpha });

        const waveRate = 0.28 + 0.09 * logPower;
        const waveCount = revRate >= 8 ? 3 : 2;
        const arcLen = 0.55;
        for (let w = 0; w < waveCount; w++) {
          const head = ((this.visualTime * waveRate + w / waveCount + k * 0.19) % 1) * TAU;
          const tail = head - arcLen;
          g.moveTo(this.cx + Math.cos(tail) * r, this.cy + Math.sin(tail) * r);
          g.arc(this.cx, this.cy, r, tail, head);
          g.stroke({ width: Math.max(1.8, strokeW * 0.62), color: arcCol, alpha: (0.42 + 0.08 * logPower) * flow });
        }

        const pulseR = 2.6 + 0.65 * logPower + 0.45 * Math.sin(this.visualTime * 3.2 + k);
        g.circle(this.cx + r, this.cy, pulseR * 1.9);
        g.fill({ color: SOLARIZED.yellow, alpha: 0.18 * flow });
        g.circle(this.cx + r, this.cy, pulseR);
        g.fill({ color: arcCol, alpha: 0.9 * flow });
      }

      if (flow < 0.99) {
        const discreteAlpha = 1 - flow;
        const sweep = Math.max(0.02, phase * TAU);
        g.moveTo(this.cx + r, this.cy);
        g.arc(this.cx, this.cy, r, 0, sweep);
        g.stroke({ width: strokeW, color: arcCol, alpha: (k === 1 ? 0.5 : 0.38) * discreteAlpha });

        if (phase > 0.62) {
          const zenoGlow = smoothstep(0.62, 0.98, phase);
          for (let e = 1; e <= 3; e++) {
            const ea = Math.max(0, sweep - e * (0.14 - zenoGlow * 0.08));
            g.circle(this.cx + Math.cos(ea) * r, this.cy + Math.sin(ea) * r, Math.max(1.4, 2.8 - e * 0.55));
            g.fill({ color: SOLARIZED.yellow, alpha: (0.65 - e * 0.16) * zenoGlow * discreteAlpha });
          }
        }

        const bx = this.cx + Math.cos(sweep) * r;
        const by = this.cy + Math.sin(sweep) * r;
        g.circle(bx, by, isFocus ? 4.2 : 3.3);
        g.fill({ color: arcCol, alpha: 0.95 * discreteAlpha });
      }
    }

    const haloR = this.maxR + innerHalf + 13;
    if (prog > 0.005) {
      g.moveTo(this.cx + haloR, this.cy);
      g.arc(this.cx, this.cy, haloR, 0, prog * TAU);
      g.stroke({ width: 2, color: prog >= 0.99 ? SOLARIZED.yellow : SOLARIZED.cyan, alpha: 0.72 });
    }

    g.moveTo(this.cx + coreR, this.cy);
    g.lineTo(outX, this.cy);
    g.stroke({ width: 5.5 + this.alignFlash * 3.5, color: SOLARIZED.yellow, alpha: 0.16 + this.alignFlash * 0.24 });
    g.moveTo(this.cx + coreR, this.cy);
    g.lineTo(outX, this.cy);
    g.stroke({ width: 2 + this.alignFlash * 1.4, color: SOLARIZED.yellow, alpha: 0.92 });

    const { midFrac, midX, midY } = this.sampleCable(outX, outY, hydraX, hydraY);
    const midIdx = Math.max(1, Math.min(CABLE_PTS - 1, Math.round(midFrac * CABLE_PTS)));
    const outerFlow = smoothstep(FLOW_LO, FLOW_HI, ringSpeed(o, o.rings) * Math.max(0, speedScale));
    const trickleRate = 0.24 + 0.07 * Math.min(4, Math.log10(1 + cycleRate(o) * Math.max(0.1, speedScale)));

    this.strokeCableRange(g, 0, CABLE_PTS, 9, this.dark ? 0x000000 : SOLARIZED.base01, this.dark ? 0.34 : 0.12, 3);
    this.strokeCableRange(g, 0, CABLE_PTS, 8.2, jacketEdge, this.dark ? 0.75 : 0.55);
    this.strokeCableRange(g, 0, CABLE_PTS, 6.2, jacket, 0.92);

    for (let r = 1; r < CABLE_RIBS; r++) {
      const pt = this.cablePointAt(r / CABLE_RIBS);
      const nx = -pt.ty;
      const ny = pt.tx;
      g.moveTo(pt.x - nx * 3.1, pt.y - ny * 3.1);
      g.lineTo(pt.x + nx * 3.1, pt.y + ny * 3.1);
      g.stroke({ width: 1, color: bg, alpha: 0.34 });
    }

    const coreAlpha = 0.55 + 0.35 * outerFlow + 0.08 * Math.sin(this.visualTime * 2.4);
    this.strokeCableRange(g, 0, midIdx, 2.4 + outerFlow * 0.7, SOLARIZED.violet, coreAlpha);
    this.strokeCableRange(g, midIdx, CABLE_PTS, 2.4 + outerFlow * 0.7, SOLARIZED.cyan, coreAlpha);

    g.circle(outX, outY, 5.2);
    g.fill({ color: jacket, alpha: 0.98 });
    g.stroke({ width: 1.5, color: SOLARIZED.yellow, alpha: 0.9 });

    for (let i = 0; i < TRICKLE_COUNT; i++) {
      const f = (this.visualTime * trickleRate + i / TRICKLE_COUNT) % 1;
      const pt = this.cablePointAt(f);
      const col = f >= midFrac ? SOLARIZED.cyan : SOLARIZED.violet;
      g.circle(pt.x, pt.y, 4.2);
      g.fill({ color: col, alpha: 0.16 + 0.14 * outerFlow });
      g.circle(pt.x, pt.y, 2.0);
      g.fill({ color: col, alpha: 0.72 + 0.2 * outerFlow });
    }

    let midGlow = outerFlow * 0.55;
    for (const pl of this.pulses) {
      midGlow = Math.max(midGlow, Math.max(0, 1 - Math.abs(pl.t - midFrac) * 6));
    }

    const lensR = 16 + midGlow * 3.2;
    if (midGlow > 0.05) {
      g.circle(midX, midY, lensR + 4 + midGlow * 5);
      g.stroke({ width: 1.5, color: SOLARIZED.cyan, alpha: 0.25 * midGlow });
    }
    g.circle(midX, midY, lensR + 2.5);
    g.fill({ color: jacket, alpha: 0.92 });
    g.circle(midX, midY, lensR);
    g.fill({ color: bg, alpha: 0.98 });
    g.stroke({ width: 2, color: midGlow > 0.15 ? SOLARIZED.cyan : SOLARIZED.violet, alpha: 0.92 });
    this.psiLabel.position.set(midX, midY);

    for (const pl of this.pulses) {
      const post = pl.t >= midFrac;
      const col = post ? SOLARIZED.cyan : SOLARIZED.violet;
      for (let tail = 3; tail >= 1; tail--) {
        const tf = Math.max(0, pl.t - tail * 0.022);
        const tp = this.cablePointAt(tf);
        g.circle(tp.x, tp.y, Math.max(1.5, 4.2 - tail * 0.8));
        g.fill({ color: col, alpha: 0.34 - tail * 0.08 });
      }
      const pt = this.cablePointAt(pl.t);
      g.circle(pt.x, pt.y, 10.5);
      g.fill({ color: col, alpha: 0.24 });
      g.circle(pt.x, pt.y, 4.8);
      g.fill({ color: col, alpha: 0.98 });
    }
  }
}
