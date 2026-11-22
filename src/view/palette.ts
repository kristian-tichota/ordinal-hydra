import { SOLARIZED, type Style } from "../config";
import { HEAD_TONES, mix } from "./textures";
import { OMEGA, BHO } from "./tree";

export const STYLE_TINT: Record<Style, number> = {
  heracles: SOLARIZED.red,
  orpheus: SOLARIZED.blue,
  iolaus: SOLARIZED.orange,
  medea: SOLARIZED.violet,
  apollo: SOLARIZED.yellow,
  hermes: SOLARIZED.magenta,
  philoctetes: SOLARIZED.green,
};

export const TONES = 8;
const PALE = 0.42;
const DEPTH_TONES = HEAD_TONES - 2;
const GOLD = DEPTH_TONES;
const ROSE = DEPTH_TONES + 1;

/** Returns the color tone of a node from its kind and depth. */
export function toneOf(kind: number, depth: number): number {
  if (kind === OMEGA) return GOLD;
  if (kind === BHO) return ROSE;
  return Math.min(DEPTH_TONES - 1, Math.max(0, depth - 1));
}

/** Hydra colors of the current theme, indexed by tone. */
export class Palette {
  readonly head = new Uint32Array(TONES);
  readonly neck = new Uint32Array(TONES);
  readonly ghost = new Uint32Array(HEAD_TONES);
  bg: number = SOLARIZED.base3;
  eye: number = SOLARIZED.base03;
  body = 0;
  heart = 0;
  shadow = 0;

  /** Sets the theme colors; wash from 0 to 1 fades the hydra toward the background. */
  set(dark: boolean, wash = 0): void {
    const bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base02;
    const pale = PALE * wash;
    for (let i = 0; i < TONES; i++) {
      const t = Math.min(i, DEPTH_TONES - 1);
      const hue = i === GOLD ? SOLARIZED.yellow : i === ROSE ? SOLARIZED.magenta : SOLARIZED.cyan;
      const head = hue === SOLARIZED.cyan ? mix(hue, ink, dark ? 0.05 * t : 0.16 - 0.04 * t) : hue;
      const neck = mix(hue, ink, hue === SOLARIZED.cyan ? (dark ? 0.12 + 0.05 * t : 0.5 - 0.06 * t) : 0.3);
      this.head[i] = mix(head, bg, pale);
      this.neck[i] = mix(neck, bg, pale);
      if (i < HEAD_TONES) this.ghost[i] = mix(this.head[i], bg, 0.45);
    }
    this.bg = bg;
    this.eye = dark ? SOLARIZED.base3 : SOLARIZED.base03;
    this.body = mix(mix(SOLARIZED.cyan, ink, dark ? 0.2 : 0.6), bg, pale);
    this.heart = mix(SOLARIZED.cyan, bg, 0.25 + 0.75 * pale);
    this.shadow = dark ? 0x000000 : SOLARIZED.base01;
  }
}
