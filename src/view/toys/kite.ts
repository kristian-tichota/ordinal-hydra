import { Container, type Sprite } from "pixi.js";
import { KITE as KITE_SHAPE } from "../../config";
import { approach, clamp } from "../num";
import { EMBLEM_SIZE, type Textures, centered, placeBar } from "../textures";
import { type Field, KITE, TOY, aimAt, partner, rand } from "./field";

const KITE_FAR = 1.6;
const KITE_RANGE = 3;
const FAR_HANDOFF = 1.5;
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
const SLIDE = 8;

/** The kite: flown by one head, handed to another, and blown by gusts. */
export class Kite {
  /** Sail and face of the kite. */
  readonly body = new Container();
  readonly sail: Sprite;
  readonly face: Sprite;
  readonly strings: Sprite[] = [];
  private readonly tail: Sprite[] = [];
  private readonly bows: Sprite[] = [];
  readonly tailX = new Float32Array(TAIL);
  readonly tailY = new Float32Array(TAIL);
  kiteHolder = -1;
  kiteTaker = -1;
  kiteX = 0;
  kiteY = 0;
  kiteVX = 0;
  kiteWait = 0;
  /** Whether the taker is out of the holder's reach, so the string passes without the heads meeting. */
  private kiteFar = false;
  /** Offset of the string's end from the holder's head, eased to zero after a handoff. */
  private slideX = 0;
  private slideY = 0;
  /** Seconds since the last gust, seconds until the next, and its side. */
  gust = 60;
  gustIn = 6;
  gustSide = 1;

  /** Adds string, tail, and bows to the layer; the caller adds the body later. */
  constructor(tex: Textures, layer: Container) {
    for (let i = 0; i < STRING + TAIL - 1; i++) {
      const bar = centered(tex.bar, layer);
      bar.anchor.set(0, 0.5);
      (i < STRING ? this.strings : this.tail).push(bar);
    }
    for (let i = 0; i < BOWS; i++) this.bows.push(centered(tex.toys[KITE], layer));
    this.sail = centered(tex.toys[KITE], this.body);
    this.face = centered(tex.kiteFace, this.body);
  }

  /** Returns the string, tail, and bow sprites. */
  lines(): Sprite[] {
    return [...this.strings, ...this.tail, ...this.bows];
  }

  /** Places the kite afresh for a new field. */
  reset(f: Field, mid: number): void {
    this.forget();
    this.kiteX = mid;
    this.kiteY = f.top + 40 * f.scale;
    this.kiteVX = 0;
    this.slideX = this.slideY = 0;
    this.tailX.fill(NaN);
  }

  forget(): void {
    this.kiteHolder = this.kiteTaker = -1;
  }

  /** Writes where head h aims while the kite flies; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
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

  step(dt: number, time: number, f: Field): void {
    const s = f.scale;
    if (this.kiteHolder < 0 || this.kiteHolder >= f.count) {
      this.kiteHolder = Math.floor(Math.random() * f.count);
      this.kiteWait = rand(12, 20);
    }
    const h = this.kiteHolder;
    if (f.task[h] !== TOY + KITE) f.claim(h, TOY + KITE, 4);
    this.kiteWait -= dt;
    if (this.kiteWait <= 0 && this.kiteTaker < 0) {
      const c = partner(f, h, KITE, 0, KITE_RANGE);
      this.kiteFar = c >= 0 && Math.abs(f.x[c] - f.x[h]) > KITE_FAR * f.cell;
      this.kiteWait = 3;
      if (c >= 0) {
        this.kiteTaker = c;
        f.claim(c, TOY + KITE, 3);
      }
    }
    const c = this.kiteTaker;
    if (c >= f.count || (c >= 0 && f.task[c] !== TOY + KITE)) this.kiteTaker = -1;
    else if (c >= 0 && (Math.hypot(f.x[c] - f.x[h], f.y[c] - f.y[h]) < (f.r[c] + f.r[h]) * 1.8 || (this.kiteFar && this.kiteWait < FAR_HANDOFF))) {
      this.slideX += f.x[h] - f.x[c];
      this.slideY += f.y[h] - f.y[c];
      this.kiteHolder = c;
      this.kiteTaker = -1;
      this.kiteWait = rand(12, 20);
      f.cheer(c);
    }
    this.slideX = approach(this.slideX, 0, SLIDE, dt);
    this.slideY = approach(this.slideY, 0, SLIDE, dt);
    const ax = f.x[this.kiteHolder] + this.slideX;
    const ay = f.y[this.kiteHolder] + this.slideY;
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
    if (dt > 0) this.kiteVX = approach(this.kiteVX, (this.kiteX - from) / dt, 5, dt);
    const size = KITE_SIZE * s;
    const k = size / GLYPH_KITE;
    const puff = Math.sin(2.9 * time) * (1 + 1.5 * blow);
    const shake = this.gustSide * GUST_TURN * blow * Math.sin(8 * this.gust);
    const turn = 0.14 * Math.sin(0.5 * time) + 0.03 * Math.sin(5.3 * time) + shake + (ax - this.kiteX) * 0.0015 + clamp((this.kiteVX / s) * LEAN, -LEAN_MAX, LEAN_MAX);
    this.body.position.set(this.kiteX, this.kiteY);
    this.body.rotation = turn;
    this.body.scale.set(k * (1 + 0.04 * puff), k * (1 - 0.018 * puff));
    this.body.skew.set(0.05 * Math.sin(2.1 * time + 0.7), 0);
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
      placeBar(bar, px, py, Math.atan2(qy - py, qx - px), Math.hypot(qx - px, qy - py), Math.max(1, 1.6 * s));
      px = qx;
      py = qy;
    }
  }

  /** Trails the kite tail: each joint follows the one before, sinks, and ripples. */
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
      placeBar(bar, px, py, angle, Math.hypot(qx - px, qy - py), size * (0.04 - 0.02 * (i / TAIL)));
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
}
