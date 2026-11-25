import { Container, Mesh, MeshGeometry, type Sprite, Texture } from "pixi.js";
import { ASPECTS, ROLE, SOLARIZED, VIEW } from "../config";
import { Curve, Discs, hull, ray, stroke, strokeIndices, strokeRows } from "./band";
import { DYING, LIVE, SLOTS, type Slots } from "./slots";
import { Spring, settle } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

export const HYDRIA = 0;
export const SPIRE = 1;
export const AEGIS = 2;
export const MOLY = 3;

const SHOW_W = 9;
const FLASH_FADE = 1.8;
const FLASH = 0.7;
const BLOBS = VIEW.headCap;
const HELD = 21;
const HELD_AT = 1.02;
const HELD_DROP = 0.42;
const LEAN = 0.42;
const SWAY = 0.07;
const BAND = 5;
const BAND_GAP = 7;
const FOLLOW = 6;
const SAMPLES = 72;
const SOFT = 10;
const REACH = 1.5;
const GAP_RAMP = 5;
const WRAP_LEAD = 0.35;
const WRAP_SPAN = 0.3;
const WRAP_TAPER = 0.6;
const GLIDE_W = 14;

/** The worn charms on the hydra: water on the root necks, a lyre and a moly flower held at the body, and the aegis over the largest heads. */
export class Charms {
  readonly layer = new Container();
  private readonly blobs: Sprite[] = [];
  private readonly spire: Sprite;
  private readonly moly: Sprite;
  private readonly shown = new Float32Array(ASPECTS.length);
  private readonly flashed = new Float32Array(ASPECTS.length);
  private readonly px = new Float32Array(ASPECTS.length);
  private readonly py = new Float32Array(ASPECTS.length);
  private readonly from = new Spring();
  private readonly to = new Spring();
  private placed = false;
  private mask = 0;
  private readonly discs = new Discs(SLOTS + 1);
  private readonly curve = new Curve(SAMPLES);
  private readonly glide = new Curve(SAMPLES);
  private readonly vx = new Float64Array(SAMPLES);
  private readonly vy = new Float64Array(SAMPLES);
  private readonly vnx = new Float64Array(SAMPLES);
  private readonly vny = new Float64Array(SAMPLES);
  private glided = false;
  private readonly wrap: Mesh;
  private readonly wrapGeometry: MeshGeometry;
  private readonly wrapPositions = new Float32Array(strokeRows(SAMPLES) * 8);
  private readonly wrapUvs = new Float32Array(strokeRows(SAMPLES) * 8);
  private readonly wrapStart = new Float64Array(2);
  private readonly hit = new Float64Array(3);

  constructor(tex: Textures) {
    const ramp = document.createElement("canvas");
    ramp.width = 2;
    ramp.height = 1;
    const g = ramp.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(1, 0, 1, 1);
    const feather = Texture.from(ramp);
    feather.source.scaleMode = "linear";
    this.wrapGeometry = new MeshGeometry({ positions: this.wrapPositions, uvs: this.wrapUvs, indices: strokeIndices(strokeRows(SAMPLES)) });
    this.wrap = new Mesh({ geometry: this.wrapGeometry, texture: feather });
    this.wrap.visible = false;
    this.layer.addChild(this.wrap);
    for (let i = 0; i < BLOBS; i++) this.blobs.push(centered(tex.disc, this.layer));
    this.spire = centered(tex.charms[SPIRE], this.layer);
    this.moly = centered(tex.charms[MOLY], this.layer);
    this.spire.tint = this.moly.tint = ROLE.hydra;
  }

  setTheme(bg: number): void {
    const water = mix(ROLE.hydra, bg, bg === SOLARIZED.base3 ? 0.45 : 0.3);
    for (const b of this.blobs) b.tint = water;
    this.wrap.tint = mix(ROLE.hydra, bg, 0.35);
  }

  /** Sets the worn charms as a bit mask over CHARMS. */
  set(mask: number): void {
    this.mask = mask;
  }

  /** Swells charm i for a moment. */
  flash(i: number): void {
    this.flashed[i] = 1;
  }

  /** Returns the world x where charm i acts: the body for the Hydria, the held lyre or flower, or the thick end of the aegis. */
  x(i: number): number {
    return this.px[i];
  }

  y(i: number): number {
    return this.py[i];
  }

  /** Draws the worn charms on a hydra whose body has radius r. */
  draw(slots: Slots, r: number, scale: number, dt: number, time: number): void {
    const { shown, flashed } = this;
    for (let i = 0; i < ASPECTS.length; i++) {
      shown[i] += (((this.mask >> i) & 1) - shown[i]) * (1 - Math.exp(-dt * SHOW_W));
      flashed[i] = Math.max(0, flashed[i] - dt * FLASH_FADE);
    }
    this.water(slots, r);
    this.hold(this.spire, SPIRE, -1, r, time);
    this.hold(this.moly, MOLY, 1, r, time + 1.7);
    this.aegis(slots, r, scale, dt);
  }

