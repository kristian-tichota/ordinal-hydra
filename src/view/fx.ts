import { Container, Sprite } from "pixi.js";
import { VIEW } from "../config";
import { RING_RADIUS, SPARKLE_RADIUS, type Textures, centered } from "./textures";

const N = VIEW.sparkles;
const NONE = 0;
const RING = 1;
const SPARK = 2;
const RING_SECONDS = 0.38;
const RING_GROWTH = 1.5;
const SPIN = 5;
const DRAG = 3.2;
const HOMING = 26;
const HOMING_DELAY = 0.25;
const LIFT = 80;

/** Pooled screen-space rings and sparkles that fly to a target point. */
export class Fx {
  readonly layer = new Container();
  private readonly sprites: Sprite[] = [];
  private readonly kind = new Uint8Array(N);
  private readonly x = new Float32Array(N);
  private readonly y = new Float32Array(N);
  private readonly vx = new Float32Array(N);
  private readonly vy = new Float32Array(N);
  private readonly tx = new Float32Array(N);
  private readonly ty = new Float32Array(N);
  private readonly age = new Float32Array(N);
  private readonly span = new Float32Array(N);
  private readonly size = new Float32Array(N);
  private next = 0;
  private alive = 0;

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < N; i++) {
      const s = centered(tex.sparkle, this.layer);
      s.visible = false;
      this.sprites.push(s);
    }
  }

  private spawn(kind: number, x: number, y: number, size: number, span: number, tint: number): number {
    const i = this.next;
    this.next = (this.next + 1) % N;
    if (this.kind[i] === NONE) this.alive++;
    this.kind[i] = kind;
    this.x[i] = x;
    this.y[i] = y;
    this.age[i] = 0;
    this.span[i] = span;
    this.size[i] = size;
    const s = this.sprites[i];
    s.texture = kind === RING ? this.tex.ring : this.tex.sparkle;
    s.tint = tint;
    s.visible = true;
    return i;
  }

  ring(x: number, y: number, size: number, tint: number): void {
    this.spawn(RING, x, y, size, RING_SECONDS, tint);
  }

  /** Pops a bubble: one ring and sparkles that fly to the target point. */
  pop(x: number, y: number, size: number, tint: number, tx: number, ty: number, sparks: number): void {
    this.ring(x, y, size, tint);
    for (let n = 0; n < sparks; n++) {
      const i = this.spawn(SPARK, x, y, size * (0.35 + Math.random() * 0.3), 0.75 + Math.random() * 0.4, tint);
      const a = Math.random() * Math.PI * 2;
      const v = 140 + Math.random() * 220;
      this.vx[i] = Math.cos(a) * v;
      this.vy[i] = Math.sin(a) * v - LIFT;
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
      const t = this.age[i] / this.span[i];
      if (t >= 1) {
        this.kind[i] = NONE;
        this.alive--;
        s.visible = false;
        continue;
      }
      if (kind === RING) {
        s.position.set(this.x[i], this.y[i]);
        s.scale.set((this.size[i] * (0.9 + RING_GROWTH * t)) / RING_RADIUS);
        s.alpha = (1 - t) * (1 - t);
        continue;
      }
      const pull = Math.max(0, t - HOMING_DELAY) * HOMING;
      this.vx[i] += ((this.tx[i] - this.x[i]) * pull - this.vx[i] * DRAG) * dt;
      this.vy[i] += ((this.ty[i] - this.y[i]) * pull - this.vy[i] * DRAG) * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      s.position.set(this.x[i], this.y[i]);
      s.rotation = this.age[i] * SPIN;
      s.scale.set((this.size[i] * (1 - t * t)) / SPARKLE_RADIUS);
      s.alpha = 1;
    }
  }
}
