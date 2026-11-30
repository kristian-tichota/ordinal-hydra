import { BASELESS, SINGULARITY } from "../../src/config";
import { buyUpgrade, canEnter, canMaximize, enterChallenge, exitChallenge, factorShift, markup, maxAll, maximize, successor } from "../../src/game/actions";
import { enterOmega, exitOmega, omegaOpen } from "../../src/game/omega";
import { darkCost } from "../../src/game/singularity";
import { portalOpen } from "../../src/game/verse";
import { EIGHT, NINE, base, baselessLevel, canMarkup, eightCapOrd, has, hasFunction, markupGain, omegaComp, omegaSum, shiftAllowed, shiftCost, shiftCostAt, upgradeCost } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { type CollapsePolicy, harvestDue } from "./collapse";
import type { Journal } from "./journal";
import { darkLog } from "./eight";
import { CHEAP_BOOSTS, DEEP_SHIFTS, GROWTH, WIDE_FUNCTION, WIDE_SHIFTS, endgame, span, topLevel } from "./shared";
import type { SingularityPolicy } from "./singularity";

const FOUR = 4;
const WARM_MS = 20_000;
const WAIT_MS = 15 * 60_000;
const CLIMB_SLACK = 2;
const CLIMB_RETRY_MS = 24 * 3600e3;
const BUILD_MS = 2 * 3600e3;
const BUILD_WINDOW_MS = 10 * 60_000;
const BUILD_GROWTH = 1.2;
const EIGHT_MS = 2 * 3600e3;
const EIGHT_WARM_MS = 2 * 60_000;
const STALE_MS = 30 * 60_000;
const STALE_LOG = 0.1;
const RETRY_MS = 4 * 3600e3;
const LONG_RETRY_MS = 48 * 3600e3;
const FRESH_S = 300;
const FIRST_PAIR = [1, 2];
const DARK_PAIR = [1, 8];
const SEVEN_PAIR = [7, 8];
/** Decrementy that earns Superliminal with Challenges 7 and 8. */
const SUPERLIMINAL = 1e100;
const SUBLIMINAL_ID = 86;
const SUPERLIMINAL_ID = 87;
const STALL_MS = 60_000;
/** Booster upgrades for Omega Challenge 1 with Challenge 8, the Dynamic Factor square first. */
const DARK_UPGRADES = [1, 5, 9, 13, 2, 3, 6, 7, 11, 14, 15, 19, 23];
/** Challenge 7 adds Challenges 3 to 5, so base 5 below 1e270 OP comes first. */
const SEVEN_UPGRADES = [2, 6, 10, ...DARK_UPGRADES];
const DYNAMIC_PATH = [1, 5, 9, 13];
const DYNAMIC = 13;
/** Omega Challenge 1 completions that give 13 Challenge 8 completions and so Function 51. */
const BASELESS_OMEGA = 2.85;
/** Markup OP at the base 4 cap relative to the wide base 5 cap. */
const WIDE_DROP = 1e-10;
const DARK_MS = 24 * 3600e3;
/** Longest decrementy run, across its farm segments. */
const DARK_TOTAL_MS = 7 * 24 * 3600e3;
/** Longest farm while the Incrementyverse waits for more Dark Manifold and ℵω levels. */
const PORTAL_FARM_MS = 3 * 24 * 3600e3;
/** Omega Challenges that grow Factor Boosts before banking Incrementy. */
const BOOST_FIRST = [2, 4];
/** Omega Challenges that complete Challenge 8 before banking Incrementy. */
const EIGHT_FIRST = [3, 4, 5];
const DARK_RUN = 7;
const SEVEN_RUN = 8;
const OVERFLOW = 1e265;
const MILESTONES = [1, 2, 3, Math.PI, 5, 1.1];
/** Omega Challenges whose rewards stop paying in the endgame: 1 with Challenges 1 and 2, 3, 4, and 6. */
const ENDGAME_SKIP = [1, 3, 4, 6];
/** Played time after a harvest during which endgame Omega Challenges may start. */
const ENDGAME_WINDOW_MS = 45 * 3600e3;
/** Exponent of decrementy in its own growth rate during a farm (Dark Manifold effect and Dark upgrade 2). */
const FEEDBACK = 0.49;

