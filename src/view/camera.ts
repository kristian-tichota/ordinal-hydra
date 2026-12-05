import type { Container } from "pixi.js";
import { VIEW } from "../config";
import { Spring } from "./spring";

const PAD = 28;
const MAX_SCALE = 1.8;
const MIN_SCALE = 0.42;
const MIN_REF_PX = 820;
const FLOOR = VIEW.bodyRadius * 1.5;
const OUT = 6;
const IN = 2.5;
const PAN = 4;
const WAIT = 1.2;
const LOOSE = 1.12;
const ROOM = 0.94;
const BUCKETS = 12;

/** Holds the frame while the hydra fits and reframes when it overflows or stays loose. */
export class Camera {
  x = 0;
  y = 0;
  scale = 1;
  private goalScale = 1;
  private center = 0;
  private waited = 0;
  private bucket = 0;
  private readonly loX = new Float64Array(BUCKETS);
  private readonly hiX = new Float64Array(BUCKETS);
  private readonly loY = new Float64Array(BUCKETS);
  private viewX = 0;
  private viewY = 0;
  private viewW = 800;
  private viewH = 600;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private settled = false;
  private framed = false;
  private moved = true;
  private pinned = false;
  private readonly sx = new Spring();
  private readonly sy = new Spring();
  private readonly ss = new Spring();
  private readonly sc = new Spring();

  setViewport(x: number, y: number, w: number, h: number): void {
    if (!(w > 0 && h > 0)) return;
    const changed = x !== this.viewX || y !== this.viewY || w !== this.viewW || h !== this.viewH;
    this.moved ||= changed;
    this.viewX = x;
    this.viewY = y;
    this.viewW = w;
    this.viewH = h;
    if (this.pinned) return;
    if (!this.settled) return this.aim();
    if (changed) this.reframe(this.fit(this.minX, this.maxX, this.minY), this.minX, this.maxX);
  }

  /** Returns the target screen x of the root after camera reframing settles. */
  get goalX(): number {
    return this.viewX + this.viewW / 2 - this.center * this.goalScale;
  }

  /** Returns the target screen y of the root after camera reframing settles. */
  get goalY(): number {
    return this.viewY + this.viewH - (FLOOR + PAD * 0.4) * this.goalScale;
  }

  get targetScale(): number {
    return this.goalScale;
  }

  /** Sets the world bounds to frame; the bottom is fixed below the body. */
  frame(minX: number, maxX: number, minY: number): void {
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.framed = true;
    this.aim();
  }

  /** Holds the root at a screen point and scale; framing stops. */
  pin(x: number, y: number, scale: number): void {
    this.pinned = this.settled = true;
    this.x = x;
    this.y = y;
    this.scale = this.goalScale = scale;
  }

  step(dt: number, target: Container): void {
    if (this.settled && !this.pinned) {
      this.hold(dt);
      const goalLog = Math.log(this.goalScale);
      const w = this.goalScale < this.scale ? OUT : IN;
      this.ss.clamp(goalLog, w);
      this.scale = Math.exp(this.ss.step(goalLog, w, dt));
      this.x = this.sx.step(this.viewX + this.viewW / 2, PAN, dt) - this.sc.step(this.center, PAN, dt) * this.scale;
      this.y = this.sy.step(this.viewY + this.viewH, PAN, dt) - (FLOOR + PAD * 0.4) * this.scale;
    }
    target.position.set(this.x, this.y);
    target.scale.set(this.scale);
  }

  /** Reframes at once on overflow, or to the bounds of the last WAIT seconds. */
  private hold(dt: number): void {
    this.waited += dt;
    if (this.waited >= WAIT / BUCKETS) {
      this.waited = 0;
      this.bucket = (this.bucket + 1) % BUCKETS;
      this.loX[this.bucket] = this.minX;
      this.hiX[this.bucket] = this.maxX;
      this.loY[this.bucket] = this.minY;
    }
    const b = this.bucket;
    this.loX[b] = Math.min(this.loX[b], this.minX);
    this.hiX[b] = Math.max(this.hiX[b], this.maxX);
    this.loY[b] = Math.min(this.loY[b], this.minY);
    let lo = Infinity;
    let hi = -Infinity;
    let top = Infinity;
    for (let i = 0; i < BUCKETS; i++) {
      lo = Math.min(lo, this.loX[i]);
      hi = Math.max(hi, this.hiX[i]);
      top = Math.min(top, this.loY[i]);
    }
    const half = this.viewW / (2 * this.goalScale);
    const over = this.moved || this.minX - PAD < this.center - half || this.maxX + PAD > this.center + half || this.fit(this.minX, this.maxX, this.minY) < this.goalScale;
    const fit = this.fit(lo, hi, top);
    if (over || fit > this.goalScale * LOOSE) this.reframe(fit, lo, hi);
  }

  private reframe(fit: number, minX: number, maxX: number): void {
    this.goalScale = fit * ROOM;
    this.center = (minX + maxX) / 2;
    this.moved = false;
  }

  private fit(minX: number, maxX: number, minY: number): number {
    const w = maxX - minX + PAD * 2;
    const h = FLOOR - minY + PAD * 2;
    const floor = Math.min(MIN_SCALE, Math.min(this.viewW, this.viewH) / MIN_REF_PX);
    return Math.min(MAX_SCALE, Math.max(floor, Math.min(this.viewW / w, this.viewH / h)));
  }

  private aim(): void {
    if (this.settled || !this.framed) return;
    this.settled = true;
    this.loX.fill(this.minX);
    this.hiX.fill(this.maxX);
    this.loY.fill(this.minY);
    this.reframe(this.fit(this.minX, this.maxX, this.minY), this.minX, this.maxX);
    this.ss.set(Math.log(this.goalScale));
    this.scale = this.goalScale;
    this.sx.set(this.viewX + this.viewW / 2);
    this.sc.set(this.center);
    this.sy.set(this.viewY + this.viewH);
    this.x = this.sx.value - this.center * this.scale;
    this.y = this.sy.value - (FLOOR + PAD * 0.4) * this.scale;
  }
}
