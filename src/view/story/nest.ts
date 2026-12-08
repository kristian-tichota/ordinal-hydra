import { Container } from "pixi.js";
import { VIEW } from "../../config";
import type { Box } from "../../ui/contract";
import { reducedMotion } from "../anim";
import { SpritePen } from "../duel/pen";
import { BLINK, NEUTRAL, SWAY_A, SWAY_F } from "../mood/feels";
import { clamp01, mix, smooth, smoother } from "../num";
import { Palette } from "../palette";
import type { HydraAtlas, Textures } from "../textures";

/** A drawn subtree, as the shapes of its children. */
export type Shape = readonly Shape[];

const TAU = Math.PI * 2;
const SHRINK = 0.82;
const TURN = 0.42;
const RISE = Math.PI / 2 + 0.35;
const SIDE = -0.95;
const SPREAD = 0.55;
const TWIG = 0.62;
const KID = 0.72;
const NECK_W = 0.07;
const NECK_TIP = 0.75;
const KNOT_R = 0.09;
const HEAD_S = 0.42;
const EYES_FROM = 7;
const BODY_R = 0.36;
const HEART_R = 0.16;
const BEND = 0.25;
const FAR = 0.72;
const FAR_LEVELS = 14;
const BEHIND = 4;
const AHEAD = 160;
const TINY = 0.25;
/** Seconds before the second copy starts to grow, the share by which each later wait shrinks, and the seconds a copy takes to grow. */
const GROW_S = 0.7;
const GROW_QUICKEN = 0.86;
const GROW_IN_S = 0.6;
const COVER_S = 0.6;
const CENTER_LEVELS = 1.5;
const PAD = 0.1;
const FIT_LEVELS = 60;
/** Dive speed in levels per second at the end of its ramp, and the seconds over which it then grows e-fold. */
const DIVE = 1.2;
const DIVE_GROWTH_S = 1.1;
const DIVE_MAX = 1e9;
/** Idle motion: spine and branch sway in radians and hertz, head turns, and blinks. */
const SPINE_A = 0.035;
const SPINE_F = 0.16;
const TWIG_A = 0.07;
const TWIG_F = 0.23;
const LOOK_A = 0.14;
const LOOK_F = 0.11;
const BLINK_S = 0.13;
const PHASE = 1.7;
/** The factor 1 / (1 − SHRINK·e^(i·TURN)) that sums a nest's tail. */
const TAIL_D = (1 - SHRINK * Math.cos(TURN)) ** 2 + (SHRINK * Math.sin(TURN)) ** 2;
const TAIL_X = (1 - SHRINK * Math.cos(TURN)) / TAIL_D;
const TAIL_Y = (SHRINK * Math.sin(TURN)) / TAIL_D;

/** Copies of one shape nested without end, each a fixed share smaller and turned, vanishing at a point; the camera can dive toward it ever faster. */
export class Nest {
  readonly layer = new Container();
  private readonly pen: SpritePen;
  private readonly palette = new Palette();
  private sides: Shape = [];
  private shown = false;
  private born = 0;
  private time = 0;
  /** Camera depth in levels, its glide back, and the dive's time and ramp. */
  private u = 0;
  private from = 0;
  private t = 1;
  private span = 0;
  private diving = false;
  private diveT = 0;
  private ramp = 0;
  /** Screen length of the first neck, and the screen points of the body and of the box centre. */
  private unit = 1;
  private bodyX = 0;
  private bodyY = 0;
  private midX = 0;
  private midY = 0;
  private readonly box: Box = { x: 0, y: 0, w: 0, h: 0 };
  /** Offsets of each drawn copy's neck base from the vanishing point, in first-neck lengths at the camera depth. */
  private readonly dx = new Float64Array(AHEAD + BEHIND + 2);
  private readonly dy = new Float64Array(AHEAD + BEHIND + 2);

  constructor(tex: Textures, atlas: HydraAtlas) {
    this.pen = new SpritePen(tex, atlas, 6000);
    this.layer.addChild(this.pen.layer);
    this.layer.visible = false;
  }

  /** Whether the nest is drawn. */
  get active(): boolean {
    return this.shown;
  }

  /** Share to which the nest covers the hydra drawn beneath it, from 0 to 1. */
  get cover(): number {
    return this.shown ? clamp01(this.born / COVER_S) : 0;
  }

