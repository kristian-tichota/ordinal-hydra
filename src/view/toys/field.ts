import type { Sprite } from "pixi.js";
import { clamp, wrap } from "../ease";
import { LURE_BEND, LURE_REACH } from "../mood";
import { GLOW_SIZE } from "../textures";

export const IDLE = 0;
export const HUDDLE = 1;
/** Task of a head that plays with toy k is TOY + k. */
export const TOY = 2;
/** Mood flag of aimAt: the head moves briskly, as in a throw. */
export const BRISK = 1;

export const BALL = 0;
export const BUBBLES = 1;
export const HOOP = 2;
export const KITE = 3;
export const TOP = 4;
export const GRAVITY = 1100;
export const STRAIN = 0.6;
export const THROW_MAX = 900;
const BEND_SLACK = 0.15;
const SHADE_ALPHA = 0.25;
const SHADE_FADE = 260;

/** Live garden heads in screen space, as the toys see them. */
export interface Field {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly r: Float32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly reach: Float32Array;
  /** Absolute rest angle of each head's neck. */
  readonly rest: Float32Array;
  readonly spec: Int8Array;
  readonly task: Int8Array;
  /** Lowest floor line. */
  readonly ground: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly cell: number;
  readonly scale: number;
  /** Body discs of the hydras on the ground: count, centres, and radii. */
  readonly bodies: number;
  readonly bodyX: Float32Array;
  readonly bodyY: Float32Array;
  readonly bodyR: Float32Array;
  /** Screen y of the rolling ground at a screen x. */
  floor(x: number): number;
  /** Sets head h to a task for some seconds. */
  claim(h: number, task: number, seconds: number): void;
  /** Cheers head h after a touch. */
  cheer(h: number): void;
}

/** The toy the player holds, the pointer that holds it, and the throw it carries. */
export class Hand {
  /** Toy held by the player, or −1. */
  held = -1;
  grabX = 0;
  grabY = 0;
  prevX = 0;
  prevY = 0;
  throwVX = 0;
  throwVY = 0;

  /** Follows the velocity of the pointer while it holds a toy. */
  track(dt: number): void {
    if (this.held >= 0 && dt > 0) {
      const ease = 1 - Math.exp(-dt * 12);
      this.throwVX += ((this.grabX - this.prevX) / dt - this.throwVX) * ease;
      this.throwVY += ((this.grabY - this.prevY) / dt - this.throwVY) * ease;
      this.prevX = this.grabX;
      this.prevY = this.grabY;
    }
  }
}

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Tests whether head h reaches a point within its neck's bend and stretch limits. */
export function reaches(f: Field, h: number, x: number, y: number): boolean {
  const dx = x - f.px[h];
  const dy = y - f.py[h];
  return Math.hypot(dx, dy) < f.reach[h] * (1 + LURE_REACH) + f.r[h] && Math.abs(wrap(Math.atan2(dx, -dy) - f.rest[h])) < LURE_BEND + BEND_SLACK;
}

export function anyReaches(f: Field, x: number, y: number): boolean {
  for (let h = 0; h < f.count; h++) if (reaches(f, h, x, y)) return true;
  return false;
}

/** Tests whether head h touches a round toy of radius r. */
export function touches(f: Field, h: number, x: number, y: number, r: number): boolean {
  return Math.hypot(x - f.x[h], y - f.y[h]) < r + f.r[h];
}

/** Returns the ground's slope at x: its drop per unit of x. */
export function slope(f: Field, x: number): number {
  return (f.floor(x + 2) - f.floor(x - 2)) / 4;
}

/** Writes a pull target, a look target, and a mood (−1 sad, BRISK for a throw) into out; returns the pull. */
export function aimAt(out: Float32Array, x: number, y: number, lx: number, ly: number, pull: number, mood = 0): number {
  out[0] = x;
  out[1] = y;
  out[2] = lx;
  out[3] = ly;
  out[4] = mood;
  return pull;
}

/** Returns a random head of another hydra within cells spacings of head h, or −1. */
export function partner(f: Field, h: number, cells: number): number {
  let found = -1;
  let seen = 0;
  for (let k = 0; k < f.count; k++) {
    if (f.spec[k] === f.spec[h] || Math.hypot(f.px[k] - f.px[h], f.py[k] - f.py[h]) > cells * f.cell) continue;
    if (Math.random() * ++seen < 1) found = k;
  }
  return found;
}

/** Returns the distance from point (px, py) to the segment from (ax, ay) to (bx, by). */
export function sweep(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const u = len > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
  return Math.hypot(ax + u * dx - px, ay + u * dy - py);
}

/** Returns the head nearest a screen point, or −1. */
export function nearest(f: Field, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let h = 0; h < f.count; h++) {
    const d = Math.hypot(x - f.x[h], y - f.y[h]);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

/** Lays a soft shadow on the floor below a toy, smaller and fainter the higher the toy flies. */
export function shade(sprite: Sprite, x: number, ground: number, height: number, r: number, f: Field): void {
  const near = clamp(1 - height / (SHADE_FADE * f.scale), 0.45, 1);
  const w = ((r * 2.8) / GLOW_SIZE) * (0.6 + 0.4 * near);
  sprite.visible = true;
  sprite.position.set(x, ground);
  sprite.scale.set(w, w * 0.3);
  sprite.alpha = SHADE_ALPHA * near;
}
