import { SOLARIZED, type Style } from "../config";
import { HEAD_TONES, mix } from "./textures";
import { OMEGA, BHO } from "./tree";

export const STYLE_TINT: Record<Style, number> = {
  hercules: SOLARIZED.red,
  orpheus: SOLARIZED.blue,
  iolaus: SOLARIZED.orange,
  medea: SOLARIZED.violet,
  apollo: SOLARIZED.yellow,
  geryon: SOLARIZED.magenta,
  ladon: SOLARIZED.green,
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

  /** Sets the theme colors; pale washes the hydra toward the background. */
  set(dark: boolean, pale = false): void {
    const bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base02;
    const wash = pale ? PALE : 0;
    for (let i = 0; i < TONES; i++) {
      const t = Math.min(i, DEPTH_TONES - 1);
      let head = mix(SOLARIZED.cyan, ink, dark ? 0.05 * t : 0.16 - 0.04 * t);
      let neck = mix(SOLARIZED.cyan, ink, dark ? 0.12 + 0.05 * t : 0.5 - 0.06 * t);
      if (i === GOLD) [head, neck] = [SOLARIZED.yellow, mix(SOLARIZED.yellow, ink, 0.3)];
      if (i === ROSE) [head, neck] = [SOLARIZED.magenta, mix(SOLARIZED.magenta, ink, 0.3)];
      this.head[i] = mix(head, bg, wash);
      this.neck[i] = mix(neck, bg, wash);
      head = this.head[i];
      if (i < HEAD_TONES) this.ghost[i] = mix(head, bg, 0.45);
    }
    this.bg = bg;
    this.eye = dark ? SOLARIZED.base3 : SOLARIZED.base03;
    this.body = mix(SOLARIZED.cyan, ink, dark ? 0.2 : 0.6);
    this.heart = mix(SOLARIZED.cyan, bg, 0.25);
    this.shadow = dark ? 0x000000 : SOLARIZED.base01;
  }
}