  /** Unfolds copies with the given side branches from a body at a screen point toward the vanishing point. */
  show(sides: Shape, bodyX: number, bodyY: number): void {
    this.sides = sides;
    this.bodyX = bodyX;
    this.bodyY = bodyY;
    this.shown = true;
    this.layer.visible = true;
    this.born = 0;
    this.u = this.from = 0;
    this.t = 1;
    this.diving = false;
    this.fit();
  }

  hide(): void {
    this.shown = false;
    this.layer.visible = false;
  }

  setTheme(dark: boolean): void {
    this.palette.set(dark);
  }

  setBox(b: Box): void {
    Object.assign(this.box, b);
    if (this.shown) this.fit();
  }

  /** Dives toward the vanishing point, reaching speed over seconds, then ever faster without end. */
  dive(seconds: number): void {
    this.t = 1;
    this.diving = true;
    this.diveT = 0;
    this.ramp = reducedMotion() ? 0 : seconds;
  }

  /** Glides the camera back to the body over seconds. */
  rise(seconds: number): void {
    this.diving = false;
    this.from = this.u;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  update(dt: number): void {
    if (!this.shown) return;
    this.born += dt;
    this.time += dt;
    if (this.t < 1) {
      this.t = this.span > 0 ? Math.min(1, this.t + dt / this.span) : 1;
      this.u = this.from * (1 - smoother(this.t));
    } else if (this.diving) {
      this.diveT += dt;
      const r = this.diveT - this.ramp;
      this.u += dt * Math.min(DIVE_MAX, DIVE * (r < 0 ? smoother(this.diveT / this.ramp) : Math.exp(r / DIVE_GROWTH_S)));
    }
    this.draw();
  }

  /** Scales the nest at rest to fill the box above and beside its body. */
  private fit(): void {
    let minX = 0;
    let maxX = 0;
    let maxY = 0;
    let x = 0;
    let y = 0;
    for (let l = 0; l < FIT_LEVELS; l++) {
      const s = SHRINK ** l;
      const a = RISE + TURN * l;
      x += Math.cos(a) * s;
      y += Math.sin(a) * s;
      const reach = s * (TWIG + KID + HEAD_S);
      minX = Math.min(minX, x - reach);
      maxX = Math.max(maxX, x + reach);
      maxY = Math.max(maxY, y + reach);
    }
    const b = this.box;
    const padX = b.w * PAD;
    const padY = b.h * PAD;
    this.unit = Math.max(1, Math.min((this.bodyY - b.y - padY) / maxY, (this.bodyX - b.x - padX) / -minX, (b.x + b.w - padX - this.bodyX) / maxX));
    this.midX = b.x + b.w / 2;
    this.midY = b.y + b.h / 2;
  }

  /** Returns the swaying angle of copy l's neck, turned back by the camera depth. */
  private spine(l: number): number {
    return RISE + TURN * (l - this.u) + SPINE_A * Math.sin(TAU * SPINE_F * this.time + l * PHASE);
  }

  private draw(): void {
    const { pen, dx, dy } = this;
    const u = this.u;
    const first = Math.max(0, Math.floor(u) - BEHIND);
    let last = first;
    while (last < first + AHEAD && this.unit * SHRINK ** (last - u) >= TINY) last++;
    const tail = SHRINK ** (last - u);
    const ta = RISE + TURN * (last - u);
    let x = -tail * (Math.cos(ta) * TAIL_X - Math.sin(ta) * TAIL_Y);
    let y = -tail * (Math.sin(ta) * TAIL_X + Math.cos(ta) * TAIL_Y);
    for (let l = last; l >= first; l--) {
      dx[l - first] = x;
      dy[l - first] = y;
      if (l === first) break;
      const s = SHRINK ** (l - 1 - u);
      const a = this.spine(l - 1);
      x -= Math.cos(a) * s;
      y -= Math.sin(a) * s;
    }
    const c = this.unit;
    const k = first === 0 ? clamp01(u / CENTER_LEVELS) : 1;
    const px = this.bodyX - c * dx[0]! + (this.midX - this.bodyX + c * dx[0]!) * k;
    const py = this.bodyY + c * dy[0]! + (this.midY - this.bodyY - c * dy[0]!) * k;
    const p = this.palette;
    pen.begin();
    for (let l = last - 1; l >= first; l--) {
      const i = l - first;
      const g = smooth(clamp01((this.born - (GROW_S * (1 - GROW_QUICKEN ** l)) / (1 - GROW_QUICKEN)) / GROW_IN_S));
      if (g <= 0) continue;
      const len = c * SHRINK ** (l - u) * g;
      const fade = FAR * clamp01((l - u) / FAR_LEVELS);
      const neck = mix(p.neck[0]!, p.bg, fade);
      const a = this.spine(l);
      const x0 = px + c * dx[i]!;
      const y0 = py - c * dy[i]!;
      const x1 = x0 + (px + c * dx[i + 1]! - x0) * g;
      const y1 = y0 + (py - c * dy[i + 1]! - y0) * g;
      this.neck(x0, y0, a - TURN / 2, x1, y1, len, neck, g);
      const twig = TWIG_A * Math.sin(TAU * TWIG_F * this.time + l * PHASE * 1.3 + 1);
      this.branch(this.sides, x1, y1, a + SIDE + twig, TWIG * len, len, l, fade, g);
      pen.dot(x1, y1, Math.max(0.6, KNOT_R * len), neck, g);
    }
    if (first === 0) {
      const x0 = px + c * dx[0]!;
      const y0 = py - c * dy[0]!;
      const r = c * SHRINK ** -u;
      pen.dot(x0, y0, BODY_R * r, p.body, 1);
      pen.dot(x0, y0, HEART_R * r, p.heart, 1);
    }
    pen.end();
  }

  /** Draws a neck as a tapered curve leaving at an angle; size is the copy's neck length. */
  private neck(x0: number, y0: number, a: number, x1: number, y1: number, size: number, tint: number, alpha: number): void {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const cx = x0 + (Math.cos(a) * d) / 2;
    const cy = y0 - (Math.sin(a) * d) / 2;
    const steps = d < 4 ? 1 : d < 24 ? 3 : 6;
    let qx0 = x0;
    let qy0 = y0;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const qx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
      const qy = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
      this.pen.bar(qx0, qy0, qx, qy, Math.max(0.6, NECK_W * size * (1 - (1 - NECK_TIP) * t)), tint, alpha);
      qx0 = qx;
      qy0 = qy;
    }
  }

