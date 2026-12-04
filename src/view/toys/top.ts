import type { Sprite } from "pixi.js";
import { sound } from "../../audio/sound";
import { approach, clamp } from "../num";
import type { Fetch } from "./fetch";
import { type Field, GRAVITY, type Hand, THROW_MAX, TOP, TOP_R, aimAt, rand, spanHi, spanLo } from "./field";

const GLYPH_TOP = 110;
const STAND_UP = 6;
const GLIDE = 1.2;
const TWO_GAPS = 0.35;
const SPIN_SHORT = 9;
const SPIN_LONG = 17;
const BODY_GAP = 0.5;
const SLIDE_OFF = 10;
const SLIDE_MAX = 0.6;
const GLIDING = 0.3;

/** The spinning top: it glides to a gap between hydras, slows, wobbles, and falls until a head flicks it again. */
export class Top {
  topX = 0;
  topSpin = 0;
  topPhase = 0;
  topTilt = 0;
  /** Height above the ground and fall speed of a top set down in the air. */
  topLift = 0;
  topVY = 0;
  /** Sideways glide speed after a flick, and the side the top travels along the row. */
  topVX = 0;
  topDir = 1;
  /** Seconds the current spin lasts from a flick until the top stops. */
  private life = SPIN_LONG;

  constructor(
    private readonly hand: Hand,
    private readonly fetch: Fetch,
    readonly sprite: Sprite,
  ) {}

  /** Places the top afresh in the gap nearest mid, for a new field. */
  reset(f: Field, mid: number): void {
    this.topX = f.left + gapIndex(f, mid) * f.cell;
    this.topSpin = 1;
    this.topLift = this.topVY = this.topVX = 0;
    this.topDir = Math.random() < 0.5 ? -1 : 1;
  }

  /** Spins the released top, which drops to the ground below the pointer. */
  release(h: number, f: Field): void {
    this.topX = this.hand.grabX;
    this.topLift = Math.max(0, f.floor(this.topX) - TOP_R * f.scale - this.hand.grabY);
    this.topVX = this.topVY = 0;
    this.flick(false, f);
    if (h >= 0) f.cheer(h);
  }

  /** Returns the screen y of the top's centre. */
  centreY(f: Field): number {
    return f.floor(this.topX) - TOP_R * f.scale - this.topLift;
  }

  /** Writes where head h aims while it plays with the top, dipping to it once it lies; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    const y = this.centreY(f);
    if (this.fetch.lie[TOP] > 0) return this.fetch.reach(TOP, h, this.topX, y, f, out);
    return aimAt(out, this.topX, y, this.topX, y, 0);
  }

  step(dt: number, f: Field): void {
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
    const down = this.topLift === 0;
    if (!down) {
      this.topVY += GRAVITY * s * dt;
      this.topLift -= this.topVY * dt;
      if (this.topLift <= 0) {
        sound.play("bounce", this.topX, 0, Math.min(1, this.topVY / (THROW_MAX * s)));
        this.topLift = this.topVY = 0;
      }
    } else {
      this.topX += this.topVX * dt;
      this.topVX *= Math.exp(-GLIDE * dt);
    }
    this.topSpin = Math.max(0, this.topSpin - dt / this.life);
    this.topPhase += dt * (3 + 20 * this.topSpin);
    this.clearBodies(dt, f);
    this.topX = clamp(this.topX, f.left + size / 2, f.right - size / 2);
    const wobble = 0.06 * Math.sin(this.topPhase * 0.15) * (1 + 3 * (1 - this.topSpin));
    this.topTilt = this.topSpin > 0.12 ? approach(this.topTilt, wobble, STAND_UP, dt) : approach(this.topTilt, 1.3, 6, dt);
    const y = this.centreY(f);
    const lying = down && this.topSpin <= 0.12;
    const taker = this.fetch.taker(TOP, lying, this.topX, dt, f);
    if (taker >= 0) {
      this.flick(true, f);
      f.cheer(taker);
    }
    this.fetch.settle(TOP, lying, this.topX, y, dt, f);
    sprite.position.set(this.topX, f.floor(this.topX) - this.topLift - size * 0.5 * Math.cos(this.topTilt));
    sprite.rotation = this.topTilt;
    sprite.scale.set(k * (0.82 + 0.18 * Math.cos(this.topPhase)), k);
  }

  /** Slides a top that no longer glides off any body disc it stands on, toward the nearer side, at a capped speed. */
  private clearBodies(dt: number, f: Field): void {
    if (Math.abs(this.topVX) > GLIDING * f.cell) return;
    const r = BODY_GAP * TOP_R * f.scale;
    const share = 1 - Math.exp(-dt * SLIDE_OFF);
    const most = SLIDE_MAX * f.cell * dt;
    for (let i = 0; i < f.bodies; i++) {
      const d = this.topX - f.bodyX[i];
      const gap = f.bodyR[i] + r;
      if (Math.abs(d) >= gap) continue;
      this.topX += clamp((f.bodyX[i] + (Math.sign(d) || 1) * gap - this.topX) * share, -most, most);
    }
  }

  /** Spins the top up for 9–17 s; when sent, it glides onward one or two gaps between reached hydras, turning back at the outermost ones. */
  private flick(send: boolean, f: Field): void {
    this.topSpin = 1;
    this.life = rand(SPIN_SHORT, SPIN_LONG);
    if (!send) return;
    const outer = gapIndex(f, spanHi(f, 0)) - gapIndex(f, spanLo(f, 0)) > 2 ? 1 : 0;
    const lo = gapIndex(f, spanLo(f, 0)) + outer;
    const hi = gapIndex(f, spanHi(f, 0)) - outer;
    const here = gapIndex(f, this.topX);
    const step = Math.random() < TWO_GAPS ? 2 : 1;
    if (here + this.topDir * step < lo || here + this.topDir * step > hi) this.topDir = -this.topDir;
    this.topVX = (f.left + clamp(here + this.topDir * step, lo, hi) * f.cell - this.topX) * GLIDE;
  }
}

/** Returns the index of the boundary between hydra cells nearest x. */
function gapIndex(f: Field, x: number): number {
  return Math.round((x - f.left) / f.cell);
}

