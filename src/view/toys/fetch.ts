import { TOYS } from "../../config";
import { type Field, type Hand, TOY, anyReachesGround, free, reachesGround } from "./field";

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
    if (this.lie[k] >= RECRUIT_AFTER && this.lie[k] - dt < RECRUIT_AFTER) this.recruit(k, x, y, f);
    this.recall[k] -= dt;
    if (this.recall[k] <= 0) this.recruit(k, x, y, f);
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
