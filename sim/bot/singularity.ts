import { ALEPH_UPGRADES, BASELESS, CORE, DARK_UPGRADES, FUNCTIONS, SINGULARITY } from "../../src/config";
import { canComplete, canEnter, completeChallenge, enterChallenge, exitChallenge, factorShift, markup, maxAll } from "../../src/game/actions";
import { boostTime, buyOmega } from "../../src/game/collapse";
import { respecFunctions } from "../../src/game/omega";
import { EIGHT, NINE, base, baselessLevel, canMarkup, completionSum, darkSacrifice, eightCapOrd, eightGoal, functionCount, hasAleph, hasFunction, inVerse, markupGain, ordPoints, shiftAllowed, shiftCost, singLevel } from "../../src/game/rules";
import { buyDark, buyFunction, darkHeld, darkUnlocked, functionsUnlocked, getDarkManifolds, raiseSingularity, singularityCost, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import { BHO } from "../../src/math/psi";
import { harvestDue } from "./collapse";
import { bestCapOp, bestGoal, boostingForOmega, capRate, darkLog, eightBlocks, eightCap, eightTarget, farmBuild, gainNow, goalNow } from "./eight";
import { type Build, FREE_LEVEL, GOAL_BUILDS, LEVELS, MAIN, OP_BUILDS, buyList, firstFit, ideal, reaches, withBuild } from "./functions";
import type { Journal } from "./journal";
import { BURST_MS, CHEAP_BOOSTS, GROWTH, KEEP_ALEPH, MIN_GAIN, WIDE_FUNCTION, WIDE_SHIFTS, endgame, gateReached, span, topLevel } from "./shared";

const LEGACY_FARM_MS = 8 * 3600e3;
const REST_MS = 30 * 60_000;
const STALLED = 3;
const FLAT_MARKUPS = 3;
const LEVEL_MARKS = [2, 16, 20, 42, 69, 100, 200, 404, 420, 616];
const STALL_MS = 30_000;
const TRY_MS = 30 * 60_000;
const RETRY = 4;
const FARM_MS = 3600e3;
const FARM_GAIN = 16;
const LOCKED_FARM_MS = 96 * 3600e3;
const NEXT_FARM_MS = 24 * 3600e3;
const NINE_ALEPH = 10;
const PESSIMISM = 0.5;
const BANK_STALE_MS = 3600e3;
/** Gap between early farms and banks, and the longest early farm, before Aleph upgrade 9. */
const EARLY_GAP_MS = 12 * 3600e3;
const EARLY_FARM_MS = 12 * 3600e3;
const TRICK_RP = 2;
/** Played time between expensive re-evaluations: the fastest level and Challenge 8 entry. */
const RECHECK_MS = 30_000;

/** Achievements earned inside a completed Challenge by staying in it. */
const CHORES: readonly { id: number; c: number }[] = [
  { id: 39, c: 2 },
  { id: 40, c: 3 },
];
const CHORE_MS = 30 * 60_000;
const CHORE_RETRY_MS = 24 * 3600e3;
const CHORE_RETRY_MAX_MS = 48 * 3600e3;

interface Chore {
  id: number;
  c: number;
  until: number;
}

interface Attempt {
  c: number;
  since: number;
  best: number;
  bestAt: number;
}

interface Eight {
  since: number;
  last: number;
  gain: number;
  gainAt: number;
  dec: number;
  decAt: number;
  farmUntil: number;
  farm: boolean;
  wide: boolean;
  target: number;
  shifts: number;
  top: number;
  topAt: number;
  /** Cap step: 0 climbing, 1 OP build, 2 marked up, 3 goal build. */
  finish: number;
}

/** Plays the Dark layer, Singularity levels, Functions, Challenge completions, and decrementy farms after the guide. */
export class SingularityPolicy {
  private shown = 1;
  private peak = 0;
  private run: Attempt | null = null;
  private eight: Eight | null = null;
  private failed = [0, 0, 0, 0, 0, 0, 0, 0];
  private seconds = 0;
  private open = false;
  private narrowAt = 0;
  private bank: { gainAt: number; mark: number } | null = null;
  private banked = false;
  private bankSeconds = 0;
  private farmSince = -1;
  private restUntil = 0;
  private push = { best: 0, flat: 0, idle: false };
  private high = false;
  private farmedAt = -Infinity;
  private builtKey = "";
  private fastAt = -Infinity;
  private fastLevel = 1;
  private eightAt = -Infinity;
  private bankedAt = -Infinity;
  private chore: Chore | null = null;
  private readonly choreAt = new Map<number, number>();
  private readonly choreWait = new Map<number, number>();

  /** Whether Challenge completions run inside an Omega Challenge. */
  inOmega = false;
  /** Whether the level stays at 1 outside Challenges. */
  pinned = false;
  /** Whether Omega Challenge 1 farms decrementy with the farm build at the cap. */
  darkFarm = false;

  constructor(private readonly journal: Journal) {}

  /** Makes the next glance re-evaluate Challenge 8 entry. */
  recheck(): void {
    this.eightAt = 0;
  }

  /** Whether Challenge completions are being run or are still worth a try. */
  get pending(): boolean {
    return this.run !== null || this.eight !== null || this.chore !== null || this.open;
  }

  /** Whether a Challenge 8 run owns every action. */
  get farming(): boolean {
    return this.eight !== null || this.bank !== null || this.farmSince >= 0;
  }

  step(s: State): void {
    if (darkUnlocked(s)) this.dark(s);
    if (!singularityUnlocked(s)) return this.farm(s);
    if (inVerse(s)) {
      for (const f of FUNCTIONS) if (buyFunction(s, f.id)) this.bought(s, f.id);
      return;
    }
    if (s.collapse.seconds < this.seconds) this.failed.fill(0);
    this.seconds = s.collapse.seconds;
    this.levels(s);
    this.functions(s);
    this.challenge(s);
    this.banking(s);
    this.level(s);
  }

  /** Raises Dark Manifold and ℵω levels, through Functions 23 and 21 when they help. */
  private levels(s: State): void {
    while (raiseSingularity(s, "dm"));
    while (this.affordNw(s) && raiseSingularity(s, "nw"));
    if (baselessLevel(s) >= FREE_LEVEL || s.omega.active !== 0 || s.baseless.points < TRICK_RP || !functionsUnlocked(s)) return;
    const dm = 1e6 * Math.pow(SINGULARITY.darkBaseReduced, s.sing.dm) <= darkHeld(s) && !hasFunction(s, 23);
    const least = s.collapse.points.reduce((a, b) => (a.lt(b) ? a : b));
    const omega = s.collapse.omega.add(least.div(2).floor());
    const nw = !hasFunction(s, 21) && omega.gte(singularityCost(s, "nw").div(Math.pow(SINGULARITY.omegaBase / SINGULARITY.omegaBaseReduced, s.sing.nw)));
    if (!dm && !nw) return;
    const got = ideal(s, LEVELS, false);
    if (!(dm && got.includes(23)) && !(nw && got.includes(21))) return;
    const before = topLevel(s);
    respecFunctions(s);
    for (const id of buyList(s, LEVELS, false)) this.bought(s, id);
    if (nw && hasFunction(s, 21) && s.collapse.omega.lt(singularityCost(s, "nw"))) buyOmega(s, true);
    while (raiseSingularity(s, "dm"));
    while (raiseSingularity(s, "nw"));
    this.journal.note(s.playedMs, "levels", `Functions ${s.sing.bought.join(",")} · top level ${before} → ${topLevel(s)}`);
  }

  /** Banks Incrementy without Factor Boosts for upgrades and Manifolds until progress stalls. */
  private banking(s: State): void {
    const b = this.bank;
    if (s.collapse.seconds < this.bankSeconds) this.banked = false;
    this.bankSeconds = s.collapse.seconds;
    if (b) {
      if (s.challenge !== 0 || s.omega.active !== 0) {
        this.bank = null;
        return;
      }
      s.collapse.autoBoost = false;
      maxAll(s);
      const mark = s.manifolds + s.iups[0];
      if (mark > b.mark) {
        b.mark = mark;
        b.gainAt = s.playedMs;
      }
      if (s.playedMs - b.gainAt < span(s, BANK_STALE_MS)) return;
      this.bank = null;
      s.collapse.autoBoost = true;
      this.journal.note(s.playedMs, "unbank", `${s.manifolds} Manifolds · Incrementy upgrades ${s.iups.slice(0, 3).join("/")}`);
      return;
    }
    const early = !hasAleph(s, KEEP_ALEPH) && s.playedMs >= this.bankedAt + span(s, EARLY_GAP_MS);
    if (boostingForOmega(s) || (this.banked && !early) || s.omega.active !== 0 || s.challenge !== 0 || this.eight || this.run || this.open || !(harvestDue(s) || early)) return;
    this.bankedAt = s.playedMs;
    this.banked = true;
    this.bank = { gainAt: s.playedMs, mark: s.manifolds + s.iups[0] };
    s.collapse.autoBoost = false;
    this.journal.note(s.playedMs, "bank", `Incrementy at level ${topLevel(s)} · ${s.boosts.toExponential(2)} boosts`);
  }

  private dark(s: State): void {
    s.dark.max = true;
    const late = singularityUnlocked(s);
    for (let i = 0; i < DARK_UPGRADES.length; i++) {
      if (i === GROWTH && !late && !this.high) continue;
      while (buyDark(s, i)) this.journal.note(s.playedMs, "dark", `upgrade ${i + 1} → ${s.dark.ups[i]}`);
    }
    getDarkManifolds(s);
  }

  /** Whether ℵω may buy a level: Aleph upgrade 10 first once levels cost more; in the endgame only once the entry level is in reach. */
  private affordNw(s: State): boolean {
    if (endgame(s)) return gateReached(s);
    return hasAleph(s, NINE_ALEPH) || singularityCost(s, "nw").lt(ALEPH_UPGRADES[NINE_ALEPH - 1].cost);
  }

  /** Returns the build the current activity wants, or null to keep the current one. */
  private wanted(s: State): Build | null {
    const e = this.eight;
    if (s.omega.active !== 0) return this.darkFarm ? farmBuild(s) : MAIN;
    if (!e) return MAIN;
    return e.decAt < 0 && e.finish === 0 ? MAIN : null;
  }

  /** Moves into the build the current activity wants. */
  private functions(s: State): void {
    const list = this.wanted(s);
    if (!list) return;
    const key = `${list.join()}|${s.sing.bought.join()}|${functionCount(s)}|${completionSum(s)}|${s.baseless.points >= BASELESS.respecCost}|${baselessLevel(s)}|${s.records.achievements.length}|${s.collapse.bestFbps >= SINGULARITY.fourthShiftFbps}`;
    if (key === this.builtKey) return;
    this.into(s, list);
    this.builtKey = key;
  }

  /** Respecs if needed, buys the build, and returns whether it is owned. */
  private into(s: State, list: Build): boolean {
    const want = ideal(s, list);
    const extra = s.sing.bought.some((id) => !want.includes(id) && !(baselessLevel(s) >= FREE_LEVEL && (BASELESS.freeFunctions as readonly number[]).includes(id)));
    if ((extra || !reaches(s, list, want)) && respecFunctions(s)) this.journal.note(s.playedMs, "respec", `for ${want.join(",")}`);
    for (const id of buyList(s, list)) this.bought(s, id);
    return want.every((id) => hasFunction(s, id));
  }

  private bought(s: State, id: number): void {
    const f = FUNCTIONS.find((x) => x.id === id);
    this.journal.note(s.playedMs, "function", `${id}: ${f?.text ?? ""}`);
    this.journal.first(s.playedMs, `function ${id}`);
  }

  /** Sets the level: top for records, cheap boosts, and banking; 1 in Challenges; else fastest. */
  private level(s: State): void {
    if (s.omega.active === 6) return;
    const top = topLevel(s);
    if (top > this.peak) {
      this.peak = top;
      this.set(s, top);
      for (const mark of LEVEL_MARKS) if (top >= mark && this.shown < mark) this.journal.first(s.playedMs, `singularity ${mark}`);
      if (top > this.shown) {
        this.shown = top;
        this.journal.note(s.playedMs, "singularity", `top level ${top}`);
      }
      return;
    }
    const bank = this.bank !== null || (s.omega.active > 0 && !s.collapse.autoBoost) || s.challenge === NINE;
    if (bank && s.challenge === NINE) this.set(s, Math.min(top, Math.ceil(s.ord / BHO) + 1));
    else if (s.challenge > 0 || this.eight || this.pinned || (s.omega.active === 1 && s.omega.pair.includes(EIGHT))) this.set(s, 1);
    else if (bank) this.set(s, Math.min(top, Math.ceil(s.ord / BHO) + 1));
    else if (s.omega.active === 0 && s.boosts < CHEAP_BOOSTS) this.set(s, top);
    else {
      if (s.playedMs >= this.fastAt || this.fastLevel > top) {
        this.fastLevel = this.fastest(s, top);
        this.fastAt = s.playedMs + RECHECK_MS;
      }
      this.set(s, this.fastLevel);
    }
  }

  private set(s: State, level: number): void {
    s.sing.m = Math.max(-(s.sing.dm + s.sing.nw), Math.min(s.manifolds, level - 1 - s.sing.dm - s.sing.nw));
  }

  /** Climbs from the current level to the one with the shortest time per Factor Boost. */
  private fastest(s: State, top: number): number {
    let level = Math.max(1, Math.min(top, singLevel(s)));
    const time = (l: number): number => {
      this.set(s, l);
      return boostTime(s);
    };
    let best = time(level);
    for (const dir of [1, -1]) {
      for (let next = level + dir; next >= 1 && next <= top; next += dir) {
        const t = time(next);
        if (!(t < best)) break;
        best = t;
        level = next;
      }
    }
    return level;
  }

  /** Runs Challenges 1 to 8 for completions once the Singularity is unlocked. */
  private challenge(s: State): void {
    if (s.omega.active > 0 && !this.inOmega) {
      this.open = false;
      return;
    }
    if (this.eight) return this.inEight(s);
    if (this.run) return this.attempt(s);
    if (this.chore) return this.inChore(s, this.chore);
    if (s.challenge !== 0) return;
    for (let c = 1; c < EIGHT; c++) {
      if (s.completions[c - 1] >= CORE.completions || !this.ready(s, c) || !canEnter(s, c)) continue;
      if (!enterChallenge(s, c)) continue;
      this.run = { c, since: s.playedMs, best: 0, bestAt: s.playedMs };
      this.journal.note(s.playedMs, "enter", `Challenge ${c}`);
      return;
    }
    for (const k of CHORES) {
      if (s.omega.active !== 0 || s.records.achievements.includes(k.id) || s.completions[k.c - 1] < CORE.completions || s.playedMs < (this.choreAt.get(k.id) ?? 0) || !enterChallenge(s, k.c)) continue;
      this.chore = { ...k, until: s.playedMs + span(s, CHORE_MS) };
      this.journal.note(s.playedMs, "enter", `Challenge ${k.c} for achievement ${k.id}`);
      return;
    }
    if (s.playedMs < this.eightAt || boostingForOmega(s)) return;
    this.eightAt = s.playedMs + RECHECK_MS;
    const target = eightTarget(s, this.wideOk(s));
    const wide = target === WIDE_SHIFTS;
    const gain = bestCapOp(s, target) >= bestGoal(s);
    const farm = this.farmable(s, target);
    this.open = gain && this.ready(s, EIGHT) && canEnter(s, EIGHT);
    if ((!gain && !farm) || !this.ready(s, EIGHT) || !canEnter(s, EIGHT)) return;
    if (!enterChallenge(s, EIGHT)) return;
    s.collapse.autoShift = !wide;
    this.eight = { since: s.playedMs, last: 0, gain: 0, gainAt: s.playedMs, dec: 0, decAt: -1, farmUntil: -1, farm, wide, target, shifts: s.shifts, top: 0, topAt: s.playedMs, finish: 0 };
    this.journal.note(s.playedMs, "enter", `Challenge 8${farm ? " · farm" : ""} · ${target} shifts`);
  }

  /** Stays in a Challenge until its achievement is earned or the try times out. */
  private inChore(s: State, k: Chore): void {
    const got = s.records.achievements.includes(k.id);
    if (s.challenge === k.c && !got && s.playedMs < k.until) return;
    if (s.challenge === k.c) exitChallenge(s);
    this.chore = null;
    const wait = Math.min(span(s, CHORE_RETRY_MAX_MS), 2 * (this.choreWait.get(k.id) ?? span(s, CHORE_RETRY_MS) / 2));
    this.choreWait.set(k.id, wait);
    this.choreAt.set(k.id, s.playedMs + wait);
    this.journal.note(s.playedMs, got ? "achieve" : "abandon", `Challenge ${k.c} · achievement ${k.id}`);
  }

  private ready(s: State, c: number): boolean {
    return s.boosts >= Math.max(CHEAP_BOOSTS, RETRY * this.failed[c - 1]);
  }

  /** Whether a Challenge 8 farm reaches its Dark Manifold goal in time. */
  private farmable(s: State, shifts: number): boolean {
    if (s.omega.active !== 0) return false;
    const rate = s.baseless.points >= TRICK_RP ? withBuild(s, farmBuild(s), () => capRate(s, shifts)) : capRate(s, shifts);
    return this.farmGoal(s, PESSIMISM * rate) > 0;
  }

  /** Returns the decrementy a farm aims for: many Dark Manifolds, the next level, or 0. */
  farmGoal(s: State, rate: number, limit = this.farmLimit(s)): number {
    const per = darkLog(s);
    const many = FARM_GAIN * Math.max(1, s.dark.manifolds) * per;
    if (rate * span(s, FARM_MS) >= many) return many;
    const next = (this.dmCost(s) + darkSacrifice(s)) * per;
    if (rate * limit >= next) return next;
    const early = rate * span(s, EARLY_FARM_MS);
    return hasAleph(s, KEEP_ALEPH) || s.playedMs < this.farmedAt + span(s, EARLY_GAP_MS) || early <= s.dark.manifolds * per ? 0 : early;
  }

  /** Returns the Dark Manifolds the next level needs, through Function 23 when reachable. */
  private dmCost(s: State): number {
    const reduced = hasFunction(s, 23) || ((s.baseless.points >= TRICK_RP || baselessLevel(s) >= FREE_LEVEL) && ideal(s, LEVELS, false).includes(23));
    return 1e6 * Math.pow(reduced ? SINGULARITY.darkBaseReduced : SINGULARITY.darkBase, s.sing.dm);
  }

  /** Whether the main build holds the wide cap and it was reachable recently. */
  private wideOk(s: State): boolean {
    return ideal(s, MAIN).includes(WIDE_FUNCTION) && s.boosts >= RETRY * this.narrowAt;
  }

  private farmLimit(s: State): number {
    return functionsUnlocked(s) ? span(s, NEXT_FARM_MS) : span(s, LOCKED_FARM_MS);
  }

  /** Completes or leaves a Challenge once its OP stops growing. */
  private attempt(s: State): void {
    const r = this.run!;
    if (s.challenge !== r.c) {
      this.run = null;
      return;
    }
    const lg = Math.log10(Math.max(s.op, 1));
    if (lg > r.best + 0.01) {
      r.best = lg;
      r.bestAt = s.playedMs;
    }
    if (s.playedMs - r.bestAt < span(s, STALL_MS) && s.playedMs - r.since < span(s, TRY_MS)) return;
    this.leave(s, r.c);
    this.run = null;
  }

  private leave(s: State, c: number): void {
    const before = s.completions[c - 1];
    const where = c === EIGHT ? ` · OP ${s.op.toExponential(2)} of ${eightGoal(s, before).toExponential(2)} · base ${base(s)} · pending ${ordPoints(s.ord, base(s), s.over).toExponential(2)}` : "";
    if (canComplete(s)) completeChallenge(s);
    else exitChallenge(s);
    const after = s.completions[c - 1];
    if (after > before) {
      this.journal.note(s.playedMs, "complete", `Challenge ${c} · ${after}${where}`);
      for (let k = before + 1; k <= after; k++) this.journal.first(s.playedMs, `challenge ${c}.${k}`);
    } else {
      this.failed[c - 1] = Math.max(1, s.boosts);
      this.journal.note(s.playedMs, "abandon", `Challenge ${c}${where}`);
    }
  }

  /** Climbs to the Challenge 8 cap, farms decrementy there when worth it, then completes. */
  private inEight(s: State): void {
    const e = this.eight!;
    if (s.challenge !== EIGHT) return this.endEight(s);
    if (e.finish > 0) return this.finish(s, e);
    const b = base(s);
    if (s.shifts !== e.shifts) {
      e.shifts = s.shifts;
      e.top = 0;
      e.topAt = s.playedMs;
    }
    if (s.ord > e.top * 1.01) {
      e.top = s.ord;
      e.topAt = s.playedMs;
    }
    const stalled = s.playedMs - e.topAt > span(s, STALL_MS);
    const high = ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp;
    if (e.wide && s.shifts >= WIDE_SHIFTS && stalled && !high) {
      e.wide = false;
      e.last = 0;
      this.narrowAt = Math.max(1, s.boosts);
      this.journal.note(s.playedMs, "narrow", "Challenge 8 at base 4");
    }
    s.collapse.autoShift = !e.wide;
    const capped = s.ord >= eightCap(s, b);
    if (capped && s.shifts < e.target && !e.wide && canMarkup(s) && markupGain(s) > s.op) {
      markup(s);
      while (shiftAllowed(s) && s.op >= shiftCost(s) && factorShift(s));
      return;
    }
    if (capped || (stalled && high)) {
      if (!capped && e.wide) this.narrowAt = Math.max(1, s.boosts);
      if (e.farm && e.decAt < 0 && s.baseless.points >= TRICK_RP) this.into(s, farmBuild(s));
      if (e.decAt < 0) {
        e.dec = s.decrementy;
        e.decAt = s.playedMs;
        return;
      }
      if (e.farmUntil < 0) e.farmUntil = this.farmEnd(s, e);
      if (s.playedMs < e.farmUntil) return;
      e.finish = 1;
      return this.finish(s, e);
    }
    if (s.playedMs - e.since > span(s, TRY_MS) || (stalled && !(s.op >= shiftCost(s) && shiftAllowed(s)) && (!e.wide || s.shifts < WIDE_SHIFTS))) {
      this.leave(s, EIGHT);
      return this.endEight(s);
    }
    if (canMarkup(s)) {
      const gain = markupGain(s);
      if (gain > e.gain * 1.01) {
        e.gain = gain;
        e.gainAt = s.playedMs;
      }
      const stalled = s.playedMs - e.gainAt > BURST_MS && gain > e.last;
      if (gain >= Math.max(MIN_GAIN, 2 * e.last) || stalled) {
        markup(s);
        e.last = gain;
        e.gain = 0;
        e.gainAt = s.playedMs;
      }
    }
    maxAll(s);
    while ((s.collapse.autoShift || s.shifts < WIDE_SHIFTS) && shiftAllowed(s) && s.op >= shiftCost(s) && factorShift(s));
  }

  /** Respecs into the OP build, marks up, respecs into the goal build, and completes. */
  private finish(s: State, e: Eight): void {
    const done = s.completions[EIGHT - 1];
    if (e.finish === 1) {
      e.finish = 2;
      const now = canMarkup(s) ? markupGain(s) : 0;
      const op = firstFit(s, OP_BUILDS);
      if (now < goalNow(s, done) && s.baseless.points >= BASELESS.respecCost && withBuild(s, op, () => gainNow(s)) >= bestGoal(s)) {
        this.into(s, op);
        return;
      }
    }
    if (e.finish === 2) {
      if (canMarkup(s) && markupGain(s) > s.op) markup(s);
      e.finish = 3;
      if (s.op < goalNow(s, done) && s.op >= bestGoal(s)) {
        this.into(s, firstFit(s, GOAL_BUILDS));
        return;
      }
    }
    this.leave(s, EIGHT);
    this.endEight(s);
  }

  /** Returns when a farm reaches its goal at the decrementy rate measured at the cap. */
  private farmEnd(s: State, e: Eight): number {
    if (!e.farm) return s.playedMs;
    const rate = (s.decrementy - e.dec) / Math.max(1, s.playedMs - e.decAt);
    const goal = this.farmGoal(s, rate);
    const wait = rate > 0 && goal > 0 ? (goal - s.decrementy) / rate : 0;
    const end = s.playedMs + Math.min(this.farmLimit(s), Math.max(0, wait));
    this.journal.note(s.playedMs, "farm", `${((end - s.playedMs) / 60_000).toFixed(0)} min for ${s.dark.manifolds.toExponential(2)} → ${(goal / darkLog(s)).toExponential(2)} Dark Manifolds with ${s.sing.bought.join(",")}`);
    return end;
  }

  private endEight(s: State): void {
    if (this.eight?.farm) this.farmedAt = s.playedMs;
    this.eight = null;
    this.eightAt = 0;
    s.collapse.autoShift = true;
  }

  /** Farms decrementy in Challenge 8 before the Singularity while only Challenge 8 completions block it. */
  private farm(s: State): void {
    if (this.farmSince >= 0) {
      if (s.challenge === EIGHT && s.gameMs - this.farmSince < LEGACY_FARM_MS) {
        if (!this.push.idle) this.climb(s);
        return;
      }
      if (s.challenge === EIGHT) exitChallenge(s);
      this.journal.note(s.playedMs, "unfarm", `${s.dark.manifolds} Dark Manifolds`);
      this.farmSince = -1;
      this.restUntil = s.gameMs + REST_MS;
      s.collapse.qol.autoComplete = true;
      return;
    }
    if (!darkUnlocked(s) || s.challenge !== 0 || s.gameMs < this.restUntil || !canEnter(s, EIGHT) || !eightBlocks(s)) return;
    s.collapse.qol.autoComplete = false;
    enterChallenge(s, EIGHT);
    this.farmSince = s.gameMs;
    this.push = { best: 0, flat: 0, idle: false };
    this.journal.note(s.playedMs, "farm", "decrementy in Challenge 8");
  }

  private climb(s: State): void {
    const b = base(s);
    const p = this.push;
    if (s.ord >= eightCapOrd(b, false)) p.idle = true;
    else if (s.decrementy > STALLED && canMarkup(s)) {
      if (s.ord > p.best * 1.01) {
        p.best = s.ord;
        p.flat = 0;
      } else p.idle = ++p.flat >= FLAT_MARKUPS;
      if (!p.idle) markup(s);
    }
    if (p.idle) this.high = this.high || ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp;
    else maxAll(s);
  }
}
