import { Container, Sprite, Texture } from "pixi.js";
import type { Pen } from "./frond";
import { ARROW, BAR_LENGTH, DISC_RADIUS, type Textures, mix } from "./textures";

const SPRITES = 6000;
const FAR = [0.72, 0.66, 0, 0];
const BAR_THICK = 12;

/** Pooled sprites that draw frond parts in call order. */
export class SpritePen implements Pen {
  readonly layer = new Container();
  /** Sprites the last frame asked for. */
  asked = 0;
  private readonly sprites: Sprite[] = [];
  private readonly colors = new Uint32Array(FAR.length);
  private readonly unit = Texture.WHITE.width;
  private bg = 0;
  private used = 0;
  private shown = 0;

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < SPRITES; i++) {
      const s = new Sprite(Texture.WHITE);
      s.scale.set(0);
      this.layer.addChild(s);
      this.sprites.push(s);
    }
  }

  /** Sets the colour of each role and the background that far parts fade toward. */
  setColors(neck: number, head: number, foe: number, water: number, bg: number): void {
    this.colors[0] = neck;
    this.colors[1] = head;
    this.colors[2] = foe;
    this.colors[3] = water;
    this.bg = bg;
  }

  begin(): void {
    this.used = 0;
    this.asked = 0;
  }

  /** Hides the sprites that the frame left unused. */
  end(): void {
    for (let i = this.used; i < this.shown; i++) this.sprites[i].scale.set(0);
    this.shown = this.used;
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number): void {
    const s = this.take(Texture.WHITE, 0, 0.5, role, fade, alpha);
    if (!s) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    s.position.set(x0, y0);
    s.rotation = Math.atan2(dy, dx);
    s.scale.set(Math.sqrt(dx * dx + dy * dy) / this.unit, width / this.unit);
  }

  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number): void {
    const s = this.take(this.tex.disc, 0.5, 0.5, role, fade, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = 0;
    s.scale.set(r / DISC_RADIUS);
  }

  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number): void {
    if (size < 0.6) return;
    const s = this.take(this.tex.arrow, ARROW.x / ARROW.w, 0.5, 1, fade, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = -angle;
    s.scale.set(size / ARROW.unit);
  }

  stroke(x0: number, y0: number, x1: number, y1: number, width: number, role: number, alpha: number): void {
    const s = this.take(this.tex.bar, 0, 0.5, role, 0, alpha);
    if (!s) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    s.position.set(x0, y0);
    s.rotation = Math.atan2(dy, dx);
    s.scale.set(Math.sqrt(dx * dx + dy * dy) / BAR_LENGTH, width / BAR_THICK);
  }

  private take(texture: Texture, ax: number, ay: number, role: number, fade: number, alpha: number): Sprite | null {
    this.asked++;
    if (alpha <= 0.01 || this.used >= SPRITES) return null;
    const s = this.sprites[this.used++];
    if (s.texture !== texture) s.texture = texture;
    s.anchor.set(ax, ay);
    s.tint = mix(this.colors[role], this.bg, FAR[role] * fade);
    s.alpha = alpha > 1 ? 1 : alpha;
    return s;
  }
}
