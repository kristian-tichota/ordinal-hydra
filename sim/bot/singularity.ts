import { ALEPH_UPGRADES, BASELESS, CORE, DARK, DARK_UPGRADES, FUNCTIONS, KEY_UPGRADES, UPGRADES } from "../../src/config";
import { canComplete, canEnter, completeChallenge, enterChallenge, exitChallenge, factorShift, markup, maxAll } from "../../src/game/actions";
import { boostTime } from "../../src/game/collapse";
import { base, baselessLevel, canMarkup, clockSpeed, darkSacrifice, double, has, dynamicCap, eightGoal, hasAleph, hasFunction, inVerse, manifoldEffect, markupGain, milestone, ordPoints, shiftAllowed, shiftCost, singLevel } from "../../src/game/rules";
import { buyDark, buyFunction, canBuyFunction, darkUnlocked, functionsUnlocked, getDarkManifolds, raiseSingularity, singularityCost, singularityUnlocked } from "../../src/game/singularity";
import { respecFunctions } from "../../src/game/omega";
import type { State } from "../../src/game/state";
import { harvestDue } from "./collapse";
import type { Journal } from "./journal";

const EIGHT = 8;
const GROWTH = 1;
const LEGACY_FARM_MS = 8 * 3600e3;
const REST_MS = 30 * 60_000;
const STALLED = 3;
const FLAT_MARKUPS = 3;
const CHEAP_BOOSTS = 24;
const NARROW_SHIFTS = 6;
const WIDE_SHIFTS = 5;
const WIDE_FUNCTION = 61;
const GROW = [11, 22, 32, 31, 42, 52, 51, 62, 72, 61, 71, 63, 73, 23, 21, 41];
const PUSH = [11, 22, 32, 42, 51, 61, 63, 71, 31, 52, 62, 72, 73, 23, 21, 41];
const PUSH_KEYS = [61, 63];
const LEVEL_MARKS = [2, 16, 20, 42, 69, 100, 200, 404, 420, 616];
const STALL_MS = 30_000;
const TRY_MS = 30 * 60_000;
const RETRY = 4;
const FARM_MS = 3600e3;
const FARM_GAIN = 16;
const LOCKED_FARM_MS = 96 * 3600e3;
const NEXT_FARM_MS = 24 * 3600e3;
const BURST_MS = 2000;
const MIN_GAIN = 100;
const NINE_ALEPH = 10;
const PESSIMISM = 0.5;
const BUDGET = 1e9;
const FREE_LEVEL = 3;
const BANK_STALE_MS = 3600e3;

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
  shifts: number;
  top: number;
  topAt: number;
}

/** Whether only the Function budget keeps Function id from being bought. */
function onlyCost(s: State, id: number): boolean {
  const spent = s.sing.spent;
  s.sing.spent -= BUDGET;
  const ok = canBuyFunction(s, id);
  s.sing.spent = spent;
  return ok;
}

/** Whether set a beats set b at the first list entry where they differ. */
function better(list: readonly number[], a: readonly number[], b: readonly number[]): boolean {
  for (const id of list) {
    const x = a.includes(id);
    if (x !== b.includes(id)) return x;
  }
  return false;
}

/** Buys a Function list in order, saving for the first cost-blocked entry. */
function buyList(s: State, list: readonly number[], save = true): number[] {
  const got: number[] = [];
  for (const id of list) {
    if (hasFunction(s, id)) continue;
    if (buyFunction(s, id)) got.push(id);
    else if (save && onlyCost(s, id)) break;
  }
  return got;
}

/** Whether the budget alone blocks the next Function of the list. */
function starved(s: State, list: readonly number[]): boolean {
  for (const id of list) if (!hasFunction(s, id) && onlyCost(s, id)) return true;
  return false;
}

/** Whether Challenge 8 completions alone keep the Singularity locked. */
function eightBlocks(s: State): boolean {
  const need = (UPGRADES[KEY_UPGRADES.singularity - 1].completions ?? 0) - 7 * CORE.completions;
  return milestone(s, 1.5) && s.completions.slice(0, 7).every((n) => n >= CORE.completions) && s.completions[7] < need;
}

/** Returns the Challenge 8 ordinal cap at base b, wider with Function 61. */
function eightCap(s: State, b: number): number {
  const wide = b === WIDE_SHIFTS && hasFunction(s, WIDE_FUNCTION);
  return b ** (3 * b + (wide ? b : 0));
}

