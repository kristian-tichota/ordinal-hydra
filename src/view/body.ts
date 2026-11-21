import type { Sprite } from "pixi.js";
import { VIEW } from "../config";
import type { Palette } from "./palette";
import { DEPTHS } from "./slots";
import { DISC_RADIUS, GLOW_SIZE, SLEEPY_SIZE, type Textures, centered } from "./textures";

const SHADOW_ALPHA = 0.2;

function pulse(t: number): number {
  const u = ((t + 0.2) % VIEW.beatPeriod) - 0.2;
  const a = u / 0.09;
  const b = (u - 0.26) / 0.09;
  return Math.exp(-a * a) + 0.55 * Math.exp(-b * b);
}

/** Heartbeat strength per depth; the beat travels from the body to the heads. */
export class Heartbeat {
  readonly pulse = new Float64Array(DEPTHS);
  readonly swell = new Float64Array(DEPTHS);

  update(time: number, maxDepth: number): void {
    for (let d = 0; d <= maxDepth; d++) {
      this.pulse[d] = pulse(time - d * VIEW.beatLag);
      this.swell[d] = 1 + VIEW.beatAmp * this.pulse[d];
    }
  }
}

/** The root disc with its heart, shadow and sleeping face. */
export class Body {
  readonly shadow: Sprite;
  readonly disc: Sprite;
  readonly heart: Sprite;
  readonly sleepy: Sprite;
  private bare = 1;
  private shown = 1;

  constructor(tex: Textures) {
    this.shadow = centered(tex.glow);
    this.disc = centered(tex.disc);
    this.heart = centered(tex.disc);
    this.sleepy = centered(tex.sleepy);
    this.shadow.alpha = SHADOW_ALPHA;
    this.sleepy.visible = false;
  }

  setTheme(palette: Palette): void {
    this.shadow.tint = palette.shadow;
    this.disc.tint = palette.body;
    this.heart.tint = palette.heart;
  }

  /** Sets whether the hydra has no heads, which fades in the sleeping face. */
  setBare(bare: boolean): void {
    this.bare = bare ? 1 : 0;
  }

  fade(dt: number): void {
    this.shown += (this.bare - this.shown) * (1 - Math.exp(-dt * 9));
  }

  draw(r: number, beat: number): void {
    const shown = this.shown;
    this.disc.scale.set((r * (1 + VIEW.beatAmp * beat)) / DISC_RADIUS);
    this.heart.scale.set((r * (0.34 + 0.1 * beat) * (1 - shown)) / DISC_RADIUS);
    this.heart.visible = shown < 0.97;
    this.shadow.position.set(0, r * 0.95);
    this.shadow.scale.set((r * 3.4) / GLOW_SIZE, (r * 0.55) / GLOW_SIZE);
    this.sleepy.visible = shown > 0.03;
    this.sleepy.scale.set((shown * r * 1.5) / SLEEPY_SIZE);
  }
}
