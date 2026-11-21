import { VIEW } from "../config";

export const BLOWS = 0;
export const FINISH = 1;
export const HOLD = 2;
export type Phase = typeof BLOWS | typeof FINISH | typeof HOLD;

const HOLD_MS = 1500;
const STRIKE_AT = 0.55;
const QUICK_MS = 200;
const HURRY_BATCH = 4;

/** Duel animation timing: accelerating blows, then the finish, then a held result. */
export class Playback {
  phase: Phase = BLOWS;
  clock = 0;
  batch = 1;
  private gap: number = VIEW.duelStepMs;
  private elapsed = 0;
  private budget = 0;
  private struck = false;

  /** Starts with blows, or straight at the finish when there is nothing to cut. */
  start(budget: number, over: boolean): void {
    this.phase = over ? FINISH : BLOWS;
    this.budget = budget;
    this.elapsed = 0;
    this.gap = VIEW.duelStepMs;
    this.batch = 1;
    this.clock = 0;
    this.struck = false;
  }

  advance(dt: number): void {
    this.clock += dt * 1000;
    if (this.phase === BLOWS) this.elapsed += dt * 1000;
  }

  /** True while blows are less than 200 ms apart. */
  get quick(): boolean {
    return this.gap < QUICK_MS;
  }

  /** True until the current blow has landed. */
  get winding(): boolean {
    return !this.struck;
  }

  /** Returns true once per blow, when it lands. */
  strikes(): boolean {
    if (this.struck || this.clock < this.gap * STRIKE_AT) return false;
    this.struck = true;
    return true;
  }

  /** Returns true when the current blow is over, and speeds up the next one. */
  blowOver(): boolean {
    if (this.clock < this.gap) return false;
    this.clock = 0;
    this.struck = false;
    this.gap = Math.max(VIEW.duelMinMs, this.gap * VIEW.duelDecay);
    if (this.elapsed > this.budget * VIEW.duelRush) this.batch *= VIEW.duelBatchGrow;
    return true;
  }

  get outOfTime(): boolean {
    return this.elapsed >= this.budget;
  }

  hurry(): void {
    if (this.phase !== BLOWS) return;
    this.budget = Math.min(this.budget, this.elapsed + VIEW.duelHurryMs);
    this.batch = Math.max(this.batch, HURRY_BATCH);
  }

  /** Enters the finish; a killed hydra skips straight to its end. */
  finish(killed: boolean): void {
    this.phase = FINISH;
    this.clock = killed ? VIEW.duelFinishMs : 0;
  }

  hold(): void {
    this.phase = HOLD;
    this.clock = 0;
  }

  endHold(): void {
    this.clock = HOLD_MS;
  }

  get held(): boolean {
    return this.phase === HOLD && this.clock >= HOLD_MS;
  }
}
