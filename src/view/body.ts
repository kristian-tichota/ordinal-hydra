import { Container, type Sprite } from "pixi.js";
import { ROLE, SOLARIZED, VIEW } from "../config";
import type { Palette } from "./palette";
import { DEPTHS } from "./slots";
import { DISC_RADIUS, GLOW_SIZE, SLEEPY_SIZE, type Textures, centered, mix } from "./textures";

const SHADOW_ALPHA = 0.2;
const EMBERS = 14;
const EMBER_COOL = 1.4;

function pulse(t: number): number {
  const p = VIEW.beatPeriod;
  const u = ((((t + 0.2) % p) + p) % p) - 0.2;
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

/** The root disc with its heart, shadow, sleeping face, and the embers of seared stumps. */
export class Body {
  readonly shadow: Sprite;
  readonly disc: Sprite;
  readonly heart: Sprite;
  readonly sleepy: Sprite;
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
    this.heart = centered(tex.disc);
    this.sleepy = centered(tex.sleepy);
    this.shadow.alpha = SHADOW_ALPHA;
    this.sleepy.visible = false;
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
    this.heart.tint = palette.heart;
  }

  /** Sets whether the hydra has no heads, which fades in the sleeping face. */
  setBare(bare: boolean): void {
    this.bare = bare ? 1 : 0;
  }

  fade(dt: number): void {
    this.shown += (this.bare - this.shown) * (1 - Math.exp(-dt * 9));
    for (let i = 0; i < EMBERS; i++) this.emberAge[i] += dt;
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
