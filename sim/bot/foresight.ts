import { COLLAPSE, KEY_UPGRADES, UPGRADES } from "../../src/config";
import { canEnter, ratchetCardinals } from "../../src/game/actions";
import { boosters, completionSum, hadFunction, has, milestone, sluggish, spentBoosters } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { canEnterVerse } from "../../src/game/verse";
import { CHALLENGE_BUILDS, nearBuilds } from "./loadouts";
import type { Player } from "./player";
import { TIER_3, topLevel } from "./shared";

const PORTAL_PREVIEW_MS = 4 * 3600e3;
const PORTAL_RETRY_MS = 12 * 3600e3;
/** The Function a running Incrementyverse buys once Doublers outgrow their cost. */
const VERSE_ESCAPE = 113;
const CHUNK_MS = 60_000;
const MAX_CHUNK_MS = 30 * 60_000;
const ENOUGH = 3;
const QUICK_MS = 5 * 60_000;
const CYCLE_LIMIT_MS = 7 * 24 * 3600e3;
const CYCLE_SHARE = 4;
const ATTEMPT_SHARE = 2;
const GIVE_UP_SHARE = 1.5;
const AHEAD_BOOSTS = 3;
const KEEP_MS = 60_000;
const KEEP_HORIZON_MS = 10 * 60_000;
const FIRST_TRY_MS = 2 * 3600e3;
const LAST_TRY_MS = 24 * 3600e3;
const RETRY_SHARE = 4;
const HORIZON_MS = 24 * 3600e3;
const REPLAN_MS = 2 * 3600e3;
const MIN_REPLAN_MS = 10 * 60_000;
const CHALLENGE_IDS = [1, 2, 3, 4, 5, 6, 7, 8];
const GATES = [KEY_UPGRADES.collapse, KEY_UPGRADES.singularity];
const LAST_ATTEMPT_MS = 48 * 3600e3;
const ATTEMPT_HORIZON_MS = 2 * 3600e3;
const LAST_PREVIEW_MS = 3 * 3600e3;
const EASY_COMPLETIONS = [3, 3, 0, 0, 0, 0, 0, 3];

/** A recorded choice: Challenge c with a build, or the main build when 0. */
interface Step {
  boosts: number;
  c: number;
  list: readonly number[];
  ms: number;
}

interface Trial {
  c: number;
  list: readonly number[];
  p: Player;
  at: number;
}

/** Plays forked copies of a player ahead to choose builds, Challenges, Sluggish Milestone attempts, and the portal. */
export class Foresight {
  planAt = 0;
  preview = false;
  script: readonly Step[] = [];
  private queued: Step | null = null;
  private scriptAt = 0;
  private recording: Step[] = [];
  private kept = { boosts: -1, at: -Infinity, keep: false };
  private triedAt = -Infinity;
  private previewAt = -Infinity;
  private tryMs = FIRST_TRY_MS;
  private trying = -1;
  private cycleAt = -Infinity;
  private cycleMs = Infinity;
  private portalAt = -Infinity;

  constructor(private readonly owner: Player) {}

  /** Replays the choices recorded since the last Collapse and decides the next attempt. */
  restart(): void {
    this.script = this.recording;
    this.recording = [];
    this.scriptAt = 0;
    this.chooseAttempt();
  }

  /** Replays recorded builds and Challenges at their Factor Boost counts; true when entering one. */
  follow(): boolean {
    const { s } = this.owner;
    while (this.scriptAt < this.script.length && this.script[this.scriptAt].boosts <= s.boosts) {
      const step = this.script[this.scriptAt++];
      if (step.c === 0) {
        this.owner.loadout.main = step.list;
        this.owner.loadout.equip(s, 0);
      } else if (this.owner.challenges.commit(s, step.c, s.playedMs + 2 * step.ms + 1800e3, step.list)) return true;
    }
    return false;
  }

