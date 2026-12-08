import { Container } from "pixi.js";
import { VIEW } from "../../config";
import type { Box } from "../../ui/contract";
import { reducedMotion } from "../anim";
import { SpritePen } from "../duel/pen";
import { BLINK, NEUTRAL, SWAY_A, SWAY_F } from "../mood/feels";
import { ARROWHEAD, BENDS, Figure, KNOT } from "../muster/figure";
import { clamp01, mix, smooth, smoother } from "../num";
import { Palette } from "../palette";
import type { HydraAtlas, Textures } from "../textures";

const TAU = Math.PI * 2;
const MAX_RATIO = 0.9;
const BEHIND = 4;
const AHEAD = 200;
const TINY = 0.3;
const FAR = 0.72;
const FAR_LEVELS = 14;
const PARTS = 96;
/** Seconds before the second copy starts to grow, the share by which each later wait shrinks, and the seconds a copy takes to grow. */
const GROW_S = 0.7;
const GROW_QUICKEN = 0.86;
const GROW_IN_S = 0.6;
const CUT_S = 0.25;
/** Seconds after the cut over which idle motion fades in. */
const LIVE_S = 1.4;
const CENTER_LEVELS = 1.5;
/** Levels measured for the fit, the box share kept free around the nest, and the seconds the camera takes to fit it. */
const FIT_LEVELS = 60;
const FIT_PAD = 0.06;
const FIT_S = 2.5;
/** Dive speed in levels per second at the end of its ramp, the seconds over which it then grows e-fold, and its cap. */
const DIVE = 1.2;
const DIVE_GROWTH_S = 1.1;
const DIVE_MAX = 1e9;
/** Idle motion: breathing of the copy ratio, side branch sway, head turns, and blinks. */
const BREATHE_R = 0.012;
const BREATHE_A = 0.035;
const BREATHE_F = 0.09;
const TWIG_A = 0.06;
const TWIG_F = 0.21;
const LOOK_A = 0.12;
const LOOK_F = 0.11;
const BLINK_S = 0.13;
const PHASE = 1.7;

/** The copy that repeats, as the real hydra drew it at the cut: neck segments, knots, and heads in screen pixels, each tagged with its side branch (0 for the trunk). */
class Stamp {
  segs = 0;
  readonly sx0 = new Float64Array(PARTS * BENDS);
  readonly sy0 = new Float64Array(PARTS * BENDS);
  readonly sx1 = new Float64Array(PARTS * BENDS);
  readonly sy1 = new Float64Array(PARTS * BENDS);
  readonly sw = new Float32Array(PARTS * BENDS);
  readonly st = new Uint32Array(PARTS * BENDS);
  readonly ss = new Uint8Array(PARTS * BENDS);
  dots = 0;
  readonly dx = new Float64Array(PARTS);
  readonly dy = new Float64Array(PARTS);
  readonly dr = new Float32Array(PARTS);
  readonly dt = new Uint32Array(PARTS);
  readonly ds = new Uint8Array(PARTS);
  heads = 0;
  readonly hx = new Float64Array(PARTS);
  readonly hy = new Float64Array(PARTS);
  readonly hturn = new Float64Array(PARTS);
  readonly hsize = new Float32Array(PARTS);
  readonly htint = new Uint32Array(PARTS);
  readonly hlook = new Uint8Array(PARTS);
  readonly hlx = new Float32Array(PARTS);
  readonly hly = new Float32Array(PARTS);
  readonly heye = new Uint32Array(PARTS);
  readonly hs = new Uint8Array(PARTS);
  readonly side = new Uint8Array(PARTS * 4);
}

