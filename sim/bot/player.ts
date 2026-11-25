import { COLLAPSE, CORE, KEY_UPGRADES, UPGRADES } from "../../src/config";
import { canBoost, canEnter, canMaximize, factorBoost, factorShift, markup, maxAll, maximize, ratchetCardinals, successor } from "../../src/game/actions";
import { austere, base, boosters, hadFunction, inChal, milestone, sluggish, canMarkup, completionSum, has, markupGain, passiveOp, shiftAllowed, shiftCost, spentBoosters, tier1Mult } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { nextPuzzle } from "../../src/game/puzzles";
import { offline, play } from "../../src/game/tick";
import { canEnterVerse } from "../../src/game/verse";
import { duelAll } from "./arena";
import { Challenges } from "./challenges";
import { CollapsePolicy } from "./collapse";
import { ACTIVE, type Habits } from "./habits";
import { IncrementyPolicy } from "./incrementy";
import { OmegaPolicy } from "./omega";
import { SingularityPolicy } from "./singularity";
import { VersePolicy } from "./verse";
import { Journal, clock } from "./journal";
import { CHALLENGE_BUILDS, Loadout, nearBuilds } from "./loadouts";
import { PLANNERS, TreePolicy } from "./tree";

const DT = 50;
const FORK_DT = 250;
const VERSE_DT = 250;
const LATE_DT = 250;
const PORTAL_PREVIEW_MS = 4 * 3600e3;
const PORTAL_RETRY_MS = 12 * 3600e3;
/** The Function a running Incrementyverse buys once Doublers outgrow their cost. */
const VERSE_ESCAPE = 113;
const BURST_MS = 2000;
const NEAR_PSI_S = 7200;
const MIN_GAIN = 100;
const NOTED_BOOSTS = 30;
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
const TIER_3 = 12;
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

/** A simulated player that sees what the interface shows and acts at human speed. */
export class Player {
  readonly s: State;
  readonly journal: Journal;
  private readonly loadout = new Loadout();
  private readonly challenges: Challenges;
  private readonly collapsing: CollapsePolicy;
  private readonly incrementy: IncrementyPolicy;
  private readonly singularity: SingularityPolicy;
  private readonly omega: OmegaPolicy;
  private readonly verse: VersePolicy;
  private readonly tree: TreePolicy;
  private nextSolve: number;
  private carry = 0;
  private wall = 0;
  private nextGlance = 0;
  private nextDuel = 0;
  private awakeUntil: number;
  private collapses = 0;
  private seenBoosts = 0;
  private seenShifts = 0;
  private boostedAt = 0;
  private plateau = { gain: 0, since: 0, last: 0 };
  private planAt = 0;
  private queued: Step | null = null;
  private script: readonly Step[] = [];
  private scriptAt = 0;
  private recording: Step[] = [];
  private kept = { boosts: -1, at: -Infinity, keep: false };
  private triedAt = -Infinity;
  private previewAt = -Infinity;
  private preview = false;
  private tryMs = FIRST_TRY_MS;
  private trying = -1;
  private cycleAt = -Infinity;
  private cycleMs = Infinity;
  private lastCap = Infinity;
  private manual = true;
  private dt = DT;
  private portalAt = -Infinity;

  constructor(
    private readonly habits: Habits = ACTIVE,
    echo = false,
    start: State = fresh(),
    private readonly lookahead = true,
  ) {
    this.s = start;
    start.settings.perks.autoMarkup = false;
    start.settings.perks.autoShift = false;
    this.seenBoosts = start.boosts;
    this.seenShifts = start.best.shifts;
    this.journal = new Journal(echo);
    this.challenges = new Challenges(this.loadout, this.journal);
    this.collapsing = new CollapsePolicy(this.journal);
    this.incrementy = new IncrementyPolicy();
    this.singularity = new SingularityPolicy(this.journal);
    this.omega = new OmegaPolicy(this.journal, this.singularity, Math.max(1, Math.round((habits.clicksPerSecond * habits.glanceMs) / 1000)));
    this.verse = new VersePolicy(this.journal, Math.max(1, Math.round((habits.clicksPerSecond * habits.glanceMs) / 1000)));
    const planner = PLANNERS[habits.plan];
    if (!planner) throw new Error(`unknown plan ${habits.plan}`);
    this.tree = new TreePolicy(planner, this.journal);
    this.nextSolve = start.playedMs + habits.puzzleMs;
    this.awakeUntil = start.playedMs + habits.awakeMs;
  }

