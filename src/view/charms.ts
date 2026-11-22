import { Container, Mesh, MeshGeometry, type Sprite, Texture } from "pixi.js";
import { CHARMS, RULE_OWNER, SOLARIZED } from "../config";
import { STYLE_TINT } from "./palette";
import { LIVE, type Slots } from "./slots";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

export const PITCH = 0;
export const LYRE = 1;
export const AEGIS = 2;
export const MOLY = 3;

const SHOW_W = 9;
const FLASH_FADE = 1.8;
const FLASH = 0.7;
const BLOBS = 16;
const HELD = 21;
const HELD_AT = 1.02;
const HELD_DROP = 0.42;
const LEAN = 0.42;
const SWAY = 0.07;
const SEG = 28;
const BAND = 5;
const BAND_GAP = 7;
const BAND_LEAD = 0.14;
const BAND_SPAN = 0.3;
const TAPER = 1.5;
const FOLLOW = 6;
const HEADS = 64;
const HUG = 1.5;

/** The worn charms on the hydra: pitch on the root necks, a lyre and a moly flower held at the body, and the aegis over the largest heads. */
export class Charms {
  readonly layer = new Container();
  private readonly blobs: Sprite[] = [];
  private readonly lyre: Sprite;
  private readonly moly: Sprite;
  private readonly band: Mesh;
  private readonly positions = new Float32Array((SEG + 1) * 4);
  private readonly geometry: MeshGeometry;
  private readonly shown = new Float32Array(CHARMS.length);
  private readonly flashed = new Float32Array(CHARMS.length);
  private readonly px = new Float32Array(CHARMS.length);
  private readonly py = new Float32Array(CHARMS.length);
  private readonly from = new Spring();
  private readonly to = new Spring();
  private readonly radii = new Float32Array(SEG + 1);
  private readonly headAngle = new Float32Array(HEADS);
  private readonly headReach = new Float32Array(HEADS);
  private placed = false;
  private mask = 0;

  constructor(tex: Textures) {
    const indices = new Uint32Array(SEG * 6);
    for (let i = 0; i < SEG; i++) indices.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    this.geometry = new MeshGeometry({ positions: this.positions, uvs: new Float32Array((SEG + 1) * 4), indices });
    this.band = new Mesh({ geometry: this.geometry, texture: Texture.WHITE });
    this.layer.addChild(this.band);
    for (let i = 0; i < BLOBS; i++) this.blobs.push(centered(tex.disc, this.layer));
    this.lyre = centered(tex.charms[LYRE], this.layer);
    this.moly = centered(tex.charms[MOLY], this.layer);
    this.lyre.tint = STYLE_TINT[RULE_OWNER[CHARMS[LYRE].cancels]];
    this.moly.tint = STYLE_TINT[RULE_OWNER[CHARMS[MOLY].cancels]];
  }

  setTheme(bg: number): void {
    const pitch = mix(STYLE_TINT[RULE_OWNER[CHARMS[PITCH].cancels]], SOLARIZED.base03, bg === SOLARIZED.base3 ? 0.62 : 0.3);
    for (const b of this.blobs) b.tint = pitch;
    this.band.tint = mix(STYLE_TINT[RULE_OWNER[CHARMS[AEGIS].cancels]], bg, 0.35);
  }

  /** Sets the worn charms as a bit mask over CHARMS. */
  set(mask: number): void {
    this.mask = mask;
  }

  /** Swells charm i for a moment. */
  flash(i: number): void {
    this.flashed[i] = 1;
  }

  /** Returns the world x where charm i acts: the body for pitch, the held lyre or flower, or the thick end of the aegis. */
  x(i: number): number {
    return this.px[i];
  }

  y(i: number): number {
    return this.py[i];
  }

  /** Draws the worn charms on a hydra whose body has radius r. */
  draw(slots: Slots, r: number, dt: number, time: number): void {
    const { shown, flashed } = this;
    for (let i = 0; i < CHARMS.length; i++) {
      shown[i] += (((this.mask >> i) & 1) - shown[i]) * (1 - Math.exp(-dt * SHOW_W));
      flashed[i] = Math.max(0, flashed[i] - dt * FLASH_FADE);
    }
    this.pitch(slots, r);
    this.hold(this.lyre, LYRE, -1, r, time);
    this.hold(this.moly, MOLY, 1, r, time + 1.7);
    this.aegis(slots, dt);
  }

