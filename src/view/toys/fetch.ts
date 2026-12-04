import { TOYS } from "../../config";
import { type Field, type Hand, PICK_UP, STRAIN, TOY, aimAt, anyReachesGround, free, onStage, reaches, reachesGround } from "./field";

const STUCK_AFTER = 1.2;
const RECRUIT_AFTER = 0.5;
const RECALL = 6;
const FETCH_FOR = 5;

/** Sends heads to toys lying still and marks toys stuck out of reach. */
export class Fetch {
  readonly stuck = new Uint8Array(TOYS.length);
  readonly stuckFor = new Float32Array(TOYS.length);
  /** Seconds each toy has lain still, and until it calls heads again. */
  readonly lie = new Float32Array(TOYS.length);
  readonly recall = new Float32Array(TOYS.length);
  readonly lieX = new Float32Array(TOYS.length);
  readonly lieY = new Float32Array(TOYS.length);
  /** Seconds a fetching head has dipped toward each lying toy. */
  private readonly reachFor = new Float32Array(TOYS.length);

  constructor(private readonly hand: Hand) {}

  /** Tracks how long toy k lies still; calls heads when it settles and again every few seconds while it lies. */
  settle(k: number, lying: boolean, x: number, y: number, dt: number, f: Field): void {
    const still = lying && this.hand.held !== k;
    this.lie[k] = still ? this.lie[k] + dt : 0;
    this.lieX[k] = x;
    this.lieY[k] = y;
    this.stuckFor[k] = still && !anyReachesGround(f, x) ? this.stuckFor[k] + dt : 0;
    this.stuck[k] = this.stuckFor[k] > STUCK_AFTER ? 1 : 0;
    if (!still) return;
    if (this.lie[k] - dt <= 0) this.recall[k] = RECRUIT_AFTER;
    this.recall[k] -= dt;
    if (this.recall[k] <= 0) this.recruit(k, x, y, f);
  }

  /** Writes how head h reaches for toy k at (x, y) near the ground: a sad strain when stuck, else a dip when its neck reaches; returns the pull. */
  reach(k: number, h: number, x: number, y: number, f: Field, out: Float32Array): number {
    if (this.stuck[k]) return aimAt(out, x, y, x, y, STRAIN, -1);
    return aimAt(out, onStage(f, h, x), y, x, y, reachesGround(f, h, x) || reaches(f, h, x, y) ? 1 : 0);
  }

  /** Returns a head playing toy k that has dipped toward it for a moment while it lies at x, or −1. */
  taker(k: number, lying: boolean, x: number, dt: number, f: Field): number {
    let near = -1;
    for (let h = 0; h < f.count && lying && near < 0; h++) if (f.task[h] === TOY + k && reachesGround(f, h, x)) near = h;
    this.reachFor[k] = near >= 0 ? this.reachFor[k] + dt : 0;
    if (near < 0 || this.reachFor[k] < PICK_UP) return -1;
    this.reachFor[k] = 0;
    return near;
  }

  /** Sends the free head with the nearest neck base that reaches toy k, else, when no head reaches it, the nearest free head. */
  private recruit(k: number, x: number, y: number, f: Field): void {
    this.recall[k] = RECALL;
    let best = -1;
    let bestD = Infinity;
    let any = -1;
    let anyD = Infinity;
    for (let h = 0; h < f.count; h++) {
      if (!free(f, h, k)) continue;
      const d = Math.hypot(x - f.px[h], y - f.py[h]);
      if (d < anyD && f.task[h] !== TOY + k) {
        anyD = d;
        any = h;
      }
      if (d < bestD && reachesGround(f, h, x)) {
        bestD = d;
        best = h;
      }
    }
    const h = best >= 0 ? best : this.stuckFor[k] > 0 ? any : -1;
    if (h >= 0) f.claim(h, TOY + k, FETCH_FOR);
  }
}
