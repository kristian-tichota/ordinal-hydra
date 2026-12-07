import { Container, Graphics, Text } from "pixi.js";
import { SOLARIZED } from "../config";
import { atEnd, dialTurn, dialsOf, effects, ringLabel, ringSize, ringSpeed, stalled, topLabel } from "../game/oracle";
import type { Oracle } from "../game/state";
import { type X, bigText } from "../math/extended";
import { tapeReady } from "../math/tape";
import type { Box, OracleStation } from "../ui/contract";
import { reducedMotion } from "./anim";
import { TAU, clamp, clamp01 } from "./num";
import { EyeBrain, EyeDraw, type EyeInput, REACH } from "./eye";
import { Spring } from "./spring";
import { LabelDial, blankTape, tapeModel } from "./tape";

export type { OracleStation };

interface Pulse {
  t: number;
}

interface CarryPulse {
  ring: number;
  t: number;
}

const PULSE_SPEED = 0.85;
const PULSE_MIN_GAP = 0.28;
const MAX_PULSES = 8;
const CARRY_SPEED = 2.8;
const MAX_CARRIES = 12;
const ALIGN_FADE = 1.9;
const CAMERA_OMEGA = 6.5;
const VIEW_SPRING = 4;
const FLOW_LO = 0.85;
const FLOW_HI = 3.0;
const OMEGA_STEPS = 28;
const ECHO_RINGS = 4;
const VERNIER_TICKS = 72;
const CORE_STATES = 8;
const CABLE_PTS = 64;
const CABLE_RIBS = 40;
const TRICKLE_COUNT = 8;
const MAX_RINGS = 9;
const MAX_TICKS = 48;
const BEAVER = 3;
/** Inset from the core's edge that clears its state dots, in pixels. */
const DOT_RIM = 7.2;
const RING_TEXT = new WeakMap<X, string>();

/** Returns Ω of a label as text, cached per label term. */
function ringText(l: X): string {
  let t = RING_TEXT.get(l);
  if (t === undefined) RING_TEXT.set(l, (t = bigText(l)));
  return t;
}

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

/** Returns cell m of a ring's tape: the binary digits of its entry number. */
function tapeBit(entry: number, cell: number): number {
  return cell < 30 ? (entry >>> cell) & 1 : 0;
}

