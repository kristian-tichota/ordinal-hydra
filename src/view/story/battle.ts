import { soloDuel } from "../../game/arena";
import type { BattleMark } from "../../config/story";
import { strengthHtml } from "../../math/battle";
import { maxLabel, ordOf, parse } from "../../math/cut";
import { reaches } from "../../math/tower";
import type { FightOverlay } from "../../ui/contract";
import { DuelShow } from "../duel";
import type { Textures } from "../textures";
import { HydraScene } from "./stage";

/** Interlude stage whose hydra can also fight itself in the Arena's frond pose. */
export class StoryStage extends HydraScene {
  private readonly duel: DuelShow;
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

  /** Whether the battle still plays beats. */
  get striking(): boolean {
    return this.duel.striking;
  }

  /** Whether the battle stands at its mark or has played its last beat. */
  get stopped(): boolean {
    return this.duel.stopped || !this.duel.striking;
  }

  /** Stops the battle after its running beat, or releases it from a pause and from its mark. */
  set paused(on: boolean) {
    this.duel.paused = on;
    if (!on) this.duel.stopped = false;
  }

  /** Stops the battle after the beat whose counter reaches the mark; null lets it play to its last beat. */
  stopAt(mark: BattleMark | null): void {
    this.duel.stopped = false;
    this.duel.stopAt = mark && ((s) => reaches(s, mark.stage, mark.at));
  }

  /** Lets the shown plain hydra fight itself by the Arena's frond rules, its beats ending within seconds. */
  battle(seconds: number): void {
    const root = this.hydra;
    if (!root || maxLabel(root) > 0 || root.kids.length === 0) return;
    const result = soloDuel(ordOf(root), this.n, this.law);
    this.stop();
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