/** Copies of the real hydra nested without end where its marked head was, each similar to the last, vanishing at a point; the camera can dive toward it ever faster. */
export class Nest {
  readonly layer = new Container();
  /** The figure the real hydra is posed into before show. */
  readonly figure = new Figure();
  private readonly pen: SpritePen;
  private readonly stamp = new Stamp();
  private readonly palette = new Palette();
  private shown = false;
  private born = 0;
  /** Body and knot of the copy, and the cut head, as drawn at the cut. */
  private bodyX = 0;
  private bodyY = 0;
  private bodyR = 0;
  private bodyTint = 0;
  private coreR = 0;
  private coreTint = 0;
  private knotX = 0;
  private knotY = 0;
  private cutX = 0;
  private cutY = 0;
  private cutTurn = 0;
  private cutSize = 0;
  private cutTint = 0;
  /** The copy ratio as a complex number in screen coordinates. */
  private zr = 0.8;
  private zi = 0;
  /** Camera depth in levels, its glide back, and the dive's time and ramp. */
  private u = 0;
  private from = 0;
  private t = 1;
  private span = 0;
  private diving = false;
  private diveT = 0;
  private ramp = 0;
  private midX = 0;
  private midY = 0;
  /** Camera fit at rest: scale about the origin, then shift. */
  private fitK = 1;
  private fitX = 0;
  private fitY = 0;
  /** Per frame: the fixed point, where it sits on screen, the level transform, and a side branch's sway. */
  private fx = 0;
  private fy = 0;
  private px = 0;
  private py = 0;
  private ar = 1;
  private ai = 0;
  private rc = 1;
  private rs = 0;
  private ox = 0;
  private oy = 0;

  constructor(tex: Textures, atlas: HydraAtlas) {
    this.pen = new SpritePen(tex, atlas, 8000);
    this.layer.addChild(this.pen.layer);
    this.layer.visible = false;
  }

  /** Whether the nest is drawn. */
  get active(): boolean {
    return this.shown;
  }

  /** Takes over from the hydra posed into the figure, whose node knot holds the cut head node cut, inside a box; false when the figure does not fit. */
  show(knot: number, cut: number, box: Box): boolean {
    const f = this.figure;
    if (knot <= 0 || cut <= 0 || f.parent[cut] !== knot || f.parent[knot] !== 0) return false;
    const tx = f.x[knot]! - f.x[0]!;
    const ty = f.y[knot]! - f.y[0]!;
    const mx = f.x[cut]! - f.x[knot]!;
    const my = f.y[cut]! - f.y[knot]!;
    const d = tx * tx + ty * ty;
    if (d < 1) return false;
    const zr = (mx * tx + my * ty) / d;
    const zi = (my * tx - mx * ty) / d;
    const m = Math.max(1, Math.hypot(zr, zi) / MAX_RATIO);
    this.zr = zr / m;
    this.zi = zi / m;
    this.bodyX = f.x[0]!;
    this.bodyY = f.y[0]!;
    this.bodyR = f.size[0]!;
    this.bodyTint = f.capTint[0]!;
    this.coreR = f.inner[0]!;
    this.coreTint = f.innerTint[0]!;
    this.knotX = f.x[knot]!;
    this.knotY = f.y[knot]!;
    this.cutX = f.x[cut]!;
    this.cutY = f.y[cut]!;
    this.cutTurn = f.turn[cut]!;
    this.cutSize = f.size[cut]!;
    this.cutTint = f.capTint[cut]!;
    this.record(knot, cut);
    this.midX = box.x + box.w / 2;
    this.midY = box.y + box.h / 2;
    this.fit(box);
    this.shown = true;
    this.layer.visible = true;
    this.born = 0;
    this.u = this.from = 0;
    this.t = 1;
    this.diving = false;
    return true;
  }

  hide(): void {
    this.shown = false;
    this.layer.visible = false;
  }