type Phase = "boost" | "eight" | "bank" | "dark";

interface Climb {
  since: number;
  ord: number;
  at: number;
}

interface Run {
  n: number;
  dark: boolean;
  phase: Phase;
  since: number;
  best: number;
  grewAt: number;
  mark: number;
  boosts: number;
  boostsAt: number;
  capped: boolean;
  until: number;
}

interface Mark {
  at: number;
  top: number;
  manifolds: number;
  iups: number;
  dark: number;
}

function progress(s: State): Mark {
  return { at: s.playedMs, top: topLevel(s), manifolds: s.manifolds, iups: s.iups[0] + s.iups[2], dark: Math.log10(Math.max(1, s.dark.manifolds)) };
}

/** Runs Omega Challenges, Challenge 9, decrementy runs, and Baseless climbs after the guide. */
export class OmegaPolicy {
  private run: Run | null = null;
  private readonly left = new Map<number, Mark>();
  private climb: Climb | null = null;
  private needBoosts = CHEAP_BOOSTS;
  private leftAt = -Infinity;
  private leftBoosts = 0;

  constructor(
    private readonly journal: Journal,
    private readonly sing: SingularityPolicy,
    private readonly clicks: number,
    private readonly collapsing: CollapsePolicy,
  ) {}

  /** Returns true while an Omega Challenge or a Baseless climb owns the run. */
  step(s: State): boolean {
    if (this.baseless(s)) return true;
    if (s.omega.active > 0) return this.inside(s);
    if (this.run?.n === NINE && s.challenge === NINE) return this.nine(s, this.run);
    this.run = null;
    this.sing.inOmega = false;
    if (s.challenge !== 0 || this.sing.farming) return false;
    const n = this.pick(s);
    if (n === 0) return false;
    if (n === NINE) {
      if (!enterChallenge(s, NINE)) return false;
      this.run = { n, dark: false, phase: "bank", since: s.playedMs, best: 0, grewAt: s.playedMs, mark: 0, boosts: s.boosts, boostsAt: s.playedMs, capped: false, until: -1 };
      this.journal.note(s.playedMs, "nine", `enter Challenge 9 · ${s.manifolds} Manifolds`);
      return true;
    }
    const dark = n === DARK_RUN || n === SEVEN_RUN;
    const pair = n === SEVEN_RUN ? SEVEN_PAIR : dark ? DARK_PAIR : FIRST_PAIR;
    const oc = dark ? 1 : n;
    if (!enterOmega(s, oc, pair)) return false;
    if (oc === 1) {
      s.collapse.qol.autoBuy = false;
      for (const u of DYNAMIC_PATH) buyUpgrade(s, u);
    }
    this.start(s, n);
    this.journal.note(s.playedMs, "omega", `enter ${oc}${oc === 1 ? ` with Challenges ${pair.join(" and ")}` : ""} · ${omegaComp(s, oc).toFixed(2)} completions`);
    return true;
  }

  /** Picks the due run that was left longest ago. */
  private pick(s: State): number {
    if (!(harvestDue(s) || s.collapse.seconds < FRESH_S)) return 0;
    const late = endgame(s);
    if (late && s.playedMs - this.collapsing.harvestedAt > span(s, ENDGAME_WINDOW_MS)) return 0;
    const now = progress(s);
    let pick = 0;
    let pickAt = Infinity;
    for (const n of [NINE, 1, 2, 3, 4, 5, 6, DARK_RUN, SEVEN_RUN]) {
      if (late && ENDGAME_SKIP.includes(n)) continue;
      if (n === NINE ? !canEnter(s, NINE) : n === DARK_RUN ? !this.darkOpen(s) : n === SEVEN_RUN ? !this.sevenOpen(s) : !omegaOpen(s, n)) continue;
      const last = this.left.get(n);
      const at = last?.at ?? -Infinity;
      const grown = !last || now.top > last.top + 1 || now.manifolds > last.manifolds || now.iups > last.iups || now.dark > last.dark + 1;
      const due = (grown && now.at - at >= span(s, RETRY_MS)) || now.at - at >= span(s, LONG_RETRY_MS);
      if (due && at < pickAt) {
        pick = n;
        pickAt = at;
      }
    }
    return pick;
  }

