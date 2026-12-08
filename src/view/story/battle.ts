import { soloDuel } from "../../game/arena";
import { type BattleMark, STORY_LOOK } from "../../config/story";
import { type Strength, strengthHtml } from "../../math/battle";
import { maxLabel, node, ordOf, parse } from "../../math/cut";
import { reaches, towerHtml } from "../../math/tower";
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
  /** Final counter of the last battle drawn as powers of ten; empty before a battle ends. */
  pictureHtml = "";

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

  /** Whether the battle stands at its mark or shows its final counter. */
  get stopped(): boolean {
    return this.duel.stopped || this.duel.settled;
  }

  /** Stops the battle after its running beat, or releases it from a pause and from its mark. */
  set paused(on: boolean) {
    this.duel.paused = on;
    if (!on) this.duel.stopped = false;
  }

  /** Stops the battle when a beat reaches mark, or runs to completion for null. */
  stopAt(mark: BattleMark | null): void {
    this.duel.stopped = false;
    this.duel.stopAt = mark && ((s, beat) => (mark.stage === "beat" ? beat >= mark.at : s !== null && reaches(s, mark.stage, mark.at)));
  }

  /** Lets the shown plain hydra fight itself by the Arena's frond rules, its beats ending within seconds. */
  battle(seconds: number): void {
    const root = this.hydra;
    if (!root || maxLabel(root) > 0 || root.kids.length === 0) return;
    this.highlight(null);
    const result = soloDuel(ordOf(root), this.n, this.law);
    this.stop();
    this.falling = true;
    this.duel.play(result, seconds, () => this.settle(result.strength));
  }

  /** Lets the unmarked branches fall at once; the counter becomes the one they die at, and marked branches stay. */
  protected override fall(): boolean {
    const root = this.hydra;
    const plain = root ? root.kids.filter((k) => maxLabel(k) === 0) : [];
    const s = root && plain.length > 0 ? this.deathCount(node(root.label, plain)) : null;
    if (!root || !s) return false;
    this.hydra = node(root.label, root.kids.filter((k) => maxLabel(k) > 0), root.id);
    this.rebuild();
    this.settle(s);
    return true;
  }

  /** Takes a final count as the counter, drawn as text and as powers of ten. */
  private settle(s: Strength): void {
    this.finalHtml = strengthHtml(s);
    this.pictureHtml = towerHtml(s);
    this.n = s.kind === "num" && s.mag.lt(Number.MAX_SAFE_INTEGER) ? s.mag.toNumber() : Infinity;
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
    this.pictureHtml = "";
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
    this.duel.update(dt * STORY_LOOK.pace);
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
    this.pictureHtml = "";
  }
}