/** Concentric Limit Rings and floor-routed ψ₀ cable on a three-view stage. */
export class OracleShow {
  readonly layer = new Container();
  private readonly gfx = new Graphics();
  private readonly eyeGfx = new Graphics();
  readonly eye = new EyeBrain();
  private readonly eyeDraw = new EyeDraw();
  private readonly psiLabel: Text;
  private readonly inaccLabel: Text;
  private readonly tapeLabel: Text;
  private readonly limLabel: Text;
  private readonly ringLabels: Text[] = [];
  private readonly dial = new LabelDial();
  private readonly tapeView = blankTape();
  private markAlpha = 0.56;
  private inaccAlpha = 0.52;
  private readonly turns = new Float64Array(MAX_RINGS);
  private readonly rates = new Float64Array(MAX_RINGS);
  private readonly sizes = new Float64Array(MAX_RINGS);
  private readonly entries = new Float64Array(MAX_RINGS);
  private spin = 0;
  private readonly pulses: Pulse[] = [];
  private readonly carries: CarryPulse[] = [];
  private readonly prevPhases = new Float64Array(MAX_RINGS).fill(-1);
  private readonly carryCooldowns = new Float64Array(MAX_RINGS);
  private readonly cableX = new Float32Array(CABLE_PTS + 1);
  private readonly cableY = new Float32Array(CABLE_PTS + 1);
  private readonly cableDist = new Float32Array(CABLE_PTS + 1);
  private readonly cablePt = { x: 0, y: 0, tx: 0, ty: 0 };
  private readonly cableMid = { midFrac: 0, midIdx: 0, midX: 0, midY: 0 };
  private readonly sw = new Spring();
  private readonly sh = new Spring();
  private readonly panSpring = new Spring();
  private readonly overSpring = new Spring();
  private dark = false;
  private onStage = false;
  private sized = false;
  private vx = 0;
  private vy = 0;
  private vw = 0;
  private vh = 0;
  private targetW = 0;
  private targetH = 0;
  private psiMargin = 60;
  private stationSpan = 600;
  private station: OracleStation = 0;
  private pan = 0;
  private over = 0;
  private cx = 0;
  private cy = 0;
  private overCx = 0;
  private hScale = 1;
  private hOffsetX = 0;
  private hOffsetY = 0;
  private reduced = reducedMotion();
  private recheck = 0;
  private minR = 24;
  private maxR = 140;
  private bandW = 14;
  private ringCount = 3;
  private lastCollapses = -1;
  private lastAlignments = "";
  private alignFlash = 0;
  private visualTime = 0;
  private pulseCooldown = 0;
  private hoverRing = 0;
  private cursor = "";
  private readonly eyeIn: EyeInput = { cx: 0, cy: 0, L: 1, asleep: false, failed: false, anticipation: 0, spin: 0, pointerX: 0, pointerY: 0, reach: 0, hoverRing: false, bead: false, beadX: 0, beadY: 0, topX: 0, topY: 0, eastX: 0, eastY: 0, points: new Float64Array(2 * (MAX_RINGS + 1)), count: 0 };
  private buySign = 0;
  private buyAuto = false;
  private written = -1;
  private arrived = false;
  private prevChal = -1;
  private prevCompSum = -1;
  private prevChalFailed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.psiLabel = new Text({ text: "ψ₀", resolution: 2, style: { fontFamily: "sans-serif", fontSize: 13, fontWeight: "700", fill: 0xffffff } });
    this.psiLabel.anchor.set(0.5);
    this.inaccLabel = new Text({ text: "I", resolution: 2, style: { fontFamily: "serif", fontSize: 12, fontWeight: "700", fill: 0xffffff } });
    this.inaccLabel.anchor.set(0.5);
    this.tapeLabel = new Text({ text: "ω", resolution: 2, style: { fontFamily: "sans-serif", fontSize: 12, fontWeight: "600", fill: 0xffffff } });
    this.tapeLabel.anchor.set(0.5);
    this.limLabel = new Text({ text: "lim", resolution: 2, style: { fontFamily: "sans-serif", fontSize: 10, fontWeight: "600", fill: 0xffffff } });
    this.limLabel.anchor.set(0.5);
    this.layer.addChild(this.dial.layer, this.gfx, this.eyeGfx, this.psiLabel, this.inaccLabel, this.tapeLabel, this.limLabel);
    for (let i = 0; i < MAX_RINGS; i++) {
      const t = new Text({ text: "", resolution: 2, style: { fontFamily: "sans-serif", fontSize: 10, fontWeight: "600", fill: 0xffffff } });
      t.anchor.set(0.5);
      t.visible = false;
      this.ringLabels.push(t);
      this.layer.addChild(t);
    }
    this.layer.visible = false;
    this.setTheme(false);
  }

  get shown(): boolean {
    return this.onStage;
  }

  /** Target station: 0 Hydra, 1 Oracle Machine, 2 Both overview. */
  get targetStation(): OracleStation {
    return this.station;
  }

  /** Current horizontal camera pan progress in [0, 1]. */
  get cameraPan(): number {
    return this.pan;
  }

  /** Current overview zoom progress in [0, 1]. */
  get cameraOver(): number {
    return this.over;
  }

  /** Current horizontal camera shift applied to the Oracle station. */
  get shiftX(): number {
    return this.pan * this.stationSpan;
  }

  /** Current scale factor applied to the Hydra stage container. */
  get hydraScale(): number {
    return this.hScale;
  }

  /** Current horizontal screen offset applied to the Hydra stage container. */
  get hydraOffsetX(): number {
    return this.hOffsetX;
  }

  /** Current vertical screen offset applied to the Hydra stage container. */
  get hydraOffsetY(): number {
    return this.hOffsetY;
  }

  /** Whether the Hydra world is within the visible stage span. */
  get hydraVisible(): boolean {
    return this.over > 0.02 || this.pan < 0.98;
  }

  /** Screen x of the Oracle core center. */
  get coreX(): number {
    return this.cx;
  }

  /** Screen y of the Oracle core center. */
  get coreY(): number {
    return this.cy;
  }

  /** Outer ring radius in screen pixels. */
  get outerRadius(): number {
    return this.maxR;
  }

  /** Outer bezel radius in screen pixels. */
  get bezelRadius(): number {
    const bandW = Math.max(8, Math.min(20, (this.maxR - this.minR) / (Math.max(1, this.ringCount) + 1.8)));
    return this.maxR + bandW * 0.5 + 20;
  }

  /** Screen x of the cable exit port on the Oracle bezel. */
  get outPortX(): number {
    return this.cx + this.bezelRadius + 2;
  }

  /** Converts a screen x coordinate into Hydra stage local coordinates. */
  toHydraX(screenX: number): number {
    return (screenX - this.hOffsetX) / this.hScale;
  }

  /** Converts a screen y coordinate into Hydra stage local coordinates. */
  toHydraY(screenY: number): number {
    return (screenY - this.hOffsetY) / this.hScale;
  }

  /** Converts a Hydra stage local x coordinate into screen coordinates. */
  fromHydraX(localX: number): number {
    return this.hOffsetX + localX * this.hScale;
  }

  /** Converts a Hydra stage local y coordinate into screen coordinates. */
  fromHydraY(localY: number): number {
    return this.hOffsetY + localY * this.hScale;
  }

  setStation(next: OracleStation): void {
    this.station = next;
    this.reduced = reducedMotion();
  }

  toggleStation(): void {
    this.setStation(this.station === 0 ? 2 : this.station === 2 ? 1 : 0);
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.psiLabel.tint = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    const muted = dark ? SOLARIZED.base01 : SOLARIZED.base1;
    this.inaccLabel.tint = SOLARIZED.violet;
    this.inaccAlpha = dark ? 0.62 : 0.52;
    this.markAlpha = dark ? 0.62 : 0.56;
    this.tapeLabel.tint = muted;
    this.limLabel.tint = muted;
    this.dial.setTheme(dark);
    for (const t of this.ringLabels) {
      t.tint = dark ? SOLARIZED.base1 : SOLARIZED.base00;
      t.alpha = 0.8;
    }
  }

  setShown(on: boolean): void {
    if (on === this.onStage) return;
    this.onStage = on;
    this.layer.visible = on;
    if (!on) {
      this.pulses.length = 0;
      this.carries.length = 0;
      this.prevPhases.fill(-1);
      this.hoverRing = 0;
      this.written = -1;
      this.arrived = false;
      this.prevChal = -1;
      this.prevCompSum = -1;
      this.prevChalFailed = false;
      this.eyeGfx.clear();
      if (this.cursor) this.canvas.style.cursor = this.cursor = "";
    }
  }

  reset(): void {
    this.pulses.length = 0;
    this.carries.length = 0;
    this.prevPhases.fill(-1);
    this.carryCooldowns.fill(0);
    this.lastCollapses = -1;
    this.lastAlignments = "";
    this.alignFlash = 0;
    this.pulseCooldown = 0;
    this.station = 0;
    this.pan = 0;
    this.over = 0;
    this.panSpring.set(0);
    this.overSpring.set(0);
    this.hScale = 1;
    this.hOffsetX = 0;
    this.hOffsetY = 0;
    this.reduced = reducedMotion();
    this.written = -1;
    this.arrived = false;
    this.prevChal = -1;
    this.prevCompSum = -1;
    this.prevChalFailed = false;
    this.eye.reset();
    this.eyeGfx.clear();
    if (this.sized) {
      this.sw.set(this.targetW);
      this.sh.set(this.targetH);
      this.applyBounds(this.targetW, this.targetH);
    }
  }

  private updateCameraGeometry(): void {
    const w = this.vw;
    const h = this.vh;
    if (w <= 0 || h <= 0) {
      this.hScale = 1;
      this.hOffsetX = 0;
      this.hOffsetY = 0;
      return;
    }
    const topReserve = 46;
    const bottomReserve = 28;
    const usableH = Math.max(120, h - topReserve - bottomReserve);
    const closeCy = this.vy + topReserve + usableH * 0.53;
    const overCy = this.vy + topReserve + usableH * 0.54;
    const vertCapFull = Math.max(36, Math.min(usableH * 0.53 - 72, usableH * 0.47 - 48));
    const fullMaxR = Math.max(36, Math.min(w * 0.25, h * 0.33, vertCapFull));
    const vertCapOver = Math.max(34, Math.min(usableH * 0.54 - 72, usableH * 0.46 - 48));
    const widthCapOver = Math.max(34, w * 0.23 - 41);
    const overMaxR = Math.max(34, Math.min(widthCapOver, vertCapOver, w * 0.165, h * 0.24));
    const fullMinR = Math.max(20, Math.min(fullMaxR * 0.25, fullMaxR - 18));
    const overMinR = Math.max(16, Math.min(overMaxR * 0.25, overMaxR - 18));
    this.maxR = lerp(fullMaxR, overMaxR, this.over);
    this.minR = lerp(fullMinR, overMinR, this.over);
    const closeCx = this.vx + w * 0.41 - this.stationSpan * (1 - this.pan);
    const minOverCx = overMaxR + 52;
    const maxOverCx = Math.max(minOverCx, w * 0.46 - overMaxR - 30);
    const overCx = this.vx + clamp(w * 0.24, minOverCx, maxOverCx);
    this.overCx = overCx;
    this.cx = lerp(closeCx, overCx, this.over);
    this.cy = lerp(closeCy, overCy, this.over);

    const widthScale = clamp(0.42 + 0.2 * clamp01((w - 420) / 500), 0.42, 0.62);
    const aspectScale = clamp(0.5 + 0.14 * clamp01((w / Math.max(1, h) - 0.9) / 0.9), 0.48, 0.64);
    const overScale = Math.min(widthScale, aspectScale);
    this.hScale = lerp(1, overScale, this.over);
    const closeHx = this.pan * Math.max(this.stationSpan, w * 1.15);
    const overHydraCenterX = this.vx + w * 0.765;
    const overHydraBottomY = this.vy + h * 0.92;
    const overHx = overHydraCenterX - (this.vx + w * 0.5) * overScale;
    const overHy = overHydraBottomY - (this.vy + h) * overScale;
    this.hOffsetX = lerp(closeHx, overHx, this.over);
    this.hOffsetY = lerp(0, overHy, this.over);
  }

  private applyBounds(w: number, h: number): void {
    this.vw = w;
    this.vh = h;
    this.psiMargin = Math.min(56, Math.max(36, w * 0.12));
    this.stationSpan = Math.max(200, w - this.psiMargin * 2);
    this.updateCameraGeometry();
  }

  /** Advances the three-view camera springs and viewport bounds toward their targets. */
  stepPan(dt: number): void {
    const step = Math.max(0, dt);
    this.recheck -= step;
    if (this.recheck <= 0) {
      this.recheck = 1;
      this.reduced = reducedMotion();
    }
    if (this.sized) {
      const w = this.reduced ? this.targetW : this.sw.step(this.targetW, VIEW_SPRING, step);
      const h = this.reduced ? this.targetH : this.sh.step(this.targetH, VIEW_SPRING, step);
      if (this.reduced) {
        this.sw.set(w);
        this.sh.set(h);
      }
      this.applyBounds(w, h);
    }
    const panGoal = this.station === 0 ? 0 : this.station === 1 ? 1 : 0.5;
    const overGoal = this.station === 2 ? 1 : 0;
    if (this.reduced) {
      this.pan = panGoal;
      this.over = overGoal;
      this.panSpring.set(panGoal);
      this.overSpring.set(overGoal);
    } else {
      this.panSpring.clamp(panGoal, CAMERA_OMEGA);
      this.overSpring.clamp(overGoal, CAMERA_OMEGA);
      this.pan = clamp01(this.panSpring.step(panGoal, CAMERA_OMEGA, step));
      this.over = clamp01(this.overSpring.step(overGoal, CAMERA_OMEGA, step));
      if (Math.abs(this.pan - panGoal) < 0.0005 && Math.abs(this.panSpring.velocity) < 0.001) {
        this.pan = panGoal;
        this.panSpring.set(panGoal);
      }
      if (Math.abs(this.over - overGoal) < 0.0005 && Math.abs(this.overSpring.velocity) < 0.001) {
        this.over = overGoal;
        this.overSpring.set(overGoal);
      }
    }
    this.updateCameraGeometry();
  }

  /** Stores the target stage bounds for all camera views. */
  setViewport(v: Box): void {
    this.vx = v.x;
    this.vy = v.y;
    this.targetW = v.w;
    this.targetH = v.h;
    if (!this.sized) {
      this.sized = true;
      this.sw.set(v.w);
      this.sh.set(v.h);
      this.applyBounds(v.w, v.h);
    }
  }

  private radiusOf(k: number, count: number): number {
    if (count <= 1) return lerp(this.minR + 18, this.maxR, 0.5);
    const frac = (k - 1) / (count - 1);
    return lerp(this.minR + 18, this.maxR, Math.pow(frac, 0.9));
  }

  /** Returns the 1-indexed ring under screen point (px, py), or 0 when outside. */
  ringAt(px: number, py: number): number {
    if (!this.onStage || this.ringCount < 1 || (this.pan < 0.2 && this.over < 0.2)) return 0;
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
    return bestDist <= Math.max(12, this.bandW * 0.85) ? best : 0;
  }

  /** Returns whether screen point (px, py) hits the Oracle lens core. */
  coreAt(px: number, py: number): boolean {
    return this.onStage && (this.pan >= 0.2 || this.over >= 0.2) && Math.hypot(px - this.cx, py - this.cy) <= this.minR * 0.72 + 8;
  }

  /** Pokes the Oracle lens eye. */
  poke(): void {
    this.eye.poke();
  }

  private sampleCable(outX: number, outY: number, hydraX: number, hydraY: number): { midFrac: number; midIdx: number; midX: number; midY: number } {
    const floorY = this.vy + this.vh - 34;
    const sway = Math.sin(this.visualTime * 1.15) * 1.5;
    const endX = hydraX - 8;
    const endY = hydraY + 2;
    const span = Math.max(12, endX - outX);
    const overCouplerX = outX + Math.max(24, span * 0.46);
    const rawCouplerX = lerp(this.vx + this.psiMargin + this.shiftX, overCouplerX, this.over);
    const minCouplerX = outX + Math.min(32, span * 0.34);
    const maxCouplerX = endX - Math.min(24, span * 0.28);
    const couplerX = clamp(rawCouplerX, minCouplerX, Math.max(minCouplerX, maxCouplerX));
    const gapToPsi = Math.max(8, couplerX - outX);
    const dropLen = Math.min(44, Math.max(10, Math.min(gapToPsi * 0.56, span * 0.24)));
    const dropX = outX + dropLen * 0.44;
    const bend = Math.min(6, dropLen * 0.22);
    const joinX = Math.min(couplerX - 6, outX + dropLen);
    const entryMin = couplerX + Math.min(18, Math.max(4, (endX - couplerX) * 0.45));
    const entryX = clamp(endX - Math.min(28, span * 0.22), entryMin, endX);
    const midY = floorY + sway;
    const seg1 = Math.floor(CABLE_PTS * 0.24);
    const seg2 = Math.floor(CABLE_PTS * 0.88);
    const midIdx = Math.floor((seg1 + seg2) * 0.5);

    for (let i = 0; i <= CABLE_PTS; i++) {
      if (i <= seg1) {
        const t = i / seg1;
        this.cableX[i] = cubic(outX, dropX + bend, dropX - bend * 0.33, joinX, t);
        this.cableY[i] = cubic(outY, outY + 6, midY, midY, t);
      } else if (i <= midIdx) {
        const t = (i - seg1) / (midIdx - seg1);
        this.cableX[i] = lerp(joinX, couplerX, t);
        this.cableY[i] = midY;
      } else if (i <= seg2) {
        const t = (i - midIdx) / (seg2 - midIdx);
        this.cableX[i] = lerp(couplerX, entryX, t);
        this.cableY[i] = midY;
      } else {
        const t = (i - seg2) / (CABLE_PTS - seg2);
        const sx = this.cableX[seg2];
        const sy = this.cableY[seg2];
        const pull = Math.min(6, Math.max(0, (endX - sx) * 0.25));
        this.cableX[i] = cubic(sx, lerp(sx, endX, 0.55), endX - pull, endX, t);
        this.cableY[i] = cubic(sy, sy, endY + 2, endY, t);
      }
    }

    this.cableDist[0] = 0;
    for (let i = 1; i <= CABLE_PTS; i++) {
      this.cableDist[i] = this.cableDist[i - 1] + Math.hypot(this.cableX[i] - this.cableX[i - 1], this.cableY[i] - this.cableY[i - 1]);
    }
    const total = Math.max(1, this.cableDist[CABLE_PTS]);
    for (let i = 1; i <= CABLE_PTS; i++) this.cableDist[i] /= total;

    const mid = this.cableMid;
    mid.midFrac = this.cableDist[midIdx];
    mid.midIdx = midIdx;
    mid.midX = this.cableX[midIdx];
    mid.midY = this.cableY[midIdx];
    return mid;
  }

  private cablePointAt(frac: number): { x: number; y: number; tx: number; ty: number } {
    const f = Math.max(0, Math.min(1, frac));
    let i = 1;
    while (i < CABLE_PTS && this.cableDist[i] < f) i++;
    const d0 = this.cableDist[i - 1];
    const d1 = this.cableDist[i];
    const u = d1 > d0 ? (f - d0) / (d1 - d0) : 0;
    const dx = this.cableX[i] - this.cableX[i - 1];
    const dy = this.cableY[i] - this.cableY[i - 1];
    const len = Math.hypot(dx, dy) || 1;
    const pt = this.cablePt;
    pt.x = lerp(this.cableX[i - 1], this.cableX[i], u);
    pt.y = lerp(this.cableY[i - 1], this.cableY[i], u);
    pt.tx = dx / len;
    pt.ty = dy / len;
    return pt;
  }

  private strokeCableRange(g: Graphics, fromIdx: number, toIdx: number, width: number, color: number, alpha: number, offY = 0): void {
    g.moveTo(this.cableX[fromIdx], this.cableY[fromIdx] + offY);
    for (let i = fromIdx + 1; i <= toIdx; i++) g.lineTo(this.cableX[i], this.cableY[i] + offY);
    g.stroke({ width, color, alpha, cap: "round", join: "round" });
  }

  private drawArc(g: Graphics, r: number, start: number, end: number, width: number, color: number, alpha: number): void {
    g.moveTo(this.cx + Math.cos(start) * r, this.cy + Math.sin(start) * r);
    g.arc(this.cx, this.cy, r, start, end);
    g.stroke({ width, color, alpha });
  }

  private drawCore(g: Graphics, o: Oracle, coreR: number, firstInner: number, line: number, bg: number, hair: number, rate: number): void {
    g.circle(this.cx, this.cy, coreR);
    g.fill({ color: SOLARIZED.violet, alpha: this.dark ? 0.22 : 0.14 });
    g.stroke({ width: 1.8, color: o.limit ? SOLARIZED.yellow : SOLARIZED.violet, alpha: 0.9 });

    const stateR = coreR - 4.2;
    g.circle(this.cx, this.cy, stateR);
    g.stroke({ width: 0.65, color: SOLARIZED.violet, alpha: Math.min(0.32, 0.2 * hair) });

    const stepRate = 1.6 + Math.min(3.0, Math.log10(1 + rate));
    const atLimit = this.alignFlash > 0.25 || this.carries.length > 0;
    const oneState = o.challenge === BEAVER;
    const activeState = oneState ? 1 : atLimit ? 0 : (Math.floor(this.visualTime * stepRate) + o.writes) % CORE_STATES;
    for (let s = 0; s < CORE_STATES; s++) {
      if (oneState && s !== activeState && s !== 0) continue;
      const a = (s / CORE_STATES) * TAU;
      const sx = this.cx + Math.cos(a) * stateR;
      const sy = this.cy + Math.sin(a) * stateR;
      const isLim = s === 0;
      const isActive = s === activeState;
      const r = isActive ? 2.4 : isLim ? 1.7 : 1.2;
      const col = isLim ? SOLARIZED.yellow : isActive ? SOLARIZED.cyan : SOLARIZED.violet;
      if (isActive) {
        g.circle(sx, sy, 4.4);
        g.fill({ color: col, alpha: 0.2 });
      }
      g.circle(sx, sy, r);
      g.fill({ color: isActive ? col : bg, alpha: isActive ? 0.94 : 0.85 });
      g.stroke({ width: 0.85, color: col, alpha: isActive ? 0.96 : Math.min(0.48, (isLim ? 0.42 : 0.24) * hair) });
    }

    if (firstInner > coreR + 6) {
      for (let q = 0; q < 4; q++) {
        const a = q * (Math.PI * 0.5);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        g.moveTo(this.cx + ca * (coreR + 2), this.cy + sa * (coreR + 2));
        g.lineTo(this.cx + ca * (firstInner - 2), this.cy + sa * (firstInner - 2));
        g.stroke({ width: 0.75, color: line, alpha: Math.min(0.32, 0.18 * hair) });
      }
    }

    if (o.limit) {
      this.drawArc(g, coreR + 5, -0.12, Math.PI + 0.12, 1.2, SOLARIZED.violet, 0.55);
    }
  }

  private drawGapGuides(g: Graphics, rA: number, rB: number, innerHalf: number, k: number, line: number, hair: number): void {
    const gapInner = rA + innerHalf + 1.5;
    const gapOuter = rB - innerHalf - 1.5;
    if (gapOuter - gapInner < 4) return;
    const gapR = (gapInner + gapOuter) * 0.5;
    const segs = 6 + (k % 3) * 2;
    const dir = k % 2 === 0 ? 1 : -1;
    const spin = this.spin * dir * (0.055 + k * 0.014);
    const arcSpan = (TAU / segs) * 0.34;
    const arcAlpha = Math.min(0.28, 0.15 * hair);
    for (let s = 0; s < segs; s++) {
      const a0 = spin + (s / segs) * TAU;
      this.drawArc(g, gapR, a0, a0 + arcSpan, 0.7, line, arcAlpha);
    }
    for (let q = 1; q < 4; q++) {
      const a = q * (Math.PI * 0.5);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.moveTo(this.cx + ca * gapInner, this.cy + sa * gapInner);
      g.lineTo(this.cx + ca * gapOuter, this.cy + sa * gapOuter);
      g.stroke({ width: 0.7, color: line, alpha: Math.min(0.28, 0.15 * hair) });
    }
  }

  private drawVernier(g: Graphics, bezelR: number, line: number, hair: number): void {
    g.circle(this.cx, this.cy, bezelR);
    g.stroke({ width: 0.75, color: line, alpha: Math.min(0.36, 0.24 * hair) });

    const spin = this.spin * 0.032;
    for (let i = 0; i < VERNIER_TICKS; i++) {
      const a = spin + (i / VERNIER_TICKS) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const major = i % 18 === 0;
      const mid = i % 6 === 0;
      const len = major ? 5.2 : mid ? 3.4 : 1.8;
      const alpha = Math.min(0.5, (major ? 0.34 : mid ? 0.22 : 0.13) * hair);
      g.moveTo(this.cx + ca * bezelR, this.cy + sa * bezelR);
      g.lineTo(this.cx + ca * (bezelR + len), this.cy + sa * (bezelR + len));
      g.stroke({ width: major ? 1.0 : 0.65, color: major ? SOLARIZED.violet : line, alpha });
    }

    const sweepR = bezelR + 5.5;
    const sweepSpin = -this.spin * 0.055;
    const bracketAlpha = Math.min(0.36, 0.2 * hair);
    for (let i = 0; i < 4; i++) {
      const a0 = sweepSpin + (i / 4) * TAU + Math.PI * 0.25 - 0.16;
      const a1 = a0 + 0.32;
      this.drawArc(g, sweepR, a0, a1, 0.85, SOLARIZED.violet, bracketAlpha);
      for (let e = 0; e < 2; e++) {
        const endA = e === 0 ? a0 : a1;
        const ce = Math.cos(endA);
        const se = Math.sin(endA);
        g.moveTo(this.cx + ce * sweepR, this.cy + se * sweepR);
        g.lineTo(this.cx + ce * (sweepR - 3.6), this.cy + se * (sweepR - 3.6));
        g.stroke({ width: 0.8, color: SOLARIZED.violet, alpha: bracketAlpha });
      }
    }
  }

  private drawHeadBracket(g: Graphics, r: number, innerHalf: number, angle: number, color: number, bg: number, alpha: number, focused: boolean): void {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const tx = -sa;
    const ty = ca;
    const rIn = r - innerHalf - 2.6;
    const rOut = r + innerHalf + 2.6;
    const cap = focused ? 3.0 : 2.3;

    g.moveTo(this.cx + ca * rIn, this.cy + sa * rIn);
    g.lineTo(this.cx + ca * rOut, this.cy + sa * rOut);
    g.stroke({ width: focused ? 1.4 : 1.1, color, alpha: 0.82 * alpha });

    g.moveTo(this.cx + ca * rOut - tx * cap, this.cy + sa * rOut - ty * cap);
    g.lineTo(this.cx + ca * rOut + tx * cap, this.cy + sa * rOut + ty * cap);
    g.stroke({ width: 1.1, color, alpha: 0.72 * alpha });

    g.moveTo(this.cx + ca * rIn - tx * cap, this.cy + sa * rIn - ty * cap);
    g.lineTo(this.cx + ca * rIn + tx * cap, this.cy + sa * rIn + ty * cap);
    g.stroke({ width: 1.1, color, alpha: 0.72 * alpha });

    const bx = this.cx + ca * r;
    const by = this.cy + sa * r;
    g.circle(bx, by, focused ? 3.2 : 2.5);
    g.fill({ color: focused ? color : bg, alpha: 0.96 * alpha });
    g.stroke({ width: 1.4, color, alpha: 0.95 * alpha });
  }

  private flowOf(k: number, fixed: boolean): number {
    return fixed ? 0 : smoothstep(FLOW_LO, FLOW_HI, this.rates[k - 1]);
  }

  /** Draws harmonic infinite concentric rings, ω-meridian, and three-view floor cable. */
  update(o: Oracle, dt: number, pointerX: number, pointerY: number, hydraX: number, hydraY: number, onArrive?: (x: number, y: number) => void): void {
    if (!this.onStage || this.vw <= 0 || this.vh <= 0) return;
    const n = Math.min(MAX_RINGS, o.labels.length);
    this.ringCount = n;
    this.visualTime += dt;
    const fixed = o.halted !== 0 || o.closed;
    if (!fixed) this.spin += dt;
    const ds = dialsOf(o);
    const fx = effects(o);
    const ended = atEnd(o);
    let carried = 0;
    for (let i = 0; i < n; i++) {
      const size = Math.max(1, ringSize(o, ds, i));
      this.turns[i] = dialTurn(o, ds, i);
      this.rates[i] = (ringSpeed(o, i, fx) + carried * fx.carryMove) / size;
      this.sizes[i] = size;
      this.entries[i] = o.pos[i] + 1;
      carried = this.rates[i];
    }
    if (this.pulseCooldown > 0) this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);

    this.updateCameraGeometry();
    const screenHydraX = this.fromHydraX(hydraX);
    const screenHydraY = this.fromHydraY(hydraY);

    const top = ringText(topLabel(o));
    const wrote = this.lastCollapses >= 0 && o.writes > this.lastCollapses;
    if (this.lastCollapses < 0) {
      this.lastCollapses = o.writes;
      this.lastAlignments = top;
    } else {
      if (o.writes > this.lastCollapses && this.pulses.length < MAX_PULSES && this.pulseCooldown <= 0) {
        this.pulses.push({ t: 0 });
        this.pulseCooldown = PULSE_MIN_GAP;
        this.alignFlash = Math.max(this.alignFlash, 0.75);
      }
      if (top !== this.lastAlignments) this.alignFlash = 1;
      this.lastCollapses = o.writes;
      this.lastAlignments = top;
    }

    if (this.alignFlash > 0) this.alignFlash = Math.max(0, this.alignFlash - dt * ALIGN_FADE);

    for (let k = 1; k < n; k++) {
      const idx = k - 1;
      const phase = this.turns[idx];
      const prev = this.prevPhases[idx];
      if (this.carryCooldowns[idx] > 0) this.carryCooldowns[idx] = Math.max(0, this.carryCooldowns[idx] - dt);
      const revRate = this.rates[idx];
      const wrapped = prev >= 0 && phase < prev - 0.35;
      const streamDue = revRate >= FLOW_LO && this.carryCooldowns[idx] <= 0;
      if ((wrapped || streamDue) && this.carries.length < MAX_CARRIES) {
        this.carries.push({ ring: k, t: 0 });
        this.carryCooldowns[idx] = revRate >= FLOW_LO ? Math.max(0.32, 0.9 / (1 + Math.log10(1 + revRate))) : 0.14;
      }
      this.prevPhases[idx] = phase;
    }

    for (let i = this.carries.length - 1; i >= 0; i--) {
      this.carries[i].t += dt * CARRY_SPEED;
      if (this.carries[i].t >= 1) this.carries.splice(i, 1);
    }

    let pulseArrived = false;
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      this.pulses[i].t += dt * PULSE_SPEED;
      if (this.pulses[i].t >= 1) {
        this.pulses.splice(i, 1);
        onArrive?.(screenHydraX, screenHydraY);
        pulseArrived = true;
      }
    }

    this.hoverRing = this.ringAt(pointerX, pointerY);
    const nextCursor = this.hoverRing > 0 || this.coreAt(pointerX, pointerY) ? "pointer" : "";
    if (nextCursor !== this.cursor) this.canvas.style.cursor = this.cursor = nextCursor;

    const g = this.gfx;
    g.clear();

    const bg = this.dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const track = this.dark ? SOLARIZED.base02 : SOLARIZED.base2;
    const line = this.dark ? SOLARIZED.base01 : SOLARIZED.base1;
    const jacket = this.dark ? SOLARIZED.base02 : SOLARIZED.base00;
    const jacketEdge = SOLARIZED.base01;
    const hair = this.dark ? 1.25 : 1.0;
    const bandW = Math.max(8, Math.min(20, (this.maxR - this.minR) / (n + 1.8)));
    this.bandW = bandW;
    const innerHalf = bandW * 0.5;
    const strokeW = Math.max(2.5, bandW - 4);
    const haloR = this.maxR + innerHalf + 14;
    const bezelR = haloR + 6;
    const outX = this.cx + bezelR + 2;
    const outY = this.cy;

    const coreR = this.minR * 0.72;
    const ringsVisible = this.cx + this.maxR + 48 > this.vx - 20;
    const dialRefX = lerp(this.vx + this.vw * 0.41, this.overCx, this.over);
    const dialLeft = this.vx - dialRefX;
    const dialRight = this.vx + this.vw * (1 - 0.44 * this.over) - dialRefX;
    const tapeFade = this.dial.update(tapeModel(o, this.tapeView), dt, this.cx, this.cy, bezelR + 2, dialLeft, dialRight, this.vy - this.cy, ringsVisible);
    const vernier = 1 - tapeFade;
    const marks = ringsVisible && vernier > 0.001;
    this.inaccLabel.visible = marks;
    this.tapeLabel.visible = marks;
    this.limLabel.visible = marks;
    this.inaccLabel.alpha = this.inaccAlpha * vernier;
    this.tapeLabel.alpha = this.markAlpha * vernier;
    this.limLabel.alpha = this.markAlpha * vernier;

    if (ringsVisible) {
      const firstR = this.radiusOf(1, n);
      this.drawCore(g, o, coreR, firstR - innerHalf, line, bg, hair, this.rates[0] * this.sizes[0]);

      this.inaccLabel.tint = o.limit ? SOLARIZED.yellow : SOLARIZED.violet;
      this.inaccLabel.position.set(this.cx, this.cy - bezelR - 13);
      this.tapeLabel.position.set(this.cx - bezelR - 14, this.cy);
      this.limLabel.position.set(this.cx, this.cy + bezelR + 12);

      const prog = this.turns[n - 1];

      for (let e = 1; e <= ECHO_RINGS; e++) {
        const er = this.maxR + innerHalf + 12 * (1 - Math.pow(0.56, e));
        g.circle(this.cx, this.cy, er);
        g.stroke({ width: Math.max(0.6, 1.2 - e * 0.16), color: SOLARIZED.violet, alpha: Math.max(0.05, 0.26 - e * 0.055) });
      }
      if (marks) this.drawVernier(g, bezelR, line, hair * vernier);

      for (let k = 1; k < n; k++) {
        this.drawGapGuides(g, this.radiusOf(k, n), this.radiusOf(k + 1, n), innerHalf, k, line, hair);
      }

      for (let k = 1; k <= MAX_RINGS; k++) {
        const label = this.ringLabels[k - 1];
        label.visible = k <= n;
        if (k > n) continue;
        const text = ringText(ringLabel(o, k - 1));
        if (label.text !== text) label.text = text;
        label.position.set(this.cx, this.cy - this.radiusOf(k, n));
      }

      for (let k = 1; k <= n; k++) {
        const r = this.radiusOf(k, n);
        const isOuter = k === n;
        const isFocus = isOuter && ended;
        const isHover = this.hoverRing === k;
        const ticks = Math.min(MAX_TICKS, this.sizes[k - 1]);
        const phase = this.turns[k - 1];
        const revRate = this.rates[k - 1];
        const flow = this.flowOf(k, fixed);
        const logPower = Math.min(3.5, Math.log10(1 + revRate));
        const arcCol = k === 1 ? SOLARIZED.blue : isOuter ? SOLARIZED.cyan : SOLARIZED.violet;

        g.circle(this.cx, this.cy, r);
        g.stroke({ width: bandW, color: track, alpha: 0.9 });

        const borderCol = isFocus ? SOLARIZED.yellow : isHover ? SOLARIZED.blue : isOuter ? SOLARIZED.violet : line;
        const borderW = isFocus ? 2 : isHover ? 1.5 : 1;
        const borderAlpha = isFocus ? 0.95 : isHover ? 0.75 : isOuter ? 0.65 : 0.4;

        g.circle(this.cx, this.cy, r + innerHalf);
        g.stroke({ width: borderW, color: borderCol, alpha: borderAlpha });
        g.circle(this.cx, this.cy, r - innerHalf);
        g.stroke({ width: 1, color: line, alpha: 0.35 });

        this.drawArc(g, r, TAU - 0.55, TAU - 0.01, Math.max(1.5, strokeW * 0.75), SOLARIZED.yellow, 0.13 + this.alignFlash * 0.18);

        const tapeR = r + innerHalf * 0.42;
        const tapeW = Math.max(2.0, bandW * 0.25);
        const entry = this.entries[k - 1];
        for (let m = 0; m < OMEGA_STEPS; m++) {
          const u0 = 1 - Math.pow(0.8, m);
          const u1 = 1 - Math.pow(0.8, m + 1);
          if (tapeBit(entry, m) === 1) {
            const pad = Math.min(0.012, (u1 - u0) * TAU * 0.16);
            const a0 = u0 * TAU + pad;
            const a1 = u1 * TAU - pad;
            if (a1 > a0) {
              const cellCol = m >= 10 ? SOLARIZED.yellow : arcCol;
              this.drawArc(g, tapeR, a0, a1, tapeW, cellCol, Math.min(0.32, (m >= 10 ? 0.24 : 0.19) * hair));
            }
          }
        }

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
          const alpha = nearLimit ? Math.min(0.72, 0.18 + (m - 9) * 0.03) : Math.max(0.16, 0.42 - m * 0.02);
          g.stroke({ width: nearLimit ? 0.72 : 0.85, color: col, alpha });
        }

        const segSpan = TAU / ticks;
        for (let t = 0; t < ticks; t++) {
          const a0 = t * segSpan;
          const c0 = Math.cos(a0);
          const s0 = Math.sin(a0);
          g.moveTo(this.cx + c0 * (r - innerHalf), this.cy + s0 * (r - innerHalf));
          g.lineTo(this.cx + c0 * (r + innerHalf + (t === 0 ? 0 : 1.8)), this.cy + s0 * (r + innerHalf + (t === 0 ? 0 : 1.8)));
          g.stroke({ width: t === 0 ? 2.0 : 1.35, color: t === 0 ? SOLARIZED.yellow : borderCol, alpha: t === 0 ? 0.9 : 0.7 });

          for (let sub = 1; sub <= 3; sub++) {
            const subA = a0 + segSpan * (1 - Math.pow(0.5, sub));
            const cs = Math.cos(subA);
            const ss = Math.sin(subA);
            g.moveTo(this.cx + cs * (r - innerHalf), this.cy + ss * (r - innerHalf));
            g.lineTo(this.cx + cs * (r - innerHalf * 0.36), this.cy + ss * (r - innerHalf * 0.36));
            g.stroke({ width: 0.65, color: line, alpha: Math.min(0.28, (0.17 - sub * 0.025) * hair) });
          }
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
            this.drawArc(g, r, tail, head, Math.max(2, strokeW * 0.62), arcCol, (0.42 + 0.08 * logPower) * flow);
            const ch = Math.cos(head);
            const sh = Math.sin(head);
            g.moveTo(this.cx + ch * (r - innerHalf - 1.4), this.cy + sh * (r - innerHalf - 1.4));
            g.lineTo(this.cx + ch * (r + innerHalf + 1.4), this.cy + sh * (r + innerHalf + 1.4));
            g.stroke({ width: 0.95, color: arcCol, alpha: 0.55 * flow });
          }
        }

        if (flow < 0.99) {
          const discreteAlpha = 1 - flow;
          const sweep = Math.max(0.02, phase * TAU);
          this.drawArc(g, r, 0, sweep, strokeW, arcCol, (k === 1 ? 0.5 : 0.38) * discreteAlpha);

          if (phase > 0.62) {
            const zenoGlow = smoothstep(0.62, 0.98, phase);
            for (let e = 1; e <= 3; e++) {
              const ea = Math.max(0, sweep - e * (0.14 - zenoGlow * 0.08));
              g.circle(this.cx + Math.cos(ea) * r, this.cy + Math.sin(ea) * r, Math.max(1.5, 2.8 - e * 0.5));
              g.fill({ color: SOLARIZED.yellow, alpha: (0.6 - e * 0.15) * zenoGlow * discreteAlpha });
            }
          }

          this.drawHeadBracket(g, r, innerHalf, sweep, arcCol, bg, discreteAlpha, isFocus);
        }
      }

      if (prog > 0.005) {
        this.drawArc(g, haloR, 0, prog * TAU, 2.0, prog >= 0.99 ? SOLARIZED.yellow : SOLARIZED.cyan, 0.7);
      }

      g.moveTo(this.cx + coreR, this.cy);
      g.lineTo(outX, this.cy);
      g.stroke({ width: 5.0 + this.alignFlash * 3.0, color: SOLARIZED.yellow, alpha: 0.14 + this.alignFlash * 0.22 });
      g.moveTo(this.cx + coreR, this.cy);
      g.lineTo(outX, this.cy);
      g.stroke({ width: 1.9 + this.alignFlash * 1.2, color: SOLARIZED.yellow, alpha: 0.9 });

      for (const cp of this.carries) {
        if (cp.ring >= n) continue;
        const x0 = this.cx + this.radiusOf(cp.ring, n) + innerHalf;
        const x1 = this.cx + this.radiusOf(cp.ring + 1, n) - innerHalf;
        if (x1 <= x0) continue;
        const px = lerp(x0, x1, cp.t);
        const fade = Math.sin(cp.t * Math.PI);
        g.moveTo(x0, this.cy);
        g.lineTo(x1, this.cy);
        g.stroke({ width: 2.2, color: SOLARIZED.yellow, alpha: 0.28 * fade });
        g.circle(px, this.cy, 2.2);
        g.fill({ color: SOLARIZED.yellow, alpha: 0.85 * fade });
      }

      g.circle(this.cx + coreR, this.cy, 2.6);
      g.fill({ color: bg, alpha: 0.95 });
      g.stroke({ width: 1.2, color: SOLARIZED.yellow, alpha: 0.85 });

      for (let k = 1; k <= n; k++) {
        const r = this.radiusOf(k, n);
        const isOuter = k === n;
        const phase = this.turns[k - 1];
        const flow = this.flowOf(k, fixed);
        const quiet = 1;
        const arcCol = k === 1 ? SOLARIZED.blue : isOuter ? SOLARIZED.cyan : SOLARIZED.violet;
        const charge = quiet * (flow > 0.4 ? 0.55 + 0.35 * Math.sin(this.visualTime * 3.4 + k * 1.1) : smoothstep(0.65, 0.99, phase));
        const rx = this.cx + r;
        const gateH = innerHalf + 2.4;
        const gateAlpha = Math.min(0.58, (0.26 + charge * 0.22) * hair * quiet);
        g.moveTo(rx - 2.2, this.cy - gateH);
        g.lineTo(rx - 2.2, this.cy - 4.2);
        g.moveTo(rx - 2.2, this.cy + 4.2);
        g.lineTo(rx - 2.2, this.cy + gateH);
        g.stroke({ width: 0.75, color: SOLARIZED.yellow, alpha: gateAlpha });

        const relayR = 3.2 + charge * 0.6 + this.alignFlash * 0.8;
        if (charge > 0.25 || this.alignFlash > 0.1) {
          g.circle(rx, this.cy, relayR + 2.4);
          g.fill({ color: SOLARIZED.yellow, alpha: (0.14 * charge + 0.2 * this.alignFlash) });
        }
        g.circle(rx, this.cy, relayR);
        g.fill({ color: bg, alpha: 0.96 });
        g.stroke({ width: 1.2, color: SOLARIZED.yellow, alpha: (0.68 + charge * 0.3) * quiet });
        g.circle(rx, this.cy, 1.5);
        g.fill({ color: charge > 0.65 || this.alignFlash > 0.2 ? SOLARIZED.yellow : arcCol, alpha: 0.72 + charge * 0.28 });
      }

      if (this.alignFlash > 0.02) {
        const waveR = lerp(coreR + 6, bezelR + 8, 1 - this.alignFlash);
        this.drawArc(g, waveR, -0.45, 0.45, 1.5, SOLARIZED.yellow, 0.52 * this.alignFlash);
      }
    }

    let compSum = 0;
    for (let i = 0; i < o.completions.length; i++) compSum += o.completions[i];
    const chalFailed = o.challenge > 0 && (o.halted !== 0 || (ended && (!o.limit || tapeReady(o.tape)) && stalled(o)));
    const prevChal = this.prevChal;
    const prevCompSum = this.prevCompSum;
    const prevChalFailed = this.prevChalFailed;
    this.prevChal = o.challenge;
    this.prevCompSum = compSum;
    this.prevChalFailed = chalFailed;

    if (ringsVisible) {
      const e = this.eyeIn;
      const prog = this.turns[n - 1];
      const stuck = fixed || (ended && (!o.limit || tapeReady(o.tape)) && stalled(o));
      e.cx = this.cx;
      e.cy = this.cy;
      e.L = Math.min(coreR * 0.62, (coreR - DOT_RIM) / REACH);
      e.failed = chalFailed;
      e.asleep = stuck && !chalFailed;
      e.anticipation = this.rates[n - 1] > 0 ? smoothstep(0.8, 0.99, prog) * (1 - smoothstep(0.15, 0.4, this.rates[n - 1])) : 0;
      e.spin = this.flowOf(1, fixed);
      e.pointerX = pointerX;
      e.pointerY = pointerY;
      e.reach = bezelR + 40;
      e.hoverRing = this.hoverRing > 0;
      e.bead = false;
      let beadRing = 0;
      let beadT = -1;
      for (const cp of this.carries) {
        if (cp.ring < 2 || cp.ring >= n || this.flowOf(cp.ring, fixed) > 0.5) continue;
        if (cp.ring < beadRing || (cp.ring === beadRing && cp.t <= beadT)) continue;
        beadRing = cp.ring;
        beadT = cp.t;
        e.bead = true;
        e.beadX = lerp(this.cx + this.radiusOf(cp.ring, n), this.cx + this.radiusOf(cp.ring + 1, n), cp.t);
        e.beadY = this.cy;
      }
      for (let k = 1; k <= n; k++) {
        const a = this.turns[k - 1] * TAU;
        const r = this.radiusOf(k, n);
        e.points[2 * k - 2] = this.cx + Math.cos(a) * r;
        e.points[2 * k - 1] = this.cy + Math.sin(a) * r;
      }
      e.points[2 * n] = this.cx;
      e.points[2 * n + 1] = this.cy - bezelR;
      e.count = n + 1;
      e.topX = e.points[2 * n - 2];
      e.topY = e.points[2 * n - 1];
      e.eastX = lerp(outX + 60, screenHydraX, this.over);
      e.eastY = lerp(outY, screenHydraY - this.vh * 0.14 * this.hScale, this.over);
      let sign = Math.imul(Math.imul(o.tape | 0, 31) + (o.states | 0), 31) + (o.halts | 0);
      for (let i = 0; i < o.program.length; i++) sign = Math.imul(sign, 31) + (o.program[i] | 0);
      if (!o.auto) sign = Math.imul(sign, 31) + (o.freq[0] | 0);
      sign |= 0;
      const written = o.runWrites + o.labels.length;
      const brain = this.eye;
      if (prevChal >= 0) {
        if (compSum > prevCompSum) brain.event("celebrate");
        else if ((chalFailed && !prevChalFailed) || (prevChal > 0 && o.challenge === 0 && compSum === prevCompSum && !prevChalFailed)) {
          brain.event("fail");
        }
      }
      if (this.written >= 0) {
        if (written > this.written) brain.event("write");
        else if (wrote) brain.event("step");
        else if (o.auto === this.buyAuto && sign !== this.buySign) brain.event("buy");
      }
      if (pulseArrived) brain.event("hydra");
      this.buySign = sign;
      this.buyAuto = o.auto;
      this.written = written;
      const here = (this.station === 1 && this.pan > 0.96) || (this.station === 2 && this.over > 0.94);
      if (here && !this.arrived) {
        brain.event("arrive");
        this.arrived = true;
      } else if (this.station === 0 && this.pan < 0.04 && this.over < 0.04) {
        this.arrived = false;
      }
      this.eyeGfx.clear();
      this.eyeDraw.draw(this.eyeGfx, brain.update(e, dt), e.cx, e.cy, e.L, this.dark, coreR, this.radiusOf(1, n) - innerHalf);
    } else {
      this.written = -1;
      this.arrived = false;
      this.eyeGfx.clear();
    }

    const { midFrac, midIdx, midX, midY } = this.sampleCable(outX, outY, screenHydraX, screenHydraY);
    const outerFlow = this.flowOf(n, fixed);
    const trickleRate = fixed ? 0.08 : 0.22 + 0.06 * Math.min(4, Math.log10(1 + this.rates[0] * this.sizes[0]));

    this.strokeCableRange(g, 0, CABLE_PTS, 9.2, this.dark ? 0x000000 : SOLARIZED.base01, this.dark ? 0.34 : 0.12, 3);
    this.strokeCableRange(g, 0, CABLE_PTS, 8.4, jacketEdge, this.dark ? 0.75 : 0.55);
    this.strokeCableRange(g, 0, CABLE_PTS, 6.4, jacket, 0.92);

    for (let r = 1; r < CABLE_RIBS; r++) {
      const pt = this.cablePointAt(r / CABLE_RIBS);
      const nx = -pt.ty;
      const ny = pt.tx;
      g.moveTo(pt.x - nx * 3.2, pt.y - ny * 3.2);
      g.lineTo(pt.x + nx * 3.2, pt.y + ny * 3.2);
      g.stroke({ width: 1, color: bg, alpha: 0.34 });
    }

    const coreAlpha = 0.55 + 0.35 * outerFlow + 0.08 * Math.sin(this.visualTime * 2.4);
    this.strokeCableRange(g, 0, midIdx, 2.5 + outerFlow * 0.7, SOLARIZED.violet, coreAlpha);
    this.strokeCableRange(g, midIdx, CABLE_PTS, 2.5 + outerFlow * 0.7, SOLARIZED.cyan, coreAlpha);

    if (ringsVisible) {
      g.circle(outX, outY, 5.5);
      g.fill({ color: jacket, alpha: 0.98 });
      g.stroke({ width: 1.6, color: SOLARIZED.yellow, alpha: 0.9 });
    }

    for (let i = 0; i < TRICKLE_COUNT; i++) {
      const f = (this.visualTime * trickleRate + i / TRICKLE_COUNT) % 1;
      const pt = this.cablePointAt(f);
      const col = f >= midFrac ? SOLARIZED.cyan : SOLARIZED.violet;
      g.circle(pt.x, pt.y, 4.2);
      g.fill({ color: col, alpha: 0.16 + 0.14 * outerFlow });
      g.circle(pt.x, pt.y, 2.1);
      g.fill({ color: col, alpha: 0.74 + 0.2 * outerFlow });
    }

    let midGlow = outerFlow * 0.55;
    for (const pl of this.pulses) {
      midGlow = Math.max(midGlow, Math.max(0, 1 - Math.abs(pl.t - midFrac) * 6));
    }

    const couplerVisible = midX >= this.vx - 30 && midX <= this.vx + this.vw + 30;
    this.psiLabel.visible = couplerVisible;
    if (couplerVisible) {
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
    }

    for (const pl of this.pulses) {
      const post = pl.t >= midFrac;
      const col = post ? SOLARIZED.cyan : SOLARIZED.violet;
      for (let tail = 3; tail >= 1; tail--) {
        const tf = Math.max(0, pl.t - tail * 0.018);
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
