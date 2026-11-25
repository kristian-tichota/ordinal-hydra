import { Container, Sprite, Texture } from "pixi.js";
import { SOLARIZED } from "../config";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, RING_RADIUS, type Textures, centered } from "./textures";

const TOKEN = 32;
export const TOOL_SCALE = (TOKEN * 1.45) / EMBLEM_SIZE;
const REACH = TOKEN * 1.5;
const BOB = 3;
const BOB_HZ = 3;
const GLIDE = 11;
const CHOP_SECONDS = 0.24;
const CHOP_PEAK = 27 / 4;
const TOKEN_SWELL = 0.12;
const LEVEL_SWELL_SECONDS = 0.42;

/** Opponent token displaying position, facing, chop motion, and attack level auras. */
export class FoeToken {
  readonly layer = new Container();
  x = 0;
  y = 0;
  /** How far the tool has left the token, from 0 at home to 1. */
  away = 0;
  private readonly auraOuter: Sprite;
  private readonly auraInner: Sprite;
  private readonly token: Sprite;
  private readonly glyph: Sprite;
  private readonly foe = new Container();
  private homeX = 0;
  private homeY = 0;
  private bob = 0;
  private chopAt = 1;
  private level = 1;
  private levelAt = 1;
  private faceX = NaN;
  private faceY = 0;
  private bg: number = SOLARIZED.base3;
  private readonly gx = new Spring();
  private readonly gy = new Spring();

  constructor(tex: Textures) {
    this.auraOuter = centered(tex.ring, this.foe);
    this.auraInner = centered(tex.ring, this.foe);
    this.token = centered(tex.disc, this.foe);
    this.glyph = centered(tex.emblems[0], this.foe);
    this.token.scale.set(TOKEN / DISC_RADIUS);
    this.glyph.scale.set(TOOL_SCALE);
    this.auraOuter.visible = false;
    this.auraInner.visible = false;
    this.layer.addChild(this.foe);
    this.layer.visible = false;
  }

  /** Where the tool rests this frame. */
  get restX(): number {
    return this.homeX;
  }

  get restY(): number {
    return this.homeY + this.bob;
  }

  /** The point the tool faces, NaN until one is set. */
  get lookX(): number {
    return this.faceX;
  }

  get lookY(): number {
    return this.faceY;
  }

  setTheme(bg: number): void {
    this.bg = bg;
    this.glyph.tint = bg;
  }

  /** Updates the visual attack level (1 to 5) and triggers a level-up swell when rising. */
  setLevel(level: number): void {
    if (level > this.level) this.levelAt = 0;
    this.level = level;
  }

  /** Shows the token at home. */
  show(homeX: number, homeY: number, tint: number, emblem: Texture): void {
    this.token.tint = tint;
    this.auraInner.tint = tint;
    this.auraOuter.tint = tint;
    this.glyph.texture = emblem;
    this.glyph.tint = this.bg;
    this.glyph.rotation = 0;
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.gx.set(homeX);
    this.gy.set(homeY);
    this.chopAt = 1;
    this.level = 1;
    this.levelAt = 1;
    this.auraInner.visible = false;
    this.auraOuter.visible = false;
    this.faceX = NaN;
    this.layer.visible = true;
  }

  hide(): void {
    this.layer.visible = false;
  }

  /** Bobs the token, pulses its level auras, and advances the current chop. */
  begin(dt: number, time: number): void {
    const lv = this.level - 1;
    const hz = BOB_HZ * (1 + 0.22 * lv);
    this.bob = Math.sin(time * hz) * (BOB + 0.6 * lv);
    this.foe.position.set(this.homeX, this.homeY + this.bob);
    this.chopAt = Math.min(1, this.chopAt + dt / CHOP_SECONDS);
    this.levelAt = Math.min(1, this.levelAt + dt / LEVEL_SWELL_SECONDS);
    this.auraInner.visible = this.level >= 2;
    this.auraOuter.visible = this.level >= 4;
    if (this.auraInner.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (3.2 + 0.9 * lv));
      const r = TOKEN * (1.24 + 0.08 * (this.level - 2) + 0.08 * pulse);
      this.auraInner.scale.set(r / RING_RADIUS);
      this.auraInner.alpha = 0.22 + 0.1 * (this.level - 2) + 0.12 * pulse;
    }
    if (this.auraOuter.visible) {
      const pulse = 0.5 + 0.5 * Math.cos(time * (4.4 + 0.8 * lv));
      const r = TOKEN * (1.52 + 0.12 * (this.level - 4) + 0.1 * pulse);
      this.auraOuter.scale.set(r / RING_RADIUS);
      this.auraOuter.alpha = 0.24 + 0.14 * (this.level - 4) + 0.14 * pulse;
    }
  }

  /** Starts a chop unless one is in progress. */
  strike(): void {
    if (this.chopAt >= 1) this.chopAt = 0;
  }

  /** Makes the tool face a point until the token is shown again. */
  face(x: number, y: number): void {
    this.faceX = x;
    this.faceY = y;
  }

  /** Turns the token's glyph. */
  turn(rotation: number): void {
    this.glyph.rotation = rotation;
  }

  /** Returns the chop stroke τ(1−τ)² normalized to a peak of 1 at τ = 1/3. */
  get chop(): number {
    const t = this.chopAt;
    return CHOP_PEAK * t * (1 - t) * (1 - t);
  }

  /** Eases the tool's base toward the goal and swells the token. */
  glide(goalX: number, goalY: number, dt: number): void {
    this.x = this.gx.step(goalX, GLIDE, dt);
    this.y = this.gy.step(goalY, GLIDE, dt);
    const hx = this.x - this.homeX;
    const hy = this.y - this.homeY - this.bob;
    this.away = Math.min(1, Math.sqrt(hx * hx + hy * hy) / REACH);
    const surge = Math.sin(Math.PI * this.levelAt) * 0.24 * (1 - this.levelAt);
    const base = 1 + 0.055 * (this.level - 1) + surge;
    this.foe.scale.set(base + TOKEN_SWELL * this.chop * (1 - this.away));
    this.glyph.alpha = 1 - 0.7 * this.away;
  }
}
