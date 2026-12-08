import { Container } from "pixi.js";
import type { Box } from "../../ui/contract";
import { reducedMotion } from "../anim";
import { SpritePen } from "../duel/pen";
import { clamp01, mix, smoother } from "../num";
import { Palette } from "../palette";
import type { HydraAtlas, Textures } from "../textures";

/** A drawn subtree, as the shapes of its children. */
export type Shape = readonly Shape[];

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
const GROW_S = 0.05;
const GROW_IN_S = 0.3;
const COVER_S = 0.4;
const DIVE = 1.2;
const CENTER_LEVELS = 1.5;
const PAD = 0.1;
const FIT_LEVELS = 60;

/** Copies of one shape nested without end, each a fixed share smaller and turned, vanishing at a point; the camera can dive toward it. */
export class Nest {
  readonly layer = new Container();
  private readonly pen: SpritePen;
  private readonly palette = new Palette();
  private sides: Shape = [];
  private shown = false;
  private born = 0;
  /** Camera depth in levels, its glide, and the dive speed in levels per second. */
  private u = 0;
  private from = 0;
  private to = 0;
  private t = 1;
  private span = 0;
  private speed = 0;
  private aim = 0;
  private ramp = 0;
  /** Screen length of the first neck, the screen point of the vanishing point at rest, and the box centre. */
  private unit = 1;
  private restX = 0;
  private restY = 0;
  private midX = 0;
  private midY = 0;
  private readonly box: Box = { x: 0, y: 0, w: 0, h: 0 };
  private bodyX = 0;
  private bodyY = 0;
  private readonly zx: number;
  private readonly zy: number;
  /** Base of each drawn copy's neck in nest units, and the frame's screen mapping. */
  private readonly bx = new Float64Array(AHEAD + BEHIND + 2);
  private readonly by = new Float64Array(AHEAD + BEHIND + 2);
  private px = 0;
  private py = 0;
  private scale = 1;
  private cos = 1;
  private sin = 0;

