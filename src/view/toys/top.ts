import type { Sprite } from "pixi.js";
import { approach, clamp } from "../num";
import type { Fetch } from "./fetch";
import { type Field, type Hand, PICK_UP, STRAIN, TOP, TOY, aimAt, reaches, reachesGround, touches } from "./field";

const GLYPH_TOP = 110;

/** The spinning top: it slows, wobbles, and falls until a head flicks it again. */
export class Top {
  topX = 0;
  topSpin = 0;
  topPhase = 0;
  topTilt = 0;
  /** Seconds a fetching head has strained toward the fallen top. */
  private reachFor = 0;

  constructor(
    private readonly hand: Hand,
    private readonly fetch: Fetch,
    readonly sprite: Sprite,
  ) {}

  /** Places the top afresh for a new field. */
  reset(f: Field, mid: number): void {
    this.topX = mid - f.cell * 0.5;
    this.topSpin = 1;
  }

  /** Sets the released top down below the pointer and spins it. */
  release(h: number, f: Field): void {
    this.topX = clamp(this.hand.grabX, f.left, f.right);
    this.flick();
    if (h >= 0) f.cheer(h);
  }

  /** Writes where head h aims while it plays with the top; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    const y = f.floor(this.topX) - 17 * f.scale;
    if (this.fetch.stuck[TOP]) return aimAt(out, this.topX, y, this.topX, y, STRAIN, -1);
    return aimAt(out, this.topX, y, this.topX, y, reaches(f, h, this.topX, y) ? 1 : 0);
  }

  step(dt: number, time: number, f: Field): void {
    const s = f.scale;
    const size = 34 * s;
    const ground = f.floor(this.topX);
    const sprite = this.sprite;
    const k = size / GLYPH_TOP;
    if (this.hand.held === TOP) {
      this.topPhase += dt * 3;
      sprite.position.set(this.hand.grabX, this.hand.grabY);
      sprite.rotation = 0;
      sprite.scale.set(k);
      this.fetch.settle(TOP, false, 0, 0, dt, f);
      return;
    }
    this.topSpin = Math.max(0, this.topSpin - dt / 14);
    this.topPhase += dt * (3 + 20 * this.topSpin);
    if (this.topSpin > 0.12) {
      const lo = f.bodies > 0 ? Math.max(f.left + size, f.bodyX[0] - f.cell / 2) : f.left + size;
      const hi = f.bodies > 0 ? Math.min(f.right - size, f.bodyX[f.bodies - 1] + f.cell / 2) : f.right - size;
      this.topX = clamp(this.topX + Math.sin(time * 0.3) * 14 * s * this.topSpin * dt, lo, hi);
      this.topTilt = 0.06 * Math.sin(this.topPhase * 0.15) * (1 + 3 * (1 - this.topSpin));
    } else {
      this.topTilt = approach(this.topTilt, 1.3, 6, dt);
    }
    const y = ground - size * 0.5;
    let near = -1;
    for (let h = 0; h < f.count && this.topSpin < 0.7; h++) {
      if (f.task[h] !== TOY + TOP) continue;
      if (touches(f, h, this.topX, y, size)) {
        this.flick();
        f.cheer(h);
      } else if (near < 0 && this.topSpin <= 0.12 && reachesGround(f, h, this.topX)) near = h;
    }
    this.reachFor = near >= 0 ? this.reachFor + dt : 0;
    if (near >= 0 && this.reachFor >= PICK_UP) {
      this.reachFor = 0;
      this.flick();
      f.cheer(near);
    }
    this.fetch.settle(TOP, this.topSpin <= 0.12, this.topX, y, dt, f);
    sprite.position.set(this.topX, ground - size * 0.5 * Math.cos(this.topTilt));
    sprite.rotation = this.topTilt;
    sprite.scale.set(k * (0.82 + 0.18 * Math.cos(this.topPhase)), k);
  }

  /** Spins the top up again. */
  private flick(): void {
    this.reachFor = 0;
    this.topSpin = 1;
    this.topTilt = 0;
  }
}
