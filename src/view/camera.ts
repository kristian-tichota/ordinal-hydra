import type { Container } from "pixi.js";
import { VIEW } from "../config";

const PAD = 28;
const MAX_SCALE = 1.8;
const FLOOR = VIEW.bodyRadius * 1.5;
const EASE = 7;

/** Eases the world transform to fit the hydra's bounds into the viewport. */
export class Camera {
  x = 0;
  y = 0;
  scale = 1;
  private goalX = 0;
  private goalY = 0;
  private goalScale = 1;
  private viewX = 0;
  private viewY = 0;
  private viewW = 800;
  private viewH = 600;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private settled = false;

  setViewport(x: number, y: number, w: number, h: number): void {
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
    this.aim();
  }

  step(dt: number, target: Container): void {
    const ease = 1 - Math.exp(-dt * EASE);
    this.x += (this.goalX - this.x) * ease;
    this.y += (this.goalY - this.y) * ease;
    this.scale += (this.goalScale - this.scale) * ease;
    target.position.set(this.x, this.y);
    target.scale.set(this.scale);
  }

  private aim(): void {
    const w = this.maxX - this.minX + PAD * 2;
    const h = FLOOR - this.minY + PAD * 2;
    this.goalScale = Math.min(MAX_SCALE, this.viewW / w, this.viewH / h);
    this.goalX = this.viewX + this.viewW / 2 - ((this.minX + this.maxX) / 2) * this.goalScale;
    this.goalY = this.viewY + this.viewH - (FLOOR + PAD * 0.4) * this.goalScale;
    if (this.settled) return;
    this.x = this.goalX;
    this.y = this.goalY;
    this.scale = this.goalScale;
    this.settled = true;
  }
}
