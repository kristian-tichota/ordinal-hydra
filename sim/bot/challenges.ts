import { canComplete, canEnter, completeChallenge, enterChallenge, exitChallenge } from "../../src/game/actions";
import { challengeGoal, completionSum } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";
import type { Loadout } from "./loadouts";

const SAMPLE_MS = 60_000;
const MIN_TRY_MS = 10 * 60_000;
const WINDOW = 20;
const MIN_BUDGET_MS = 3 * 3600e3;
const LATE_MIN_BUDGET_MS = 10 * 60_000;
const MAX_BUDGET_MS = 48 * 3600e3;
const BUDGET_SHARE = 0.5;
const RETRY_SHARE = 0.05;

interface Attempt {
  c: number;
  start: number;
  sampled: number;
  best: number[];
  committed: boolean;
  deadline: number;
}

interface Failure {
  boosts: number;
  completions: number;
  progress: number;
}

/** Picks Challenges, projects OP growth, and abandons attempts that cannot finish in time. */
export class Challenges {
  private attempt: Attempt | null = null;
  private readonly failures = new Map<number, Failure>();
  private budget = MIN_BUDGET_MS;

  constructor(
    private readonly loadout: Loadout,
    private readonly journal: Journal,
  ) {}

  get active(): boolean {
    return this.attempt !== null;
  }

  forget(): void {
    this.failures.clear();
    this.attempt = null;
  }

  /** Lets an attempt run half as long as the last Factor Boost, within bounds. */
  pace(boostGapMs: number, late: boolean): void {
    this.budget = Math.min(MAX_BUDGET_MS, Math.max(late ? LATE_MIN_BUDGET_MS : MIN_BUDGET_MS, BUDGET_SHARE * boostGapMs));
  }

  /** Whether Challenge c may be tried again after its last failure. */
  retry(s: State, c: number): boolean {
    const f = this.failures.get(c);
    return !f || s.boosts >= f.boosts + Math.max(1, RETRY_SHARE * f.boosts) || completionSum(s) > f.completions;
  }

  private progress(c: number): number {
    return this.failures.get(c)?.progress ?? 1;
  }

  /** Enters the most promising Challenge: untried first, then the one that got closest. */
  next(s: State): void {
    const order = [1, 2, 3, 4, 5, 6, 7, 8].filter((c) => canEnter(s, c) && Number.isFinite(challengeGoal(s, c)) && this.retry(s, c)).sort((a, b) => this.progress(b) - this.progress(a) || a - b);
    for (const c of order) {
      this.loadout.equip(s, c);
      if (!this.loadout.ready(s)) continue;
      enterChallenge(s, c);
      this.attempt = { c, start: s.gameMs, sampled: s.gameMs, best: [Math.log10(Math.max(s.op, 1))], committed: false, deadline: Infinity };
      this.journal.note(s.playedMs, "enter", `Challenge ${c}`);
      return;
    }
    this.attempt = null;
    this.loadout.equip(s, 0);
  }

  /** Enters Challenge c with a build and stays until completion or the deadline. */
  commit(s: State, c: number, deadline = Infinity, list?: readonly number[]): boolean {
    if (!canEnter(s, c)) return false;
    this.loadout.equip(s, c, list);
    if (!canEnter(s, c)) {
      this.loadout.equip(s, 0);
      return false;
    }
    enterChallenge(s, c);
    this.attempt = { c, start: s.gameMs, sampled: s.gameMs, best: [0], committed: true, deadline };
    this.journal.note(s.playedMs, "enter", `Challenge ${c}`);
    return true;
  }

  private projection(s: State, a: Attempt): number {
    const n = a.best.length;
    if (n < 2) return 0;
    const from = Math.max(0, n - 1 - WINDOW);
    const slope = (a.best[n - 1] - a.best[from]) / ((n - 1 - from) * SAMPLE_MS);
    const left = Math.log10(challengeGoal(s)) - a.best[n - 1];
    return slope > 0 ? left / slope : Infinity;
  }

  /** Completes, samples, or abandons the current attempt; returns true when it changed the run. */
  step(s: State): boolean {
    const a = this.attempt;
    if (!a) return false;
    if (s.challenge !== a.c) {
      this.attempt = null;
      if (a.committed) this.loadout.equip(s, 0);
      else if (s.challenge === 0) this.next(s);
      return true;
    }
    if (canComplete(s)) {
      completeChallenge(s);
      this.journal.note(s.playedMs, "complete", `Challenge ${a.c} · ${s.completions[a.c - 1]}`);
      this.journal.first(s.playedMs, `challenge ${a.c}.${s.completions[a.c - 1]}`);
      if (a.committed) {
        this.attempt = null;
        this.loadout.equip(s, 0);
      } else this.next(s);
      return true;
    }
    if (a.committed) {
      if (s.playedMs < a.deadline) return false;
      this.journal.note(s.playedMs, "abandon", `Challenge ${a.c} past its deadline`);
      this.failures.set(a.c, { boosts: s.boosts, completions: completionSum(s), progress: 0 });
      this.attempt = null;
      exitChallenge(s);
      this.loadout.equip(s, 0);
      return true;
    }
    const last = a.best[a.best.length - 1];
    a.best[a.best.length - 1] = Math.max(last, Math.log10(Math.max(s.op, 1)));
    if (s.gameMs - a.sampled >= SAMPLE_MS) {
      a.sampled = s.gameMs;
      a.best.push(a.best[a.best.length - 1]);
    }
    const elapsed = s.gameMs - a.start;
    if (elapsed < Math.min(MIN_TRY_MS, this.budget)) return false;
    if (elapsed < 2 * this.budget && this.projection(s, a) < this.budget) return false;
    this.journal.note(s.playedMs, "abandon", `Challenge ${a.c} at 10^${last.toFixed(1)} of 10^${Math.log10(challengeGoal(s)).toFixed(1)}`);
    this.failures.set(a.c, { boosts: s.boosts, completions: completionSum(s), progress: last / Math.log10(challengeGoal(s)) });
    exitChallenge(s);
    this.next(s);
    return true;
  }
}
