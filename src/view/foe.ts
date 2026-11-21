import { Container, Sprite, Texture } from "pixi.js";
import { SOLARIZED } from "../config";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

const TOKEN = 32;
const TOOL_SCALE = (TOKEN * 1.45) / EMBLEM_SIZE;
const REACH = TOKEN * 1.5;
const BOB = 3;
const BOB_HZ = 3;
const PUNCH_DECAY = 8;
const GLIDE = 11;
const PUNCH_SCALE = 0.15;
const PUNCH_TURN = 0.4;
const WOBBLE_HZ = 3;

/** The opponent's token and the tool that leaves it to strike heads. */
export class FoeToken {
  readonly layer = new Container();
  x = 0;
  y = 0;
  private readonly token: Sprite;
  private readonly glyph: Sprite;
  private readonly tool: Sprite;
  private readonly foe = new Container();
  private homeX = 0;
  private homeY = 0;
  private bob = 0;
  private punch = 0;
  private tint = 0xffffff;
  private bg: number = SOLARIZED.base3;
  private aimed = false;
  private readonly gx = new Spring();
  private readonly gy = new Spring();

  constructor(tex: Textures) {
    this.token = centered(tex.disc, this.foe);
    this.glyph = centered(tex.emblems[0], this.foe);
    this.token.scale.set(TOKEN / DISC_RADIUS);
    this.glyph.scale.set(TOOL_SCALE);
    this.layer.addChild(this.foe);
    this.tool = centered(tex.emblems[0], this.layer);
    this.layer.visible = false;
  }

  /** Where the tool rests this frame. */
  get restX(): number {
    return this.homeX;
  }

  get restY(): number {
    return this.homeY + this.bob;
  }

  setTheme(bg: number): void {
    this.bg = bg;
    this.glyph.tint = bg;
  }

  /** Shows the token at home; aimed tools point at their target instead of wobbling. */
  show(homeX: number, homeY: number, tint: number, emblem: Texture, aimed: boolean): void {
    this.tint = tint;
    this.aimed = aimed;
    this.token.tint = tint;
    this.glyph.texture = this.tool.texture = emblem;
    this.glyph.tint = this.bg;
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.gx.set(homeX);
    this.gy.set(homeY);
    this.punch = 0;
    this.layer.visible = true;
  }

  hide(): void {
    this.layer.visible = false;
  }

  /** Bobs the token and lets the last punch fade. */
  begin(dt: number, time: number): void {
    this.bob = Math.sin(time * BOB_HZ) * BOB;
    this.foe.position.set(this.homeX, this.homeY + this.bob);
    this.punch *= Math.exp(-dt * PUNCH_DECAY);
  }

  strike(): void {
    this.punch = 1;
  }

  /** Eases the tool toward the goal; it fades into the token glyph near home. */
  draw(goalX: number, goalY: number, dt: number, time: number): void {
    this.x = this.gx.step(goalX, GLIDE, dt);
    this.y = this.gy.step(goalY, GLIDE, dt);
    const hx = this.x - this.homeX;
    const hy = this.y - this.homeY - this.bob;
    const away = Math.min(1, Math.sqrt(hx * hx + hy * hy) / REACH);
    const tool = this.tool;
    this.glyph.alpha = 1 - 0.7 * away;
    tool.visible = away > 0.02;
    tool.position.set(this.x, this.y);
    tool.tint = mix(this.bg, this.tint, away);
    tool.scale.set(TOOL_SCALE * (1 - 0.25 * away + PUNCH_SCALE * this.punch));
    const aim = (Math.atan2(hy, hx) + Math.PI / 4) * away;
    tool.rotation = this.aimed ? aim - this.punch * PUNCH_TURN : Math.sin(time * WOBBLE_HZ) * 0.25 * away;
  }
}