  /** Whether Superliminal is the one decrementy achievement still missing. */
  private sevenOpen(s: State): boolean {
    const a = s.records.achievements;
    return a.includes(SUBLIMINAL_ID) && !a.includes(SUPERLIMINAL_ID) && this.darkOpen(s);
  }

  /** Whether Omega Challenge 1 with Challenge 8 can square the Dynamic Factor. */
  private darkOpen(s: State): boolean {
    if (!omegaOpen(s, 1) || omegaComp(s, 1) < BASELESS_OMEGA) return false;
    const base = Math.round(Math.max(omegaSum(s), 1) * (6 + baselessLevel(s)));
    return DYNAMIC_PATH.reduce((sum, u) => sum + upgradeCost(s, u), 0) <= base;
  }

  private start(s: State, n: number): void {
    const dark = n === DARK_RUN || n === SEVEN_RUN;
    const oc = dark ? 1 : n;
    const phase: Phase = dark ? "dark" : BOOST_FIRST.includes(oc) ? "boost" : EIGHT_FIRST.includes(oc) ? "eight" : "bank";
    this.run = { n, dark, phase, since: s.playedMs, best: 0, grewAt: s.playedMs, mark: 0, boosts: s.boosts, boostsAt: s.playedMs, capped: false, until: -1 };
    s.collapse.autoBoost = phase === "boost";
    this.sing.inOmega = phase === "eight";
    this.sing.recheck();
    if (dark) {
      s.autoMarkup = false;
      s.collapse.autoShift = false;
    }
  }

  private inside(s: State): boolean {
    const n = s.omega.active;
    if (!this.run || (this.run.dark ? 1 : this.run.n) !== n) this.start(s, n);
    const r = this.run!;
    const done = omegaComp(s, n);
    if (done > 0) this.journal.first(s.playedMs, `omega ${n}`, `${done.toFixed(2)} completions`);
    if (done >= MILESTONES[n - 1]) this.journal.first(s.playedMs, `omega ${n} achievement`, `${done.toFixed(2)} completions`);
    if (n === 1 && !r.dark) {
      for (const u of DYNAMIC_PATH) buyUpgrade(s, u);
      s.collapse.qol.autoBuy = has(s, DYNAMIC);
    }
    if (r.phase === "boost") return this.boost(s, r);
    if (r.phase === "eight") return this.eight(s, r);
    if (r.phase === "dark") return this.dark(s, r);
    return this.bank(s, r);
  }

  /** Builds Factor Boosts while they grow fast. */
  private boost(s: State, r: Run): boolean {
    s.collapse.autoBoost = true;
    if (s.playedMs - r.boostsAt >= span(s, BUILD_WINDOW_MS)) {
      const slow = s.boosts < BUILD_GROWTH * Math.max(r.boosts, CHEAP_BOOSTS);
      r.boosts = s.boosts;
      r.boostsAt = s.playedMs;
      if ((slow && s.challenge === 0) || s.playedMs - r.since > span(s, BUILD_MS)) this.next(s, r, EIGHT_FIRST.includes(s.omega.active) ? "eight" : "bank");
    }
    return false;
  }

  /** Lets the Singularity policy complete Challenge 8 inside until it stops gaining. */
  private eight(s: State, r: Run): boolean {
    this.sing.inOmega = true;
    if (s.challenge !== 0 || this.sing.pending) {
      r.grewAt = s.playedMs;
      if (s.playedMs - r.since < span(s, EIGHT_MS)) return false;
    }
    if (s.playedMs - r.grewAt < span(s, EIGHT_WARM_MS)) return false;
    if (s.challenge !== 0) exitChallenge(s);
    this.next(s, r, "bank");
    return true;
  }

  /** Banks Incrementy without Factor Boosts at the level the ordinal reaches until it stalls. */
  private bank(s: State, r: Run): boolean {
    this.sing.inOmega = false;
    s.collapse.autoBoost = false;
    if (s.challenge !== 0) exitChallenge(s);
    if (this.stale(s, r, s.incrementy.log10().toNumber(), STALE_LOG, span(s, STALE_MS))) this.exit(s, r, `Incrementy 1e${r.best.toFixed(1)}`);
    return true;
  }

