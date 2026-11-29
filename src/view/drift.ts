import type { Container, Sprite, Texture } from "pixi.js";
import { EMBLEM_SIZE, centered } from "./textures";

/** A ring of short-lived sprites that drift, fade in and out, and may shrink. */
export class Drift {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vy: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly size: Float32Array;
  /** Seconds until the next spawn. */
  wait = 0;
  private readonly sprites: Sprite[] = [];
  private next = 0;

  constructor(count: number, texture: Texture, parent: Container) {
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.vy = new Float32Array(count);
    this.age = new Float32Array(count);
    this.life = new Float32Array(count);
    this.size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const s = centered(texture, parent);
      s.visible = false;
      this.sprites.push(s);
    }
  }

  /** Returns the slot that the next particle takes. */
  slot(): number {
    const i = this.next;
    this.next = (i + 1) % this.sprites.length;
    return i;
  }

  /** Ages and draws each live particle: it fades in over rise, out by power decay. */
  draw(dt: number, w: number, tint: number, rise: number, decay: number, shrink: number, alpha: number): void {
    for (let i = 0; i < this.sprites.length; i++) {
      const sprite = this.sprites[i];
      if (this.life[i] <= 0) {
        sprite.visible = false;
        continue;
      }
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) {
        this.life[i] = 0;
        sprite.visible = false;
        continue;
      }
      this.y[i] += this.vy[i] * dt;
      const fade = Math.min(1, t / rise) * Math.pow(1 - t, decay);
      sprite.visible = w > 0.01;
      sprite.position.set(this.x[i], this.y[i]);
      sprite.scale.set((this.size[i] * (1 - shrink * t)) / EMBLEM_SIZE);
      sprite.tint = tint;
      sprite.alpha = alpha * fade * w;
    }
  }

  clear(): void {
    this.life.fill(0);
    for (const s of this.sprites) s.visible = false;
  }
}