  run(hours: number): this {
    const end = this.s.playedMs + hours * 3600e3;
    while (this.s.playedMs < end && !this.verse.ended) this.step();
    return this;
  }

  private step(): void {
    const s = this.s;
    if (s.playedMs >= this.awakeUntil) this.sleep();
    play(s, this.dt);
    this.wall += this.dt;
    s.lastTick = this.wall;
    this.click();
    this.watch();
    if (s.playedMs < this.nextGlance) return;
    this.nextGlance = s.playedMs + this.habits.glanceMs;
    this.decide();
    this.manual = s.succAuto * tier1Mult(s) < this.habits.clicksPerSecond;
  }

  private sleep(): void {
    const s = this.s;
    this.wall += this.habits.sleepMs;
    const before = s.playedMs;
    offline(s, this.wall);
    this.journal.note(s.playedMs, "sleep", `${((s.playedMs - before) / 3600e3).toFixed(1)} h offline`);
    this.awakeUntil = s.playedMs + this.habits.awakeMs;
  }

  private click(): void {
    const s = this.s;
    const cps = this.habits.clicksPerSecond;
    this.carry += (this.dt / 1000) * cps;
    const clicks = Math.floor(this.carry);
    this.carry -= clicks;
    if (this.manual) {
      for (let i = 0; i < clicks; i++) if (!(canMaximize(s) && maximize(s))) successor(s, true);
    } else if (s.limAuto === 0 && canMaximize(s)) maximize(s);
  }

  private watch(): void {
    const s = this.s;
    if (!s.boostUnlocked && s.shifts > this.seenShifts) this.journal.first(s.playedMs, `shift ${s.shifts}`, `${CORE.startBase - s.shifts} base`);
    this.seenShifts = s.shifts;
    if (s.boosts > this.seenBoosts) {
      if (s.boosts <= NOTED_BOOSTS) this.journal.first(s.playedMs, `boost ${s.boosts}`);
      this.challenges.pace(s.gameMs - this.boostedAt, s.collapse.unlocked);
      this.boostedAt = s.gameMs;
      if (this.foresees() && s.boosts < COLLAPSE.bhoBoosts) {
        this.planAt = 0;
        if (!milestone(s, TIER_3)) this.build();
      }
    }
    this.seenBoosts = s.boosts;
  }