  constructor(tex: Textures, atlas: HydraAtlas) {
    this.pen = new SpritePen(tex, atlas, 4000);
    this.layer.addChild(this.pen.layer);
    this.layer.visible = false;
    const rx = SHRINK * Math.cos(TURN);
    const ry = SHRINK * Math.sin(TURN);
    const ex = Math.cos(RISE);
    const ey = Math.sin(RISE);
    const d = (1 - rx) ** 2 + ry ** 2;
    this.zx = (ex * (1 - rx) - ey * ry) / d;
    this.zy = (ey * (1 - rx) + ex * ry) / d;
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
    this.u = this.from = this.to = this.speed = this.aim = 0;
    this.t = 1;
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

  /** Dives toward the vanishing point, reaching full speed over seconds, and keeps diving. */
  dive(seconds: number): void {
    this.t = 1;
    this.aim = DIVE;
    this.ramp = reducedMotion() ? 0 : seconds;
  }

  /** Glides the camera back to the body over seconds. */
  rise(seconds: number): void {
    this.speed = this.aim = 0;
    this.from = this.u;
    this.to = 0;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  update(dt: number): void {
    if (!this.shown) return;
    this.born += dt;
    if (this.t < 1) {
      this.t = this.span > 0 ? Math.min(1, this.t + dt / this.span) : 1;
      this.u = this.from + (this.to - this.from) * smoother(this.t);
    } else {
      this.speed = this.ramp > 0 ? this.speed + Math.sign(this.aim - this.speed) * Math.min(Math.abs(this.aim - this.speed), (DIVE * dt) / this.ramp) : this.aim;
      this.u += this.speed * dt;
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
    const unit = Math.min((this.bodyY - b.y - padY) / maxY, (this.bodyX - b.x - padX) / -minX, (b.x + b.w - padX - this.bodyX) / maxX);
    this.unit = Math.max(1, unit);
    this.restX = this.bodyX + this.zx * this.unit;
    this.restY = this.bodyY - this.zy * this.unit;
    this.midX = b.x + b.w / 2;
    this.midY = b.y + b.h / 2;
  }

  private sx(x: number, y: number): number {
    return this.px + this.scale * ((x - this.zx) * this.cos - (y - this.zy) * this.sin);
  }

  private sy(x: number, y: number): number {
    return this.py - this.scale * ((x - this.zx) * this.sin + (y - this.zy) * this.cos);
  }

  private draw(): void {
    const { pen, bx, by } = this;
    const u = this.u;
    const c = (this.scale = this.unit * SHRINK ** -u);
    const rot = -TURN * u;
    this.cos = Math.cos(rot);
    this.sin = Math.sin(rot);
    const k = clamp01(u / CENTER_LEVELS);
    this.px = this.restX + (this.midX - this.restX) * k;
    this.py = this.restY + (this.midY - this.restY) * k;
    const first = Math.max(0, Math.floor(u) - BEHIND);
    let last = first;
    while (last < first + AHEAD && c * SHRINK ** last >= TINY) last++;
    let x = 0;
    let y = 0;
    for (let l = 0; l <= last; l++) {
      if (l >= first) {
        bx[l - first] = x;
        by[l - first] = y;
      }
      x += Math.cos(RISE + TURN * l) * SHRINK ** l;
      y += Math.sin(RISE + TURN * l) * SHRINK ** l;
    }
    pen.begin();
    const p = this.palette;
    for (let l = last - 1; l >= first; l--) {
      const alpha = clamp01((this.born - l * GROW_S) / GROW_IN_S);
      if (alpha <= 0) continue;
      const i = l - first;
      const len = c * SHRINK ** l;
      const fade = FAR * clamp01((l - u) / FAR_LEVELS);
      const neck = mix(p.neck[0]!, p.bg, fade);
      const a = RISE + TURN * l + rot;
      const x1 = this.sx(bx[i + 1]!, by[i + 1]!);
      const y1 = this.sy(bx[i + 1]!, by[i + 1]!);
      this.neck(this.sx(bx[i]!, by[i]!), this.sy(bx[i]!, by[i]!), a - TURN / 2, x1, y1, len, neck, alpha);
      this.branch(this.sides, x1, y1, a + SIDE, TWIG * len, len, fade, alpha);
      pen.dot(x1, y1, Math.max(0.6, KNOT_R * len), neck, alpha);
    }
    if (first === 0) {
      const x0 = this.sx(0, 0);
      const y0 = this.sy(0, 0);
      pen.dot(x0, y0, BODY_R * c, p.body, 1);
      pen.dot(x0, y0, HEART_R * c, p.heart, 1);
    }
    pen.end();
  }

  /** Draws a neck as a tapered curve leaving at an angle; size is the copy's neck length. */
  private neck(x0: number, y0: number, a: number, x1: number, y1: number, size: number, tint: number, alpha: number): void {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const cx = x0 + (Math.cos(a) * d) / 2;
    const cy = y0 - (Math.sin(a) * d) / 2;
    const steps = d < 4 ? 1 : d < 24 ? 3 : 6;
    let px = x0;
    let py = y0;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const qx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
      const qy = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
      const w = NECK_W * size * (1 - (1 - NECK_TIP) * t);
      this.pen.bar(px, py, qx, qy, Math.max(0.6, w), tint, alpha);
      px = qx;
      py = qy;
    }
  }

  /** Draws a living head facing an angle. */
  private head(x: number, y: number, a: number, size: number, fade: number, alpha: number): void {
    const p = this.palette;
    const s = HEAD_S * size;
    this.pen.bust(x, y, a, s, mix(p.head[0]!, p.bg, fade), alpha);
    if (s >= EYES_FROM) this.pen.eyes(x, y, a, s, 0, mix(p.eye, p.bg, fade), alpha);
  }

  /** Draws side branches fanned about an angle; each child neck is a fixed share of its parent's. */
  private branch(kids: Shape, x: number, y: number, a: number, len: number, size: number, fade: number, alpha: number): void {
    const neck = mix(this.palette.neck[0]!, this.palette.bg, fade);
    for (let i = 0; i < kids.length; i++) {
      const ka = a + (i - (kids.length - 1) / 2) * SPREAD;
      const ex = x + Math.cos(ka) * len;
      const ey = y - Math.sin(ka) * len;
      this.neck(x, y, ka - BEND, ex, ey, size * TWIG, neck, alpha);
      const kid = kids[i]!;
      if (kid.length === 0) this.head(ex, ey, ka + BEND, size, fade, alpha);
      else {
        this.branch(kid, ex, ey, ka + BEND, len * KID, size, fade, alpha);
        this.pen.dot(ex, ey, Math.max(0.6, KNOT_R * size * TWIG), neck, alpha);
      }
    }
  }
}
