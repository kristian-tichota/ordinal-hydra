import { Container, type Sprite } from "pixi.js";
import { ROLE, SOLARIZED, VIEW } from "../config";
import { approach, mix } from "./num";
import type { Figure } from "./muster";
import type { Palette } from "./palette";
import { DEPTHS } from "./slots";
import { DISC_RADIUS, GLOW_SIZE, type Textures, centered } from "./textures";

const SHADOW_ALPHA = 0.2;
const EMBERS = 14;
const EMBER_COOL = 1.4;

function pulse(t: number, single = 0): number {
  const p = VIEW.beatPeriod;
  const u = ((((t + 0.2) % p) + p) % p) - 0.2;
  const a = u / (0.09 - 0.025 * single);
  const b = (u - 0.26) / 0.09;
  return Math.exp(-a * a) + (1 - single) * 0.55 * Math.exp(-b * b);
}

/** Heartbeat strength per depth; the beat travels from the body to the heads. */
export class Heartbeat {
  readonly pulse = new Float64Array(DEPTHS);
  readonly swell = new Float64Array(DEPTHS);

  update(time: number, maxDepth: number, single = 0, ampScale = 1): void {
    for (let d = 0; d <= maxDepth; d++) {
      this.pulse[d] = pulse(time - d * VIEW.beatLag, single);
      this.swell[d] = 1 + VIEW.beatAmp * ampScale * this.pulse[d];
    }
  }

  /** Adds a pulse per depth on top of the heartbeat. */
  add(extra: Float64Array, maxDepth: number, ampScale = 1): void {
    for (let d = 0; d <= maxDepth; d++) {
      this.pulse[d] += extra[d];
      this.swell[d] = 1 + VIEW.beatAmp * ampScale * this.pulse[d];
    }
  }
}

/** The root disc with its heart, hollow cutout, shadow, and seared embers. */
export class Body {
  readonly shadow: Sprite;
  readonly disc: Sprite;
  readonly hollow: Sprite;
  readonly heart: Sprite;
  readonly scars = new Container();
  private readonly embers: Sprite[] = [];
  private readonly emberAngle = new Float32Array(EMBERS);
  private readonly emberAge = new Float32Array(EMBERS);
  private emberCount = 0;
  private bare = 1;
  private shown = 1;

  constructor(tex: Textures) {
    this.shadow = centered(tex.glow);
    this.disc = centered(tex.disc);
    this.hollow = centered(tex.disc);
    this.heart = centered(tex.disc);
    this.shadow.alpha = SHADOW_ALPHA;
    this.hollow.visible = false;
    for (let i = 0; i < EMBERS; i++) {
      const ember = centered(tex.disc, this.scars);
      ember.visible = false;
      this.embers.push(ember);
    }
  }

  /** Leaves an ember on the rim at a polar angle. */
  sear(angle: number): void {
    const i = this.emberCount++ % EMBERS;
    this.emberAngle[i] = angle;
    this.emberAge[i] = 0;
    this.embers[i].visible = true;
  }

  /** Removes every ember. */
  heal(): void {
    this.emberCount = 0;
    for (const e of this.embers) e.visible = false;
  }

  setTheme(palette: Palette): void {
    this.shadow.tint = palette.shadow;
    this.disc.tint = palette.body;
    this.hollow.tint = palette.bg;
    this.heart.tint = palette.heart;
  }

  /** Writes the drawn body and heart into the root of a figure. */
  pose(fig: Figure, scale: number): void {
    const core = this.hollow.visible ? this.hollow : this.heart;
    fig.knot(0, this.disc.scale.x * DISC_RADIUS * scale, this.disc.tint, 1);
    if (core.visible) fig.core(0, core.scale.x * DISC_RADIUS * scale, core.tint);
  }

  /** Sets whether the hydra has no heads, which hides the inner heart. */
  setBare(bare: boolean): void {
    this.bare = bare ? 1 : 0;
  }

  fade(dt: number): void {
    this.shown = approach(this.shown, this.bare, 9, dt);
    for (let i = 0; i < EMBERS; i++) this.emberAge[i] += dt;
  }

  draw(r: number, beat: number, hollow = 0, ampScale = 1, hideHeart = 0, showBare = 0): void {
    const shown = this.shown;
    const swell = 1 + VIEW.beatAmp * ampScale * beat;
    this.disc.scale.set((r * swell) / DISC_RADIUS);
    this.hollow.visible = hollow > 0.02;
    if (this.hollow.visible) this.hollow.scale.set((r * swell * 0.64 * hollow) / DISC_RADIUS);
    const heartFade = Math.max(1 - shown, showBare) * (1 - hollow) * (1 - hideHeart);
    this.heart.scale.set((r * (0.34 + 0.1 * ampScale * beat) * heartFade) / DISC_RADIUS);
    this.heart.visible = heartFade > 0.03;
    this.shadow.position.set(0, r * 0.95);
    this.shadow.scale.set((r * 3.4) / GLOW_SIZE, (r * 0.55) / GLOW_SIZE);
    for (let i = 0; i < EMBERS; i++) {
      const ember = this.embers[i];
      if (!ember.visible) continue;
      const cool = Math.min(1, this.emberAge[i] / EMBER_COOL);
      ember.position.set(Math.sin(this.emberAngle[i]) * r * 0.82, -Math.cos(this.emberAngle[i]) * r * 0.82);
      ember.scale.set((r * (0.18 - 0.06 * cool)) / DISC_RADIUS);
      ember.tint = mix(ROLE.foe, SOLARIZED.base03, 0.55 * cool);
    }
  }
}
