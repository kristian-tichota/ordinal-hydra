import { OMEGA } from "../../src/config";
import { buyUpgrade, canEnter, enterChallenge, exitChallenge } from "../../src/game/actions";
import { enterOmega, exitOmega, omegaOpen } from "../../src/game/omega";
import { baselessLevel, base, omegaComp } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const STALE_MS = 20 * 60_000;
const RETRY_MS = 6 * 3600e3;
const PAIR = [1, 2];
const FOUR = 4;
const BASE_FIVE = [9, 23];

/** Runs each open Omega Challenge until its best Incrementy stalls, and farms Challenge 4 for Baseless Milestones. */
export class OmegaPolicy {
  private best = 0;
  private grewAt = 0;
  private readonly tried: number[] = [];

  constructor(private readonly journal: Journal) {}

  step(s: State): boolean {
    if (this.baseless(s)) return true;
    const o = s.omega;
    if (o.active > 0) {
      const lg = s.incrementy.log10().toNumber();
      if (lg > this.best + 0.01) {
        this.best = lg;
        this.grewAt = s.playedMs;
      }
      if (s.playedMs - this.grewAt < STALE_MS) return true;
      const n = o.active;
      exitOmega(s);
      this.tried[n] = s.playedMs;
      this.journal.note(s.playedMs, "omega", `exit ${n} · ${omegaComp(s, n).toFixed(2)} completions`);
      this.journal.first(s.playedMs, `omega ${n}`);
      return true;
    }
    if (s.challenge !== 0) return false;
    const order = OMEGA.goals.map((_, i) => i + 1).sort((a, b) => (this.tried[a] ?? -Infinity) - (this.tried[b] ?? -Infinity));
    for (const n of order) {
      if (!omegaOpen(s, n) || s.playedMs - (this.tried[n] ?? -Infinity) < RETRY_MS) continue;
      if (!enterOmega(s, n, PAIR)) continue;
      this.best = 0;
      this.grewAt = s.playedMs;
      this.journal.note(s.playedMs, "omega", `enter ${n}`);
      return true;
    }
    return false;
  }

  private baseless(s: State): boolean {
    if (!s.sing.ever.includes(51) || baselessLevel(s) >= 4 || s.omega.active !== 0) return false;
    if (s.challenge === FOUR) {
      if (base(s) !== 5) {
        exitChallenge(s);
        return false;
      }
      return true;
    }
    if (s.challenge !== 0 || !canEnter(s, FOUR)) return false;
    for (const u of BASE_FIVE) buyUpgrade(s, u);
    if (!enterChallenge(s, FOUR)) return false;
    this.journal.note(s.playedMs, "baseless", "farm Challenge 4");
    return true;
  }
}
