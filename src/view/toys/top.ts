import type { Sprite } from "pixi.js";
import { sound } from "../../audio/sound";
import { approach, clamp } from "../num";
import type { Fetch } from "./fetch";
import { type Field, GRAVITY, type Hand, PICK_UP, STRAIN, THROW_MAX, TOP, TOP_R, TOY, aimAt, reaches, reachesGround, touches } from "./field";

const GLYPH_TOP = 110;
const STAND_UP = 6;

/** The spinning top: it slows, wobbles, and falls until a head flicks it again. */
export class Top {
  topX = 0;
  topSpin = 0;
  topPhase = 0;
  topTilt = 0;
  /** Height above the ground and fall speed of a top set down in the air. */
  topLift = 0;
  topVY = 0;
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
    this.topLift = this.topVY = 0;
  }

  /** Spins the released top, which drops to the ground below the pointer. */
  release(h: number, f: Field): void {
    this.topX = this.hand.grabX;
    this.topLift = Math.max(0, f.floor(this.topX) - TOP_R * f.scale - this.hand.grabY);
    this.topVY = 0;
    this.flick();
    if (h >= 0) f.cheer(h);
  }

  /** Writes where head h aims while it plays with the top; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    const y = f.floor(this.topX) - TOP_R * f.scale - this.topLift;
    if (this.fetch.stuck[TOP]) return aimAt(out, this.topX, y, this.topX, y, STRAIN, -1);
    return aimAt(out, this.topX, y, this.topX, y, reaches(f, h, this.topX, y) ? 1 : 0);
  }

  step(dt: number, time: number, f: Field): void {
    const s = f.scale;
    const size = 2 * TOP_R * s;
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
    if (this.topLift > 0) {
      this.topVY += GRAVITY * s * dt;
      this.topLift -= this.topVY * dt;
      if (this.topLift <= 0) {
        sound.play("bounce", this.topX, 0, Math.min(1, this.topVY / (THROW_MAX * s)));
        this.topLift = this.topVY = 0;
      }
    }
    this.topSpin = Math.max(0, this.topSpin - dt / 14);
    this.topPhase += dt * (3 + 20 * this.topSpin);
    if (this.topSpin > 0.12) {
      const lo = f.bodies > 0 ? Math.max(f.left + size, f.bodyX[0] - f.cell / 2) : f.left + size;
      const hi = f.bodies > 0 ? Math.min(f.right - size, f.bodyX[f.bodies - 1] + f.cell / 2) : f.right - size;
      const drift = this.topLift > 0 ? 0 : Math.sin(time * 0.3) * 14 * s * this.topSpin * dt;
      this.topX = clamp(this.topX + drift, Math.min(lo, this.topX), Math.max(hi, this.topX));
      this.topTilt = approach(this.topTilt, 0.06 * Math.sin(this.topPhase * 0.15) * (1 + 3 * (1 - this.topSpin)), STAND_UP, dt);
    } else {
      this.topTilt = approach(this.topTilt, 1.3, 6, dt);
    }
    const ground = f.floor(this.topX);
    const y = ground - size * 0.5 - this.topLift;
    const down = this.topLift === 0;
    let near = -1;
    for (let h = 0; h < f.count && this.topSpin < 0.7; h++) {
      if (f.task[h] !== TOY + TOP) continue;
      if (touches(f, h, this.topX, y, size)) {
        this.flick();
        f.cheer(h);
      } else if (near < 0 && down && this.topSpin <= 0.12 && reachesGround(f, h, this.topX)) near = h;
    }
    this.reachFor = near >= 0 ? this.reachFor + dt : 0;
    if (near >= 0 && this.reachFor >= PICK_UP) {
      this.reachFor = 0;
      this.flick();
      f.cheer(near);
    }
    this.fetch.settle(TOP, down && this.topSpin <= 0.12, this.topX, y, dt, f);
    sprite.position.set(this.topX, ground - this.topLift - size * 0.5 * Math.cos(this.topTilt));
    sprite.rotation = this.topTilt;
    sprite.scale.set(k * (0.82 + 0.18 * Math.cos(this.topPhase)), k);
  }

  /** Spins the top up again; it stands up from its tilt while it spins. */
  private flick(): void {
    this.reachFor = 0;
    this.topSpin = 1;
  }
}
