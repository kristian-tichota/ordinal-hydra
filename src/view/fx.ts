import { Container, Sprite, type Texture } from "pixi.js";
import { VIEW } from "../config";
import { BAR_LENGTH, EMBLEM_SIZE, RING_RADIUS, SPARKLE_RADIUS, type Textures, centered } from "./textures";

const N = VIEW.sparkles;
const NONE = 0;
const RING = 1;
const SPARK = 2;
const SLASH = 3;
const GLYPH = 4;
const FADE_IN = 0.15;
const FADE_OUT = 0.3;
const SLASH_SECONDS = 0.32;
const DRAW_IN = 0.3;
const BAR_SCALE = 0.25;
const RING_SECONDS = 0.38;
const RING_GROWTH = 1.5;
const SPIN = 2.5;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const BOW = 70;
const BOW_SPREAD = 40;
const SPARK_SECONDS = 0.85;

/** Pooled screen-space rings, strokes, sparkles and glyphs; sparkles and glyphs glide to a target point. */
export class Fx {
  readonly layer = new Container();
  private readonly sprites: Sprite[] = [];
  private readonly kind = new Uint8Array(N);
  private readonly x = new Float32Array(N);
  private readonly y = new Float32Array(N);
  private readonly cx = new Float32Array(N);
  private readonly cy = new Float32Array(N);
  private readonly tx = new Float32Array(N);
  private readonly ty = new Float32Array(N);
  private readonly age = new Float32Array(N);
  private readonly span = new Float32Array(N);
  private readonly size = new Float32Array(N);
  private next = 0;
  private alive = 0;
  private turn = 0;

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < N; i++) {
      const s = centered(tex.sparkle, this.layer);
      s.visible = false;
      this.sprites.push(s);
    }
  }

  private spawn(kind: number, x: number, y: number, size: number, span: number, tint: number, delay = 0): number {
    const i = this.next;
    this.next = (this.next + 1) % N;
    if (this.kind[i] === NONE) this.alive++;
    this.kind[i] = kind;
    this.x[i] = x;
    this.y[i] = y;
    this.age[i] = -delay;
    this.span[i] = span;
    this.size[i] = size;
    const s = this.sprites[i];
    s.texture = kind === RING ? this.tex.ring : kind === SPARK ? this.tex.sparkle : this.tex.bar;
    s.rotation = 0;
    s.tint = tint;
    s.alpha = 1;
    s.visible = delay <= 0;
    return i;
  }

  /** Expands and fades a ring, after delay seconds. */
  ring(x: number, y: number, size: number, tint: number, delay = 0): void {
    this.spawn(RING, x, y, size, RING_SECONDS, tint, delay);
  }

  /** Sends a glyph of the given size over seconds along a path bowed sideways by bow of its length, after delay seconds; it fades in and out. */
  glyph(texture: Texture, x: number, y: number, tx: number, ty: number, size: number, seconds: number, tint: number, bow = 0, delay = 0, rotation = 0): void {
    const i = this.spawn(GLYPH, x, y, size, seconds, tint, delay);
    const s = this.sprites[i];
    s.texture = texture;
    s.rotation = rotation;
    s.alpha = 0;
    this.cx[i] = (x + tx) / 2 - (ty - y) * bow;
    this.cy[i] = (y + ty) / 2 + (tx - x) * bow;
    this.tx[i] = tx;
    this.ty[i] = ty;
  }

  /** Draws a short stroke across a neck at angle, then fades it. */
  slash(x: number, y: number, angle: number, length: number, tint: number): void {
    const i = this.spawn(SLASH, x, y, length, SLASH_SECONDS, tint);
    this.sprites[i].rotation = angle;
  }

  /** Pops a bubble: one ring and sparkles on quadratic Bézier arcs bowed in golden-angle directions. */
  pop(x: number, y: number, size: number, tint: number, tx: number, ty: number, sparks: number): void {
    this.ring(x, y, size, tint);
    this.sparks(x, y, size, tint, tx, ty, sparks);
  }

  /** Sends sparkles on quadratic Bézier arcs bowed in golden-angle directions. */
  sparks(x: number, y: number, size: number, tint: number, tx: number, ty: number, sparks: number): void {
    for (let n = 0; n < sparks; n++) {
      this.turn += GOLDEN;
      const k = this.turn % 1;
      const i = this.spawn(SPARK, x, y, size * 0.5, SPARK_SECONDS + 0.15 * k, tint);
      const bow = BOW + BOW_SPREAD * k;
      this.cx[i] = x + Math.cos(this.turn) * bow;
      this.cy[i] = y + Math.sin(this.turn) * bow - BOW;
      this.tx[i] = tx;
      this.ty[i] = ty;
    }
  }

  update(dt: number): void {
    if (this.alive === 0) return;
    for (let i = 0; i < N; i++) {
      const kind = this.kind[i];
      if (kind === NONE) continue;
      const s = this.sprites[i];
      this.age[i] += dt;
      if (this.age[i] < 0) continue;
      s.visible = true;
      const t = this.age[i] / this.span[i];
      if (t >= 1) {
        this.kind[i] = NONE;
        this.alive--;
        s.visible = false;
        continue;
      }
      if (kind === SLASH) {
        const grow = Math.min(1, t / DRAW_IN);
        const reach = 1 - (1 - grow) * (1 - grow);
        s.position.set(this.x[i], this.y[i]);
        s.scale.set((this.size[i] * reach) / BAR_LENGTH, BAR_SCALE);
        s.alpha = t < DRAW_IN ? 1 : 1 - (t - DRAW_IN) / (1 - DRAW_IN);
        continue;
      }
      if (kind === RING) {
        s.position.set(this.x[i], this.y[i]);
        s.scale.set((this.size[i] * (0.9 + RING_GROWTH * t)) / RING_RADIUS);
        s.alpha = (1 - t) * (1 - t);
        continue;
      }
      const u = t * t * (3 - 2 * t);
      const a = (1 - u) * (1 - u);
      const b = 2 * (1 - u) * u;
      const c = u * u;
      s.position.set(a * this.x[i] + b * this.cx[i] + c * this.tx[i], a * this.y[i] + b * this.cy[i] + c * this.ty[i]);
      if (kind === GLYPH) {
        s.scale.set(this.size[i] / EMBLEM_SIZE);
        s.alpha = Math.min(1, t / FADE_IN, (1 - t) / FADE_OUT);
        continue;
      }
      s.rotation = this.age[i] * SPIN;
      s.scale.set((this.size[i] * (1 - 0.6 * c)) / SPARKLE_RADIUS);
    }
  }
}
