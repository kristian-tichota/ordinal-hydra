import { Container, Sprite, Texture } from "pixi.js";
import { BUST, type Brush } from "../muster/figure";
import { mix } from "../num";
import { ARROW, DISC_RADIUS, HEAD as HEAD_FRAME, type HydraAtlas, type Textures, placeBar } from "../textures";

export const NECK = 0;
export const HEAD = 1;
export const FOE = 2;
export const WATER = 3;
export const BG = 4;

/** Draws frond parts; fade runs from a role's full color at 0 to far tone. */
export interface Pen {
  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number, depth?: number): void;
  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number, depth?: number): void;
  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number, depth?: number): void;
  /** Draws a line with round ends. */
  stroke(x0: number, y0: number, x1: number, y1: number, width: number, role: number, alpha: number): void;
  /** Names the queue place, from 0 at the front, of the neck drawn next. */
  queue?(u: number): void;
}

const SPRITES = 8000;
const TONES = 5;
const FAR = [0.72, 0.66, 0, 0, 0];

/** Pooled sprites that draw frond parts in call order. */
export class SpritePen implements Pen, Brush {
  readonly layer = new Container();
  /** Sprites the last frame asked for. */
  asked = 0;
  private readonly sprites: Sprite[] = [];
  private readonly colors = new Uint32Array(FAR.length);
  private readonly neckTones = new Uint32Array(TONES);
  private readonly headTones = new Uint32Array(TONES);
  private readonly unit = Texture.WHITE.width;
  private bg = 0;
  private used = 0;
  private shown = 0;

  constructor(
    private readonly tex: Textures,
    private readonly living: HydraAtlas,
    private readonly pool = SPRITES,
  ) {
    for (let i = 0; i < pool; i++) {
      const s = new Sprite(Texture.WHITE);
      s.scale.set(0);
      this.layer.addChild(s);
      this.sprites.push(s);
    }
  }

  /** Sets depth-shaded hydra tones, accent roles, and the background color. */
  setColors(neck: ArrayLike<number>, head: ArrayLike<number>, foe: number, water: number, bg: number): void {
    for (let i = 0; i < TONES; i++) {
      this.neckTones[i] = neck[Math.min(i, neck.length - 1)];
      this.headTones[i] = head[Math.min(i, head.length - 1)];
    }
    this.colors[0] = this.neckTones[0];
    this.colors[1] = this.headTones[0];
    this.colors[2] = foe;
    this.colors[3] = water;
    this.colors[4] = bg;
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

  line(x0: number, y0: number, x1: number, y1: number, width: number, role: number, fade: number, alpha: number, depth = 0): void {
    this.seg(x0, y0, x1, y1, width, this.ink(role, fade, depth), alpha);
  }

  disc(x: number, y: number, r: number, role: number, fade: number, alpha: number, depth = 0): void {
    this.dot(x, y, r, this.ink(role, fade, depth), alpha);
  }

  head(x: number, y: number, angle: number, size: number, fade: number, alpha: number, depth = 0): void {
    this.arrow(x, y, angle, size, this.ink(HEAD, fade, depth), alpha);
  }

  seg(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    const s = this.take(Texture.WHITE, 0, 0.5, tint, alpha);
    if (!s) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    s.position.set(x0, y0);
    s.rotation = Math.atan2(dy, dx);
    s.scale.set(Math.sqrt(dx * dx + dy * dy) / this.unit, width / this.unit);
  }

  dot(x: number, y: number, r: number, tint: number, alpha: number): void {
    const s = this.take(this.tex.disc, 0.5, 0.5, tint, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = 0;
    s.scale.set(r / DISC_RADIUS);
  }

  /** Draws a centred texture of radius DISC_RADIUS scaled to radius r. */
  round(texture: Texture, x: number, y: number, r: number, tint: number, alpha: number): void {
    const s = this.take(texture, 0.5, 0.5, tint, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = 0;
    s.scale.set(r / DISC_RADIUS);
  }

  arrow(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void {
    if (size < 0.6) return;
    const s = this.take(this.tex.arrow, ARROW.x / ARROW.w, 0.5, tint, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = -angle;
    s.scale.set(size / ARROW.unit);
  }

  bust(x: number, y: number, angle: number, size: number, tint: number, alpha: number): void {
    this.face(this.living.body, x, y, angle, size, tint, alpha);
  }

  eyes(x: number, y: number, angle: number, size: number, look: number, tint: number, alpha: number): void {
    this.face(this.living.eyes[look], x, y, angle, size, tint, alpha);
  }

  bar(x0: number, y0: number, x1: number, y1: number, width: number, tint: number, alpha: number): void {
    const s = this.take(this.tex.bar, 0, 0.5, tint, alpha);
    if (!s) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    placeBar(s, x0, y0, Math.atan2(dy, dx), Math.sqrt(dx * dx + dy * dy), width);
  }

  stroke(x0: number, y0: number, x1: number, y1: number, width: number, role: number, alpha: number): void {
    this.bar(x0, y0, x1, y1, width, this.ink(role, 0, 0), alpha);
  }

  /** Returns the color of a role at a fade and depth. */
  ink(role: number, fade: number, depth: number): number {
    const d = depth < 0 ? 0 : depth >= TONES ? TONES - 1 : depth;
    const base = role === NECK ? this.neckTones[d] : role === HEAD ? this.headTones[d] : role === BG ? this.bg : this.colors[role];
    return FAR[role] > 0 && fade > 0 ? mix(base, this.bg, FAR[role] * fade) : base;
  }

  /** Draws a texture in the HEAD frame, like the head silhouette, at the size bust takes. */
  face(texture: Texture, x: number, y: number, angle: number, size: number, tint: number, alpha: number): void {
    if (size < 0.6) return;
    const s = this.take(texture, 0.5, HEAD_FRAME.midY / HEAD_FRAME.h, tint, alpha);
    if (!s) return;
    s.position.set(x, y);
    s.rotation = Math.PI / 2 - angle;
    s.scale.set(size / BUST / HEAD_FRAME.unit);
  }

  private take(texture: Texture, ax: number, ay: number, tint: number, alpha: number): Sprite | null {
    this.asked++;
    if (alpha <= 0.01 || this.used >= this.pool) return null;
    const s = this.sprites[this.used++];
    if (s.texture !== texture) s.texture = texture;
    s.anchor.set(ax, ay);
    s.tint = tint;
    s.alpha = alpha > 1 ? 1 : alpha;
    return s;
  }
}
