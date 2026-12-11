import { Container } from "pixi.js";
import { VIEW } from "../../config";
import { NEST_LOOK } from "../../config/story";
import type { Box } from "../../ui/contract";
import { SpritePen } from "../duel/pen";
import { SPROUT } from "../heads";
import { BLINK, NEUTRAL, SWAY_A, SWAY_F } from "../mood/feels";
import { ARROWHEAD, BENDS, BUST, Figure, KNOT } from "../muster/figure";
import { clamp01, mix, smooth, smoother } from "../num";
import { Palette } from "../palette";
import type { HydraAtlas, Textures } from "../textures";

const TAU = Math.PI * 2;
const AHEAD = 200;
const TINY = 0.3;
/** Growth share from which a copy counts as grown. */
const SETTLED = 0.99;
const PARTS = 96;
const FIT_LEVELS = 60;
const PHASE = 1.7;

/** The copy that repeats, as the real hydra drew it at the cut: neck segments, knots, and heads in screen pixels, each tagged with its side branch (0 for the trunk). */
class Stamp {
  segs = 0;
  /** Segments from this index on belong to the cut head's neck. */
  cutFrom = 0;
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

/** Copies of the real hydra nested without end where its marked head was, each similar to the last, vanishing at a point. */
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
  private cutLook = 0;
  private cutLx = 0;
  private cutLy = 0;
  private cutEye = 0;
  private cutNeck = 0;
  /** The copy ratio as a complex number in screen coordinates. */
  private zr = 0.8;
  private zi = 0;
  /** Camera fit at rest: scale about the origin, then shift. */
  private fitK = 1;
  private fitX = 0;
  private fitY = 0;
  /** Per frame: the fixed point, the level transform, and a side branch's sway. */
  private fx = 0;
  private fy = 0;
  private ar = 1;
  private ai = 0;
  private rc = 1;
  private rs = 0;
  private ox = 0;
  private oy = 0;
  /** Per frame: the growth homothety of the level drawn, as offset and scale. */
  private hx = 0;
  private hy = 0;
  private hs = 1;
  /** Per level: the growth homothety from every enclosing copy, and the level's own growth. */
  private readonly lvX = new Float64Array(AHEAD + 1);
  private readonly lvY = new Float64Array(AHEAD + 1);
  private readonly lvS = new Float64Array(AHEAD + 1);
  private readonly lvG = new Float64Array(AHEAD + 1);
  /** Seconds since the nest began to fold back, or −1. */
  private leaving = -1;
  /** Whether a copy of at least NEST_LOOK.settlePx is still growing. */
  private unsettled = true;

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
    const m = Math.max(1, Math.hypot(zr, zi) / NEST_LOOK.maxRatio);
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
    this.cutLook = f.look[cut]! > 0 ? f.look[cut]! - 1 : NEUTRAL;
    this.cutLx = f.lookX[cut]!;
    this.cutLy = f.lookY[cut]!;
    this.cutEye = f.lookTint[cut]!;
    this.cutNeck = f.tint[cut]!;
    this.record(knot, cut);
    this.fit(box);
    this.shown = true;
    this.layer.visible = true;
    this.born = 0;
    this.leaving = -1;
    this.unsettled = true;
    return true;
  }

  hide(): void {
    this.shown = false;
    this.layer.visible = false;
  }

  /** Starts folding every copy back into the body, with the camera back at rest. */
  leave(): void {
    if (this.shown && this.leaving < 0) this.leaving = 0;
  }

  /** Whether the nest is drawn and still grows a visible copy. */
  get growing(): boolean {
    return this.shown && this.leaving < 0 && this.unsettled;
  }

  /** Whether the nest has folded back into the body. */
  get left(): boolean {
    return this.leaving >= NEST_LOOK.leaveS;
  }

  setTheme(dark: boolean): void {
    this.palette.set(dark);
  }

  update(dt: number): void {
    if (!this.shown) return;
    this.born += dt;
    if (this.leaving >= 0) this.leaving = Math.min(NEST_LOOK.leaveS, this.leaving + dt);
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
    const w = b.w * (1 - 2 * NEST_LOOK.fitPad);
    const h = b.h * (1 - 2 * NEST_LOOK.fitPad);
    const k = Math.min(1, w / (maxX - minX), h / (maxY - minY));
    this.fitK = k;
    this.fitX = b.x + b.w / 2 - k * (minX + maxX) / 2;
    this.fitY = b.y + b.h * (1 - NEST_LOOK.fitPad) - k * maxY;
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
    s.cutFrom = s.segs;
    this.neck(cut, 0);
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
    const time = this.born;
    const live = smooth(clamp01((time - NEST_LOOK.cutS) / NEST_LOOK.liveS));
    const br = 1 + live * NEST_LOOK.breatheR * Math.sin(TAU * NEST_LOOK.breatheF * time);
    const ba = live * NEST_LOOK.breatheA * Math.sin(TAU * NEST_LOOK.breatheF * 0.7 * time + 1);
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
    const reach = Math.hypot(this.bodyX - this.fx, this.bodyY - this.fy) + this.bodyR;
    const stay = this.leaving < 0 ? 1 : 1 - smoother(this.leaving / NEST_LOOK.leaveS);
    this.fitting = smoother(clamp01(time / NEST_LOOK.fitS)) * stay;
    const fk = (1 + (this.fitK - 1) * this.fitting) * this.camK;
    const last = this.levels(mod, arg, reach, stay, time, fk);
    const bg = this.palette.bg;
    pen.begin();
    for (let l = last; l >= 0; l--) {
      const scale = mod ** l;
      this.ar = scale * Math.cos(arg * l);
      this.ai = scale * Math.sin(arg * l);
      this.hx = this.lvX[l]!;
      this.hy = this.lvY[l]!;
      this.hs = this.lvS[l]!;
      const g = this.lvG[l]!;
      const sz = scale * this.hs * fk;
      const fade = NEST_LOOK.far * clamp01(l / NEST_LOOK.farLevels);
      for (let j = 0; j < s.cutFrom; j++) {
        this.sway(s.ss[j]!, l, live, time);
        this.put(s.sx0[j]!, s.sy0[j]!);
        const x0 = this.ox;
        const y0 = this.oy;
        this.put(s.sx1[j]!, s.sy1[j]!);
        pen.seg(x0, y0, this.ox, this.oy, Math.max(0.6, s.sw[j]! * sz), mix(s.st[j]!, bg, fade), g);
      }
      for (let j = 0; j < s.dots; j++) {
        this.sway(s.ds[j]!, l, live, time);
        this.put(s.dx[j]!, s.dy[j]!);
        pen.dot(this.ox, this.oy, Math.max(0.6, s.dr[j]! * sz), mix(s.dt[j]!, bg, fade), g);
      }
      for (let j = 0; j < s.heads; j++) {
        const side = s.hs[j]!;
        const a = this.sway(side, l, live, time);
        this.put(s.hx[j]!, s.hy[j]!);
        const key = l * 7 + j;
        const face = s.hturn[j]! - arg * l - a + live * (NEST_LOOK.lookA * Math.sin(TAU * NEST_LOOK.lookF * time + key * 2.1) + SWAY_A[NEUTRAL]! * Math.sin(TAU * SWAY_F[NEUTRAL]! * time + key));
        const shut = (time / VIEW.blinkEvery + ((key * 0.618) % 1)) % 1 < NEST_LOOK.blinkS / VIEW.blinkEvery;
        this.head(this.ox, this.oy, face, s.hsize[j]! * sz, s.hlx[j]! * sz, s.hly[j]! * sz, mix(s.htint[j]!, bg, fade), mix(s.heye[j]!, bg, fade), g, live > 0 && shut ? BLINK : s.hlook[j]!);
      }
      if (l === 0) this.cutHead(time, fk);
    }
    this.ar = 1;
    this.ai = 0;
    this.hx = this.hy = 0;
    this.hs = 1;
    this.sway(0, 0, live, time);
    this.put(this.bodyX, this.bodyY);
    pen.dot(this.ox, this.oy, this.bodyR * fk, this.bodyTint, 1);
    if (this.coreR > 0) pen.dot(this.ox, this.oy, this.coreR * fk, this.coreTint, 1);
    pen.end();
  }

  /** Composes each level's growth, noting visible copies still growing; returns the deepest level drawn. */
  private levels(mod: number, arg: number, reach: number, stay: number, time: number, fk: number): number {
    this.unsettled = false;
    const bx0 = this.bodyX - this.fx;
    const by0 = this.bodyY - this.fy;
    let hx = 0;
    let hy = 0;
    let hs = 1;
    for (let l = 0; l <= AHEAD; l++) {
      const scale = mod ** l;
      const g = l === 0 ? 1 : smooth(clamp01((time - (NEST_LOOK.growS * (1 - NEST_LOOK.growQuicken ** (l - 1))) / (1 - NEST_LOOK.growQuicken)) / NEST_LOOK.growInS));
      const own = g * stay;
      if (g < SETTLED && scale * reach * fk >= NEST_LOOK.settlePx) this.unsettled = true;
      const c = scale * Math.cos(arg * l);
      const sn = scale * Math.sin(arg * l);
      const bx = this.fx + c * bx0 - sn * by0;
      const by = this.fy + c * by0 + sn * bx0;
      hx += hs * bx * (1 - own);
      hy += hs * by * (1 - own);
      hs *= own;
      if (g <= 0 || hs * scale * reach < TINY) return l - 1;
      this.lvX[l] = hx;
      this.lvY[l] = hy;
      this.lvS[l] = hs;
      this.lvG[l] = g;
    }
    return AHEAD;
  }

  /** Draws the cut head losing its index, then retracting into the knot. */
  private cutHead(time: number, fk: number): void {
    const t = clamp01(time / NEST_LOOK.cutS);
    if (t >= 1) return;
    const { pen, stamp: s } = this;
    const k = 1 - smooth(t);
    const hat = k * (1 - smooth(t));
    const kx = this.knotX;
    const ky = this.knotY;
    this.sway(0, 0, 0, time);
    for (let j = s.cutFrom; j < s.segs; j++) {
      this.put(kx + (s.sx0[j]! - kx) * k, ky + (s.sy0[j]! - ky) * k);
      const x0 = this.ox;
      const y0 = this.oy;
      this.put(kx + (s.sx1[j]! - kx) * k, ky + (s.sy1[j]! - ky) * k);
      pen.seg(x0, y0, this.ox, this.oy, Math.max(0.6, s.sw[j]! * fk * k), s.st[j]!, k);
    }
    this.put(kx + (this.cutX - kx) * k, ky + (this.cutY - ky) * k);
    const x = this.ox;
    const y = this.oy;
    const size = this.cutSize * fk * k;
    const turn = this.cutTurn;
    const ux = Math.cos(turn);
    const uy = -Math.sin(turn);
    const unit = size / BUST;
    const bx = x + ux * SPROUT.tip * unit;
    const by = y + uy * SPROUT.tip * unit;
    const mx = bx + ux * SPROUT.stem * unit;
    const my = by + uy * SPROUT.stem * unit;
    if (hat > 0.01) {
      const hx = bx + (mx - bx) * hat;
      const hy = by + (my - by) * hat;
      pen.seg(bx, by, hx, hy, Math.max(0.6, SPROUT.width * unit * hat), this.cutNeck, hat);
      pen.dot(bx, by, SPROUT.knot * unit * hat, this.cutNeck, hat);
      this.head(hx, hy, turn, SPROUT.mini * size * hat, 0, 0, this.cutTint, this.cutEye, hat, this.cutLook);
    }
    this.head(x, y, turn, size, this.cutLx * fk * k, this.cutLy * fk * k, this.cutTint, this.cutEye, k, this.cutLook);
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
    const a = side === 0 ? 0 : live * NEST_LOOK.twigA * Math.sin(TAU * NEST_LOOK.twigF * time + l * PHASE + side * 2.3);
    this.rc = Math.cos(a);
    this.rs = Math.sin(a);
    return a;
  }

  /** Maps a point of the stamp through the sway, the level transform, the growth homothety, and the camera fit into ox, oy. */
  private put(x: number, y: number): void {
    const kx = this.knotX;
    const ky = this.knotY;
    const sx = kx + (x - kx) * this.rc - (y - ky) * this.rs - this.fx;
    const sy = ky + (x - kx) * this.rs + (y - ky) * this.rc - this.fy;
    const gx = this.hx + this.hs * (this.fx + this.ar * sx - this.ai * sy);
    const gy = this.hy + this.hs * (this.fy + this.ar * sy + this.ai * sx);
    const f = this.fitting;
    this.ox = this.camX + (gx + (this.fitX + this.fitK * gx - gx) * f - this.cam0X) * this.camK;
    this.oy = this.camY + (gy + (this.fitY + this.fitK * gy - gy) * f - this.cam0Y) * this.camK;
  }

  /** Records the hydra camera at the cut: the body's screen point and the scale. */
  anchor(x: number, y: number, scale: number): void {
    this.cam0X = this.camX = x;
    this.cam0Y = this.camY = y;
    this.cam0S = Math.max(1e-6, scale);
    this.camK = 1;
  }

  /** Follows the hydra camera as it moves, so the nest folds back exactly onto the hydra. */
  follow(x: number, y: number, scale: number): void {
    this.camX = x;
    this.camY = y;
    this.camK = scale / this.cam0S;
  }

  /** The hydra camera at the cut and now: the body's screen point, the scale at the cut, and the scale now against it. */
  private cam0X = 0;
  private cam0Y = 0;
  private cam0S = 1;
  private camX = 0;
  private camY = 0;
  private camK = 1;
  /** Share of the camera fit in effect, eased in after the cut. */
  private fitting = 0;
}