  private decide(): void {
    const s = this.s;
    if (s.playedMs >= this.nextDuel) {
      this.nextDuel = s.playedMs + this.habits.duelEveryMs;
      this.duel();
    }
    this.solve();
    this.tree.step(s);
    if ((s.verse.active || this.portal()) && this.verse.step(s)) {
      this.dt = VERSE_DT;
      return;
    }
    if (this.dt === DT && has(s, KEY_UPGRADES.singularity)) this.dt = LATE_DT;
    if (this.incrementy.step(s)) this.planAt = 0;
    const farmed = this.singularity.farming;
    this.singularity.step(s);
    if (farmed && !this.singularity.farming) this.planAt = 0;
    if (this.singularity.farming) return;
    if (this.omega.step(s)) return;
    if (this.collapsing.first(s)) return this.restart();
    if (s.collapse.unlocked) {
      this.collapsing.spend(s);
      this.collapsing.settled = !this.singularity.pending;
      if (this.collapsing.decide(s, this.collapses, () => this.keep())) {
        this.collapses++;
        return this.restart();
      }
    }
    if (this.challenges.step(s)) {
      if (!this.challenges.active) this.planAt = 0;
      return;
    }
    if (this.foresees() && s.challenge === 0 && s.playedMs >= this.planAt && this.plan()) return;
    if (!this.lookahead && s.challenge === 0 && this.follow()) return;
    if (s.boostUnlocked) this.loadout.buy(s);
    if (s.boosts >= COLLAPSE.bhoBoosts && milestone(s, TIER_3)) this.loadout.bulk(s);
    const cap = this.collapsing.cap(s);
    if (cap !== this.lastCap) {
      this.lastCap = cap;
      this.planAt = 0;
    }
    s.settings.bulkBoost = cap === Infinity;
    s.autoMarkup = !(inChal(s, 6) && passiveOp(s) > 0 && tier1Mult(s) <= COLLAPSE.idleTier1);
    s.collapse.autoBoost = s.boosts < cap;
    if (canBoost(s) && s.boosts < cap) {
      this.duel();
      factorBoost(s);
      return;
    }
    if (s.op >= shiftCost(s) && shiftAllowed(s)) {
      factorShift(s);
      return;
    }
    maxAll(s);
    this.markup();
  }

  /** Replays recorded builds and Challenges at their Factor Boost counts; true when entering one. */
  private follow(): boolean {
    const s = this.s;
    while (this.scriptAt < this.script.length && this.script[this.scriptAt].boosts <= s.boosts) {
      const step = this.script[this.scriptAt++];
      if (step.c === 0) {
        this.loadout.main = step.list;
        this.loadout.equip(s, 0);
      } else if (this.challenges.commit(s, step.c, s.playedMs + 2 * step.ms + 1800e3, step.list)) return true;
    }
    return false;
  }

