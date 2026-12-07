import { STORY_LOOK as LOOK } from "../../config/story";
import { type Play, playStart, playStep } from "../../game/story";
import { strengthHtml } from "../../math/battle";
import { maxLabel, ordOf, parse } from "../../math/cut";
import { bigText } from "../../math/magnitude";
import { type Ord, toHtml } from "../../math/ordinal";
import type { PNode } from "../../math/psi";
import { HydraScene, SPLIT } from "./stage";

const REDRAW_S = 0.1;
const ORD_TERMS = 4;

function kidsOf(o: Ord): PNode[] {
  const out: PNode[] = [];
  for (const t of o) {
    const node: PNode = { label: 0, kids: kidsOf(t.exp) };
    if (t.coef > SPLIT) out.push({ ...node, copies: t.coef });
    else for (let k = 0; k < t.coef; k++) out.push(node);
  }
  return out;
}

/** Interlude stage that also lets a hydra play the game against itself, faster and faster, until it dies. */
export class StoryStage extends HydraScene {
  private play: Play | null = null;
  private elapsed = 0;
  private due = 0;
  private drained = 0;
  private redraw = 0;
  private drawn = true;
  private rest = 0;
  private finalText = "";
  private counterText: string | null = null;

  get descending(): boolean {
    return this.play !== null;
  }

  override show(spec: string): void {
    this.stop();
    super.show(spec);
  }

  override clear(): void {
    this.stop();
    super.clear();
  }

  override setCounter(n: number): void {
    this.counterText = null;
    super.setCounter(n);
  }

  override ordinalHtml(): string {
    const o = this.play?.ord;
    if (!o || o.length === 0) return super.ordinalHtml();
    return o.length <= ORD_TERMS ? toHtml(o, ORD_TERMS) : `${toHtml(o.slice(0, 2), 2)}+…+${toHtml(o.slice(-2), 2)}`;
  }

  override counterHtml(): string {
    return this.counterText ?? super.counterHtml();
  }

  /** Lets the shown plain hydra play itself to death and leaves it at its final count. */
  descend(): void {
    const root = this.hydra;
    if (!root || maxLabel(root) > 0 || root.kids.length === 0) return;
    this.finalText = this.countHtml();
    this.play = playStart(ordOf(root), this.n);
    this.setQueued(true);
    this.rebuild();
    this.elapsed = this.due = this.drained = this.redraw = this.rest = 0;
    this.drawn = true;
  }

  override update(dt: number, pointerX: number, pointerY: number): void {
    if (this.play) this.advance(this.play, dt);
    super.update(dt, pointerX, pointerY);
  }

  /** Plays exact steps at a rising rate; past the countable counter, whole last terms fall at a steady rate. */
  private advance(p: Play, dt: number): void {
    this.elapsed += dt;
    if (p.ord.length === 0) {
      this.rest -= dt;
      if (this.rest <= 0) this.play = null;
      return;
    }
    if (p.over) {
      this.drained += LOOK.drainRate * dt;
      for (; this.drained >= 1 && p.ord.length > 0; this.drained--) p.ord = p.ord.slice(0, -1);
      this.drawn = false;
    } else {
      this.due += LOOK.descendRate * Math.exp(this.elapsed / LOOK.descendGrowth) * dt;
      for (let k = 0; this.due >= 1 && k < LOOK.descendBurst && !p.over; k++, this.due--) {
        playStep(p);
        this.drawn = false;
      }
    }
    this.counterText = p.over ? `&gt; ${strengthHtml(p.over)}` : `= ${bigText(p.n)}`;
    if (p.ord.length === 0) return this.settle();
    this.redraw -= dt;
    if (this.drawn || this.redraw > 0) return;
    this.draw({ label: 0, kids: kidsOf(p.ord) });
    this.drawn = true;
    this.redraw = REDRAW_S;
  }

  /** Leaves the dead hydra with the counter it died at. */
  private settle(): void {
    this.setQueued(false);
    this.hydra = parse("");
    this.rebuild();
    this.counterText = `= ${this.finalText}`;
    this.rest = LOOK.descendRest;
  }

  private stop(): void {
    this.play = null;
    this.counterText = null;
    this.setQueued(false);
  }
}
