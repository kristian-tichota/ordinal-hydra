import { BitmapText, Container, Graphics } from "pixi.js";
import { ORACLE, SOLARIZED } from "../config";
import { carryBase, focusUnlocked, focusZone, oracleProgress, ringSpeed } from "../game/oracle";
import type { Oracle } from "../game/state";
import type { Box } from "../ui/contract";
import { TAU } from "./num";

interface Pulse {
  t: number;
}

const PULSE_SPEED = 1.15;
const PULSE_MIN_GAP = 0.28;
const MAX_PULSES = 8;
const ALIGN_FADE = 2.6;
const WIDE_MIN_W = 540;
const WIDE_RATIO = 0.85;
const MACHINE_SHARE = 0.35;
const TOP_SHARE = 0.34;
const FLOW_LO = 0.85;
const FLOW_HI = 3.0;
const SUB_TICKS = 5;
const LIMIT_COMB = 8;

function evalQuad(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(lo: number, hi: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

/** Concentric Limit Rings and ψ₀ collapse conduit rendered beside the main hydra. */
export class OracleShow {
  readonly layer = new Container();
  private readonly gfx = new Graphics();
  private readonly coreLabel: BitmapText;
  private readonly psiLabel: BitmapText;
  private readonly pulses: Pulse[] = [];
  private dark = false;
  private onStage = false;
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
    this.vw = v.w;
    this.vh = v.h;
    this.wide = v.w >= WIDE_MIN_W && v.w >= v.h * WIDE_RATIO;
    if (this.wide) {
      const mw = v.w * MACHINE_SHARE;
      this.cx = v.x + mw * 0.48;
      this.cy = v.y + v.h * 0.54;
      this.maxR = Math.max(42, Math.min(mw * 0.38, v.h * 0.27));
      this.minR = Math.max(18, this.maxR * 0.26);
      return { x: v.x + mw, y: v.y, w: v.w - mw, h: v.h };
    }
    const mh = v.h * TOP_SHARE;
    this.cx = v.x + v.w * 0.5;
    this.cy = v.y + mh * 0.50;
    this.maxR = Math.max(36, Math.min(v.w * 0.26, mh * 0.38));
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

  /** Draws harmonic concentric rings, ω-meridian, and ψ₀ collapse conduit. */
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
    const bandW = Math.max(6, Math.min(18, (this.maxR - this.minR) / (o.rings + 1.8)));
    this.bandW = bandW;

    const outX = this.cx + this.maxR + bandW * 0.5 + 10;
    const outY = this.cy;

    g.moveTo(this.cx + this.minR * 0.72, this.cy);
    g.lineTo(outX, this.cy);
    g.stroke({ width: 2 + this.alignFlash * 2.2, color: SOLARIZED.yellow, alpha: 0.75 + this.alignFlash * 0.25 });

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
    const innerHalf = bandW * 0.5;
    const strokeW = Math.max(2, bandW - 3.5);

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

      const segSpan = TAU / ticks;
      for (let t = 0; t < ticks; t++) {
        const a0 = t * segSpan;
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        g.moveTo(this.cx + c0 * (r - innerHalf), this.cy + s0 * (r - innerHalf));
        g.lineTo(this.cx + c0 * (r + innerHalf), this.cy + s0 * (r + innerHalf));
        g.stroke({ width: t === 0 ? 1.8 : 1.15, color: t === 0 ? SOLARIZED.yellow : line, alpha: t === 0 ? 0.88 : 0.6 });

        for (let m = 1; m <= SUB_TICKS; m++) {
          const u = 1 - Math.pow(0.54, m);
          const ang = a0 + u * segSpan;
          const cm = Math.cos(ang);
          const sm = Math.sin(ang);
          const tickIn = r - innerHalf * (0.38 + 0.08 * m);
          const tickOut = r + innerHalf * (0.38 + 0.08 * m);
          g.moveTo(this.cx + cm * tickIn, this.cy + sm * tickIn);
          g.lineTo(this.cx + cm * tickOut, this.cy + sm * tickOut);
          g.stroke({ width: 0.75, color: line, alpha: Math.max(0.14, 0.46 - m * 0.06) });
        }
      }

      const combStart = TAU - Math.min(segSpan * 0.45, 0.85);
      for (let m = 1; m <= LIMIT_COMB; m++) {
        const u = 1 - Math.pow(0.56, m);
        const ang = lerp(combStart, TAU - 0.015, u);
        const cm = Math.cos(ang);
        const sm = Math.sin(ang);
        g.moveTo(this.cx + cm * (r - innerHalf * 0.85), this.cy + sm * (r - innerHalf * 0.85));
        g.lineTo(this.cx + cm * (r + innerHalf * 0.85), this.cy + sm * (r + innerHalf * 0.85));
        g.stroke({ width: 0.7, color: SOLARIZED.yellow, alpha: Math.min(0.7, 0.22 + m * 0.055) });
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

        const bx = this.cx + Math.cos(sweep) * r;
        const by = this.cy + Math.sin(sweep) * r;
        g.circle(bx, by, isFocus ? 4.2 : 3.3);
        g.fill({ color: arcCol, alpha: 0.95 * discreteAlpha });
      }
    }

    const haloR = this.maxR + innerHalf + 5;
    if (prog > 0.005) {
      g.moveTo(this.cx + haloR, this.cy);
      g.arc(this.cx, this.cy, haloR, 0, prog * TAU);
      g.stroke({ width: 2, color: prog >= 0.99 ? SOLARIZED.yellow : SOLARIZED.cyan, alpha: 0.65 });
    }

    const inX = hydraX;
    const inY = hydraY;
    const midX = this.wide ? lerp(outX, inX, 0.45) : this.cx;
    const midY = this.wide ? lerp(outY, inY, 0.35) : lerp(this.cy + haloR + 8, inY, 0.42);
    const startX = this.wide ? outX : this.cx;
    const startY = this.wide ? outY : this.cy + haloR + 6;
    const c1x = this.wide ? lerp(startX, midX, 0.55) : startX;
    const c1y = this.wide ? startY : lerp(startY, midY, 0.55);
    const c2x = this.wide ? lerp(midX, inX, 0.45) : midX;
    const c2y = this.wide ? inY : lerp(midY, inY, 0.45);

    const outerFlow = smoothstep(FLOW_LO, FLOW_HI, ringSpeed(o, o.rings) * Math.max(0, speedScale));
    const conduitAlpha = 0.42 + 0.35 * outerFlow;
    g.moveTo(startX, startY);
    g.quadraticCurveTo(c1x, c1y, midX, midY);
    g.stroke({ width: 2 + outerFlow, color: SOLARIZED.violet, alpha: conduitAlpha });

    g.moveTo(midX, midY);
    g.quadraticCurveTo(c2x, c2y, inX, inY);
    g.stroke({ width: 2 + outerFlow, color: SOLARIZED.cyan, alpha: conduitAlpha });

    let midGlow = outerFlow * 0.6;
    for (const pl of this.pulses) midGlow = Math.max(midGlow, Math.max(0, 1 - Math.abs(pl.t - 0.5) * 6));
    const lensR = 16 + midGlow * 3.5;
    g.circle(midX, midY, lensR);
    g.fill({ color: bg, alpha: 0.96 });
    g.stroke({ width: 2, color: midGlow > 0.1 ? SOLARIZED.cyan : SOLARIZED.violet, alpha: 0.9 });
    this.psiLabel.position.set(midX, midY);

    for (const pl of this.pulses) {
      const post = pl.t >= 0.5;
      const u = post ? (pl.t - 0.5) * 2 : pl.t * 2;
      const px = post ? evalQuad(midX, c2x, inX, u) : evalQuad(startX, c1x, midX, u);
      const py = post ? evalQuad(midY, c2y, inY, u) : evalQuad(startY, c1y, midY, u);
      const col = post ? SOLARIZED.cyan : SOLARIZED.violet;
      g.circle(px, py, 9.5);
      g.fill({ color: col, alpha: 0.22 });
      g.circle(px, py, 4.6);
      g.fill({ color: col, alpha: 0.98 });
    }
  }
}
