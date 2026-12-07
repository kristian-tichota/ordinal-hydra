import { Container, type Sprite, type Texture } from "pixi.js";
import { type HydraAtlas, HEAD, centered, placeBar } from "../textures";
import type { HydraView } from "../hydra";
import type { TreeBuf } from "../tree";

/** Scale of each queued copy against the one before it, as in a duel's frond queue. */
const STEP = 0.76;
/** Copies drawn behind a front copy; a longer run fades out past them without end. */
const SHOWN = 18;
const TWIST = 0.07;
const ALPHA = 0.55;
const POOL = 2400;

/** Draws each run as receding copies of its front copy, shrinking and turning into the knot it hangs from. */
export class Queue {
  readonly layer = new Container();
  private readonly bars: Sprite[] = [];
  private readonly heads: Sprite[] = [];
  private usedBars = 0;
  private usedHeads = 0;
  private shownBars = 0;
  private shownHeads = 0;

  constructor(
    private readonly bar: Texture,
    private readonly atlas: HydraAtlas,
  ) {}

  /** Redraws the queues of every run of the drawn tree from the live node positions. */
  draw(view: HydraView, buf: TreeBuf): void {
    this.usedBars = this.usedHeads = 0;
    const camera = view.scale;
    for (let k = 1; k <= SHOWN; k++) {
      const s = STEP ** k;
      for (let i = 1; i < buf.count; i++) {
        const copies = buf.times[i]!;
        if (copies <= k || buf.stub[i]) continue;
        const shown = Math.min(SHOWN, copies - 1);
        const alpha = ALPHA * (1 - k / (shown + 1)) ** 0.7;
        const turn = (buf.key[i]! & 1 ? 1 : -1) * TWIST * k;
        const cos = Math.cos(turn) * s;
        const sin = Math.sin(turn) * s;
        const anchor = view.slotOf(buf.parent[i]!);
        if (anchor < 0) continue;
        const px = view.slotScreenX(anchor);
        const py = view.slotScreenY(anchor);
        const depth = buf.depth[i]!;
        for (let j = i; j < buf.count && (j === i || buf.depth[j]! > depth); j++) {
          const slot = view.slotOf(j);
          const from = view.slotOf(buf.parent[j]!);
          if (slot < 0 || from < 0) continue;
          const ax = view.slotScreenX(from) - px;
          const ay = view.slotScreenY(from) - py;
          const bx = view.slotScreenX(slot) - px;
          const by = view.slotScreenY(slot) - py;
          const x0 = px + cos * ax - sin * ay;
          const y0 = py + sin * ax + cos * ay;
          const x1 = px + cos * bx - sin * by;
          const y1 = py + sin * bx + cos * by;
          const dx = x1 - x0;
          const dy = y1 - y0;
          const b = this.take(false);
          if (!b) return this.finish();
          placeBar(b, x0, y0, Math.atan2(dy, dx), Math.hypot(dx, dy), buf.thick[j]! * camera * s);
          b.tint = view.tone(buf.kind[j]!, buf.depth[j]!, true);
          b.alpha = alpha;
          if (buf.kids[j] !== 0) continue;
          const h = this.take(true);
          if (!h) return this.finish();
          h.position.set(x1, y1);
          h.rotation = Math.atan2(dx, -dy);
          h.scale.set((view.slotRadius(slot) * s) / HEAD.unit);
          h.tint = view.tone(buf.kind[j]!, buf.depth[j]!, false);
          h.alpha = alpha;
        }
      }
    }
    this.finish();
  }

  /** Hides every queued copy. */
  clear(): void {
    this.usedBars = this.usedHeads = 0;
    this.finish();
  }

  private take(head: boolean): Sprite | null {
    if (this.usedBars + this.usedHeads >= POOL) return null;
    const pool = head ? this.heads : this.bars;
    const i = head ? this.usedHeads++ : this.usedBars++;
    let s = pool[i];
    if (!s) {
      s = centered(head ? this.atlas.body : this.bar, this.layer);
      if (head) s.anchor.set(0.5, HEAD.midY / HEAD.h);
      else s.anchor.set(0, 0.5);
      pool.push(s);
    }
    s.visible = true;
    return s;
  }

  private finish(): void {
    for (let i = this.usedBars; i < this.shownBars; i++) this.bars[i]!.visible = false;
    for (let i = this.usedHeads; i < this.shownHeads; i++) this.heads[i]!.visible = false;
    this.shownBars = this.usedBars;
    this.shownHeads = this.usedHeads;
  }
}
