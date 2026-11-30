import { COLLAPSE, CORE, KEY_UPGRADES } from "../../src/config";
import { canBoost, canMaximize, factorBoost, factorShift, markup, maxAll, maximize, successor } from "../../src/game/actions";
import { austere, base, canMarkup, has, inChal, markupGain, milestone, passiveOp, shiftAllowed, shiftCost, tier1Mult } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { nextPuzzle } from "../../src/game/puzzles";
import { offline, play } from "../../src/game/tick";
import { duelAll } from "./arena";
import { Challenges } from "./challenges";
import { CollapsePolicy } from "./collapse";
import { Foresight } from "./foresight";
import { ACTIVE, type Habits } from "./habits";
import { IncrementyPolicy } from "./incrementy";
import { OmegaPolicy } from "./omega";
import { SingularityPolicy } from "./singularity";
import { VersePolicy } from "./verse";
import { Journal, clock } from "./journal";
import { Loadout, listAt, listId } from "./loadouts";
import { BURST_MS, MIN_GAIN, TIER_3 } from "./shared";
import { TreePolicy, plannerOf } from "./tree";

const DT = 50;
const FORK_DT = 250;
const VERSE_DT = 250;
const LATE_DT = 250;
const NEAR_PSI_S = 7200;
const NOTED_BOOSTS = 30;

/** What a fork copies from a player, as plain data a worker thread can rebuild. */
export interface Seed {
  habits: Habits;
  state: string;
  wall: number;
  awakeUntil: number;
  main: number;
  attempting: boolean;
  giveUp: number;
}

/** A simulated player that sees what the interface shows and acts at human speed. */
export class Player {
  readonly s: State;
  readonly journal: Journal;
  readonly loadout = new Loadout();
  readonly challenges: Challenges;
  readonly collapsing: CollapsePolicy;
  readonly foresight = new Foresight(this);
  collapses = 0;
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
  private seenBoosts = 0;
  private seenShifts = 0;
  private boostedAt = 0;
  private plateau = { gain: 0, since: 0, last: 0 };
  private lastCap = Infinity;
  private manual = true;
  private dt = DT;

  constructor(
    private readonly habits: Habits = ACTIVE,
    echo = false,
    start: State = fresh(),
    readonly lookahead = true,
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
    this.omega = new OmegaPolicy(this.journal, this.singularity, Math.max(1, Math.round((habits.clicksPerSecond * habits.glanceMs) / 1000)), this.collapsing);
    this.verse = new VersePolicy(this.journal, Math.max(1, Math.round((habits.clicksPerSecond * habits.glanceMs) / 1000)));
    this.tree = new TreePolicy(plannerOf(habits.plan), this.journal);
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
      if (this.foresight.foresees() && s.boosts < COLLAPSE.bhoBoosts) {
        this.foresight.planAt = 0;
        if (!milestone(s, TIER_3)) this.foresight.build();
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
    if (this.verse.step(s)) {
      this.dt = VERSE_DT;
      return;
    }
    if (this.dt === DT && has(s, KEY_UPGRADES.singularity)) this.dt = LATE_DT;
    if (this.incrementy.step(s)) this.foresight.planAt = 0;
    const farmed = this.singularity.farming;
    this.singularity.step(s);
    if (farmed && !this.singularity.farming) this.foresight.planAt = 0;
    if (this.singularity.farming) return;
    if (this.omega.step(s)) return;
    if (this.collapsing.first(s)) return this.restart();
    if (s.collapse.unlocked) {
      this.collapsing.spend(s);
      this.collapsing.settled = !this.singularity.pending;
      if (this.collapsing.decide(s, this.collapses, () => this.foresight.keep())) {
        this.collapses++;
        return this.restart();
      }
    }
    if (this.challenges.step(s)) {
      if (!this.challenges.active) this.foresight.planAt = 0;
      return;
    }
    if (this.foresight.foresees() && s.challenge === 0 && s.playedMs >= this.foresight.planAt && this.foresight.plan()) return;
    if (!this.lookahead && s.challenge === 0 && this.foresight.follow()) return;
    if (s.boostUnlocked) this.loadout.buy(s);
    if (s.boosts >= COLLAPSE.bhoBoosts && milestone(s, TIER_3)) this.loadout.bulk(s);
    const cap = this.collapsing.cap(s);
    if (cap !== this.lastCap) {
      this.lastCap = cap;
      this.foresight.planAt = 0;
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
  fork(c = 0, list?: readonly number[], look = false): Player {
    return Player.sprout(this.seed(), c, list, look);
  }

  /** Returns what a fork starts from. */
  seed(): Seed {
    const { attempting, giveUp } = this.collapsing;
    return { habits: { ...this.habits, arena: false, puzzleMs: Infinity, plan: "root" }, state: serialize(this.s), wall: this.wall, awakeUntil: this.awakeUntil, main: listId(this.loadout.main), attempting, giveUp };
  }

  /** Builds a fork from a seed, optionally inside Challenge c or with lookahead. */
  static sprout(seed: Seed, c = 0, list?: readonly number[], look = false): Player {
    const p = new Player({ ...seed.habits }, false, deserialize(seed.state), look);
    p.wall = seed.wall;
    p.awakeUntil = seed.awakeUntil;
    p.dt = FORK_DT;
    p.loadout.main = listAt(seed.main);
    p.collapsing.attempting = seed.attempting;
    p.collapsing.giveUp = seed.giveUp;
    if (c > 0) p.challenges.commit(p.s, c, Infinity, list);
    return p;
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
    this.foresight.planAt = 0;
    this.challenges.forget();
    this.loadout.equip(this.s, 0);
    this.seenBoosts = this.s.boosts;
    this.foresight.restart();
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