  /** Climbs Challenge 8 inside Omega Challenge 1 to its cap, then farms decrementy. */
  private dark(s: State, r: Run): boolean {
    s.autoMarkup = false;
    s.collapse.autoShift = false;
    const seven = s.omega.pair.includes(7);
    for (const u of seven ? SEVEN_UPGRADES : DARK_UPGRADES) buyUpgrade(s, u);
    maxAll(s);
    if (!r.capped) {
      while (s.shifts < WIDE_SHIFTS && shiftAllowed(s) && s.op >= shiftCost(s) && factorShift(s));
      const b = base(s);
      const wide = b === BASELESS.base && hasFunction(s, WIDE_FUNCTION);
      const cap = s.ord >= eightCapOrd(b, wide);
      const gain = canMarkup(s) ? markupGain(s) : 0;
      const after = s.shifts + 1 < DEEP_SHIFTS ? gain * (wide ? WIDE_DROP : 1) >= shiftCostAt(s, s.shifts + 1) : true;
      const more = s.shifts < DEEP_SHIFTS && shiftAllowed(s) && gain >= shiftCost(s) && after;
      if (canMarkup(s) && (cap ? more : gain >= Math.max(100, 2 * s.op)) && s.op < OVERFLOW) {
        markup(s);
        if (cap) factorShift(s);
        return true;
      }
      if (s.ord > r.mark * 1.01) {
        r.mark = s.ord;
        r.grewAt = s.playedMs;
      }
      const stuck = seven && s.ord > 0 && s.playedMs - r.grewAt > span(s, STALL_MS);
      r.capped = (cap && !more) || stuck;
      if (!r.capped && s.playedMs - r.since > span(s, EIGHT_MS)) return this.exit(s, r, "no cap");
      if (r.capped) {
        this.sing.darkFarm = true;
        r.grewAt = s.playedMs;
        r.mark = s.decrementy;
        this.journal.note(s.playedMs, "omega", `decrementy at base ${b} · ordinal ${s.ord.toExponential(2)}`);
      }
      return true;
    }
    if (s.playedMs - r.grewAt < WARM_MS || s.playedMs < r.until) return true;
    const rate = (s.decrementy - r.mark) / Math.max(1, s.playedMs - r.grewAt);
    if (!seven && endgame(s) && rate > 0) {
      const wait = this.untilLevel(s, rate);
      if (wait <= span(s, PORTAL_FARM_MS)) {
        r.until = s.playedMs + Math.min(Math.max(wait, WARM_MS), span(s, DARK_MS));
        r.grewAt = s.playedMs;
        r.mark = s.decrementy;
        return true;
      }
    }
    const limit = Math.min(portalOpen(s) ? span(s, PORTAL_FARM_MS) : span(s, DARK_MS), r.since + span(s, DARK_TOTAL_MS) - s.playedMs);
    const level = seven ? SUPERLIMINAL : this.sing.farmGoal(s, rate, limit);
    const growth = seven ? 0 : darkCost(s, GROWTH);
    const goals = [level, growth].filter((g) => g > s.decrementy && (g - s.decrementy) / rate <= limit);
    if (goals.length === 0 || !(rate > 0)) {
      this.exit(s, r, `${s.dark.manifolds.toExponential(2)} Dark Manifolds · decrementy ${s.decrementy.toExponential(2)}`);
      return true;
    }
    const wait = (Math.min(...goals) - s.decrementy) / rate;
    r.until = s.playedMs + Math.max(wait, WARM_MS);
    r.grewAt = s.playedMs;
    r.mark = s.decrementy;
    this.journal.note(s.playedMs, "omega", `farm ${(wait / 60_000).toFixed(0)} min · decrementy ${(rate * 3600e3).toExponential(2)} per hour`);
    return true;
  }

  /** Returns played ms until the next Dark Manifold level while decrementy grows as rate·(D/D₀)^FEEDBACK. */
  private untilLevel(s: State, rate: number): number {
    const per = darkLog(s);
    const held = s.dark.manifolds * per;
    const next = SINGULARITY.darkCost * Math.pow(SINGULARITY.darkBaseReduced, s.sing.dm) * per;
    const x = s.decrementy;
    const from = Math.max(x, held);
    const k = rate / Math.pow(Math.max(from, 1), FEEDBACK);
    const catchUp = x < held ? (held - x) / rate : 0;
    const climb = (Math.pow(next, 1 - FEEDBACK) - Math.pow(from, 1 - FEEDBACK)) / ((1 - FEEDBACK) * k);
    return catchUp + Math.max(0, climb);
  }

