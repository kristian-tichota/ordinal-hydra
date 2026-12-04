import { BitmapText, Container, Graphics } from "pixi.js";
import { ORACLE, SOLARIZED } from "../config";
import { carryBase, focusUnlocked, focusZone, oracleProgress } from "../game/oracle";
import type { Oracle } from "../game/state";
import type { Box } from "../ui/contract";
import { TAU } from "./num";

interface Pulse {
  t: number;
}

const PULSE_SPEED = 1.15;
const MAX_PULSES = 8;
const ALIGN_FADE = 2.6;
const WIDE_MIN_W = 540;
const WIDE_RATIO = 0.85;
const MACHINE_SHARE = 0.56;
const TOP_SHARE = 0.54;

function evalQuad(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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
  }

  /** Stores the stage bounds and returns the companion rectangle for the main hydra. */
  setViewport(v: Box): Box {
    this.vw = v.w;
    this.vh = v.h;
    this.wide = v.w >= WIDE_MIN_W && v.w >= v.h * WIDE_RATIO;
    if (this.wide) {
      const mw = v.w * MACHINE_SHARE;
      this.cx = v.x + mw * 0.47;
      this.cy = v.y + v.h * 0.51;
      this.maxR = Math.max(48, Math.min(mw * 0.39, v.h * 0.40));
      this.minR = Math.max(22, this.maxR * 0.25);
      return { x: v.x + mw, y: v.y, w: v.w - mw, h: v.h };
    }
    const mh = v.h * TOP_SHARE;
    this.cx = v.x + v.w * 0.5;
    this.cy = v.y + mh * 0.49;
    this.maxR = Math.max(44, Math.min(v.w * 0.36, mh * 0.40));
    this.minR = Math.max(20, this.maxR * 0.25);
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

  /** Draws rings, meridian, and ψ₀ collapse conduit; returns arrival screen point on pulse landing. */
  update(o: Oracle, dt: number, pointerX: number, pointerY: number, hydraX: number, hydraY: number, onArrive?: (x: number, y: number) => void): void {
    if (!this.onStage || this.vw <= 0 || this.vh <= 0) return;
    this.ringCount = o.rings;

    if (this.lastCollapses < 0) {
      this.lastCollapses = o.collapses;
      this.lastAlignments = o.alignments;
    } else {
      if (o.collapses > this.lastCollapses && this.pulses.length < MAX_PULSES) {
        this.pulses.push({ t: 0 });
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

    for (let k = 1; k <= o.rings; k++) {
      const r = this.radiusOf(k, o.rings);
      const isOuter = k === o.rings;
      const isFocus = canFocus && o.focus === k;
      const isHover = this.hoverRing === k;
      const ticks = carryBase(o, k);
      const phase = o.phases[k - 1] ?? 0;

      g.circle(this.cx, this.cy, r);
      g.stroke({ width: bandW, color: track, alpha: 0.9 });

      const borderCol = isFocus ? (zone === "inner" ? SOLARIZED.blue : zone === "outer" ? SOLARIZED.cyan : SOLARIZED.yellow) : isHover ? SOLARIZED.blue : isOuter ? SOLARIZED.violet : line;
      const borderW = isFocus ? 2 : isHover ? 1.5 : 1;
      const borderAlpha = isFocus ? 0.95 : isHover ? 0.75 : isOuter ? 0.65 : 0.4;

      g.circle(this.cx, this.cy, r + bandW * 0.5);
      g.stroke({ width: borderW, color: borderCol, alpha: borderAlpha });
      g.circle(this.cx, this.cy, r - bandW * 0.5);
      g.stroke({ width: 1, color: line, alpha: 0.35 });

      for (let t = 0; t < ticks; t++) {
        const ang = (t / ticks) * TAU;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        g.moveTo(this.cx + c * (r - bandW * 0.5), this.cy + s * (r - bandW * 0.5));
        g.lineTo(this.cx + c * (r + bandW * 0.5), this.cy + s * (r + bandW * 0.5));
        g.stroke({ width: t === 0 ? 1.8 : 1.1, color: t === 0 ? SOLARIZED.yellow : line, alpha: t === 0 ? 0.85 : 0.55 });
      }

      const sweep = Math.max(0.02, phase * TAU);
      const arcCol = k === 1 ? SOLARIZED.blue : isOuter ? SOLARIZED.cyan : SOLARIZED.violet;
      g.moveTo(this.cx + r, this.cy);
      g.arc(this.cx, this.cy, r, 0, sweep);
      g.stroke({ width: Math.max(2, bandW - 3.5), color: arcCol, alpha: k === 1 ? 0.5 : 0.38 });

      const bx = this.cx + Math.cos(sweep) * r;
      const by = this.cy + Math.sin(sweep) * r;
      g.circle(bx, by, isFocus ? 4.2 : 3.3);
      g.fill({ color: arcCol, alpha: 0.95 });
    }

    const haloR = this.maxR + bandW * 0.5 + 5;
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

    g.moveTo(startX, startY);
    g.quadraticCurveTo(c1x, c1y, midX, midY);
    g.stroke({ width: 2, color: SOLARIZED.violet, alpha: 0.42 });

    g.moveTo(midX, midY);
    g.quadraticCurveTo(c2x, c2y, inX, inY);
    g.stroke({ width: 2, color: SOLARIZED.cyan, alpha: 0.42 });

    let midGlow = 0;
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