  setTheme(dark: boolean): void {
    this.palette.set(dark);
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

  /** Finds the camera fit that holds the grown nest at rest inside the box. */
  private fit(b: Box): void {
    const s = this.stamp;
    let x0 = this.bodyX - this.bodyR;
    let x1 = this.bodyX + this.bodyR;
    let y0 = this.bodyY - this.bodyR;
    let y1 = this.bodyY + this.bodyR;
    let minX = x0;
    let maxX = x1;
    for (let j = 0; j < s.heads; j++) {
      const r = s.hsize[j]!;
      x0 = Math.min(x0, s.hx[j]! - r);
      x1 = Math.max(x1, s.hx[j]! + r);
      y0 = Math.min(y0, s.hy[j]! - r);
      y1 = Math.max(y1, s.hy[j]! + r);
    }
    for (let j = 0; j < s.segs; j++) {
      x0 = Math.min(x0, s.sx1[j]!);
      x1 = Math.max(x1, s.sx1[j]!);
      y0 = Math.min(y0, s.sy1[j]!);
      y1 = Math.max(y1, s.sy1[j]!);
    }
    let minY = y0;
    let maxY = y1;
    const dr = 1 - this.zr;
    const di = -this.zi;
    const dd = dr * dr + di * di;
    const nr = this.knotX - (this.zr * this.bodyX - this.zi * this.bodyY);
    const ni = this.knotY - (this.zr * this.bodyY + this.zi * this.bodyX);
    const fx = (nr * dr + ni * di) / dd;
    const fy = (ni * dr - nr * di) / dd;
    let ar = 1;
    let ai = 0;
    for (let l = 0; l < FIT_LEVELS; l++) {
      for (let c = 0; c < 4; c++) {
        const x = (c & 1 ? x1 : x0) - fx;
        const y = (c & 2 ? y1 : y0) - fy;
        const sx = fx + ar * x - ai * y;
        const sy = fy + ar * y + ai * x;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      const r = ar * this.zr - ai * this.zi;
      ai = ar * this.zi + ai * this.zr;
      ar = r;
    }
    const w = b.w * (1 - 2 * FIT_PAD);
    const h = b.h * (1 - 2 * FIT_PAD);
    const k = Math.min(1, w / (maxX - minX), h / (maxY - minY));
    this.fitK = k;
    this.fitX = b.x + b.w / 2 - k * (minX + maxX) / 2;
    this.fitY = b.y + b.h * (1 - FIT_PAD) - k * maxY;
  }

  /** Records the trunk into the knot and every branch of the knot but the cut head. */
  private record(knot: number, cut: number): void {
    const f = this.figure;
    const s = this.stamp;
    s.segs = s.dots = s.heads = 0;
    const side = s.side;
    side.fill(0);
    let next = 1;
    for (let i = 1; i < f.count && i < side.length; i++) {
      const p = f.parent[i]!;
      if (i === cut || p < 0 || (i !== knot && p !== knot && side[p] === 0)) continue;
      if (i !== knot) side[i] = p === knot ? next++ : side[p]!;
      this.neck(i, side[i]!);
      if (f.cap[i] === KNOT && s.dots < PARTS) {
        const k = s.dots++;
        s.dx[k] = f.x[i]!;
        s.dy[k] = f.y[i]!;
        s.dr[k] = f.size[i]!;
        s.dt[k] = f.capTint[i]!;
        s.ds[k] = side[i]!;
      } else if (f.cap[i] === ARROWHEAD && s.heads < PARTS) {
        const k = s.heads++;
        s.hx[k] = f.x[i]!;
        s.hy[k] = f.y[i]!;
        s.hturn[k] = f.turn[i]!;
        s.hsize[k] = f.size[i]!;
        s.htint[k] = f.capTint[i]!;
        s.hlook[k] = f.look[i]! > 0 ? f.look[i]! - 1 : NEUTRAL;
        s.hlx[k] = f.lookX[i]!;
        s.hly[k] = f.lookY[i]!;
        s.heye[k] = f.lookTint[i]!;
        s.hs[k] = side[i]!;
      }
    }
  }

  /** Samples the neck into node i along its drawn curve. */
  private neck(i: number, side: number): void {
    const f = this.figure;
    const s = this.stamp;
    const p = f.parent[i]!;
    const x0 = f.x[p]!;
    const y0 = f.y[p]!;
    const dx = f.x[i]! - x0;
    const dy = f.y[i]! - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const nx = dy / len;
    const ny = -dx / len;
    const at = i * BENDS * 3;
    const b = f.bends;
    const bent = f.bent[i]! > 0;
    let qx = bent ? x0 + dx * b[at]! + nx * b[at + 1]! : x0;
    let qy = bent ? y0 + dy * b[at]! + ny * b[at + 1]! : y0;
    let qw = bent ? b[at + 2]! : f.width[i]!;
    const steps = bent ? BENDS - 1 : 1;
    for (let k = 1; k <= steps && s.segs < s.sx0.length; k++) {
      const c = at + k * 3;
      const rx = bent ? x0 + dx * b[c]! + nx * b[c + 1]! : x0 + dx;
      const ry = bent ? y0 + dy * b[c]! + ny * b[c + 1]! : y0 + dy;
      const rw = bent ? b[c + 2]! : f.width[i]!;
      const j = s.segs++;
      s.sx0[j] = qx;
      s.sy0[j] = qy;
      s.sx1[j] = rx;
      s.sy1[j] = ry;
      s.sw[j] = (qw + rw) / 2;
      s.st[j] = f.tint[i]!;
      s.ss[j] = side;
      qx = rx;
      qy = ry;
      qw = rw;
    }
  }

  private draw(): void {
    const { pen, stamp: s } = this;
    const u = this.u;
    const time = this.born;
    const live = smooth(clamp01((time - CUT_S) / LIVE_S));
    const br = 1 + live * BREATHE_R * Math.sin(TAU * BREATHE_F * time);
    const ba = live * BREATHE_A * Math.sin(TAU * BREATHE_F * 0.7 * time + 1);
    const zr = br * (this.zr * Math.cos(ba) - this.zi * Math.sin(ba));
    const zi = br * (this.zr * Math.sin(ba) + this.zi * Math.cos(ba));
    const mod = Math.hypot(zr, zi);
    const arg = Math.atan2(zi, zr);
    const dr = 1 - zr;
    const di = -zi;
    const dd = dr * dr + di * di;
    const nr = this.knotX - (zr * this.bodyX - zi * this.bodyY);
    const ni = this.knotY - (zr * this.bodyY + zi * this.bodyX);
    this.fx = (nr * dr + ni * di) / dd;
    this.fy = (ni * dr - nr * di) / dd;
    const first = Math.max(0, Math.floor(u) - BEHIND);
    const k = first === 0 ? clamp01(u / CENTER_LEVELS) : 1;
    this.px = this.fx + (this.midX - this.fx) * k;
    this.py = this.fy + (this.midY - this.fy) * k;
    const reach = Math.hypot(this.bodyX - this.fx, this.bodyY - this.fy) + this.bodyR;
    this.fitting = smoother(clamp01(time / FIT_S)) * (1 - k);
    const fk = 1 + (this.fitK - 1) * this.fitting;
    const bg = this.palette.bg;
    pen.begin();
    for (let l = first + AHEAD; l >= first; l--) {
      const scale = mod ** (l - u);
      if (scale * reach < TINY) continue;
      const sz = scale * fk;
      const g = l === 0 ? 1 : smooth(clamp01((time - (GROW_S * (1 - GROW_QUICKEN ** (l - 1))) / (1 - GROW_QUICKEN)) / GROW_IN_S));
      if (g <= 0) continue;
      this.ar = scale * Math.cos(arg * (l - u));
      this.ai = scale * Math.sin(arg * (l - u));
      const fade = FAR * clamp01((l - u) / FAR_LEVELS);
      this.sway(0, l, live, time);
      this.put(this.bodyX, this.bodyY, 0, 0, 1);
      const bx = this.ox;
      const by = this.oy;
      for (let j = 0; j < s.segs; j++) {
        this.sway(s.ss[j]!, l, live, time);
        this.put(s.sx0[j]!, s.sy0[j]!, bx, by, g);
        const x0 = this.ox;
        const y0 = this.oy;
        this.put(s.sx1[j]!, s.sy1[j]!, bx, by, g);
        pen.seg(x0, y0, this.ox, this.oy, Math.max(0.6, s.sw[j]! * sz * g), mix(s.st[j]!, bg, fade), g);
      }
      for (let j = 0; j < s.dots; j++) {
        this.sway(s.ds[j]!, l, live, time);
        this.put(s.dx[j]!, s.dy[j]!, bx, by, g);
        pen.dot(this.ox, this.oy, Math.max(0.6, s.dr[j]! * sz * g), mix(s.dt[j]!, bg, fade), g);
      }
      for (let j = 0; j < s.heads; j++) {
        const side = s.hs[j]!;
        const a = this.sway(side, l, live, time);
        this.put(s.hx[j]!, s.hy[j]!, bx, by, g);
        const key = l * 7 + j;
        const face = s.hturn[j]! - arg * (l - u) - a + live * (LOOK_A * Math.sin(TAU * LOOK_F * time + key * 2.1) + SWAY_A[NEUTRAL]! * Math.sin(TAU * SWAY_F[NEUTRAL]! * time + key));
        const shut = (time / VIEW.blinkEvery + ((key * 0.618) % 1)) % 1 < BLINK_S / VIEW.blinkEvery;
        this.head(this.ox, this.oy, face, s.hsize[j]! * sz * g, s.hlx[j]! * sz, s.hly[j]! * sz, mix(s.htint[j]!, bg, fade), mix(s.heye[j]!, bg, fade), g, live > 0 && shut ? BLINK : s.hlook[j]!);
      }
      if (l === 0) this.cutHead(time);
    }
    if (first === 0) {
      const r = mod ** -u;
      this.ar = r * Math.cos(-arg * u);
      this.ai = r * Math.sin(-arg * u);
      this.sway(0, 0, live, time);
      this.put(this.bodyX, this.bodyY, 0, 0, 1);
      pen.dot(this.ox, this.oy, this.bodyR * r * fk, this.bodyTint, 1);
      if (this.coreR > 0) pen.dot(this.ox, this.oy, this.coreR * r * fk, this.coreTint, 1);
    }
    pen.end();
  }

  /** Draws the cut head shrinking away where the first copy grows. */
  private cutHead(time: number): void {
    const t = clamp01(time / CUT_S);
    if (t >= 1) return;
    this.sway(0, 0, 0, time);
    this.put(this.cutX, this.cutY, 0, 0, 1);
    this.pen.bust(this.ox, this.oy, this.cutTurn, this.cutSize * (1 - smooth(t)), this.cutTint, 1 - t);
  }

  private head(x: number, y: number, face: number, size: number, lx: number, ly: number, tint: number, eye: number, alpha: number, look: number): void {
    const pen = this.pen;
    pen.bust(x, y, face, size, tint, alpha);
    const ax = Math.cos(face);
    const ay = -Math.sin(face);
    pen.eyes(x - ay * lx + ax * ly, y + ax * lx + ay * ly, face, size, look, eye, alpha);
  }

  /** Sets the sway of a side branch at a level as a rotation about the knot; returns its angle. */
  private sway(side: number, l: number, live: number, time: number): number {
    const a = side === 0 ? 0 : live * TWIG_A * Math.sin(TAU * TWIG_F * time + l * PHASE + side * 2.3);
    this.rc = Math.cos(a);
    this.rs = Math.sin(a);
    return a;
  }

  /** Maps a point of the stamp through the sway, the level transform, and growth from a base point into ox, oy. */
  private put(x: number, y: number, bx: number, by: number, g: number): void {
    const kx = this.knotX;
    const ky = this.knotY;
    const sx = kx + (x - kx) * this.rc - (y - ky) * this.rs - this.fx;
    const sy = ky + (x - kx) * this.rs + (y - ky) * this.rc - this.fy;
    const ox = this.px + this.ar * sx - this.ai * sy;
    const oy = this.py + this.ar * sy + this.ai * sx;
    const gx = bx + (ox - bx) * g;
    const gy = by + (oy - by) * g;
    const f = this.fitting;
    this.ox = gx + (this.fitX + this.fitK * gx - gx) * f;
    this.oy = gy + (this.fitY + this.fitK * gy - gy) * f;
  }

  /** Share of the camera fit in effect: eased in after the cut, eased out as the camera dives. */
  private fitting = 0;
}
