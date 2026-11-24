import { ROLE, SOLARIZED } from "../config";
import { HEAD_TONES, mix } from "./textures";
import { OMEGA, BHO } from "./tree";

export const TONES = 8;
const PALE = 0.42;
const DEPTH_TONES = HEAD_TONES - 2;
const OMEGA_TONE = DEPTH_TONES;
const ROSE = DEPTH_TONES + 1;

/** Returns the color tone of a node from its kind and depth. */
export function toneOf(kind: number, depth: number): number {
  if (kind === OMEGA) return OMEGA_TONE;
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

  constructor(private readonly hue: number = ROLE.hydra) {}

  /** Sets the theme colors with optional paling, darkening, cooling, and core overrides. */
  set(dark: boolean, wash = 0, darken = 0, cool = 0, dimHeart = 0, darkCore = 0, redAccent = 0, readyAccent = 0): void {
    const bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base02;
    const pale = dark ? Math.min(0.46, PALE * 0.82 * wash) : Math.min(0.58, PALE * wash);
    const shadowHue = dark ? mix(SOLARIZED.base02, SOLARIZED.violet, 0.34) : mix(SOLARIZED.base03, SOLARIZED.violet, 0.24);
    const frostHue = mix(SOLARIZED.base0, SOLARIZED.blue, 0.35);
    const headDark = Math.min(0.54, darken * 0.72);
    const neckDark = Math.min(0.74, darken);
    const coolMix = Math.min(0.65, cool * 0.62);
    for (let i = 0; i < TONES; i++) {
      const t = Math.min(i, DEPTH_TONES - 1);
      const depth = i < DEPTH_TONES;
      const baseHue = i === ROSE ? ROLE.superFoe : this.hue;
      const hue = coolMix > 0 ? mix(baseHue, frostHue, coolMix) : baseHue;
      let head = depth ? mix(hue, ink, dark ? 0.05 * t : 0.16 - 0.04 * t) : hue;
      let neck = mix(hue, ink, depth ? (dark ? 0.12 + 0.05 * t : 0.5 - 0.06 * t) : 0.3);
      if (headDark > 0) head = mix(head, shadowHue, headDark);
      if (neckDark > 0) neck = mix(neck, shadowHue, neckDark);
      this.head[i] = mix(head, bg, pale);
      this.neck[i] = mix(neck, bg, pale);
      if (i < HEAD_TONES) this.ghost[i] = mix(this.head[i], bg, 0.45);
    }
    this.bg = bg;
    const baseEye = dark ? SOLARIZED.base3 : SOLARIZED.base03;
    const accentColor = mix(ROLE.foe, SOLARIZED.blue, 0.85 * readyAccent);
    const eyeAccent = dark ? mix(accentColor, SOLARIZED.base3, 0.18) : mix(accentColor, SOLARIZED.base03, 0.12);
    this.eye = redAccent > 0 ? mix(baseEye, eyeAccent, redAccent) : baseEye;
    const bodyHue = coolMix > 0 ? mix(this.hue, frostHue, coolMix) : this.hue;
    let body = mix(bodyHue, ink, dark ? 0.2 : 0.6);
    if (neckDark > 0) body = mix(body, shadowHue, neckDark);
    this.body = mix(body, bg, pale);
    let heart = mix(bodyHue, bg, 0.25 + 0.75 * pale);
    if (dimHeart > 0) heart = mix(heart, this.body, dimHeart);
    if (darkCore > 0) heart = mix(heart, SOLARIZED.base03, darkCore);
    if (redAccent > 0) heart = mix(heart, accentColor, redAccent);
    this.heart = heart;
    this.shadow = dark ? 0x000000 : SOLARIZED.base01;
  }
}