  /** Beads water on the base of every root neck. */
  private water(slots: Slots, r: number): void {
    const grown = this.shown[HYDRIA] * (1 + FLASH * this.flashed[HYDRIA]);
    let k = 0;
    for (let n = 0; n < slots.orderCount && k < BLOBS && grown > 0.02; n++) {
      const s = slots.order[n];
      const st = slots.state[s];
      if ((st !== LIVE && st !== DYING) || slots.depth[s] !== 1 || slots.leaf[s]) continue;
      const denom = st === DYING ? slots.deathRadius[s] : Math.max(1e-3, slots.restRadius[s]);
      const neck = Math.min(1, Math.max(0, slots.radius[s]) / Math.max(1e-3, denom));
      if (neck < 0.05) continue;
      const len = Math.hypot(slots.x[s], slots.y[s]) + 1e-6;
      const blob = this.blobs[k++];
      blob.visible = true;
      blob.position.set((slots.x[s] / len) * r, (slots.y[s] / len) * r);
      blob.scale.set(((slots.thickness[s] * 0.55 + 1.5) * grown * neck) / DISC_RADIUS);
    }
    for (; k < BLOBS; k++) this.blobs[k].visible = false;
    this.px[HYDRIA] = 0;
    this.py[HYDRIA] = 0;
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

  /** Lays the aegis along a soft hull of the heads that stay, gliding to it, thinning toward the smallest. */
  private aegis(slots: Slots, r: number, scale: number, dt: number): void {
    const { discs, curve } = this;
    const grown = this.shown[AEGIS];
    const { state, leaf, parent, x, y, radius } = slots;
    let lo = Infinity;
    let hi = -Infinity;
    discs.count = 0;
    discs.add(0, 0, Math.max(1, r));
    for (let n = 0; n < slots.orderCount && grown > 0.02; n++) {
      const s = slots.order[n];
      if (state[s] !== LIVE || !leaf[s] || parent[s] < 0) continue;
      const size = Math.max(0, radius[s]);
      if (size > 0) discs.add(x[s], y[s], size * REACH + BAND_GAP * Math.min(1, size / GAP_RAMP));
      if (size > 2) {
        const a = Math.atan2(x[s], -y[s]);
        lo = Math.min(lo, a);
        hi = Math.max(hi, a);
      }
    }
    this.wrap.visible = discs.count > 1 && lo <= hi;
    if (!this.wrap.visible) {
      this.placed = false;
      this.glided = false;
      return;
    }
    const stop = Math.max(hi, lo + WRAP_SPAN);
    if (!this.placed) {
      this.from.set(lo);
      this.to.set(stop);
    }
    this.placed = true;
    const hit = this.hit;
    const f = Math.max(lo, Math.min(stop, this.from.step(lo, FOLLOW, dt)));
    const t = Math.max(lo, Math.min(stop, this.to.step(stop, FOLLOW, dt)));
    ray(discs, f, SOFT, hit);
    const a0 = hit[2] - WRAP_LEAD;
    ray(discs, Math.max(t, f + WRAP_SPAN * 0.5), SOFT, hit);
    hull(discs, a0, hit[2], SOFT, SAMPLES, curve);
    curve.x[SAMPLES - 1] = hit[0];
    curve.y[SAMPLES - 1] = hit[1];
    curve.nx[SAMPLES - 1] = Math.sin(hit[2]);
    curve.ny[SAMPLES - 1] = -Math.cos(hit[2]);
    this.ease(dt);
    const pixel = 1 / (Math.max(0.05, scale) * Math.min(globalThis.devicePixelRatio || 1, 2));
    const width = BAND * grown * (1 + FLASH * this.flashed[AEGIS]);
    stroke(this.glide, width, WRAP_TAPER, pixel, this.wrapPositions, this.wrapUvs, this.wrapStart);
    this.wrapGeometry.buffers[0].update();
    this.wrapGeometry.buffers[1].update();
    this.px[AEGIS] = this.wrapStart[0];
    this.py[AEGIS] = this.wrapStart[1];
  }

  /** Eases every point and normal of the shown band toward the hull, or snaps on first show. */
  private ease(dt: number): void {
    const { curve, glide, vx, vy, vnx, vny } = this;
    glide.count = curve.count;
    for (let i = 0; i < curve.count; i++) {
      if (!this.glided) {
        glide.x[i] = curve.x[i];
        glide.y[i] = curve.y[i];
        glide.nx[i] = curve.nx[i];
        glide.ny[i] = curve.ny[i];
        vx[i] = vy[i] = vnx[i] = vny[i] = 0;
        continue;
      }
      settle(glide.x, vx, i, curve.x[i], GLIDE_W, dt);
      settle(glide.y, vy, i, curve.y[i], GLIDE_W, dt);
      settle(glide.nx, vnx, i, curve.nx[i], GLIDE_W, dt);
      settle(glide.ny, vny, i, curve.ny[i], GLIDE_W, dt);
      const n = Math.hypot(glide.nx[i], glide.ny[i]) || 1;
      glide.nx[i] /= n;
      glide.ny[i] /= n;
    }
    this.glided = true;
  }
}
