import { Container, Sprite } from "pixi.js";
import { VIEW } from "../config";
import type { Textures } from "./textures";

const N = VIEW.sparkles;
const RING = 1;
const SPARK = 2;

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

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < N; i++) {
      const s = new Sprite(tex.sparkle);
      s.anchor.set(0.5);
      s.visible = false;
      this.layer.addChild(s);
      this.sprites.push(s);
    }
  }

  private spawn(kind: number, x: number, y: number, size: number, span: number, tint: number): number {
    const i = this.next;
    this.next = (this.next + 1) % N;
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
    this.spawn(RING, x, y, size, 0.38, tint);
  }

  /** Pops a bubble: one ring and sparkles that fly to the target point. */
  pop(x: number, y: number, size: number, tint: number, tx: number, ty: number, sparks: number): void {
    this.ring(x, y, size, tint);
    for (let n = 0; n < sparks; n++) {
      const i = this.spawn(SPARK, x, y, size * (0.35 + Math.random() * 0.3), 0.75 + Math.random() * 0.4, tint);
      const a = Math.random() * Math.PI * 2;
      const v = 140 + Math.random() * 220;
      this.vx[i] = Math.cos(a) * v;
      this.vy[i] = Math.sin(a) * v - 80;
      this.tx[i] = tx;
      this.ty[i] = ty;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < N; i++) {
      const kind = this.kind[i];
      if (kind === 0) continue;
      const s = this.sprites[i];
      this.age[i] += dt;
      const t = this.age[i] / this.span[i];
      if (t >= 1) {
        this.kind[i] = 0;
        s.visible = false;
        continue;
      }
      if (kind === RING) {
        s.position.set(this.x[i], this.y[i]);
        s.scale.set((this.size[i] * (0.9 + 1.5 * t)) / 114);
        s.alpha = (1 - t) * (1 - t);
        continue;
      }
      const pull = Math.max(0, t - 0.25) * 26;
      this.vx[i] += ((this.tx[i] - this.x[i]) * pull - this.vx[i] * 3.2) * dt;
      this.vy[i] += ((this.ty[i] - this.y[i]) * pull - this.vy[i] * 3.2) * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      s.position.set(this.x[i], this.y[i]);
      s.rotation = this.age[i] * 5;
      s.scale.set((this.size[i] * (1 - t * t)) / 46);
      s.alpha = 1;
    }
  }
}