/** Returns the Factor Shifts of a Challenge 8 run: base 5 when wide, else 4. */
function eightShifts(wide: boolean): number {
  return wide ? WIDE_SHIFTS : NARROW_SHIFTS;
}

/** Returns the OP a Markup at the Challenge 8 cap would pay. */
function eightOp(s: State, wide: boolean): number {
  const { challenge, upgrades, shifts, ord, over } = s;
  s.challenge = EIGHT;
  s.upgrades = upgrades.filter((u) => UPGRADES[u - 1].free);
  s.shifts = eightShifts(wide);
  s.ord = eightCap(s, base(s));
  s.over = 0;
  const gain = markupGain(s);
  s.challenge = challenge;
  s.upgrades = upgrades;
  s.shifts = shifts;
  s.ord = ord;
  s.over = over;
  return gain;
}

/** Returns decrementy per played millisecond at the Challenge 8 cap and level 1. */
function capRate(s: State, wide: boolean): number {
  const m = s.sing.m;
  const shifts = s.shifts;
  s.sing.m = -(s.sing.dm + s.sing.nw);
  s.shifts = eightShifts(wide);
  const b = base(s);
  const pending = ordPoints(eightCap(s, b), b, 0);
  const lift = (hasFunction(s, 22) ? manifoldEffect(s) : 1) * (hasFunction(s, 32) ? dynamicCap(s) : 1) * (hasFunction(s, 42) ? 4 : 1);
  s.sing.m = m;
  s.shifts = shifts;
  return CORE.decrementyPerMs * Math.pow(pending, 0.2) * Math.pow(double(s), s.dark.ups[GROWTH]) * lift * clockSpeed(s);
}

function darkLog(s: State): number {
  return Math.log10(hasFunction(s, 31) ? DARK.manifoldBaseReduced : DARK.manifoldBase);
}

/** Plays the Dark layer, Singularity levels, Functions, Challenge completions, and decrementy farms. */
export class SingularityPolicy {
  private shown = 1;
  private peak = 0;
  private run: Attempt | null = null;
  private eight: Eight | null = null;
  private failed = [0, 0, 0, 0, 0, 0, 0, 0];
  private seconds = 0;
  private open = false;
  private narrowAt = 0;
  private wideSeen = false;
  private bank: { gainAt: number; mark: number } | null = null;
  private banked = false;
  private bankSeconds = 0;
  private farmSince = -1;
  private restUntil = 0;
  private push = { best: 0, flat: 0, idle: false };
  private high = false;

  constructor(private readonly journal: Journal) {}

  /** Whether Challenge completions are being run or are still worth a try. */
  get pending(): boolean {
    return this.run !== null || this.eight !== null || this.open;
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
    while (raiseSingularity(s, "dm"));
    while (this.affordNw(s) && raiseSingularity(s, "nw"));
    this.functions(s);
    this.challenge(s);
    this.banking(s);
    this.level(s);
  }

