import { BASELESS, OMEGA } from "../../src/config";
import { canEnter, enterChallenge, exitChallenge } from "../../src/game/actions";
import { enterOmega, exitOmega, omegaOpen } from "../../src/game/omega";
import { base, baselessLevel, omegaComp } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const FOUR = 4;
const CHEAP_BOOSTS = 24;
const WARM_MS = 20_000;
const WAIT_MS = 15 * 60_000;
const CLIMB_SLACK = 2;
const CLIMB_RETRY_MS = 24 * 3600e3;
const GAP_MS = 2 * 3600e3;
const BUILD_MS = 2 * 3600e3;
const BUILD_WINDOW_MS = 10 * 60_000;
const BUILD_GROWTH = 1.2;
const PAIR_OMEGA = 1;
const STALE_MS = 30 * 60_000;
const STALE_LOG = 0.1;
const RETRY_MS = 6 * 3600e3;
const FIRST_PAIR = [1, 2];
const LATER_PAIR = [1, 8];
const PAIR_SWITCH = 3.31;
const MILESTONES = [1, 2, 3, Math.PI, 5, 1.1];

interface Climb {
  since: number;
  ord: number;
  at: number;
}

interface Run {
  n: number;
  since: number;
  best: number;
  grewAt: number;
  mark: number;
  build: boolean;
  boosts: number;
  boostsAt: number;
}

/** Runs Omega Challenges while Incrementy rises and climbs Challenge 4 for Baseless Milestones. */
export class OmegaPolicy {
  private run: Run | null = null;
  private readonly left: number[] = [];
  private climb: Climb | null = null;
  private needBoosts = CHEAP_BOOSTS;
  private exitAt = -Infinity;
  private leftAt = -Infinity;
  private leftBoosts = 0;

  constructor(private readonly journal: Journal) {}

  /** Returns true while an Omega Challenge or a Baseless climb owns the run. */
  step(s: State): boolean {
    if (this.baseless(s)) return true;
    if (s.omega.active > 0) return this.inside(s);
    this.run = null;
    if (s.challenge !== 0 || s.playedMs - this.exitAt < GAP_MS) return false;
    const n = this.pick(s);
    if (n === 0) return false;
    const pair = omegaComp(s, 1) < PAIR_SWITCH ? FIRST_PAIR : LATER_PAIR;
    if (!enterOmega(s, n, pair)) return false;
    this.start(s, n);
    this.journal.note(s.playedMs, "omega", `enter ${n}${n === 1 ? ` with Challenges ${pair.join(" and ")}` : ""} · ${omegaComp(s, n).toFixed(2)} completions`);
    return true;
  }

  /** Picks the open Omega Challenge left longest ago, the never tried first in order. */
  private pick(s: State): number {
    let pick = 0;
    for (let n = 1; n <= OMEGA.goals.length; n++) {
      if (!omegaOpen(s, n)) continue;
      const at = this.left[n] ?? -Infinity;
      if (s.playedMs - at < RETRY_MS) continue;
      if (pick === 0 || at < (this.left[pick] ?? -Infinity)) pick = n;
    }
    return pick;
  }

  private start(s: State, n: number): void {
    const build = n !== PAIR_OMEGA;
    this.run = { n, since: s.playedMs, best: 0, grewAt: s.playedMs, mark: 0, build, boosts: s.boosts, boostsAt: s.playedMs };
    s.collapse.autoBoost = build;
  }