  /** Draws a living head facing an angle, turning and blinking idly; key varies its timing. */
  private head(x: number, y: number, a: number, size: number, key: number, fade: number, alpha: number): void {
    const p = this.palette;
    const s = HEAD_S * size;
    const face = a + LOOK_A * Math.sin(TAU * LOOK_F * this.time + key * 2.1) + SWAY_A[NEUTRAL]! * Math.sin(TAU * SWAY_F[NEUTRAL]! * this.time + key);
    this.pen.bust(x, y, face, s, mix(p.head[0]!, p.bg, fade), alpha);
    if (s < EYES_FROM) return;
    const shut = (this.time / VIEW.blinkEvery + ((key * 0.618) % 1)) % 1 < BLINK_S / VIEW.blinkEvery;
    this.pen.eyes(x, y, face, s, shut ? BLINK : NEUTRAL, mix(p.eye, p.bg, fade), alpha);
  }

  /** Draws side branches fanned about an angle; each child neck is a fixed share of its parent's. */
  private branch(kids: Shape, x: number, y: number, a: number, len: number, size: number, key: number, fade: number, alpha: number): void {
    const neck = mix(this.palette.neck[0]!, this.palette.bg, fade);
    for (let i = 0; i < kids.length; i++) {
      const ka = a + (i - (kids.length - 1) / 2) * SPREAD;
      const ex = x + Math.cos(ka) * len;
      const ey = y - Math.sin(ka) * len;
      this.neck(x, y, ka - BEND, ex, ey, size * TWIG, neck, alpha);
      const kid = kids[i]!;
      if (kid.length === 0) this.head(ex, ey, ka + BEND, size, key * 7 + i, fade, alpha);
      else {
        this.branch(kid, ex, ey, ka + BEND, len * KID, size, key * 7 + i, fade, alpha);
        this.pen.dot(ex, ey, Math.max(0.6, KNOT_R * size * TWIG), neck, alpha);
      }
    }
  }
}