  /** Coats the base of every root neck. */
  private pitch(slots: Slots, r: number): void {
    const grown = this.shown[PITCH] * (1 + FLASH * this.flashed[PITCH]);
    let k = 0;
    for (let n = 0; n < slots.orderCount && k < BLOBS && grown > 0.02; n++) {
      const s = slots.order[n];
      if (slots.state[s] !== LIVE || slots.depth[s] !== 1 || slots.leaf[s]) continue;
      const len = Math.hypot(slots.x[s], slots.y[s]) + 1e-6;
      const blob = this.blobs[k++];
      blob.visible = true;
      blob.position.set((slots.x[s] / len) * r, (slots.y[s] / len) * r);
      blob.scale.set(((slots.thickness[s] * 0.55 + 1.5) * grown) / DISC_RADIUS);
    }
    for (; k < BLOBS; k++) this.blobs[k].visible = false;
    this.px[PITCH] = 0;
    this.py[PITCH] = 0;
  }

  /** Places a held charm at one side of the body, leaning outward. */
  private hold(sprite: Sprite, i: number, side: number, r: number, time: number): void {
    const grown = this.shown[i] * (1 + FLASH * this.flashed[i]);
    sprite.visible = grown > 0.02;
    this.px[i] = side * r * HELD_AT;
    this.py[i] = r * HELD_DROP;
    sprite.position.set(this.px[i], this.py[i]);
    sprite.rotation = side * LEAN + SWAY * Math.sin(time * 1.3) + side * 0.5 * this.flashed[i] * Math.sin(time * 24);
    sprite.scale.set((HELD * grown) / EMBLEM_SIZE);
  }

  /** Bends the aegis along the line of heads: thickest beyond the largest heads, tapering to nothing at the smallest. */
  private aegis(slots: Slots, dt: number): void {
    const { headAngle, headReach, radii, positions: pos } = this;
    const grown = this.shown[AEGIS];
    let heads = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (let n = 0; n < slots.orderCount && heads < HEADS && grown > 0.02; n++) {
      const s = slots.order[n];
      if (slots.state[s] !== LIVE || !slots.leaf[s]) continue;
      headAngle[heads] = Math.atan2(slots.restX[s], -slots.restY[s]);
      headReach[heads] = Math.hypot(slots.restX[s], slots.restY[s]) + slots.restRadius[s] * 1.5 + BAND_GAP;
      lo = Math.min(lo, headAngle[heads]);
      hi = Math.max(hi, headAngle[heads]);
      heads++;
    }
    this.band.visible = heads > 0;
    if (heads === 0) {
      this.placed = false;
      return;
    }
    const start = lo - BAND_LEAD;
    const stop = Math.max(hi, start + BAND_SPAN);
    const follow = this.placed ? 1 - Math.exp(-dt * FOLLOW) : 1;
    if (!this.placed) {
      this.from.set(start);
      this.to.set(stop);
    }
    this.placed = true;
    const a0 = this.from.step(start, FOLLOW, dt);
    const a1 = this.to.step(stop, FOLLOW, dt);
    const width = BAND * grown * (1 + FLASH * this.flashed[AEGIS]);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      const a = a0 + (a1 - a0) * u;
      let reach = 0;
      for (let h = 0; h < heads; h++) reach = Math.max(reach, headReach[h] * (1 - HUG * Math.min(1, (a - headAngle[h]) * (a - headAngle[h]))));
      radii[i] += (reach - radii[i]) * follow;
      const outer = radii[i] + width * Math.pow(1 - u, TAPER);
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      pos[i * 4] = sin * radii[i];
      pos[i * 4 + 1] = -cos * radii[i];
      pos[i * 4 + 2] = sin * outer;
      pos[i * 4 + 3] = -cos * outer;
    }
    this.geometry.buffers[0].update();
    this.px[AEGIS] = (pos[4] + pos[6]) / 2;
    this.py[AEGIS] = (pos[5] + pos[7]) / 2;
  }
}
