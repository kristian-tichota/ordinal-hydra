import { CORE } from "../../src/config";
import { canBoost, canMaximize, factorBoost, factorShift, markup, maxAll, maximize, successor } from "../../src/game/actions";
import { austere, canMarkup, markupGain, shiftAllowed, shiftCost, tier1Mult } from "../../src/game/rules";
import { type State, fresh } from "../../src/game/state";
import { nextPuzzle } from "../../src/game/puzzles";
import { offline, play } from "../../src/game/tick";
import { duelAll } from "./arena";
import { Challenges } from "./challenges";
import { CollapsePolicy } from "./collapse";
import { ACTIVE, type Habits } from "./habits";
import { IncrementyPolicy } from "./incrementy";
import { OmegaPolicy } from "./omega";
import { SingularityPolicy } from "./singularity";
import { VersePolicy } from "./verse";
import { Journal, clock } from "./journal";
import { Loadout } from "./loadouts";
import { PLANNERS, TreePolicy } from "./tree";

const DT = 50;
const FLAT_MS = 5000;
const MIN_GAIN = 100;
const NOTED_BOOSTS = 30;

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

  constructor(
    private readonly habits: Habits = ACTIVE,
    echo = false,
    start: State = fresh(),
  ) {
    this.s = start;
    start.settings.perks.autoMarkup = false;
    start.settings.perks.autoShift = false;
    this.seenBoosts = start.boosts;
    this.seenShifts = start.best.shifts;
    this.journal = new Journal(echo);
    this.challenges = new Challenges(this.loadout, this.journal);
    this.collapsing = new CollapsePolicy(this.journal);
    this.incrementy = new IncrementyPolicy(this.journal);
    this.singularity = new SingularityPolicy(this.journal);
    this.omega = new OmegaPolicy(this.journal);
    this.verse = new VersePolicy(this.journal);
    const planner = PLANNERS[habits.plan];
    if (!planner) throw new Error(`unknown plan ${habits.plan}`);
    this.tree = new TreePolicy(planner, this.journal);
    this.nextSolve = start.playedMs + habits.puzzleMs;
    this.awakeUntil = habits.awakeMs;
  }

  run(hours: number): this {
    const end = this.s.playedMs + hours * 3600e3;
    while (this.s.playedMs < end) this.step();
    return this;
  }

  private step(): void {
    const s = this.s;
    if (s.playedMs >= this.awakeUntil) this.sleep();
    play(s, DT);
    this.wall += DT;
    s.lastTick = this.wall;
    this.click();
    this.watch();
    if (s.playedMs < this.nextGlance) return;
    this.nextGlance = s.playedMs + this.habits.glanceMs;
    this.decide();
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
    this.carry += (DT / 1000) * cps;
    const clicks = Math.floor(this.carry);
    this.carry -= clicks;
    if (s.succAuto * tier1Mult(s) < cps) {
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
      if (!this.challenges.active && s.challenge === 0) this.challenges.next(s);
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
    this.incrementy.step(s);
    this.singularity.step(s);
    if (this.verse.step(s) || this.singularity.farming) return;
    if (this.omega.step(s)) return;
    if (this.collapsing.first(s)) return this.restart();
    if (s.collapse.unlocked) {
      this.collapsing.spend(s);
      if (this.collapsing.decide(s, this.collapses)) {
        this.collapses++;
        return this.restart();
      }
    }
    if (this.challenges.step(s)) return;
    if (s.boostUnlocked) this.loadout.buy(s);
    if (canBoost(s)) {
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
    this.challenges.forget();
    this.loadout.equip(this.s, 0);
    this.seenBoosts = this.s.boosts;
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
    const flat = s.gameMs - p.since > FLAT_MS && gain > p.last;
    const ready = austere(s) ? gain >= Math.max(MIN_GAIN, 2 * p.last) || flat : gain + s.op >= shiftCost(s) || gain >= Math.max(MIN_GAIN, s.op);
    if (!ready && s.op < CORE.overflowOp) return;
    p.gain = 0;
    p.since = s.gameMs;
    p.last = gain;
    if (s.op < CORE.overflowOp) this.duel();
    markup(s);
    this.journal.first(s.playedMs, "markup");
  }

  /** Lists the first time each milestone happened. */
  report(): string {
    const rows = [...this.journal.firsts].map(([key, ms]) => `${clock(ms)}  ${key}`);
    const s = this.s;
    rows.push(`${clock(s.playedMs)}  end · boosts ${s.boosts} · completions [${s.completions.join(",")}] · collapses ${this.collapses} · Cardinals ${s.collapse.cardinals}`);
    return rows.join("\n");
  }
}