  /** Builds Factor Boosts while they grow fast, then banks Incrementy without boosts while it rises. */
  private inside(s: State): boolean {
    const n = s.omega.active;
    if (!this.run || this.run.n !== n) this.start(s, n);
    const r = this.run!;
    if (r.build) {
      if (s.playedMs - r.boostsAt >= BUILD_WINDOW_MS) {
        const slow = s.boosts < BUILD_GROWTH * Math.max(r.boosts, CHEAP_BOOSTS);
        r.boosts = s.boosts;
        r.boostsAt = s.playedMs;
        if ((slow && s.challenge === 0) || s.playedMs - r.since > BUILD_MS) {
          r.build = false;
          r.grewAt = s.playedMs;
          this.journal.note(s.playedMs, "omega", `bank ${n} at ${s.boosts.toExponential(2)} boosts`);
        }
      }
      s.collapse.autoBoost = r.build;
      if (r.build) return false;
    }
    s.collapse.autoBoost = false;
    if (s.challenge !== 0) exitChallenge(s);
    const lg = s.incrementy.log10().toNumber();
    if (lg > r.best) r.best = lg;
    if (r.best >= r.mark + STALE_LOG) {
      r.mark = r.best;
      r.grewAt = s.playedMs;
    }
    const done = omegaComp(s, n);
    if (done > 0) this.journal.first(s.playedMs, `omega ${n}`, `${done.toFixed(2)} completions`);
    if (done >= MILESTONES[n - 1]) this.journal.first(s.playedMs, `omega ${n} achievement`, `${done.toFixed(2)} completions`);
    if (s.playedMs - r.grewAt < STALE_MS) return true;
    exitOmega(s);
    s.collapse.autoBoost = true;
    this.left[n] = s.playedMs;
    this.exitAt = s.playedMs;
    this.run = null;
    this.journal.note(s.playedMs, "omega", `exit ${n} · ${done.toFixed(2)} completions · Incrementy 1e${r.best.toFixed(1)}`);
    return true;
  }

  /** Climbs Challenge 4 at base 5 while the next Baseless Milestone is in reach. */
  private baseless(s: State): boolean {
    const level = baselessLevel(s);
    if (!s.sing.ever.includes(BASELESS.unlockFunction) || level >= BASELESS.thresholds.length || s.omega.active !== 0) return false;
    if (this.climb) return this.climbing(s, level);
    const stale = s.playedMs - this.leftAt >= CLIMB_RETRY_MS && s.boosts >= this.leftBoosts;
    if (s.challenge !== 0 || (s.boosts < this.needBoosts && !stale) || !canEnter(s, FOUR) || !enterChallenge(s, FOUR)) return false;
    this.climb = { since: s.playedMs, ord: 0, at: -1 };
    this.journal.note(s.playedMs, "baseless", `climb Challenge 4 for milestone ${level + 1}`);
    return true;
  }

  private climbing(s: State, level: number): boolean {
    const c = this.climb!;
    if (s.challenge !== FOUR) {
      this.climb = null;
      return false;
    }
    if (level > 0) this.journal.first(s.playedMs, `baseless ${level}`);
    if (base(s) !== BASELESS.base) {
      if (s.playedMs - c.since < WARM_MS) return true;
      return this.leave(s, Infinity);
    }
    if (c.at < 0) {
      c.ord = s.ord;
      c.at = s.playedMs;
      return true;
    }
    const goal = BASELESS.thresholds[level];
    const rate = (s.ord - c.ord) / Math.max(1, s.playedMs - c.at);
    const eta = rate > 0 ? (goal - s.ord) / rate : Infinity;
    if (s.playedMs - c.at < WARM_MS || eta <= WAIT_MS) return true;
    return this.leave(s, eta);
  }

  /** Leaves Challenge 4 until enough Factor Boosts reach the milestone within the wait. */
  private leave(s: State, eta: number): boolean {
    exitChallenge(s);
    this.climb = null;
    this.leftAt = s.playedMs;
    this.leftBoosts = s.boosts;
    const boosts = Math.max(CHEAP_BOOSTS, s.boosts);
    this.needBoosts = Number.isFinite(eta) ? Math.max(boosts * CLIMB_SLACK, (boosts * eta) / WAIT_MS) : boosts * CLIMB_SLACK;
    this.journal.note(s.playedMs, "baseless", `leave at ${s.boosts.toExponential(2)} boosts · retry at ${this.needBoosts.toExponential(2)}`);
    return false;
  }
}
