import { Container, Sprite, Texture } from "pixi.js";
import { SOLARIZED } from "../config";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

const TOKEN = 32;
const TOOL_SCALE = (TOKEN * 1.45) / EMBLEM_SIZE;
const REACH = TOKEN * 1.5;
const BOB = 3;
const BOB_HZ = 3;
const GLIDE = 11;
const CHOP_SECONDS = 0.24;
const CHOP_PEAK = 27 / 4;
const CHOP_SCALE = 0.15;
const CHOP_TURN = 0.5;
const CHOP_LUNGE = 14;
const TOKEN_SWELL = 0.12;
const WOBBLE_HZ = 3;

/** The opponent's token and the tool that leaves it to chop heads. */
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
  private chopAt = 1;
  private faceX = NaN;
  private faceY = 0;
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
    this.chopAt = 1;
    this.faceX = NaN;
    this.layer.visible = true;
  }

  hide(): void {
    this.layer.visible = false;
  }

  /** Bobs the token and advances the current chop. */
  begin(dt: number, time: number): void {
    this.bob = Math.sin(time * BOB_HZ) * BOB;
    this.foe.position.set(this.homeX, this.homeY + this.bob);
    this.chopAt = Math.min(1, this.chopAt + dt / CHOP_SECONDS);
  }

  /** Starts a chop unless one is in progress, so chops never exceed 1 / CHOP_SECONDS per second. */
  strike(): void {
    if (this.chopAt >= 1) this.chopAt = 0;
  }

  /** Makes the tool face a point until the token is shown again. */
  face(x: number, y: number): void {
    this.faceX = x;
    this.faceY = y;
  }

  /** Returns the chop stroke τ(1−τ)² normalized to a peak of 1 at τ = 1/3. */
  private get chop(): number {
    const t = this.chopAt;
    return CHOP_PEAK * t * (1 - t) * (1 - t);
  }

  /** Eases the tool toward the goal; it fades into the token glyph near home. */
  draw(goalX: number, goalY: number, dt: number, time: number): void {
    this.x = this.gx.step(goalX, GLIDE, dt);
    this.y = this.gy.step(goalY, GLIDE, dt);
    const hx = this.x - this.homeX;
    const hy = this.y - this.homeY - this.bob;
    const away = Math.min(1, Math.sqrt(hx * hx + hy * hy) / REACH);
    const tool = this.tool;
    const chop = this.chop;
    this.foe.scale.set(1 + TOKEN_SWELL * chop * (1 - away));
    this.glyph.alpha = 1 - 0.7 * away;
    tool.visible = away > 0.02;
    tool.tint = mix(this.bg, this.tint, away);
    tool.scale.set(TOOL_SCALE * (1 - 0.25 * away + CHOP_SCALE * chop));
    const facing = !Number.isNaN(this.faceX);
    const dir = facing ? Math.atan2(this.faceY - this.y, this.faceX - this.x) : Math.atan2(hy, hx);
    const lunge = facing ? CHOP_LUNGE * chop : 0;
    tool.position.set(this.x + Math.cos(dir) * lunge, this.y + Math.sin(dir) * lunge);
    const aim = (dir + Math.PI / 4) * (facing ? 1 : away);
    tool.rotation = this.aimed ? aim - chop * CHOP_TURN : Math.sin(time * WOBBLE_HZ) * 0.25 * away;
  }
}