  /** Decides by preview or doubling tries whether this Collapse attempts the next Sluggish Milestone. */
  private chooseAttempt(): void {
    const s = this.s;
    const col = this.collapsing;
    this.cycleMs = s.playedMs - this.cycleAt;
    this.cycleAt = s.playedMs;
    if (this.trying >= 0 && sluggish(s) > this.trying) {
      this.tryMs = FIRST_TRY_MS;
      this.triedAt = -Infinity;
    } else if (this.trying >= 0) this.tryMs = Math.min(2 * this.tryMs, LAST_TRY_MS);
    this.trying = -1;
    col.attempting = false;
    col.giveUp = Infinity;
    if (!this.lookahead || this.preview || col.next(s) === Infinity || this.cycleMs === Infinity) return;
    const run = (attempt: boolean, look = false): Player => {
      const p = this.fork(0, undefined, look);
      p.preview = true;
      p.script = this.script;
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
    this.journal.note(s.playedMs, "cycle", `normal ${((plain - t0) / 3600e3).toFixed(1)} h · milestone ≤ ${col.next(s)} ${((reached - t0) / 3600e3).toFixed(1)} h`);
    if (reached === Infinity && (last || t0 - this.triedAt < RETRY_SHARE * this.tryMs)) return;
    this.triedAt = t0;
    this.trying = before;
    col.attempting = true;
    col.giveUp = t0 + (reached === Infinity ? this.tryMs : GIVE_UP_SHARE * (reached - t0));
  }

  /** Whether a copy that enters the Incrementyverse now outgrows the Doubler cost within the preview. */
  private portal(): boolean {
    const s = this.s;
    if (!canEnterVerse(s)) return false;
    if (this.preview) return true;
    if (s.playedMs < this.portalAt) return false;
    this.portalAt = s.playedMs + PORTAL_RETRY_MS;
    const p = this.fork();
    p.preview = true;
    const ok = p.until((x) => hadFunction(x, VERSE_ESCAPE), s.playedMs + PORTAL_PREVIEW_MS) < Infinity;
    this.journal.note(s.playedMs, "portal", `${ok ? "enter" : "wait"} at level ${s.sing.dm + s.sing.nw + s.manifolds + 1}`);
    return ok;
  }

  /** Returns whether one of the next three Factor Boosts raises Cardinals per second. */
  private keep(): boolean {
    const s = this.s;
    if (this.kept.boosts === s.boosts || s.playedMs - this.kept.at < KEEP_MS) return this.kept.keep;
    const now = s.collapse.maxCard.toNumber() / s.collapse.seconds;
    const p = this.fork();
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
  private foresees(): boolean {
    return this.lookahead && !has(this.s, KEY_UPGRADES.singularity);
  }

  /** Runs until the condition holds or end; returns when it held, or Infinity. */
  until(done: (s: State) => boolean, end: number): number {
    const s = this.s;
    while (s.playedMs < end) {
      if (done(s)) return s.playedMs;
      this.step();
    }
    return done(s) ? s.playedMs : Infinity;
  }

  /** Copies the player without Arena or puzzles, optionally inside Challenge c or with lookahead. */
  private fork(c = 0, list?: readonly number[], look = false): Player {
    const p = new Player({ ...this.habits, arena: false, puzzleMs: Infinity, plan: "root" }, false, deserialize(serialize(this.s)), look);
    p.wall = this.wall;
    p.awakeUntil = this.awakeUntil;
    p.dt = FORK_DT;
    p.loadout.main = this.loadout.main;
    p.collapsing.attempting = this.collapsing.attempting;
    p.collapsing.giveUp = this.collapsing.giveUp;
    if (c > 0) p.challenges.commit(p.s, c, Infinity, list);
    return p;
  }

  /** Equips the main-run build that reaches the next Factor Boost first. */
  private build(): void {
    const s = this.s;
    if (s.challenge !== 0 || !s.boostUnlocked || s.boosts + 1 >= this.collapsing.cap(s)) return;
    const boosts = s.boosts;
    const forks = nearBuilds(this.loadout.main).map((list) => {
      const p = this.fork();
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
        if (best.list !== this.loadout.main) {
          this.journal.note(s.playedMs, "build", `${best.list.join(",")} · boost in ${((best.at - t0) / 3600e3).toFixed(2)} h`);
          this.recording.push({ boosts: s.boosts, c: 0, list: best.list, ms: 0 });
        }
        this.loadout.main = best.list;
        this.loadout.equip(s, 0);
        return;
      }
    }
  }

  /** Enters the Challenge whose completion and the next Factor Boost end soonest, if any. */
  private plan(): boolean {
    const s = this.s;
    const capped = s.boosts >= this.collapsing.cap(s);
    this.planAt = s.playedMs + (capped ? REPLAN_MS : Math.min(REPLAN_MS, Math.max(MIN_REPLAN_MS, this.cycleMs / 4)));
    const q = this.queued;
    this.queued = null;
    if (q && s.boosts > q.boosts && canEnter(s, q.c)) {
      this.journal.note(s.playedMs, "plan", `Challenge ${q.c} as planned`);
      if (this.challenges.commit(s, q.c, s.playedMs + HORIZON_MS, q.list)) {
        this.recording.push({ ...q, boosts: s.boosts });
        return true;
      }
    }
    const boosts = s.boosts;
    const t0 = s.playedMs;
    const urgent = GATES.some((u) => !has(s, u) && boosters(s) + spentBoosters(s) >= UPGRADES[u - 1].cost && completionSum(s) < (UPGRADES[u - 1].completions ?? 0)) || (s.boosts >= COLLAPSE.bhoBoosts && milestone(s, TIER_3));
    const trials: Trial[] = [];
    for (const c of CHALLENGE_IDS) {
      if (!canEnter(s, c) || !this.challenges.retry(s, c)) continue;
      for (const list of CHALLENGE_BUILDS[c] ?? []) {
        const p = this.fork(c, list);
        if (p.s.challenge === c) trials.push({ c, list, p, at: Infinity });
      }
    }
    if (trials.length === 0) return false;
    const main = this.fork();
    const boosted = (x: State): boolean => x.boosts > boosts || (capped && x.collapse.peak);
    const completed = (c: number) => (x: State): boolean => x.completions[c - 1] > s.completions[c - 1];
    let boostAt = Infinity;
    let horizon = capped ? Math.min(t0 + ATTEMPT_HORIZON_MS, Math.max(t0 + CHUNK_MS, this.collapsing.giveUp)) : t0 + HORIZON_MS;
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
    this.journal.note(s.playedMs, "plan", `Challenge ${pick.c} · ${ready.map((x) => `C${x.c} ${((x.at - t0) / 3600e3).toFixed(2)} h`).join(" · ")} · boost ${((boostAt - t0) / 3600e3).toFixed(2)} h`);
    if (!this.challenges.commit(s, pick.c, s.playedMs + 1.5 * (pick.at - t0) + 1800e3, pick.list)) return false;
    this.recording.push({ boosts: s.boosts, c: pick.c, list: pick.list, ms: pick.at - t0 });
    return true;
  }

  /** Solves the next open puzzle once per puzzle interval. */
  private solve(): void {
    const s = this.s;
    if (s.playedMs < this.nextSolve) return;
    const next = nextPuzzle(s);
    if (!next) return;
    s.puzzles.push(next.id);
    this.nextSolve = s.playedMs + this.habits.puzzleMs;
    this.journal.note(s.playedMs, "puzzle", next.id);
  }

  private duel(): void {
    if (this.habits.arena) duelAll(this.s, this.journal, this.habits.tuned);
  }

  private restart(): void {
    this.planAt = 0;
    this.challenges.forget();
    this.loadout.equip(this.s, 0);
    this.seenBoosts = this.s.boosts;
    this.script = this.recording;
    this.recording = [];
    this.scriptAt = 0;
    this.chooseAttempt();
  }

  private markup(): void {
    const s = this.s;
    if (!canMarkup(s)) return;
    const gain = markupGain(s);
    const p = this.plateau;
    if (gain > p.gain * 1.01) {
      p.gain = gain;
      p.since = s.gameMs;
    }
    const stalled = s.gameMs - p.since > BURST_MS && gain >= MIN_GAIN;
    if (this.nearPsi()) return;
    const ready = austere(s) ? (gain >= Math.max(MIN_GAIN, 2 * p.last) || stalled) && (gain >= s.op || passiveOp(s) === 0) : (shiftAllowed(s) && gain + s.op >= shiftCost(s)) || gain >= Math.max(MIN_GAIN, s.op);
    if (!ready && s.op < CORE.overflowOp) return;
    p.gain = 0;
    p.since = s.gameMs;
    p.last = gain;
    if (s.op < CORE.overflowOp) this.duel();
    markup(s);
    this.journal.first(s.playedMs, "markup");
  }

  /** Whether the ordinal reaches ω^ω^ω at base 3 soon enough to skip Markups. */
  private nearPsi(): boolean {
    const s = this.s;
    if (s.op >= CORE.overflowOp || s.ord >= CORE.epsilonOrd || base(s) > 3 || inChal(s, 1)) return false;
    const rate = s.succAuto * tier1Mult(s);
    return rate > 0 && (CORE.epsilonOrd - s.ord) / rate < NEAR_PSI_S;
  }

  /** Lists the first time each milestone happened. */
  report(): string {
    const rows = [...this.journal.firsts].map(([key, ms]) => `${clock(ms)}  ${key}`);
    const s = this.s;
    rows.push(`${clock(s.playedMs)}  end · boosts ${s.boosts} · completions [${s.completions.join(",")}] · collapses ${this.collapses} · Cardinals ${s.collapse.cardinals}`);
    return rows.join("\n");
  }
}
