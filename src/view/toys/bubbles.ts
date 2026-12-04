import type { Container, Sprite } from "pixi.js";
import { sound } from "../../audio/sound";
import type { Fx } from "../fx";
import { RING_RADIUS, type Textures, centered } from "../textures";
import { type Field, aimAt, rand, reaches, spanHi, spanLo, touches } from "./field";

/** Bubbles that rise from the ground and pop on a head. */
export class Bubbles {
  readonly rings: Sprite[] = [];
  readonly bx = new Float32Array(10);
  readonly by = new Float32Array(10);
  readonly br = new Float32Array(10);
  readonly bv = new Float32Array(10);
  readonly bph = new Float32Array(10);
  readonly blive = new Uint8Array(10);
  bubbleWait = 0;
  /** Colour of the ring a popping bubble leaves. */
  tint = 0;

  constructor(
    tex: Textures,
    private readonly fx: Fx,
    layer: Container,
  ) {
    for (let i = 0; i < this.bx.length; i++) this.rings.push(centered(tex.ring, layer));
  }

  hide(): void {
    for (let i = 0; i < this.rings.length; i++) this.rings[i].visible = false;
  }

  /** Returns the live bubble nearest a point, or −1. */
  nearest(x: number, y: number): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.bx.length; i++) {
      if (!this.blive[i]) continue;
      const d = Math.hypot(this.bx[i] - x, this.by[i] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Writes where head h aims while it chases bubbles; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    const best = this.nearest(f.px[h], f.py[h]);
    if (best < 0) return aimAt(out, f.x[h], f.y[h], f.x[h], f.top, 0);
    return aimAt(out, this.bx[best], this.by[best], this.bx[best], this.by[best], reaches(f, h, this.bx[best], this.by[best]) ? 1 : 0);
  }

  step(dt: number, time: number, f: Field): void {
    const s = f.scale;
    this.bubbleWait -= dt;
    if (this.bubbleWait <= 0) {
      this.bubbleWait = rand(1.6, 3.2);
      const i = this.blive.indexOf(0);
      if (i >= 0) {
        this.blive[i] = 1;
        this.bx[i] = rand(spanLo(f, 30 * s), spanHi(f, 30 * s));
        this.by[i] = f.floor(this.bx[i]) - 12 * s;
        this.br[i] = rand(6, 11) * s;
        this.bv[i] = rand(22, 40) * s;
        this.bph[i] = rand(0, 6.28);
      }
    }
    for (let i = 0; i < this.bx.length; i++) {
      const sprite = this.rings[i];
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
}