  /** Banks Incrementy in Challenge 9 by hand until it stalls. */
  private nine(s: State, r: Run): boolean {
    for (const u of DARK_UPGRADES) buyUpgrade(s, u);
    for (let i = 0; i < this.clicks; i++) {
      maxAll(s);
      if (shiftAllowed(s) && s.op >= shiftCost(s)) factorShift(s);
      if (canMarkup(s) && (markupGain(s) >= s.op || s.op >= OVERFLOW)) markup(s);
      else if (canMaximize(s)) maximize(s);
      else successor(s, true);
    }
    if (!this.stale(s, r, s.incrementy.log10().toNumber(), STALE_LOG, span(s, STALE_MS))) return true;
    exitChallenge(s);
    this.left.set(NINE, progress(s));
    this.run = null;
    this.journal.note(s.playedMs, "nine", `exit Challenge 9 · Incrementy 1e${r.best.toFixed(1)} · ${s.manifolds} Manifolds`);
    return true;
  }

  /** Whether the value grew less than the step for longer than the wait. */
  private stale(s: State, r: Run, value: number, step: number, wait: number): boolean {
    if (value > r.best) r.best = value;
    if (r.best >= r.mark + step) {
      r.mark = r.best;
      r.grewAt = s.playedMs;
    }
    return s.playedMs - r.grewAt >= wait;
  }

  private next(s: State, r: Run, phase: Phase): void {
    r.phase = phase;
    this.sing.recheck();
    r.grewAt = s.playedMs;
    r.best = 0;
    r.mark = 0;
    this.journal.note(s.playedMs, "omega", `${phase} ${s.omega.active} at ${s.boosts.toExponential(2)} boosts · ${s.completions[EIGHT - 1]} Challenge 8 completions`);
  }

  private exit(s: State, r: Run, what: string): boolean {
    const n = s.omega.active;
    exitOmega(s);
    s.collapse.qol.autoBuy = true;
    s.collapse.autoBoost = true;
    s.collapse.autoShift = true;
    s.autoMarkup = true;
    this.sing.inOmega = false;
    this.sing.darkFarm = false;
    this.left.set(r.n, progress(s));
    this.run = null;
    this.journal.note(s.playedMs, "omega", `exit ${n} · ${omegaComp(s, n).toFixed(2)} completions · ${what}`);
    return true;
  }

  /** Climbs Challenge 4 at base 5 while the next Baseless Milestone is in reach. */
  private baseless(s: State): boolean {
    const level = baselessLevel(s);
    if (!this.climb && s.challenge === FOUR && level >= BASELESS.thresholds.length && !this.sing.pending) exitChallenge(s);
    if (this.climb && level >= BASELESS.thresholds.length) {
      this.journal.first(s.playedMs, `baseless ${level}`);
      return this.leave(s, 0);
    }
    if (!s.sing.ever.includes(BASELESS.unlockFunction) || level >= BASELESS.thresholds.length || s.omega.active !== 0) return false;
    if (this.climb) return this.climbing(s, level);
    const stale = s.playedMs - this.leftAt >= span(s, CLIMB_RETRY_MS) && s.boosts >= this.leftBoosts;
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
    if (s.playedMs - c.at < WARM_MS || eta <= span(s, WAIT_MS)) return true;
    return this.leave(s, eta);
  }

  /** Leaves Challenge 4 until enough Factor Boosts reach the milestone within the wait. */
  private leave(s: State, eta: number): boolean {
    exitChallenge(s);
    this.climb = null;
    this.leftAt = s.playedMs;
    this.leftBoosts = s.boosts;
    const boosts = Math.max(CHEAP_BOOSTS, s.boosts);
    this.needBoosts = Number.isFinite(eta) ? Math.max(boosts * CLIMB_SLACK, (boosts * eta) / span(s, WAIT_MS)) : boosts * CLIMB_SLACK;
    this.journal.note(s.playedMs, "baseless", `leave at ${s.boosts.toExponential(2)} boosts · retry at ${this.needBoosts.toExponential(2)}`);
    return false;
  }
}

