import { VIEW } from "../config";

export const BLOWS = 0;
export const FINISH = 1;
export const HOLD = 2;
export type Phase = typeof BLOWS | typeof FINISH | typeof HOLD;

const HOLD_MS = 1500;
/** Share of a beat at which a blow lands. */
export const STRIKE_AT = 0.55;

/** Duel animation timing: one snapshot per beat until the hydra falls, then the finish and a held result. */
export class Playback {
  phase: Phase = BLOWS;
  clock = 0;
  /** Holds the blows while true; the duel time still runs. */
  stalled = false;
  private gap: number = VIEW.duelStepMs;
  private elapsed = 0;
  private struck = false;
  private rushed = false;
  private hurried = false;
  private beats = 0;
  private holdMs = HOLD_MS;

  /** Starts with blows, or straight at the finish when there is nothing to cut. */
  start(over: boolean): void {
    this.phase = over ? FINISH : BLOWS;
    this.elapsed = 0;
    this.gap = VIEW.duelStepMs;
    this.clock = 0;
    this.stalled = false;
    this.struck = false;
    this.rushed = false;
    this.hurried = false;
    this.beats = 0;
  }

  advance(dt: number): void {
    if (this.phase === BLOWS) this.elapsed += dt * 1000;
    if (this.phase !== BLOWS || !this.stalled) this.clock += dt * 1000;
  }

  /** Returns true once per blow, when it lands. */
  strikes(): boolean {
    if (this.phase !== BLOWS || this.struck || this.clock < this.gap * STRIKE_AT) return false;
    this.struck = true;
    return true;
  }

  /** Returns true when the current blow is over, adjusting the next beat's speed. */
  blowOver(easing = false): boolean {
    if (this.phase !== BLOWS || this.clock < this.gap) return false;
    this.clock = 0;
    this.struck = false;
    this.beats++;
    if (easing && !this.hurried) this.gap = Math.min(VIEW.duelStepMs, this.gap / VIEW.duelDecay);
    else this.gap = Math.max(VIEW.duelMinMs, this.gap * VIEW.duelDecay);
    return true;
  }

  /** Length of the current beat in ms. */
  get beatMs(): number {
    return this.gap;
  }

  /** True once the blows have run long enough to offer ending the duel early. */
  get long(): boolean {
    return this.elapsed >= VIEW.duelEndMs;
  }

  /** True while every beat is exactly one blow: the first beats of a duel that is not hurried. */
  get literal(): boolean {
    return this.beats < VIEW.duelLiteralBeats && !this.hurried;
  }

  /** True once each blow takes whole root necks: hurried twice. */
  get brisk(): boolean {
    return this.rushed;
  }

  /** True once the crazy phase has elapsed and the duel enters calm wind-down. */
  get calm(): boolean {
    return this.elapsed >= VIEW.duelCrazyMs;
  }

  /** True once the blows have used all their time. */
  get spent(): boolean {
    return this.elapsed >= VIEW.duelMaxMs;
  }

  /** Shortens the beats; a second call makes the blows brisk. */
  hurry(): void {
    if (this.phase !== BLOWS) return;
    this.rushed ||= this.hurried;
    this.hurried = true;
    this.gap = VIEW.duelMinMs;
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