  /** Decides by preview or doubling tries whether this Collapse attempts the next Sluggish Milestone. */
  private chooseAttempt(): void {
    const { s } = this.owner;
    const col = this.owner.collapsing;
    this.cycleMs = s.playedMs - this.cycleAt;
    this.cycleAt = s.playedMs;
    if (this.trying >= 0 && sluggish(s) > this.trying) {
      this.tryMs = FIRST_TRY_MS;
      this.triedAt = -Infinity;
    } else if (this.trying >= 0) this.tryMs = Math.min(2 * this.tryMs, LAST_TRY_MS);
    this.trying = -1;
    col.attempting = false;
    col.giveUp = Infinity;
    if (!this.owner.lookahead || this.preview || col.next(s) === Infinity || this.cycleMs === Infinity) return;
    const run = (attempt: boolean, look = false): Player => {
      const p = this.owner.fork(0, undefined, look);
      p.foresight.preview = true;
      p.foresight.script = this.script;
      p.collapsing.attempting = attempt;
      return p;
    };
    const t0 = s.playedMs;
    const last = col.next(s) <= 1;
    if (last && t0 < this.previewAt) return;
    this.previewAt = t0 + LAST_PREVIEW_MS;
    const normal = run(false);
    const plain = last ? t0 + this.cycleMs : normal.until(() => normal.collapses > 0, t0 + Math.min(CYCLE_LIMIT_MS, CYCLE_SHARE * this.cycleMs));
    const before = sluggish(s);
    const trial = run(true, !last);
    if (last) trial.s.completions = [...EASY_COMPLETIONS];
    const span = plain < Infinity ? plain - t0 : this.cycleMs;
    const reached = trial.until((x) => sluggish(x) > before, last ? t0 + LAST_ATTEMPT_MS : Math.min(t0 + CYCLE_LIMIT_MS, t0 + ATTEMPT_SHARE * span));
    this.owner.journal.note(s.playedMs, "cycle", `normal ${((plain - t0) / 3600e3).toFixed(1)} h · milestone ≤ ${col.next(s)} ${((reached - t0) / 3600e3).toFixed(1)} h`);
    if (reached === Infinity && (last || t0 - this.triedAt < RETRY_SHARE * this.tryMs)) return;
    this.triedAt = t0;
    this.trying = before;
    col.attempting = true;
    col.giveUp = t0 + (reached === Infinity ? this.tryMs : GIVE_UP_SHARE * (reached - t0));
  }

  /** Whether a copy that enters the Incrementyverse now outgrows the Doubler cost within the preview. */
  portal(): boolean {
    const { s } = this.owner;
    if (!canEnterVerse(s)) return false;
    if (this.preview) return true;
    if (s.playedMs < this.portalAt) return false;
    this.portalAt = s.playedMs + PORTAL_RETRY_MS;
    const p = this.owner.fork();
    p.foresight.preview = true;
    const ok = p.until((x) => hadFunction(x, VERSE_ESCAPE), s.playedMs + PORTAL_PREVIEW_MS) < Infinity;
    this.owner.journal.note(s.playedMs, "portal", `${ok ? "enter" : "wait"} at level ${topLevel(s)}`);
    return ok;
  }

  /** Returns whether one of the next three Factor Boosts raises Cardinals per second. */
  keep(): boolean {
    const { s } = this.owner;
    if (this.kept.boosts === s.boosts || s.playedMs - this.kept.at < KEEP_MS) return this.kept.keep;
    const now = s.collapse.maxCard.toNumber() / s.collapse.seconds;
    const p = this.owner.fork();
    p.collapsing.hold = true;
    let keep = false;
    for (let k = 1; k <= AHEAD_BOOSTS && !keep; k++) {
      if (p.until((x) => x.boosts >= s.boosts + k, s.playedMs + Math.min(HORIZON_MS, Math.max(KEEP_HORIZON_MS, s.playedMs - this.cycleAt))) === Infinity) break;
      ratchetCardinals(p.s);
      keep = p.s.collapse.maxCard.toNumber() / p.s.collapse.seconds > now;
    }
    this.kept = { boosts: s.boosts, at: s.playedMs, keep };
    return keep;
  }

  /** Whether lookahead chooses Challenges, until the Singularity unlocks. */
  foresees(): boolean {
    return this.owner.lookahead && !has(this.owner.s, KEY_UPGRADES.singularity);
  }

  /** Equips the main-run build that reaches the next Factor Boost first. */
  build(): void {
    const { s } = this.owner;
    if (s.challenge !== 0 || !s.boostUnlocked || s.boosts + 1 >= this.owner.collapsing.cap(s)) return;
    const boosts = s.boosts;
    const forks = nearBuilds(this.owner.loadout.main).map((list) => {
      const p = this.owner.fork();
      p.loadout.main = list;
      p.loadout.equip(p.s, 0);
      return { list, p };
    });
    const t0 = s.playedMs;
    for (let chunk = CHUNK_MS, t = t0 + chunk; t <= t0 + HORIZON_MS; chunk = Math.min(2 * chunk, MAX_CHUNK_MS), t += chunk) {
      let best: { list: readonly number[]; at: number } | null = null;
      for (const f of forks) {
        const at = f.p.until((x) => x.boosts > boosts, t);
        if (at < Infinity && (!best || at < best.at)) best = { list: f.list, at };
      }
      if (best) {
        if (best.list !== this.owner.loadout.main) {
          this.owner.journal.note(s.playedMs, "build", `${best.list.join(",")} · boost in ${((best.at - t0) / 3600e3).toFixed(2)} h`);
          this.recording.push({ boosts: s.boosts, c: 0, list: best.list, ms: 0 });
        }
        this.owner.loadout.main = best.list;
        this.owner.loadout.equip(s, 0);
        return;
      }
    }
  }

