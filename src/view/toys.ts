import { Container, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { KITE as KITE_SHAPE, SOLARIZED, TOYS } from "../config";
import type { Fx } from "./fx";
import { LURE_BEND, LURE_REACH } from "./mood";
import { BAR_LENGTH, DISC_RADIUS, EMBLEM_SIZE, GLOW_SIZE, RING_RADIUS, type Textures, centered } from "./textures";

export const IDLE = 0;
export const HUDDLE = 1;
/** Task of a head that plays with toy k is TOY + k. */
export const TOY = 2;

const BALL = 0;
const BUBBLES = 1;
const HOOP = 2;
const KITE = 3;
const TOP = 4;
const GLYPH_BALL = 46;
const GLYPH_HOOP = 50;
const GLYPH_KITE = 118;
const KITE_SIZE = 100;
const TAIL = 9;
const TAIL_SEG = 0.115;
const TAIL_FALL = 150;
const TAIL_WAVE = 0.07;
const BOW = 0.2;
const GUST_FADE = 2.6;
const GUST_TURN = 0.2;
const BOWS = 2;
const STRING = 6;
const STRING_SAG = 0.07;
const LEAN = 0.0013;
const LEAN_MAX = 0.26;
const GLYPH_TOP = 110;
const GRAVITY = 1100;
const BAR_THICK = 12;
const BEND_SLACK = 0.15;
const STUCK_AFTER = 1.2;
const STRAIN = 0.6;
const GRAB_PAD = 14;
const THROW_MAX = 900;
const TOSS_BELOW = 120;
const CATCH = 1.4;
const CATCH_LATE = 0.4;
const MISS_ODDS = 0.025;
const SERVE_AFTER = 1.5;
const LUNGE = 0.35;
const THRUST = 0.26;
const SINK_TIME = 0.5;
const KEEP_ODDS = 0.4;
const APPEAL_CELLS = 2.2;
const RECRUIT_AFTER = 0.5;
const RECALL = 6;
const NOTICE_FOR = 4;
const FETCH_FOR = 5;
const SINK = 0.45;
const DRAW_BACK = 0.9;
const RISE = 0.9;
const LEAD = 0.8;
const SETTLE_IN = 22;
/** Mood flag of aimAt: the head moves briskly, as in a throw. */
export const BRISK = 1;
const SHADE_ALPHA = 0.25;
const SHADE_FADE = 260;
const REST_SPEED = 10;
const BOUNCE = 80;
const TOY_Z = 1;
const SHADE_Z = -1;

/** Live garden heads in screen space, as the toys see them. */
export interface Field {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly r: Float32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly reach: Float32Array;
  /** Absolute rest angle of each head's neck. */
  readonly rest: Float32Array;
  readonly spec: Int8Array;
  readonly task: Int8Array;
  /** Lowest floor line. */
  readonly ground: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly cell: number;
  readonly scale: number;
  /** Body discs of the hydras on the ground: count, centres, and radii. */
  readonly bodies: number;
  readonly bodyX: Float32Array;
  readonly bodyY: Float32Array;
  readonly bodyR: Float32Array;
  /** Screen y of the rolling ground at a screen x. */
  floor(x: number): number;
  /** Sets head h to a task for some seconds. */
  claim(h: number, task: number, seconds: number): void;
  /** Cheers head h after a touch. */
  cheer(h: number): void;
}

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Tests whether head h reaches a point within its neck's bend and stretch limits. */
function reaches(f: Field, h: number, x: number, y: number): boolean {
  const dx = x - f.px[h];
  const dy = y - f.py[h];
  return Math.hypot(dx, dy) < f.reach[h] * (1 + LURE_REACH) + f.r[h] && Math.abs(wrap(Math.atan2(dx, -dy) - f.rest[h])) < LURE_BEND + BEND_SLACK;
}

function anyReaches(f: Field, x: number, y: number): boolean {
  for (let h = 0; h < f.count; h++) if (reaches(f, h, x, y)) return true;
  return false;
}

/** Tests whether head h touches a round toy of radius r. */
function touches(f: Field, h: number, x: number, y: number, r: number): boolean {
  return Math.hypot(x - f.x[h], y - f.y[h]) < r + f.r[h];
}

/** Returns the ground's slope at x: its drop per unit of x. */
function slope(f: Field, x: number): number {
  return (f.floor(x + 2) - f.floor(x - 2)) / 4;
}

/** Writes a pull target, a look target, and a mood (−1 sad, BRISK for a throw) into out; returns the pull. */
function aimAt(out: Float32Array, x: number, y: number, lx: number, ly: number, pull: number, mood = 0): number {
  out[0] = x;
  out[1] = y;
  out[2] = lx;
  out[3] = ly;
  out[4] = mood;
  return pull;
}

/** Returns a random head of another hydra within cells spacings of head h, or −1. */
function partner(f: Field, h: number, cells: number): number {
  let found = -1;
  let seen = 0;
  for (let k = 0; k < f.count; k++) {
    if (f.spec[k] === f.spec[h] || Math.hypot(f.px[k] - f.px[h], f.py[k] - f.py[h]) > cells * f.cell) continue;
    if (Math.random() * ++seen < 1) found = k;
  }
  return found;
}

/** Returns the distance from point (px, py) to the segment from (ax, ay) to (bx, by). */
function sweep(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const u = len > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
  return Math.hypot(ax + u * dx - px, ay + u * dy - py);
}

/** Returns the head nearest a screen point, or −1. */
function nearest(f: Field, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let h = 0; h < f.count; h++) {
    const d = Math.hypot(x - f.x[h], y - f.y[h]);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

/** The garden's toys: physics, sprites, where playing heads aim, and the toy the player holds. */
export class Toys {
  /** Unlock flag of each toy, in the order of TOYS. */
  readonly on = new Uint8Array(TOYS.length);
  /** Toy held by the player, or −1. */
  held = -1;
  private readonly stuck = new Uint8Array(TOYS.length);
  private readonly stuckFor = new Float32Array(TOYS.length);
  /** Seconds each toy has lain still, and seconds until a stuck toy calls its nearest heads again. */
  private readonly lie = new Float32Array(TOYS.length);
  private readonly recall = new Float32Array(TOYS.length);
  private readonly lieX = new Float32Array(TOYS.length);
  private readonly lieY = new Float32Array(TOYS.length);
  private readonly sprites: Sprite[];
  private readonly kite = new Container();
  private readonly face: Sprite;
  private readonly tooth: Sprite;
  private readonly strings: Sprite[] = [];
  private readonly tail: Sprite[] = [];
  private readonly bows: Sprite[] = [];
  private readonly tailX = new Float32Array(TAIL);
  private readonly tailY = new Float32Array(TAIL);
  private readonly ballShade: Sprite;
  private readonly hoopShade: Sprite;
  private readonly bubbles: Sprite[] = [];
  private readonly bx = new Float32Array(10);
  private readonly by = new Float32Array(10);
  private readonly br = new Float32Array(10);
  private readonly bv = new Float32Array(10);
  private readonly bph = new Float32Array(10);
  private readonly blive = new Uint8Array(10);
  private bubbleWait = 0;
  private grabX = 0;
  private grabY = 0;
  private prevX = 0;
  private prevY = 0;
  private throwVX = 0;
  private throwVY = 0;
  private ballX = 0;
  private ballY = 0;
  private ballVX = 0;
  private ballVY = 0;
  private ballSpin = 0;
  private ballWait = 0;
  /** Head the ball flies to, the flight time left, and where that head waits for it. */
  private ballCatcher = -1;
  private ballT = 0;
  private ballAX = 0;
  private ballAY = 0;
  /** Head that holds the ball in its mouth before a throw, the hold time left, and the head it throws to. */
  private ballHolder = -1;
  private ballHold = 0;
  private ballNext = -1;
  /** Where the holder's head stood when it caught the ball; its wind-up moves relative to this point. */
  private ballHX = 0;
  private ballHY = 0;
  private serve = 0;
  private hoopMode = 0;
  private hoopHolder = -1;
  private hoopCatcher = -1;
  private hoopX = 0;
  private hoopY = 0;
  private hoopVX = 0;
  private hoopVY = 0;
  private hoopX0 = 0;
  private hoopY0 = 0;
  private hoopT = 0;
  private hoopDur = 1;
  private hoopWait = 0;
  private kiteHolder = -1;
  private kiteTaker = -1;
  private kiteX = 0;
  private kiteY = 0;
  private kiteVX = 0;
  private kiteWait = 0;
  /** Seconds since the last gust, seconds until the next, and its side. */
  private gust = 60;
  private gustIn = 6;
  private gustSide = 1;
  private topX = 0;
  private topSpin = 0;
  private topPhase = 0;
  private topTilt = 0;
  private tint = 0;

  /** Toy sprites join the depth-sorted container of the hydras. */
  constructor(
    tex: Textures,
    private readonly fx: Fx,
    layer: Container,
  ) {
    for (let i = 0; i < STRING + TAIL - 1; i++) {
      const bar = centered(tex.bar, layer);
      bar.anchor.set(0, 0.5);
      (i < STRING ? this.strings : this.tail).push(bar);
    }
    for (let i = 0; i < BOWS; i++) this.bows.push(centered(tex.toys[KITE], layer));
    this.ballShade = centered(tex.glow, layer);
    this.hoopShade = centered(tex.glow, layer);
    for (let i = 0; i < this.bx.length; i++) this.bubbles.push(centered(tex.ring, layer));
    this.sprites = TOYS.map((_, k) => centered(k === BUBBLES ? tex.ring : tex.toys[k], k === KITE ? this.kite : layer));
    this.face = centered(tex.kiteFace, this.kite);
    this.tooth = centered(tex.disc, this.kite);
    this.tooth.position.set(KITE_SHAPE.tooth[0] - EMBLEM_SIZE / 2, KITE_SHAPE.tooth[1] - EMBLEM_SIZE / 2);
    this.tooth.scale.set(KITE_SHAPE.tooth[2] / DISC_RADIUS);
    layer.addChild(this.kite);
    for (const s of [...this.bubbles, ...this.lines(), this.kite, ...this.sprites]) s.zIndex = TOY_Z;
    this.ballShade.zIndex = this.hoopShade.zIndex = SHADE_Z;
    for (const s of [...this.bubbles, ...this.lines(), this.kite, this.ballShade, this.hoopShade, ...this.sprites]) s.visible = false;
    this.sprites[KITE].visible = true;
    this.sprites[KITE].zIndex = 0;
  }

  /** Returns the string, tail, and bow sprites of the kite. */
  private lines(): Sprite[] {
    return [...this.strings, ...this.tail, ...this.bows];
  }

  /** Colours the toys in ink and their ground shadows in shade. */
  setTint(ink: number, shade: number): void {
    this.tint = ink;
    for (const s of [...this.sprites, ...this.bubbles, ...this.lines()]) s.tint = ink;
    this.ballShade.tint = this.hoopShade.tint = shade;
    this.face.tint = SOLARIZED.base03;
    this.tooth.tint = SOLARIZED.base3;
    for (const s of this.strings) s.alpha = 0.55;
  }

  /** Places every toy afresh, for a new field. */
  reset(f: Field): void {
    const mid = (f.left + f.right) / 2;
    this.ballX = mid + f.cell * 0.5;
    this.ballY = f.top + (f.ground - f.top) * 0.3;
    this.ballVX = this.ballVY = 0;
    this.ballCatcher = -1;
    this.ballT = 0;
    this.hoopMode = 2;
    this.hoopHolder = this.hoopCatcher = -1;
    this.hoopX = mid - f.cell * 1.5;
    this.hoopY = f.top + (f.ground - f.top) * 0.4;
    this.hoopVX = this.hoopVY = 0;
    this.kiteHolder = this.kiteTaker = -1;
    this.kiteX = mid;
    this.kiteY = f.top + 40 * f.scale;
    this.kiteVX = 0;
    this.tailX.fill(NaN);
    this.topX = mid - f.cell * 0.5;
    this.topSpin = 1;
    this.blive.fill(0);
    this.stuckFor.fill(0);
    this.stuck.fill(0);
    if (f.count === 0) return;
    this.serve = SERVE_AFTER;
    if (this.on[HOOP]) this.hold(Math.floor(Math.random() * f.count), f);
  }

  /** Forgets heads that a rebuilt field no longer holds, and drops the held toy. */
  forget(): void {
    this.hoopHolder = this.hoopCatcher = this.kiteHolder = this.kiteTaker = this.ballCatcher = this.ballHolder = this.ballNext = -1;
    this.hoopMode = 2;
    this.held = -1;
  }

  /** Returns the toy that the player can pick up at a screen point, or −1. */
  under(x: number, y: number, f: Field): number {
    const s = f.scale;
    const ball = this.on[BALL] ? Math.hypot(x - this.ballX, y - this.ballY) - 12 * s : Infinity;
    const hoop = this.on[HOOP] ? Math.hypot(x - this.hoopX, y - this.hoopY) - 20 * s : Infinity;
    const ts = 17 * s;
    const top = this.on[TOP] ? Math.hypot(x - this.topX, y - (f.floor(this.topX) - ts)) - ts : Infinity;
    const best = Math.min(ball, hoop, top);
    if (best > GRAB_PAD) return -1;
    return best === ball ? BALL : best === hoop ? HOOP : TOP;
  }

  /** Picks up the toy at a screen point; returns whether one was taken. */
  grab(x: number, y: number, f: Field): boolean {
    const k = this.under(x, y, f);
    if (k < 0) return false;
    this.held = k;
    if (k === BALL) this.ballHolder = this.ballNext = -1;
    this.grabX = this.prevX = x;
    this.grabY = this.prevY = y;
    this.throwVX = this.throwVY = 0;
    sound.play("catch", x);
    if (k === HOOP) {
      this.hoopMode = 2;
      this.hoopHolder = this.hoopCatcher = -1;
    }
    return true;
  }

  drag(x: number, y: number): void {
    if (this.held < 0) return;
    this.grabX = x;
    this.grabY = y;
  }

  /** Lets go of the held toy: a slow release tosses the ball up and spins the top, a fast one throws. */
  release(f: Field): void {
    const k = this.held;
    if (k < 0) return;
    this.held = -1;
    this.stuckFor[k] = 0;
    const s = f.scale;
    const vx = clamp(this.throwVX, -THROW_MAX * s, THROW_MAX * s);
    const vy = clamp(this.throwVY, -THROW_MAX * s, THROW_MAX * s);
    const h = nearest(f, this.grabX, this.grabY);
    sound.play("toss", this.grabX, 0, 0.4 + (0.6 * Math.hypot(vx, vy)) / (THROW_MAX * s));
    if (k === BALL) {
      if (Math.hypot(vx, vy) < TOSS_BELOW * s && h >= 0) this.pass(h, f);
      else {
        this.ballVX = vx;
        this.ballVY = vy;
        this.ballCatcher = -1;
      }
    } else if (k === HOOP) {
      if (h >= 0 && Math.hypot(this.grabX - f.x[h], this.grabY - f.y[h]) < (20 * s + f.r[h]) * 1.6) this.hold(h, f);
      else {
        this.hoopVX = vx;
        this.hoopVY = vy;
      }
    } else {
      this.topX = clamp(this.grabX, f.left, f.right);
      this.flick();
      if (h >= 0) f.cheer(h);
    }
  }

  step(dt: number, time: number, f: Field): void {
    if (this.held >= 0 && dt > 0) {
      const ease = 1 - Math.exp(-dt * 12);
      this.throwVX += ((this.grabX - this.prevX) / dt - this.throwVX) * ease;
      this.throwVY += ((this.grabY - this.prevY) / dt - this.throwVY) * ease;
      this.prevX = this.grabX;
      this.prevY = this.grabY;
    }
    this.sprites[BALL].visible = this.ballShade.visible = this.on[BALL] === 1;
    if (this.on[BALL]) this.stepBall(dt, f);
    if (this.on[BUBBLES]) this.stepBubbles(dt, time, f);
    else for (let i = 0; i < this.bubbles.length; i++) this.bubbles[i].visible = false;
    this.sprites[HOOP].visible = this.hoopShade.visible = this.on[HOOP] === 1;
    if (this.on[HOOP]) this.stepHoop(dt, f);
    const kite = this.on[KITE] === 1 && f.count > 0;
    if (kite !== this.kite.visible) {
      this.kite.visible = kite;
      for (const line of this.lines()) line.visible = kite;
    }
    if (kite) this.stepKite(dt, time, f);
    this.sprites[TOP].visible = this.on[TOP] === 1;
    if (this.on[TOP]) this.stepTop(dt, time, f);
  }

  /** Returns how much toy k draws head h: 1 beside it, falling off with distance on the scale of a few hydra spacings. */
  appeal(k: number, h: number, f: Field): number {
    let x = f.px[h];
    let y = f.py[h];
    if (k === BALL) {
      x = this.ballX;
      y = this.ballY;
    } else if (k === HOOP) {
      x = this.hoopX;
      y = this.hoopY;
    } else if (k === TOP) {
      x = this.topX;
      y = f.floor(this.topX);
    } else if (k === BUBBLES) {
      let best = Infinity;
      for (let i = 0; i < this.bx.length; i++) {
        if (!this.blive[i]) continue;
        const d = Math.hypot(this.bx[i] - f.px[h], this.by[i] - f.py[h]);
        if (d < best) {
          best = d;
          x = this.bx[i];
          y = this.by[i];
        }
      }
      if (best === Infinity) return 0.2;
    } else return 0.5;
    const d = Math.hypot(x - f.px[h], y - f.py[h]) / (APPEAL_CELLS * f.cell);
    return 1 / (1 + d * d);
  }

  /** Writes into out the toy that catches the eye: one in flight, else one that has just come to rest; returns how strongly, 0 for none. */
  focus(out: Float32Array): number {
    if (this.on[BALL] && this.held !== BALL && (this.ballHolder >= 0 || this.lie[BALL] === 0)) {
      out[0] = this.ballX;
      out[1] = this.ballY;
      return 1;
    }
    if (this.on[HOOP] && this.hoopMode === 1) {
      out[0] = this.hoopX;
      out[1] = this.hoopY;
      return 1;
    }
    let best = 0;
    for (let k = 0; k < TOYS.length; k++) {
      if (!this.on[k] || this.lie[k] === 0) continue;
      const fresh = this.stuck[k] ? 0.6 : Math.max(0, 1 - this.lie[k] / NOTICE_FOR);
      if (fresh <= best) continue;
      best = fresh;
      out[0] = this.lieX[k];
      out[1] = this.lieY[k];
    }
    return best;
  }

  /** Writes where head h, playing toy k, aims its neck and gaze and whether it is sad; returns the pull. */
  aim(k: number, h: number, f: Field, out: Float32Array): number {
    switch (k) {
      case BALL: {
        if (this.stuck[BALL]) return aimAt(out, this.ballX, this.ballY, this.ballX, this.ballY, STRAIN, -1);
        if (h === this.ballHolder) return this.windUp(h, f, out);
        if (h === this.ballNext && this.ballHolder >= 0) return aimAt(out, f.x[h], f.y[h] - f.r[h], this.ballX, this.ballY, 0.4);
        if (h === this.ballCatcher && this.ballT > LUNGE) return aimAt(out, this.ballAX, this.ballAY, this.ballX, this.ballY, 1);
        if (h === this.ballCatcher) return aimAt(out, this.ballX + this.ballVX * 0.08, this.ballY + this.ballVY * 0.08, this.ballX, this.ballY, 1);
        const x = this.ballX + this.ballVX * 0.12;
        const y = this.ballY + this.ballVY * 0.12;
        return aimAt(out, x, y, this.ballX, this.ballY, reaches(f, h, this.ballX, this.ballY) ? 1 : 0);
      }
      case BUBBLES: {
        let best = -1;
        let bestD = Infinity;
        for (let i = 0; i < this.bx.length; i++) {
          if (!this.blive[i]) continue;
          const d = Math.hypot(this.bx[i] - f.px[h], this.by[i] - f.py[h]);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        if (best < 0) return aimAt(out, f.x[h], f.y[h], f.x[h], f.top, 0);
        return aimAt(out, this.bx[best], this.by[best], this.bx[best], this.by[best], reaches(f, h, this.bx[best], this.by[best]) ? 1 : 0);
      }
      case HOOP:
        if (this.stuck[HOOP]) return aimAt(out, this.hoopX, this.hoopY, this.hoopX, this.hoopY, STRAIN, -1);
        if (this.hoopMode === 0 && h === this.hoopHolder) return aimAt(out, f.x[h], f.y[h] - 8 * f.scale, this.hoopX, this.hoopY - 30 * f.scale, 0.3);
        if (this.hoopMode === 1 && h === this.hoopCatcher) return aimAt(out, this.hoopX, this.hoopY, this.hoopX, this.hoopY, 0.8);
        return aimAt(out, this.hoopX, this.hoopY, this.hoopX, this.hoopY, this.hoopMode === 2 && reaches(f, h, this.hoopX, this.hoopY) ? 1 : 0);
      case KITE: {
        const a = this.kiteHolder;
        const b = this.kiteTaker;
        if (a >= 0 && b >= 0 && (h === a || h === b)) {
          const mx = (f.x[a] + f.x[b]) / 2;
          const my = (f.y[a] + f.y[b]) / 2;
          return aimAt(out, mx, my, h === a ? f.x[b] : f.x[a], h === a ? f.y[b] : f.y[a], 1);
        }
        if (h === a) return aimAt(out, f.x[h], f.y[h] - 10 * f.scale, this.kiteX, this.kiteY, 0.25);
        return aimAt(out, this.kiteX, this.kiteY, this.kiteX, this.kiteY, 0);
      }
      default: {
        const y = f.floor(this.topX) - 17 * f.scale;
        if (this.stuck[TOP]) return aimAt(out, this.topX, y, this.topX, y, STRAIN, -1);
        return aimAt(out, this.topX, y, this.topX, y, reaches(f, h, this.topX, y) ? 1 : 0);
      }
    }
  }

  /** Tracks how long toy k has lain still; once it settles the nearest head comes for it, and while it stays stuck the nearest heads are called again from time to time; marks it stuck once it has lain out of every head's reach for a moment. */
  private settle(k: number, lying: boolean, x: number, y: number, dt: number, f: Field): void {
    const still = lying && this.held !== k;
    this.lie[k] = still ? this.lie[k] + dt : 0;
    this.lieX[k] = x;
    this.lieY[k] = y;
    this.stuckFor[k] = still && !anyReaches(f, x, y) ? this.stuckFor[k] + dt : 0;
    this.stuck[k] = this.stuckFor[k] > STUCK_AFTER ? 1 : 0;
    if (!still) return;
    if (this.lie[k] >= RECRUIT_AFTER && this.lie[k] - dt < RECRUIT_AFTER) this.recruit(k, x, y, f);
    if (!this.stuck[k]) return;
    this.recall[k] -= dt;
    if (this.recall[k] <= 0) this.recruit(k, x, y, f);
  }

  /** Sends to toy k the nearest head that reaches it, or else the nearest head, which strains and saddens. */
  private recruit(k: number, x: number, y: number, f: Field): void {
    this.recall[k] = RECALL;
    let best = -1;
    let bestD = Infinity;
    let any = -1;
    let anyD = Infinity;
    for (let h = 0; h < f.count; h++) {
      const d = Math.hypot(x - f.x[h], y - f.y[h]);
      if (d < anyD && f.task[h] !== TOY + k) {
        anyD = d;
        any = h;
      }
      if (d < bestD && reaches(f, h, x, y)) {
        bestD = d;
        best = h;
      }
    }
    const h = best >= 0 ? best : any;
    if (h >= 0) f.claim(h, TOY + k, FETCH_FOR);
  }

  private stepBall(dt: number, f: Field): void {
    const g = GRAVITY * f.scale;
    if (this.serve > 0) {
      this.serve -= dt;
      this.sprites[BALL].visible = this.ballShade.visible = false;
      if (this.serve > 0 || f.count === 0) return;
      const h = Math.floor(Math.random() * f.count);
      this.ballX = f.x[h];
      this.ballY = f.top;
      this.ballVY = 0;
      this.pass(h, f);
    }
    this.ballT -= dt;
    if (this.ballT < -CATCH_LATE) this.ballCatcher = -1;
    const s = f.scale;
    const r = 12 * s;
    this.ballWait = Math.max(0, this.ballWait - dt);
    if (this.ballHolder >= f.count || this.ballNext >= f.count) this.ballHolder = this.ballNext = -1;
    if (this.ballHolder >= 0 && this.held !== BALL) {
      const h = this.ballHolder;
      this.mouth(h, r, f, 1 - Math.exp(-dt * SETTLE_IN));
      this.ballVX = this.ballVY = 0;
      this.ballHold -= dt;
      if (this.ballHold <= 0) {
        this.ballHolder = -1;
        this.pass(this.ballNext, f);
        this.ballNext = -1;
      }
      this.drawBall(r, f);
      return;
    }
    if (this.held === BALL) {
      this.ballX = this.grabX;
      this.ballY = Math.min(f.floor(this.grabX) - r, this.grabY);
      this.ballVX = this.throwVX;
      this.ballVY = this.throwVY;
    } else {
      const fromX = this.ballX;
      const fromY = this.ballY;
      this.ballVY += g * dt;
      this.ballX += this.ballVX * dt;
      this.ballY += this.ballVY * dt;
      if (this.ballX < f.left + r || this.ballX > f.right - r) {
        this.ballX = clamp(this.ballX, f.left + r, f.right - r);
        sound.play("bounce", this.ballX, 0, Math.min(1, Math.abs(this.ballVX) / (THROW_MAX * s)));
        this.ballVX = -this.ballVX * 0.7;
        this.ballCatcher = -1;
      }
      const floor = f.floor(this.ballX) - r;
      if (this.ballY >= floor) {
        this.ballY = floor;
        if (this.ballVY >= BOUNCE * s) sound.play("bounce", this.ballX, 0, Math.min(1, this.ballVY / (THROW_MAX * s)));
        this.ballVY = Math.abs(this.ballVY) < BOUNCE * s ? 0 : -this.ballVY * 0.55;
        this.ballVX = (this.ballVX + g * slope(f, this.ballX) * dt) * Math.exp(-1.8 * dt);
        if (this.ballVY === 0 && Math.abs(this.ballVX) < REST_SPEED * s && Math.abs(slope(f, this.ballX)) < 0.02) this.ballVX = 0;
        this.ballCatcher = -1;
      }
      this.bounceOffBodies(r, f);
      for (let h = 0; h < f.count && this.ballWait <= 0; h++) {
        const catcher = h === this.ballCatcher;
        if (!catcher && f.task[h] !== TOY + BALL) continue;
        if (catcher && this.ballT > CATCH_LATE) continue;
        if (sweep(fromX, fromY, this.ballX, this.ballY, f.x[h], f.y[h]) > (r + f.r[h]) * (catcher ? CATCH : 1)) continue;
        this.catchBall(h, f);
        break;
      }
    }
    const ground = f.floor(this.ballX);
    const resting = Math.abs(this.ballVX) < REST_SPEED * s && Math.abs(this.ballVY) < BOUNCE * s && this.ballY > ground - r * 3;
    this.settle(BALL, resting, this.ballX, this.ballY, dt, f);
    this.ballSpin += (this.ballVX * dt) / r;
    this.drawBall(r, f);
  }

  private drawBall(r: number, f: Field): void {
    const ground = f.floor(this.ballX);
    const sprite = this.sprites[BALL];
    sprite.position.set(this.ballX, this.ballY);
    sprite.rotation = this.ballSpin;
    sprite.scale.set(r / GLYPH_BALL);
    this.shade(this.ballShade, this.ballX, ground, ground - r - this.ballY, r, f);
  }

  /** Moves the ball by share k toward the mouth of head h: just past the head along its neck. */
  private mouth(h: number, r: number, f: Field, k: number): void {
    const dx = f.x[h] - f.px[h];
    const dy = f.y[h] - f.py[h];
    const d = Math.max(1e-3, Math.hypot(dx, dy));
    this.ballX += (f.x[h] + (dx / d) * (f.r[h] * 0.6 + r * 0.5) - this.ballX) * k;
    this.ballY += (f.y[h] + (dy / d) * (f.r[h] * 0.6 + r * 0.5) - this.ballY) * k;
  }

  /** Head h catches the ball and holds it for a moment, choosing whom to throw it to next. */
  private catchBall(h: number, f: Field): void {
    const c = partner(f, h, 2.5);
    this.ballHolder = h;
    this.ballNext = c >= 0 ? c : h;
    this.ballCatcher = -1;
    this.ballHold = THRUST + SINK_TIME + (Math.random() < KEEP_ODDS ? rand(0.8, 1.8) : rand(0, 0.2));
    this.ballHX = f.x[h];
    this.ballHY = f.y[h];
    f.claim(h, TOY + BALL, this.ballHold + 0.4);
    sound.play("catch", f.x[h]);
    if (this.ballNext !== h) f.claim(this.ballNext, TOY + BALL, this.ballHold + 1.6);
    f.cheer(h);
  }

  /** Aims the holder from where it caught the ball: it may hold still a while, then sinks down and back, away from the receiver, then thrusts up toward the receiver, and the ball leaves at the top of the thrust. */
  private windUp(h: number, f: Field, out: Float32Array): number {
    const c = this.ballNext;
    const self = c < 0 || c === h;
    const tx = self ? this.ballHX : f.x[c];
    const ty = self ? this.ballHY - f.reach[h] * 3 : f.y[c];
    const side = self ? (f.x[h] >= f.px[h] ? 1 : -1) : Math.sign(tx - this.ballHX) || 1;
    const reach = f.reach[h];
    if (this.ballHold > THRUST + SINK_TIME) return aimAt(out, this.ballHX, this.ballHY, tx, ty, 0.6);
    if (this.ballHold > THRUST) return aimAt(out, this.ballHX - side * DRAW_BACK * reach, this.ballHY + SINK * reach, tx, ty, 1, BRISK);
    return aimAt(out, this.ballHX + side * LEAD * reach, this.ballHY - RISE * reach, tx, ty, 1, BRISK);
  }

  /** Sends the ball on a ballistic arc that meets head c where that head stands now, or rarely wide of it; c waits for it. */
  private pass(c: number, f: Field): void {
    const g = GRAVITY * f.scale;
    const wide = Math.random() < MISS_ODDS ? rand(3, 4.5) * (Math.random() < 0.5 ? -1 : 1) : rand(-0.3, 0.3);
    const ax = f.x[c] + wide * f.r[c];
    const ay = f.y[c] - f.r[c] * 0.5;
    const time = clamp(0.75 + Math.hypot(ax - this.ballX, ay - this.ballY) / (1100 * f.scale), 0.8, 1.5);
    this.ballVX = (ax - this.ballX) / time;
    this.ballVY = (ay - this.ballY - 0.5 * g * time * time) / time;
    this.ballAX = f.x[c];
    this.ballAY = f.y[c];
    this.ballT = time;
    this.ballCatcher = c;
    this.ballWait = 0.25;
    f.claim(c, TOY + BALL, time + 1.2);
  }

  /** Lays a soft shadow on the floor below a toy, smaller and fainter the higher the toy flies. */
  private shade(sprite: Sprite, x: number, ground: number, height: number, r: number, f: Field): void {
    const near = clamp(1 - height / (SHADE_FADE * f.scale), 0.45, 1);
    const w = ((r * 2.8) / GLOW_SIZE) * (0.6 + 0.4 * near);
    sprite.visible = true;
    sprite.position.set(x, ground);
    sprite.scale.set(w, w * 0.3);
    sprite.alpha = SHADE_ALPHA * near;
  }

  /** Pushes the ball out of every body disc and reflects its velocity off the disc. */
  private bounceOffBodies(r: number, f: Field): void {
    for (let i = 0; i < f.bodies; i++) {
      const dx = this.ballX - f.bodyX[i];
      const dy = this.ballY - f.bodyY[i];
      const d = Math.hypot(dx, dy);
      const gap = r + f.bodyR[i] - d;
      if (gap <= 0 || d < 1e-3) continue;
      const nx = dx / d;
      const ny = dy / d;
      this.ballX += nx * gap;
      this.ballY = Math.min(this.ballY + ny * gap, f.floor(this.ballX) - r);
      const along = this.ballVX * nx + this.ballVY * ny;
      if (along < 0) {
        this.ballVX -= 1.6 * along * nx;
        this.ballVY -= 1.6 * along * ny;
      }
      if (Math.abs(nx) > 0.2 && this.ballVY === 0) this.ballVX += nx * 40 * f.scale;
    }
  }

  private stepBubbles(dt: number, time: number, f: Field): void {
    const s = f.scale;
    this.bubbleWait -= dt;
    if (this.bubbleWait <= 0) {
      this.bubbleWait = rand(1.6, 3.2);
      const i = this.blive.indexOf(0);
      if (i >= 0) {
        this.blive[i] = 1;
        this.bx[i] = rand(f.left + 30 * s, f.right - 30 * s);
        this.by[i] = f.floor(this.bx[i]) - 12 * s;
        this.br[i] = rand(6, 11) * s;
        this.bv[i] = rand(22, 40) * s;
        this.bph[i] = rand(0, 6.28);
      }
    }
    for (let i = 0; i < this.bx.length; i++) {
      const sprite = this.bubbles[i];
      if (!this.blive[i]) {
        sprite.visible = false;
        continue;
      }
      this.by[i] -= this.bv[i] * dt;
      this.bx[i] += Math.sin(this.bph[i] + time * 1.7) * 12 * s * dt;
      if (this.by[i] < f.top + this.br[i]) this.blive[i] = 0;
      for (let h = 0; h < f.count && this.blive[i]; h++) {
        if (!touches(f, h, this.bx[i], this.by[i], this.br[i])) continue;
        this.blive[i] = 0;
        this.fx.ring(this.bx[i], this.by[i], this.br[i] * 2.4, this.tint);
        sound.play("bubble", this.bx[i], Math.round(11 - this.br[i] / s));
        f.cheer(h);
      }
      sprite.visible = this.blive[i] === 1;
      sprite.position.set(this.bx[i], this.by[i]);
      sprite.scale.set(this.br[i] / RING_RADIUS);
      sprite.alpha = 0.75;
    }
  }

  /** Hoop modes: 0 held around a head, 1 flying to a catcher, 2 loose. */
  private stepHoop(dt: number, f: Field): void {
    const s = f.scale;
    const r = 20 * s;
    const floor = f.floor(this.hoopX) - r * 0.3;
    const sprite = this.sprites[HOOP];
    let squash = 1;
    if (this.hoopMode === 0 && (this.hoopHolder < 0 || this.hoopHolder >= f.count)) this.hoopMode = 2;
    if (this.hoopMode === 1 && (this.hoopCatcher < 0 || this.hoopCatcher >= f.count)) this.hoopMode = 2;
    if (this.held === HOOP) {
      this.hoopX = this.grabX;
      this.hoopY = Math.min(floor, this.grabY);
    } else if (this.hoopMode === 0) {
      const h = this.hoopHolder;
      this.hoopX = f.x[h];
      this.hoopY = f.y[h] + f.r[h] * 0.4;
      this.hoopWait -= dt;
      if (this.hoopWait <= 0) {
        const c = partner(f, h, 3);
        if (c >= 0) {
          this.hoopMode = 1;
          this.hoopCatcher = c;
          this.hoopX0 = this.hoopX;
          this.hoopY0 = this.hoopY;
          this.hoopT = 0;
          this.hoopDur = rand(0.8, 1.1);
          f.claim(c, TOY + HOOP, this.hoopDur + 1.5);
        } else this.hoopWait = 1;
      }
    } else if (this.hoopMode === 1) {
      const c = this.hoopCatcher;
      this.hoopT = Math.min(1, this.hoopT + dt / this.hoopDur);
      const t = this.hoopT;
      const tx = f.x[c];
      const ty = f.y[c] + f.r[c] * 0.4;
      const arc = 70 * s + 0.3 * Math.abs(tx - this.hoopX0);
      this.hoopX = this.hoopX0 + (tx - this.hoopX0) * t;
      this.hoopY = this.hoopY0 + (ty - this.hoopY0) * t - arc * 4 * t * (1 - t);
      squash = 0.55 + 0.45 * Math.abs(Math.cos(t * Math.PI * 2));
      if (t >= 1) this.hold(c, f);
    } else {
      this.hoopVY += GRAVITY * s * dt;
      this.hoopX = clamp(this.hoopX + this.hoopVX * dt, f.left + r, f.right - r);
      this.hoopY += this.hoopVY * dt;
      if (this.hoopY >= floor) {
        this.hoopY = floor;
        this.hoopVY = 0;
        this.hoopVX *= Math.exp(-6 * dt);
      }
      squash = this.hoopY >= floor ? 0.3 : 1;
      const falling = this.hoopY < floor;
      for (let h = 0; h < f.count; h++) {
        if ((falling || f.task[h] === TOY + HOOP) && touches(f, h, this.hoopX, this.hoopY, r)) {
          this.hold(h, f);
          break;
        }
      }
    }
    this.settle(HOOP, this.hoopMode === 2 && this.hoopY >= floor, this.hoopX, this.hoopY, dt, f);
    sprite.position.set(this.hoopX, this.hoopY);
    sprite.scale.set(r / GLYPH_HOOP, (r / GLYPH_HOOP) * squash);
    if (this.hoopMode === 0) this.hoopShade.visible = false;
    else this.shade(this.hoopShade, this.hoopX, f.floor(this.hoopX), floor - this.hoopY, r, f);
  }

  private hold(h: number, f: Field): void {
    this.hoopMode = 0;
    this.hoopHolder = h;
    this.hoopCatcher = -1;
    this.hoopVX = this.hoopVY = 0;
    this.hoopWait = rand(3.5, 6);
    f.claim(h, TOY + HOOP, this.hoopWait + 0.5);
    f.cheer(h);
  }

  private stepKite(dt: number, time: number, f: Field): void {
    const s = f.scale;
    if (this.kiteHolder < 0 || this.kiteHolder >= f.count) {
      this.kiteHolder = Math.floor(Math.random() * f.count);
      this.kiteWait = rand(12, 20);
    }
    const h = this.kiteHolder;
    if (f.task[h] !== TOY + KITE) f.claim(h, TOY + KITE, 4);
    this.kiteWait -= dt;
    if (this.kiteWait <= 0 && this.kiteTaker < 0) {
      const c = partner(f, h, 1.6);
      this.kiteWait = 3;
      if (c >= 0) {
        this.kiteTaker = c;
        f.claim(c, TOY + KITE, 3);
      }
    }
    const c = this.kiteTaker;
    if (c >= f.count || (c >= 0 && f.task[c] !== TOY + KITE)) this.kiteTaker = -1;
    else if (c >= 0 && Math.hypot(f.x[c] - f.x[h], f.y[c] - f.y[h]) < (f.r[c] + f.r[h]) * 1.8) {
      this.kiteHolder = c;
      this.kiteTaker = -1;
      this.kiteWait = rand(12, 20);
      f.cheer(c);
    }
    const ax = f.x[this.kiteHolder];
    const ay = f.y[this.kiteHolder];
    this.gust += dt;
    if ((this.gustIn -= dt) <= 0) {
      this.gustIn = rand(6, 11);
      this.gust = 0;
      this.gustSide = Math.random() < 0.5 ? -1 : 1;
    }
    const blow = Math.exp(-GUST_FADE * this.gust);
    const gx = clamp(ax + 50 * s * Math.sin(0.21 * time) + 25 * s * Math.sin(0.67 * time + 1.3) + 14 * s * Math.sin(1.1 * time) + this.gustSide * 30 * s * blow, f.left + 30 * s, f.right - 30 * s);
    const gy = Math.max(f.top + 40 * s, ay - 170 * s) + 14 * s * Math.sin(0.37 * time) + 6 * s * Math.sin(2.2 * time + 0.4) - 16 * s * blow;
    const ease = 1 - Math.exp(-dt * 2);
    const from = this.kiteX;
    this.kiteX += (gx - this.kiteX) * ease;
    this.kiteY += (gy - this.kiteY) * ease;
    if (dt > 0) this.kiteVX += ((this.kiteX - from) / dt - this.kiteVX) * (1 - Math.exp(-dt * 5));
    const size = KITE_SIZE * s;
    const k = size / GLYPH_KITE;
    const puff = Math.sin(2.9 * time) * (1 + 1.5 * blow);
    const shake = this.gustSide * GUST_TURN * blow * Math.sin(8 * this.gust);
    const turn = 0.14 * Math.sin(0.5 * time) + 0.03 * Math.sin(5.3 * time) + shake + (ax - this.kiteX) * 0.0015 + clamp((this.kiteVX / s) * LEAN, -LEAN_MAX, LEAN_MAX);
    this.kite.position.set(this.kiteX, this.kiteY);
    this.kite.rotation = turn;
    this.kite.scale.set(k * (1 + 0.04 * puff), k * (1 - 0.018 * puff));
    this.kite.skew.set(0.05 * Math.sin(2.1 * time + 0.7), 0);
    const cos = Math.cos(turn) * k;
    const sin = Math.sin(turn) * k;
    const kx = KITE_SHAPE.knot[0] - EMBLEM_SIZE / 2;
    const ky = KITE_SHAPE.knot[1] - EMBLEM_SIZE / 2;
    this.line(ax, ay, this.kiteX + kx * cos - ky * sin, this.kiteY + kx * sin + ky * cos, time, s);
    const tx = KITE_SHAPE.tail[0] - EMBLEM_SIZE / 2;
    const ty = KITE_SHAPE.tail[1] - EMBLEM_SIZE / 2;
    this.trail(this.kiteX + tx * cos - ty * sin, this.kiteY + tx * sin + ty * cos, size, dt, time, s);
  }

  /** Draws the kite string from a head to the knot as a sagging curve. */
  private line(x0: number, y0: number, x1: number, y1: number, time: number, s: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const sag = Math.hypot(dx, dy) * STRING_SAG * (1 + 0.35 * Math.sin(1.7 * time));
    const side = dx >= 0 ? 1 : -1;
    let px = x0;
    let py = y0;
    for (let i = 1; i <= STRING; i++) {
      const u = i / STRING;
      const bow = 4 * u * (1 - u) * sag;
      const qx = x0 + dx * u + side * bow * 0.6;
      const qy = y0 + dy * u + bow * 0.4;
      const bar = this.strings[i - 1];
      bar.position.set(px, py);
      bar.rotation = Math.atan2(qy - py, qx - px);
      bar.scale.set(Math.hypot(qx - px, qy - py) / BAR_LENGTH, Math.max(1, 1.6 * s) / BAR_THICK);
      px = qx;
      py = qy;
    }
  }

  /** Trails the kite tail from its root: each joint follows the one before it, sinks, and ripples. */
  private trail(x: number, y: number, size: number, dt: number, time: number, s: number): void {
    const { tailX, tailY } = this;
    const seg = size * TAIL_SEG;
    if (Number.isNaN(tailX[0])) {
      tailX.fill(x);
      for (let i = 0; i < TAIL; i++) tailY[i] = y + i * seg;
    }
    tailX[0] = x;
    tailY[0] = y;
    for (let i = 1; i < TAIL; i++) {
      const dx = tailX[i] - tailX[i - 1];
      const dy = tailY[i] - tailY[i - 1] + TAIL_FALL * s * dt;
      const d = Math.hypot(dx, dy) || 1;
      tailX[i] = tailX[i - 1] + (dx / d) * seg;
      tailY[i] = tailY[i - 1] + (dy / d) * seg;
    }
    let px = x;
    let py = y;
    for (let i = 1; i < TAIL; i++) {
      const nx = -(tailY[i] - tailY[i - 1]) / seg;
      const ny = (tailX[i] - tailX[i - 1]) / seg;
      const wave = size * TAIL_WAVE * (i / TAIL) * Math.sin(5.2 * time - i * 0.9);
      const qx = tailX[i] + nx * wave;
      const qy = tailY[i] + ny * wave;
      const bar = this.tail[i - 1];
      const angle = Math.atan2(qy - py, qx - px);
      bar.position.set(px, py);
      bar.rotation = angle;
      bar.scale.set(Math.hypot(qx - px, qy - py) / BAR_LENGTH, (size * (0.04 - 0.02 * (i / TAIL))) / BAR_THICK);
      if (i % 3 === 0 && i / 3 <= BOWS) {
        const bow = this.bows[i / 3 - 1];
        bow.position.set(qx, qy);
        bow.rotation = angle - Math.PI / 2 + 0.6 * Math.sin(4.1 * time + i);
        bow.scale.set((size * BOW) / GLYPH_KITE);
      }
      px = qx;
      py = qy;
    }
  }

  private stepTop(dt: number, time: number, f: Field): void {
    const s = f.scale;
    const size = 34 * s;
    const ground = f.floor(this.topX);
    const sprite = this.sprites[TOP];
    const k = size / GLYPH_TOP;
    if (this.held === TOP) {
      this.topPhase += dt * 3;
      sprite.position.set(this.grabX, this.grabY);
      sprite.rotation = 0;
      sprite.scale.set(k);
      this.settle(TOP, false, 0, 0, dt, f);
      return;
    }
    this.topSpin = Math.max(0, this.topSpin - dt / 14);
    this.topPhase += dt * (3 + 20 * this.topSpin);
    if (this.topSpin > 0.12) {
      this.topX = clamp(this.topX + Math.sin(time * 0.3) * 14 * s * this.topSpin * dt, f.left + size, f.right - size);
      this.topTilt = 0.06 * Math.sin(this.topPhase * 0.15) * (1 + 3 * (1 - this.topSpin));
    } else {
      this.topTilt += (1.3 - this.topTilt) * (1 - Math.exp(-dt * 6));
    }
    const y = ground - size * 0.5;
    for (let h = 0; h < f.count && this.topSpin < 0.7; h++) {
      if (f.task[h] === TOY + TOP && touches(f, h, this.topX, y, size)) {
        this.flick();
        f.cheer(h);
      }
    }
    this.settle(TOP, this.topSpin <= 0.12, this.topX, y, dt, f);
    sprite.position.set(this.topX, ground - size * 0.5 * Math.cos(this.topTilt));
    sprite.rotation = this.topTilt;
    sprite.scale.set(k * (0.82 + 0.18 * Math.cos(this.topPhase)), k);
  }

  /** Spins the top up again. */
  private flick(): void {
    this.topSpin = 1;
    this.topTilt = 0;
  }
}
