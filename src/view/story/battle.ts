import { soloDuel } from "../../game/arena";
import { strengthHtml } from "../../math/battle";
import { maxLabel, ordOf, parse } from "../../math/cut";
import type { FightOverlay } from "../../ui/contract";
import { DuelShow } from "../duel";
import type { Textures } from "../textures";
import { HydraScene } from "./stage";

/** Interlude stage whose hydra can also fight itself in the Arena's frond pose. */
export class StoryStage extends HydraScene {
  private readonly duel: DuelShow;
  /** Seconds the running battle's beats end within. */
  private length = 1;
  /** Whether the hydra behind the battle has yet to become its bare body. */
  private falling = false;
  private finalHtml: string | null = null;

  constructor(tex: Textures, overlay: FightOverlay) {
    super(tex);
    this.duel = new DuelShow(this.view, tex, { duel: overlay, viewport: () => this.box }, this.layer);
  }

  /** Whether a battle runs or its hydra is still changing back. */
  get battling(): boolean {
    return this.duel.active || this.duel.shifting;
  }

  /** Returns the share of the battle's seconds played, or 1 once its beats have ended. */
  get progress(): number {
    return this.duel.striking ? Math.min(1, this.duel.seconds / this.length) : 1;
  }

  /** Whether the battle still plays beats. */
  get striking(): boolean {
    return this.duel.striking;
  }

  /** Stops the battle after its running beat, or lets it go on. */
  set paused(on: boolean) {
    this.duel.paused = on;
  }

  /** Lets the shown plain hydra fight itself by the Arena's frond rules, its beats ending within seconds. */
  battle(seconds: number): void {
    const root = this.hydra;
    if (!root || maxLabel(root) > 0 || root.kids.length === 0) return;
    const result = soloDuel(ordOf(root), this.n, this.law);
    this.stop();
    this.length = seconds;
    this.falling = true;
    this.duel.play(result, seconds, () => (this.finalHtml = strengthHtml(result.strength)));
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
    this.finalHtml = null;
    super.setCounter(n);
  }

  /** Returns the counter, or after a battle the counter the hydra died at. */
  override counterHtml(): string {
    return this.finalHtml === null ? super.counterHtml() : `= ${this.finalHtml}`;
  }

  override setTheme(dark: boolean): void {
    super.setTheme(dark);
    this.duel.setTheme(dark);
  }

  override setViewport(x: number, y: number, w: number, h: number): void {
    super.setViewport(x, y, w, h);
    this.duel.fit();
  }

  override update(dt: number, pointerX: number, pointerY: number): void {
    if (!this.layer.visible) return;
    this.duel.update(dt);
    if (this.falling && !this.duel.shifting) {
      this.falling = false;
      this.hydra = parse("");
      this.rebuild();
    }
    super.update(dt, pointerX, pointerY);
  }

  private stop(): void {
    this.duel.halt();
    this.falling = false;
    this.finalHtml = null;
  }
}