  /** Enters the Challenge whose completion and the next Factor Boost end soonest, if any. */
  plan(): boolean {
    const { s } = this.owner;
    const capped = s.boosts >= this.owner.collapsing.cap(s);
    this.planAt = s.playedMs + (capped ? REPLAN_MS : Math.min(REPLAN_MS, Math.max(MIN_REPLAN_MS, this.cycleMs / 4)));
    const q = this.queued;
    this.queued = null;
    if (q && s.boosts > q.boosts && canEnter(s, q.c)) {
      this.owner.journal.note(s.playedMs, "plan", `Challenge ${q.c} as planned`);
      if (this.owner.challenges.commit(s, q.c, s.playedMs + HORIZON_MS, q.list)) {
        this.recording.push({ ...q, boosts: s.boosts });
        return true;
      }
    }
    const boosts = s.boosts;
    const t0 = s.playedMs;
    const urgent = GATES.some((u) => !has(s, u) && boosters(s) + spentBoosters(s) >= UPGRADES[u - 1].cost && completionSum(s) < (UPGRADES[u - 1].completions ?? 0)) || (s.boosts >= COLLAPSE.bhoBoosts && milestone(s, TIER_3));
    const trials: Trial[] = [];
    for (const c of CHALLENGE_IDS) {
      if (!canEnter(s, c) || !this.owner.challenges.retry(s, c)) continue;
      for (const list of CHALLENGE_BUILDS[c] ?? []) {
        const p = this.owner.fork(c, list);
        if (p.s.challenge === c) trials.push({ c, list, p, at: Infinity });
      }
    }
    if (trials.length === 0) return false;
    const main = this.owner.fork();
    const boosted = (x: State): boolean => x.boosts > boosts || (capped && x.collapse.peak);
    const completed = (c: number) => (x: State): boolean => x.completions[c - 1] > s.completions[c - 1];
    let boostAt = Infinity;
    let horizon = capped ? Math.min(t0 + ATTEMPT_HORIZON_MS, Math.max(t0 + CHUNK_MS, this.owner.collapsing.giveUp)) : t0 + HORIZON_MS;
    for (let chunk = CHUNK_MS, t = t0 + chunk; ; chunk = Math.min(2 * chunk, MAX_CHUNK_MS), t += chunk) {
      const end = Math.min(t, horizon);
      if (boostAt === Infinity) {
        boostAt = main.until(boosted, end);
        if (!urgent) horizon = Math.min(horizon, boostAt);
      }
      for (const x of trials) {
        if (x.at !== Infinity || trials.some((y) => y.c === x.c && y.at < Infinity)) continue;
        x.at = x.p.until(completed(x.c), end);
      }
      if (end >= horizon || new Set(trials.filter((x) => x.at < Infinity).map((x) => x.c)).size >= ENOUGH) break;
    }
    const ready = trials.filter((x) => x.at <= horizon && !trials.some((y) => y.c === x.c && y.at < x.at)).sort((a, b) => a.at - b.at);
    if (ready.length === 0) return false;
    let pick: Trial | null = ready[0];
    let later: Trial | null = null;
    if (boostAt < Infinity && !urgent && pick.at - t0 > QUICK_MS) {
      let best = Infinity;
      pick = null;
      for (const x of ready) {
        const after = x.p.until(boosted, Math.min(best, t0 + 2 * HORIZON_MS));
        if (after < best) {
          best = after;
          pick = x;
        }
        const first = main.fork(x.c, x.list);
        if (first.s.challenge !== x.c) continue;
        const then = first.until(completed(x.c), Math.min(best, t0 + 2 * HORIZON_MS));
        if (then < best) {
          best = then;
          pick = null;
          later = x;
        }
      }
    }
    if (!pick) {
      if (later) this.queued = { boosts, c: later.c, list: later.list, ms: later.at - t0 };
      return false;
    }
    this.owner.journal.note(s.playedMs, "plan", `Challenge ${pick.c} · ${ready.map((x) => `C${x.c} ${((x.at - t0) / 3600e3).toFixed(2)} h`).join(" · ")} · boost ${((boostAt - t0) / 3600e3).toFixed(2)} h`);
    if (!this.owner.challenges.commit(s, pick.c, s.playedMs + 1.5 * (pick.at - t0) + 1800e3, pick.list)) return false;
    this.recording.push({ boosts: s.boosts, c: pick.c, list: pick.list, ms: pick.at - t0 });
    return true;
  }
}
