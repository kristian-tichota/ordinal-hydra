import type { Sprite } from "pixi.js";
import { clamp, wrap } from "../num";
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
/** Radii of the ball, the hoop, and the top at scale 1. */
export const BALL_R = 12;
export const HOOP_R = 20;
export const TOP_R = 17;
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
  /** Seconds since each hydra last touched a toy. */
  readonly calm: Float32Array;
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

/** Tests whether head h can dip to a toy lying on the ground at x, below its neck base. */
export function reachesGround(f: Field, h: number, x: number): boolean {
  return Math.abs(x - f.px[h]) < f.reach[h] * (1 + LURE_REACH) + f.r[h];
}

export function anyReachesGround(f: Field, x: number): boolean {
  for (let h = 0; h < f.count; h++) if (reachesGround(f, h, x)) return true;
  return false;
}

/** Returns x kept two head radii inside the stage, as a target for head h. */
export function onStage(f: Field, h: number, x: number): number {
  return clamp(x, f.left + 2 * f.r[h], f.right - 2 * f.r[h]);
}

/** Returns the left end of the reached hydras' cells, at least pad inside the stage. */
export function spanLo(f: Field, pad: number): number {
  return f.bodies > 0 ? Math.max(f.left + pad, f.bodyX[0] - f.cell / 2) : f.left + pad;
}

/** Returns the right end of the reached hydras' cells, at least pad inside the stage. */
export function spanHi(f: Field, pad: number): number {
  return f.bodies > 0 ? Math.min(f.right - pad, f.bodyX[f.bodies - 1] + f.cell / 2) : f.right - pad;
}

/** Seconds a fetching head strains toward a lying toy before it takes it up. */
export const PICK_UP = 0.8;

/** Tests whether head h touches a round toy of radius r. */
export function touches(f: Field, h: number, x: number, y: number, r: number): boolean {
  return Math.hypot(x - f.x[h], y - f.y[h]) < r + f.r[h];
}

/** Returns the ground's slope at x: its drop per unit of x. */
export function slope(f: Field, x: number): number {
  return (f.floor(x + 2) - f.floor(x - 2)) / 4;
}

/** Writes a pull target, a look target, and a mood into out; returns the pull. */
export function aimAt(out: Float32Array, x: number, y: number, lx: number, ly: number, pull: number, mood = 0): number {
  out[0] = x;
  out[1] = y;
  out[2] = lx;
  out[3] = ly;
  out[4] = mood;
  return pull;
}

const FAIR_SECONDS = 6;

/** Tests whether head h is free for toy k: not bound to another ball, hoop, or kite. */
export function free(f: Field, h: number, k: number): boolean {
  const t = f.task[h] - TOY;
  return t === k || (t !== BALL && t !== HOOP && t !== KITE);
}

/** Picks a free head of another hydra between near and far spacings, favouring farther and longer-idle hydras; else the closest, or −1. */
export function partner(f: Field, h: number, toy: number, near: number, far: number, fallback = true): number {
  let found = -1;
  let total = 0;
  let closest = -1;
  let closestD = Infinity;
  for (let k = 0; k < f.count; k++) {
    if (f.spec[k] === f.spec[h] || !free(f, k, toy)) continue;
    const d = Math.abs(f.x[k] - f.x[h]) / f.cell;
    if (d < closestD) {
      closestD = d;
      closest = k;
    }
    if (d < near || d > far) continue;
    const w = d * (1 + f.calm[f.spec[k]] / FAIR_SECONDS);
    total += w;
    if (Math.random() * total < w) found = k;
  }
  return found >= 0 || !fallback ? found : closest;
}

/** Returns the distance from point (px, py) to the segment from a to b. */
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

/** Lays a soft floor shadow below a toy, smaller and fainter the higher it flies. */
export function shade(sprite: Sprite, x: number, ground: number, height: number, r: number, f: Field): void {
  const near = clamp(1 - height / (SHADE_FADE * f.scale), 0.45, 1);
  const w = ((r * 2.8) / GLOW_SIZE) * (0.6 + 0.4 * near);
  sprite.visible = true;
  sprite.position.set(x, ground);
  sprite.scale.set(w, w * 0.3);
  sprite.alpha = SHADE_ALPHA * near;
}