  /** Banks Incrementy without Factor Boosts at the top level for upgrades and Manifolds until progress stalls. */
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
      if (s.playedMs - b.gainAt < BANK_STALE_MS) return;
      this.bank = null;
      s.collapse.autoBoost = true;
      this.journal.note(s.playedMs, "unbank", `${s.manifolds} Manifolds · Incrementy upgrades ${s.iups.slice(0, 3).join("/")}`);
      return;
    }
    if (this.banked || s.omega.active !== 0 || s.challenge !== 0 || this.eight || this.run || this.open || !harvestDue(s)) return;
    this.banked = true;
    const top = 1 + s.sing.dm + s.sing.nw + s.manifolds;
    this.bank = { gainAt: s.playedMs, mark: s.manifolds + s.iups[0] };
    s.collapse.autoBoost = false;
    this.journal.note(s.playedMs, "bank", `Incrementy at level ${top} · ${s.boosts.toExponential(2)} boosts`);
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

  /** Whether ℵω may buy a level: Aleph upgrade 10 first once levels cost more. */
  private affordNw(s: State): boolean {
    return hasAleph(s, NINE_ALEPH) || singularityCost(s, "nw").lt(ALEPH_UPGRADES[NINE_ALEPH - 1].cost);
  }

  /** Buys the planned Functions and respecs when a fresh start reaches further. */
  private functions(s: State): void {
    const list = this.plan(s);
    const ideal = this.ideal(s, list);
    if (better(list, ideal, s.sing.bought) && !this.reachable(s, list, ideal) && respecFunctions(s)) this.journal.note(s.playedMs, "respec", `for ${ideal.join(",")}`);
    for (const id of buyList(s, list, s.baseless.points < BASELESS.respecCost)) this.bought(s, id);
  }

  /** Returns the Challenge 8 push list once its wide cap was reached, else the growth list. */
  private plan(s: State): readonly number[] {
    if (!this.wideSeen || has(s, KEY_UPGRADES.omega) || s.omega.active !== 0) return GROW;
    const push = this.ideal(s, PUSH);
    return PUSH_KEYS.every((id) => push.includes(id)) ? PUSH : GROW;
  }

  /** Returns the Functions a fresh respec would buy from the list. */
  private ideal(s: State, list: readonly number[]): number[] {
    const { bought, ever, spent } = s.sing;
    s.sing.bought = baselessLevel(s) >= FREE_LEVEL ? [...BASELESS.freeFunctions] : [];
    s.sing.ever = [...ever];
    s.sing.spent = 0;
    buyList(s, list);
    const got = s.sing.bought;
    s.sing.bought = bought;
    s.sing.ever = ever;
    s.sing.spent = spent;
    return got;
  }

  /** Whether buying on from the current Functions also reaches every Function of the ideal set. */
  private reachable(s: State, list: readonly number[], ideal: readonly number[]): boolean {
    const { bought, ever, spent } = s.sing;
    s.sing.bought = [...bought];
    s.sing.ever = [...ever];
    buyList(s, list);
    const ok = ideal.every((id) => s.sing.bought.includes(id));
    s.sing.bought = bought;
    s.sing.ever = ever;
    s.sing.spent = spent;
    return ok;
  }

  private bought(s: State, id: number): void {
    const f = FUNCTIONS.find((x) => x.id === id);
    this.journal.note(s.playedMs, "function", `${id}: ${f?.text ?? ""}`);
    this.journal.first(s.playedMs, `function ${id}`);
  }

  /** Sets the level: top for records, cheap boosts, and banking; 1 in Challenges; else fastest. */
  private level(s: State): void {
    if (s.omega.active === 6) return;
    const top = 1 + s.sing.dm + s.sing.nw + s.manifolds;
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
    const bank = this.bank !== null || (s.omega.active > 0 && !s.collapse.autoBoost);
    if (s.challenge > 0 || this.eight) this.set(s, 1);
    else if (bank || (s.omega.active === 0 && s.boosts < CHEAP_BOOSTS)) this.set(s, top);
    else this.set(s, this.fastest(s, top));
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
    this.open = false;
    if (s.omega.active > 0 && !s.collapse.autoBoost) return;
    if (this.eight) {
      this.inEight(s);
      if (this.eight) return;
    }
    if (this.run) {
      this.attempt(s);
      if (this.run) return;
    }
    if (s.challenge !== 0) return;
    for (let c = 1; c < EIGHT; c++) {
      if (s.completions[c - 1] >= CORE.completions || !this.ready(s, c) || !canEnter(s, c)) continue;
      if (!enterChallenge(s, c)) continue;
      this.run = { c, since: s.playedMs, best: 0, bestAt: s.playedMs };
      this.journal.note(s.playedMs, "enter", `Challenge ${c}`);
      return;
    }
    const wide = this.wideOk(s);
    const gain = eightOp(s, wide) >= eightGoal(s, s.completions[EIGHT - 1]);
    const farm = this.farmable(s);
    this.open = gain && this.ready(s, EIGHT) && canEnter(s, EIGHT);
    if ((!gain && !farm) || !this.ready(s, EIGHT) || !canEnter(s, EIGHT)) return;
    if (!enterChallenge(s, EIGHT)) return;
    this.eight = { since: s.playedMs, last: 0, gain: 0, gainAt: s.playedMs, dec: 0, decAt: -1, farmUntil: -1, farm, wide, shifts: s.shifts, top: 0, topAt: s.playedMs };
    this.journal.note(s.playedMs, "enter", `Challenge 8${farm ? " · farm" : ""}`);
  }

  private ready(s: State, c: number): boolean {
    return s.boosts >= Math.max(CHEAP_BOOSTS, RETRY * this.failed[c - 1]);
  }

  /** Whether a Challenge 8 farm reaches its Dark Manifold goal in time. */
  private farmable(s: State): boolean {
    return this.farmGoal(s, PESSIMISM * capRate(s, false)) > 0;
  }

  /** Returns the decrementy a farm aims for: many Dark Manifolds, the next level, or 0. */
  private farmGoal(s: State, rate: number): number {
    const per = darkLog(s);
    const many = FARM_GAIN * Math.max(1, s.dark.manifolds) * per;
    if (rate * FARM_MS >= many) return many;
    const next = (singularityCost(s, "dm").toNumber() + darkSacrifice(s)) * per;
    return rate * this.farmLimit(s) >= next ? next : 0;
  }

  /** Whether the wide cap is owned and was not out of reach at fewer boosts. */
  private wideOk(s: State): boolean {
    return hasFunction(s, WIDE_FUNCTION) && s.boosts >= RETRY * this.narrowAt;
  }

  private farmLimit(s: State): number {
    return functionsUnlocked(s) && !starved(s, GROW) ? NEXT_FARM_MS : LOCKED_FARM_MS;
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
    if (s.playedMs - r.bestAt < STALL_MS && s.playedMs - r.since < TRY_MS) return;
    this.leave(s, r.c);
    this.run = null;
  }

  private leave(s: State, c: number): void {
    const before = s.completions[c - 1];
    if (canComplete(s)) completeChallenge(s);
    else exitChallenge(s);
    const after = s.completions[c - 1];
    if (after > before) {
      this.journal.note(s.playedMs, "complete", `Challenge ${c} · ${after}`);
      this.journal.first(s.playedMs, `challenge ${c}.${after}`);
    } else {
      this.failed[c - 1] = Math.max(1, s.boosts);
      this.journal.note(s.playedMs, "abandon", `Challenge ${c}`);
    }
  }

  /** Climbs to the Challenge 8 cap, farms decrementy there when worth it, then completes. */
  private inEight(s: State): void {
    const e = this.eight!;
    if (s.challenge !== EIGHT) return this.endEight(s);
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
    const stalled = s.playedMs - e.topAt > STALL_MS;
    const high = ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp;
    if (e.wide && s.shifts >= WIDE_SHIFTS && stalled && !high) {
      e.wide = false;
      e.last = 0;
      this.narrowAt = Math.max(1, s.boosts);
      this.journal.note(s.playedMs, "narrow", "Challenge 8 at base 4");
    }
    s.collapse.autoShift = !e.wide || s.shifts < WIDE_SHIFTS;
    const capped = s.ord >= eightCap(s, b);
    if (capped && e.wide && b === WIDE_SHIFTS) this.wideSeen = true;
    if (capped || (stalled && high)) {
      if (!capped && e.wide) this.narrowAt = Math.max(1, s.boosts);
      if (e.decAt < 0) {
        e.dec = s.decrementy;
        e.decAt = s.playedMs;
        return;
      }
      if (e.farmUntil < 0) e.farmUntil = this.farmEnd(s, e);
      if (s.playedMs < e.farmUntil) return;
      if (canMarkup(s) && markupGain(s) > s.op) markup(s);
      this.leave(s, EIGHT);
      return this.endEight(s);
    }
    if (s.playedMs - e.since > TRY_MS || (stalled && !e.wide && s.collapse.autoShift && !(s.op >= shiftCost(s) && shiftAllowed(s)))) {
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
    if (s.collapse.autoShift && shiftAllowed(s) && s.op >= shiftCost(s)) factorShift(s);
  }

  /** Returns when a farm reaches its goal at the decrementy rate measured at the cap. */
  private farmEnd(s: State, e: Eight): number {
    if (!e.farm) return s.playedMs;
    const rate = (s.decrementy - e.dec) / Math.max(1, s.playedMs - e.decAt);
    const goal = this.farmGoal(s, rate);
    const wait = rate > 0 && goal > 0 ? (goal - s.decrementy) / rate : 0;
    const end = s.playedMs + Math.min(this.farmLimit(s), Math.max(0, wait));
    this.journal.note(s.playedMs, "farm", `${((end - s.playedMs) / 60_000).toFixed(0)} min for ${s.dark.manifolds.toExponential(2)} → ${(goal / darkLog(s)).toExponential(2)} Dark Manifolds`);
    return end;
  }

  private endEight(s: State): void {
    this.eight = null;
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
    if (s.ord >= b ** (3 * b)) p.idle = true;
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
