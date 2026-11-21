import type { Container } from "pixi.js";
import { VIEW } from "../config";
import { Spring } from "./spring";

const PAD = 28;
const MAX_SCALE = 1.8;
const FLOOR = VIEW.bodyRadius * 1.5;
const OUT = 6;
const IN = 2.5;
const PAN = 4;
const WAIT = 1.2;
const LOOSE = 1.12;
const ROOM = 0.94;
const BUCKETS = 12;

/** Holds the frame while the hydra fits; reframes at once on overflow, after a pause when loose. */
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
  private readonly sx = new Spring();
  private readonly sy = new Spring();
  private readonly ss = new Spring();
  private readonly sc = new Spring();

  setViewport(x: number, y: number, w: number, h: number): void {
    this.moved ||= x !== this.viewX || y !== this.viewY || w !== this.viewW || h !== this.viewH;
    this.viewX = x;
    this.viewY = y;
    this.viewW = w;
    this.viewH = h;
    this.aim();
  }

  /** Sets the world bounds to frame; the bottom is fixed below the body. */
  frame(minX: number, maxX: number, minY: number): void {
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.framed = true;
    this.aim();
  }

  step(dt: number, target: Container): void {
    if (this.settled) {
      this.hold(dt);
      this.scale = this.ss.step(this.goalScale, this.goalScale < this.scale ? OUT : IN, dt);
      this.x = this.sx.step(this.viewX + this.viewW / 2, PAN, dt) - this.sc.step(this.center, PAN, dt) * this.scale;
      this.y = this.sy.step(this.viewY + this.viewH, PAN, dt) - (FLOOR + PAD * 0.4) * this.scale;
    }
    target.position.set(this.x, this.y);
    target.scale.set(this.scale);
  }

  /** Reframes at once on overflow; otherwise frames the bounds of the last WAIT seconds once slack. */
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
    return Math.min(MAX_SCALE, this.viewW / w, this.viewH / h);
  }

  private aim(): void {
    if (this.settled || !this.framed) return;
    this.settled = true;
    this.loX.fill(this.minX);
    this.hiX.fill(this.maxX);
    this.loY.fill(this.minY);
    this.reframe(this.fit(this.minX, this.maxX, this.minY), this.minX, this.maxX);
    this.ss.set(this.goalScale);
    this.scale = this.goalScale;
    this.sx.set(this.viewX + this.viewW / 2);
    this.sc.set(this.center);
    this.sy.set(this.viewY + this.viewH);
    this.x = this.sx.value - this.center * this.scale;
    this.y = this.sy.value - (FLOOR + PAD * 0.4) * this.scale;
  }
}
