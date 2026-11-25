import { DUEL_LEVELS, VIEW } from "../config";
import type { DuelLevel } from "../math/battle";

export const BLOWS = 0;
export const FINISH = 1;
export const HOLD = 2;
export type Phase = typeof BLOWS | typeof FINISH | typeof HOLD;

const HOLD_MS = 1500;
/** Share of a beat at which a blow lands. */
export const STRIKE_AT = 0.55;

/** Leveled duel playback timing across five discrete opponent escalation levels. */
export class Playback {
  phase: Phase = BLOWS;
  clock = 0;
  /** Holds the blows while true; duel time still advances. */
  stalled = false;
  level: DuelLevel = 1;
  private gap = DUEL_LEVELS[0].startMs;
  private elapsed = 0;
  private levelMs = 0;
  private levelBeats = 0;
  private struck = false;
  private hurried = false;
  private holdMs = HOLD_MS;
  private escalated = false;

  /** Starts in Level 1, or straight at the finish when nothing remains to cut. */
  start(over: boolean): void {
    this.phase = over ? FINISH : BLOWS;
    this.level = 1;
    this.elapsed = 0;
    this.levelMs = 0;
    this.levelBeats = 0;
    this.gap = DUEL_LEVELS[0].startMs;
    this.clock = 0;
    this.stalled = false;
    this.struck = false;
    this.hurried = false;
    this.escalated = false;
  }

  advance(dt: number): void {
    if (this.phase === BLOWS) {
      const ms = dt * 1000;
      this.elapsed += ms;
      if (!this.stalled) {
        this.levelMs += ms;
        this.clock += ms;
      }
    } else this.clock += dt * 1000;
  }

  /** Returns true once per blow when it lands. */
  strikes(): boolean {
    if (this.phase !== BLOWS || this.struck || this.clock < this.gap * STRIKE_AT) return false;
    this.struck = true;
    return true;
  }

  /** Returns true once after the opponent advances to a higher level. */
  consumeLevelUp(): boolean {
    if (!this.escalated) return false;
    this.escalated = false;
    return true;
  }

  /** Ends the current beat, ramping cadence or advancing the attack level. */
  blowOver(easing = false): boolean {
    if (this.phase !== BLOWS || this.clock < this.gap) return false;
    this.clock = 0;
    this.struck = false;
    this.levelBeats++;
    const spec = DUEL_LEVELS[this.level - 1];
    if (this.level < 5 && this.levelMs >= spec.spanMs && !easing) {
      this.setLevel((this.level + 1) as DuelLevel);
      return true;
    }
    if (easing && !this.hurried) {
      this.gap = Math.min(DUEL_LEVELS[0].startMs, this.gap / spec.decay);
    } else if (this.levelBeats >= spec.holdBeats || this.hurried) {
      this.gap = Math.max(spec.minMs, this.gap * spec.decay);
    }
    return true;
  }

  private setLevel(next: DuelLevel): void {
    this.level = next;
    this.levelMs = 0;
    this.levelBeats = 0;
    const spec = DUEL_LEVELS[next - 1];
    this.gap = this.hurried ? spec.minMs : spec.startMs;
    this.escalated = true;
  }

  /** Length of the current beat in ms. */
  get beatMs(): number {
    return this.gap;
  }

  /** True during Level 1 literal blows before hurry. */
  get literal(): boolean {
    return this.level === 1 && !this.hurried;
  }

  /** True once the blows have used all their time. */
  get spent(): boolean {
    return this.elapsed >= VIEW.duelMaxMs;
  }

  /** Speeds the current level to its cap, then escalates on further calls. */
  hurry(): void {
    if (this.phase !== BLOWS) return;
    if (!this.hurried) {
      this.hurried = true;
      this.gap = DUEL_LEVELS[this.level - 1].minMs;
    } else if (this.level < 5) {
      this.setLevel((this.level + 1) as DuelLevel);
    }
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
