import { VIEW } from "../config";

export const BLOWS = 0;
export const FINISH = 1;
export const HOLD = 2;
export type Phase = typeof BLOWS | typeof FINISH | typeof HOLD;

const HOLD_MS = 1500;
/** Share of a beat at which a blow lands. */
export const STRIKE_AT = 0.55;

/** Duel clock: beats of a set length, then the finish and the hold. */
export class Playback {
  phase: Phase = BLOWS;
  clock = 0;
  /** Holds the blows while true; duel time still advances. */
  stalled = false;
  /** Whether the player asked for a faster duel. */
  hurried = false;
  /** Duel time in ms since the first beat. */
  elapsed = 0;
  private gap: number = VIEW.duelCutMs;
  private struck = false;
  private holdMs = HOLD_MS;

  /** Starts the blows, or the finish when nothing remains to cut. */
  start(over: boolean): void {
    this.phase = over ? FINISH : BLOWS;
    this.elapsed = 0;
    this.gap = VIEW.duelCutMs;
    this.clock = 0;
    this.stalled = false;
    this.struck = false;
    this.hurried = false;
  }

  advance(dt: number): void {
    if (this.phase === BLOWS) {
      this.elapsed += dt * 1000;
      if (!this.stalled) this.clock += dt * 1000;
    } else this.clock += dt * 1000;
  }

  /** Returns true once per blow when it lands. */
  strikes(): boolean {
    if (this.phase !== BLOWS || this.struck || this.clock < this.gap * STRIKE_AT) return false;
    this.struck = true;
    return true;
  }

  /** Sets the length of the current beat in ms. */
  pace(ms: number): void {
    this.gap = ms;
  }

  /** Ends the current beat once its length has passed. */
  blowOver(): boolean {
    if (this.phase !== BLOWS || this.clock < this.gap) return false;
    this.clock = 0;
    this.struck = false;
    return true;
  }

  /** Length of the current beat in ms. */
  get beatMs(): number {
    return this.gap;
  }

  /** True once the blows have used all their time. */
  get spent(): boolean {
    return this.elapsed >= VIEW.duelMaxMs;
  }

  hurry(): void {
    if (this.phase === BLOWS) this.hurried = true;
  }

  /** Enters the finish after leadMs; a killed hydra skips straight to its end. */
  finish(killed: boolean, leadMs = 0): void {
    this.phase = FINISH;
    this.clock = killed ? VIEW.duelFinishMs : -leadMs;
  }

  /** Holds the result for ms. */
  hold(ms = HOLD_MS): void {
    this.phase = HOLD;
    this.clock = 0;
    this.holdMs = ms;
  }

  endHold(): void {
    this.clock = this.holdMs;
  }

  get held(): boolean {
    return this.phase === HOLD && this.clock >= this.holdMs;
  }
}
