import type { Sprite } from "pixi.js";
import { TAU, clamp } from "../num";
import type { Fetch } from "./fetch";
import { type Field, GRAVITY, type Hand, HOOP, HOOP_R, TOY, aimAt, partner, rand, shade, touches } from "./field";

const HOOP_NEAR = 1.2;
const HOOP_FAR = 4;

const GLYPH_HOOP = 50;
/** Hoop modes: worn around a head, flying to a catcher, or lying loose. */
export const WORN = 0;
export const FLYING = 1;
export const LOOSE = 2;

/** The hoop: worn around a head, tossed to a partner, or lying loose. */
export class Hoop {
  hoopMode = WORN;
  hoopHolder = -1;
  hoopCatcher = -1;
  hoopX = 0;
  hoopY = 0;
  hoopVX = 0;
  hoopVY = 0;
  hoopX0 = 0;
  hoopY0 = 0;
  hoopT = 0;
  hoopDur = 1;
  hoopWait = 0;

  constructor(
    private readonly hand: Hand,
    private readonly fetch: Fetch,
    readonly sprite: Sprite,
    readonly shadow: Sprite,
  ) {}

  /** Places the hoop afresh for a new field. */
  reset(f: Field, mid: number): void {
    this.loose();
    this.hoopX = mid - f.cell * 1.5;
    this.hoopY = f.top + (f.ground - f.top) * 0.4;
    this.hoopVX = this.hoopVY = 0;
  }

  /** Lets the hoop lie loose, held by no head. */
  loose(): void {
    this.hoopMode = LOOSE;
    this.hoopHolder = this.hoopCatcher = -1;
  }

  /** Hangs the released hoop on head h when dropped on it, or throws it. */
  release(vx: number, vy: number, h: number, f: Field): void {
    if (h >= 0 && Math.hypot(this.hand.grabX - f.x[h], this.hand.grabY - f.y[h]) < (HOOP_R * f.scale + f.r[h]) * 1.6) this.hold(h, f);
    else {
      this.hoopVX = vx;
      this.hoopVY = vy;
    }
  }

  /** Writes where head h aims while it plays with the hoop; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    if (this.hoopMode === LOOSE) return this.fetch.reach(HOOP, h, this.hoopX, this.hoopY, f, out);
    if (this.hoopMode === WORN && h === this.hoopHolder) return aimAt(out, f.x[h], f.y[h] - 8 * f.scale, this.hoopX, this.hoopY - 30 * f.scale, 0.3);
    if (this.hoopMode === FLYING && h === this.hoopCatcher) return aimAt(out, this.hoopX, this.hoopY, this.hoopX, this.hoopY, 0.8);
    return aimAt(out, this.hoopX, this.hoopY, this.hoopX, this.hoopY, 0);
  }

  step(dt: number, f: Field): void {
    const s = f.scale;
    const r = HOOP_R * s;
    const floor = f.floor(this.hoopX) - r * 0.3;
    const sprite = this.sprite;
    let squash = 1;
    if (this.hoopMode === WORN && (this.hoopHolder < 0 || this.hoopHolder >= f.count)) this.hoopMode = LOOSE;
    if (this.hoopMode === FLYING && (this.hoopCatcher < 0 || this.hoopCatcher >= f.count)) this.hoopMode = LOOSE;
    if (this.hand.held === HOOP) {
      this.hoopX = this.hand.grabX;
      this.hoopY = this.hand.grabY;
    } else if (this.hoopMode === WORN) {
      const h = this.hoopHolder;
      this.hoopX = f.x[h];
      this.hoopY = f.y[h] + f.r[h] * 0.4;
      this.hoopWait -= dt;
      if (this.hoopWait <= 0) {
        const c = partner(f, h, HOOP, HOOP_NEAR, HOOP_FAR);
        if (c >= 0) this.toss(c, f);
        else this.hoopWait = 1;
      }
    } else if (this.hoopMode === FLYING) {
      const c = this.hoopCatcher;
      this.hoopT = Math.min(1, this.hoopT + dt / this.hoopDur);
      const t = this.hoopT;
      const tx = f.x[c];
      const ty = f.y[c] + f.r[c] * 0.4;
      const arc = 70 * s + 0.3 * Math.abs(tx - this.hoopX0);
      this.hoopX = this.hoopX0 + (tx - this.hoopX0) * t;
      this.hoopY = this.hoopY0 + (ty - this.hoopY0) * t - arc * 4 * t * (1 - t);
      squash = 0.55 + 0.45 * Math.abs(Math.cos(t * TAU));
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
    const taker = this.fetch.watch(HOOP, this.hoopMode === LOOSE && this.hoopY >= floor, this.hoopX, this.hoopY, dt, f);
    if (taker >= 0) this.toss(taker, f);
    sprite.position.set(this.hoopX, this.hoopY);
    sprite.scale.set(r / GLYPH_HOOP, (r / GLYPH_HOOP) * squash);
    if (this.hoopMode === WORN) this.shadow.visible = false;
    else shade(this.shadow, this.hoopX, f.floor(this.hoopX), floor - this.hoopY, r, f);
  }

  /** Sends the hoop on an arc from where it is to head c. */
  private toss(c: number, f: Field): void {
    this.hoopMode = FLYING;
    this.hoopCatcher = c;
    this.hoopX0 = this.hoopX;
    this.hoopY0 = this.hoopY;
    this.hoopT = 0;
    this.hoopDur = rand(0.8, 1.1);
    f.claim(c, TOY + HOOP, this.hoopDur + 1.5);
  }

  hold(h: number, f: Field): void {
    this.hoopMode = WORN;
    this.hoopHolder = h;
    this.hoopCatcher = -1;
    this.hoopVX = this.hoopVY = 0;
    this.hoopWait = rand(3.5, 6);
    f.claim(h, TOY + HOOP, this.hoopWait + 0.5);
    f.cheer(h);
  }
}
