import Decimal from "break_eternity.js";
import { type Battle, type Fighter, type Rules, type Strength, Unfold, cmpStrength, effRegrowth, rootNecksOrd, tally } from "../math/battle";
import { type Ord, type Term, ZERO, cmp, finiteValue, fund, isOne, isSucc, isZero, pred, toText } from "../math/ordinal";
import { Stride, crown } from "../math/stride";
import { type Fronds, IDLE, MORPH } from "./frond";

/** Elision levels of a plan: every beat, or whole runs. */
export const FULL = 0;
export const WHOLE = 1;

/** Highest playback rate of a duel that fits its time. */
export const RATE_MAX = 12;

const NONE: readonly Term[] = [];
const STAND_S = 0.4;
const OPENERS = 2;
const RUSH_FROM = 10;
const RUSH_UNTIL = 3;
const RUSH_MAX = 64;
const STAND_IN = 4;
const ENDLESS = 64;
const TOWER_FROM = 4;
const TOWER_TO = 12;
const WHITTLE = 400;
const FORWARD = 400;
const EXACT = 2 ** 53;
const STALLS = 3;
const LADDER = 60;
const LADDER_COPIES = 6;

export interface SpireSplit {
  readonly promoted: Term | null;
  readonly outer: readonly Term[];
  readonly loose: number;
}

/** Splits root terms into the promoted Spire trunk, compact sibling spires, and loose base heads. */
export function splitSpire(root: readonly Term[], canopy: boolean): SpireSplit {
  let loose = 0;
  const spires: Term[] = [];
  for (let i = 0; i < root.length; i++) {
    const t = root[i];
    if (t.exp.length === 0) loose += t.coef;
    else spires.push(t);
  }
  if (spires.length === 0) return { promoted: null, outer: NONE, loose };
  const idx = canopy ? 0 : spires.length - 1;
  const promoted = spires[idx];
  const outer: Term[] = [];
  for (let i = 0; i < spires.length; i++) {
    const t = spires[i];
    if (i !== idx) outer.push(t);
    else if (t.coef > 1) outer.push({ exp: t.exp, coef: t.coef === Infinity ? Infinity : t.coef - 1 });
  }
  return { promoted, outer, loose };
}

/** Returns the rate, rising from 1 over span, that plays rest beat seconds in left seconds. */
export function paceRate(rest: number, left: number, span: number): number {
  if (rest <= left) return 1;
  const x = Math.max(0, Math.min(1, 1 - left / span));
  const top = 1 + (2 * (rest - left)) / (span * (1 - x * x));
  if (top <= RATE_MAX) return 1 + (top - 1) * x;
  const over = (rest - left) / ((RATE_MAX - 1) * span);
  if (over >= 1 - x) return rest / left;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const p = (lo + hi) / 2;
    if ((1 - x ** (p + 1)) / (p + 1) > over) lo = p;
    else hi = p;
  }
  return 1 + (RATE_MAX - 1) * x ** lo;
}

/** Returns the number of largest-first sweeps that bring a top exponent down to nothing. */
function ladder(exp: Ord, copies: number): number {
  const r = Math.max(1, Math.min(LADDER_COPIES, copies));
  let steps = 1;
  for (let e = exp; e.length > 0 && steps < LADDER; steps++) e = isSucc(e) ? pred(e) : fund(e, r);
  return steps;
}

/** Returns true when two battle states hold the same hydra and counters. */
function same(a: Battle, b: Battle): boolean {
  if (a === b) return true;
  if (a.ord.length !== b.ord.length || !a.n.eq(b.n) || !a.gain.eq(b.gain)) return false;
  for (let i = a.ord.length - 1; i >= 0; i--) if (a.ord[i].coef !== b.ord[i].coef || cmp(a.ord[i].exp, b.ord[i].exp) !== 0) return false;
  return true;
}

/** Chooses the beats of a duel and plays each one on a frond hydra. */
export class Plan {
  battle: Battle = { ord: [], n: new Decimal(0), regrew: 0, gain: new Decimal(0), mark: null };
  /** State before the last beat. */
  from: Battle | null = null;
  reached = false;
  /** Strength of a goal reached without an exact winning state. */
  won: Strength | null = null;
  /** Whether the runs stand on the open Spire trunk. */
  lifted = false;
  level = FULL;
  /** Whether the last beat cut one copy, and whether that copy was a successor neck. */
  single = false;
  stumped = false;
  /** Sound pitch class of the last beat. */
  pitch = 0;
  /** Hydras that a chain of cuts passed, or null where a count is inexact. */
  readonly passed: (Ord | null)[] = [];
  private fighter!: Fighter;
  private rules: Rules = {};
  private target: Strength | null = null;
  private winState: Battle | null = null;
  private spire = false;
  private count = 0;
  private stalls = 0;
  private readonly unfold = new Unfold();
  private readonly stride = new Stride();
  private readonly vast = new Set<string>();
  private readonly tower: Term[] = [];
  private blurKey = "";
  private blur: Ord = ZERO;

  start(f: Fighter, rules: Rules, target: Strength | null, winState: Battle | null): void {
    this.fighter = f;
    this.rules = rules;
    this.target = target;
    this.winState = winState;
    this.battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.from = null;
    this.reached = false;
    this.won = null;
    this.level = FULL;
    this.count = 0;
    this.stalls = 0;
    this.unfold.reset();
    this.stride.reset();
    this.vast.clear();
    this.tower.length = 0;
    this.blurKey = "";
    this.passed.length = 0;
    this.spire = f.aspects.includes("spire");
    this.lifted = this.spire && splitSpire(this.terms(this.battle), f.canopy).promoted !== null;
  }

  /** Takes over the state of another plan of the same duel. */
  copy(from: Plan): void {
    this.fighter = from.fighter;
    this.rules = from.rules;
    this.target = from.target;
    this.winState = from.winState;
    this.battle = from.battle;
    this.from = from.from;
    this.reached = from.reached;
    this.won = from.won;
    this.lifted = from.lifted;
    this.level = from.level;
    this.count = from.count;
    this.stalls = from.stalls;
    this.spire = from.spire;
    this.unfold.copy(from.unfold);
    this.stride.copy(from.stride);
    this.vast.clear();
    for (const k of from.vast) this.vast.add(k);
    this.tower.length = 0;
    for (const t of from.tower) this.tower.push(t);
    this.blurKey = from.blurKey;
    this.blur = from.blur;
  }

  /** Whether no beat is left: goal reached, hydra gone, or beats without effect. */
  get over(): boolean {
    return this.reached || Boolean(this.battle.collapsed) || isZero(this.battle.ord) || this.stalls >= STALLS;
  }

  /** Engine step kind of the last beat. */
  get kind(): number {
    return this.unfold.kind;
  }

  get clean(): boolean {
    return this.unfold.clean;
  }

  /** Whether every count of the hydra is exact. */
  get exact(): boolean {
    return this.vast.size === 0 && this.battle.n.isFinite();
  }

  /** Sets the form in which fronds draws this plan. */
  pose(fronds: Fronds): void {
    fronds.lift = this.lifted;
    fronds.canopy = this.fighter.canopy && !this.lifted;
  }

  /** Shows the hydra at rest. */
  still(fronds: Fronds): void {
    const root = this.terms(this.battle);
    if (this.lifted) {
      const sp = splitSpire(root, this.fighter.canopy);
      fronds.trunkFrom = fronds.trunkTo = sp.promoted ? 1 : 0;
      fronds.setBase(sp.outer, sp.outer, sp.loose, sp.loose, false, false);
      fronds.rest(sp.promoted ? sp.promoted.exp : NONE);
      return;
    }
    fronds.trunkFrom = fronds.trunkTo = 0;
    fronds.rest(root);
  }

  /** Plays the next beat on fronds; a sweep drains up to group runs. */
  step(fronds: Fronds, group = 1): boolean {
    const before = this.battle;
    const root = this.terms(before);
    if (root.length === 0 || this.over) return false;
    const sp = this.spire ? splitSpire(root, this.fighter.canopy) : null;
    if (this.lifted && !sp?.promoted) {
      this.lifted = false;
      this.pose(fronds);
    }
    this.from = before;
    this.count++;
    if (this.lifted && sp?.promoted) this.trunk(fronds, sp, group);
    else this.root(fronds, root, group);
    if (fronds.kind === IDLE) fronds.dur = STAND_S;
    this.stalls = same(before, this.battle) ? this.stalls + 1 : 0;
    return true;
  }

  /** Plays every run that is left draining in one sweep. */
  raze(fronds: Fronds): void {
    const root = this.terms(this.battle);
    const sp = this.lifted ? splitSpire(root, this.fighter.canopy) : null;
    const runs = sp ? (sp.promoted ? sp.promoted.exp : NONE) : root;
    fronds.trunkFrom = sp?.promoted ? 1 : 0;
    fronds.trunkTo = 0;
    if (sp) fronds.setBase(sp.outer, NONE, sp.loose, 0, false, false);
    fronds.sweep(runs, NONE);
    if (fronds.kind === IDLE) fronds.clear(runs);
  }

  /** Returns the number of whole-run sweeps that end the duel from here. */
  cost(): number {
    const f = this.fighter;
    const root = this.terms(this.battle);
    if (root.length === 0) return 0;
    const trunk = this.lifted ? splitSpire(root, f.canopy).promoted : null;
    if (trunk) return trunk.coef === 1 && (Boolean(this.rules.torch) || this.regrown(this.battle) <= 1) ? Math.max(1, trunk.exp.length) + root.length - 1 : root.length + 2;
    return f.canopy ? ladder(root[0].exp, this.regrown(this.battle)) : root.length;
  }

  /** Jumps to the goal, or as far as coarse steps reach. */
  forward(): void {
    const before = this.battle;
    if (this.winState) {
      this.battle = this.winState;
      this.reached = true;
    }
    for (let k = 0; k < FORWARD && !this.reached && this.battle.ord.length > 0; k++) this.advance(5);
    this.mark(before, this.battle);
  }

  /** Returns the shown root runs of b; a run past exact counting has an endless count. */
  terms(b: Battle): Term[] {
    const src = this.fighter.canopy && b.canopy ? b.canopy : b.ord;
    const out: Term[] = [];
    for (const t of src) {
      const key = toText(t.exp);
      const raw = typeof t.coef === "number" ? t.coef : t.coef.toNumber();
      const coef = raw > EXACT || this.vast.has(key) ? Infinity : raw;
      if (coef > 0) out.push({ exp: key === this.blurKey ? this.blur : t.exp, coef });
    }
    for (const t of this.tower) {
      let i = 0;
      while (i < out.length && cmp(out[i].exp, t.exp) > 0) i++;
      if (i < out.length && cmp(out[i].exp, t.exp) === 0) out[i] = t;
      else out.splice(i, 0, t);
    }
    return out;
  }

  private hurried(): boolean {
    return this.level >= WHOLE && this.count > OPENERS;
  }

  private root(fronds: Fronds, was: readonly Term[], group: number): void {
    const f = this.fighter;
    const rules = this.rules;
    const before = this.battle;
    const top = was[f.canopy ? 0 : was.length - 1];
    const whole = this.stride.whole(top.exp, top.coef, f.canopy, this.hurried());
    const heads = crown(top.exp);
    const veiled = this.blurKey !== "" && top.exp === this.blur;
    const endless = !whole && !veiled && finiteValue(top.exp) === null && !isSucc(top.exp) && this.regrown(before) === Infinity;
    const chained = !veiled && !whole && !f.canopy && this.stride.chain > 2 && heads > RUSH_FROM && heads <= RUSH_MAX;
    this.single = !whole || veiled;
    this.stumped = !isZero(top.exp) && isSucc(top.exp);
    this.pitch = isZero(top.exp) ? 0 : this.stumped ? 1 : 2;
    let low = heads;
    if (veiled) {
      this.advance(1);
      const under = this.battle.ord[this.battle.ord.length - 1];
      low = under ? crown(under.exp) : 0;
      if (low === RUSH_UNTIL && !this.reached && !this.battle.collapsed) this.raise();
      else this.blurKey = "";
    } else if (chained) low = this.stepDown(heads);
    else if (!whole) this.advance(1);
    else this.drop(group);
    if (endless && !this.reached && !this.battle.collapsed) this.veil(top.exp);
    const under = this.battle.ord[this.battle.ord.length - 1];
    if (this.tower.length > 0 && !veiled && (!under || cmp(under.exp, this.tower[this.tower.length - 1].exp) >= 0)) this.tower.length = 0;
    const rest = this.terms(this.battle);
    fronds.trunkFrom = 0;
    fronds.trunkTo = 0;
    if (this.battle.collapsed) {
      fronds.armed = false;
      fronds.clear(was);
    } else if (veiled) fronds.rush(was, rest, heads, low, true);
    else if (chained) fronds.rush(was, rest, heads, low);
    else if (whole) fronds.sweep(was, rest, group > 1 || rules.torch || f.canopy ? 0 : this.regrown(before));
    else {
      fronds.cut(was, rest, Boolean(rules.torch));
      if (fronds.kind === MORPH) fronds.sweep(was, rest);
    }
  }

  /** Plays a beat of a lifted Spire duel with the active trunk open. */
  private trunk(fronds: Fronds, sp: SpireSplit, group: number): void {
    const f = this.fighter;
    const rules = this.rules;
    const before = this.battle;
    const promoted = sp.promoted!;
    const wasExp = promoted.exp;
    if (!f.canopy && sp.loose > 0) {
      const whole = this.stride.whole(ZERO, sp.loose, false, this.hurried());
      this.single = !whole;
      this.stumped = false;
      this.pitch = 0;
      if (whole) this.drop(1);
      else this.advance(1);
      const after = splitSpire(this.terms(this.battle), f.canopy);
      fronds.trunkFrom = 1;
      fronds.trunkTo = after.promoted ? 1 : 0;
      fronds.setBase(sp.outer, after.outer, sp.loose, after.loose, true, false);
      if (this.battle.collapsed) {
        fronds.armed = false;
        fronds.clear(wasExp);
      } else if (whole) fronds.sweep(wasExp, wasExp);
      else fronds.cut(wasExp, wasExp);
      return;
    }
    const lone = promoted.coef === 1 && (Boolean(rules.torch) || this.regrown(before) <= 1);
    const front = lone && wasExp.length > 0 ? wasExp[wasExp.length - 1] : promoted;
    const whole = this.stride.whole(front.exp, front.coef, !lone && f.canopy, this.hurried());
    this.single = !whole;
    this.stumped = !isZero(front.exp) && isSucc(front.exp);
    this.pitch = isZero(front.exp) ? 0 : this.stumped ? 1 : 2;
    if (!whole) this.advance(1);
    else if (lone) this.whittle(wasExp, group);
    else this.drop(group);
    const rest = this.terms(this.battle);
    const after = splitSpire(rest, f.canopy);
    const nowExp = after.promoted ? after.promoted.exp : NONE;
    fronds.trunkFrom = 1;
    fronds.trunkTo = after.promoted ? 1 : 0;
    if (this.battle.collapsed) {
      fronds.armed = false;
      fronds.setBase(sp.outer, NONE, sp.loose, 0, false, false);
      fronds.clear(wasExp);
    } else if (!after.promoted) {
      fronds.setBase(sp.outer, NONE, sp.loose, after.loose, false, false);
      fronds.swapTrunk(wasExp, NONE);
    } else {
      const down = cmp(nowExp, wasExp) < 0;
      fronds.setBase(sp.outer, after.outer, sp.loose, after.loose, false, !whole && down && after.promoted.coef > 1);
      if (!whole && down) fronds.cut(wasExp, nowExp, false);
      else if (whole && lone && down) fronds.sweep(wasExp, nowExp, 0);
      else fronds.swapTrunk(wasExp, nowExp);
    }
  }

  /** Advances the battle by one engine step at a level. */
  private advance(level: 1 | 5): void {
    const b = this.battle;
    this.battle = this.unfold.step(b, this.rules, this.fighter, level, this.target);
    this.mark(b, this.battle);
    this.arrive();
  }

  /** Drops up to count runs under the blade, each in one exact step. */
  private drop(count: number): void {
    for (let i = 0; i < count && !this.reached && !this.battle.collapsed && this.battle.ord.length > 0; i++) {
      const b = this.battle;
      const runs = this.terms(b).length;
      this.battle = this.unfold.sweep(b, this.rules, this.fighter, this.target);
      this.mark(b, this.battle);
      this.arrive();
      if (!this.fighter.canopy && this.terms(this.battle).length >= runs) break;
    }
  }

  /** Cuts runs on a single Spire trunk until count runs finish. */
  private whittle(sub: readonly Term[], count: number): void {
    const pivot = count < sub.length ? sub[sub.length - 1 - count].exp : null;
    for (let i = 0; i < WHITTLE && !this.reached && !this.battle.collapsed; i++) {
      const root = this.terms(this.battle);
      if (root.length !== 1 || root[0].coef !== 1 || root[0].exp.length === 0) break;
      const now = root[0].exp;
      if (pivot && cmp(now[now.length - 1].exp, pivot) >= 0) return;
      this.advance(1);
    }
    if (!pivot && !this.over) this.drop(1);
  }

  /** Cuts down a chain of crowns to three heads and returns the crown it reached. */
  private stepDown(heads: number): number {
    this.passed.length = 0;
    while (heads > RUSH_UNTIL && !this.reached && !this.battle.collapsed) {
      this.advance(1);
      const terms = this.terms(this.battle);
      const top = terms[terms.length - 1];
      if (!top || crown(top.exp) !== heads - 1) break;
      heads--;
      this.passed.push(this.exact ? this.battle.ord : null);
    }
    this.stride.chain = 0;
    return heads;
  }

  /** Returns the copies a cut neck of b regrows. */
  private regrown(b: Battle): number {
    const f = this.fighter;
    const at = this.rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const raw = f.regrowth.kind === "const" ? f.regrowth.c : f.regrowth.kind === "chorus" ? rootNecksOrd(b.ord) : at.toNumber();
    return raw <= EXACT ? effRegrowth(raw, f.divisor, f.pulse) : Infinity;
  }

  /** Shows the crown that a cut at an endless counter opened as endless. */
  private veil(cut: Ord): void {
    const ord = this.battle.ord;
    const low = ord.length > 0 ? ord[ord.length - 1].exp : ZERO;
    if (this.fighter.canopy || this.lifted || !isOne(cut[cut.length - 1].exp) || crown(low) !== STAND_IN) return;
    this.blurKey = toText(low);
    this.blur = [...low.slice(0, -1), { exp: ZERO, coef: ENDLESS }];
  }

  /** Stands the endless runs that a collapsed endless crown leaves behind it. */
  private raise(): void {
    const stem = this.blur.slice(0, -1);
    this.blurKey = "";
    this.tower.length = 0;
    for (let k = TOWER_TO; k >= TOWER_FROM; k--) this.tower.push({ exp: [...stem, { exp: ZERO, coef: k }], coef: Infinity });
  }

  /** Notes the root runs that a cut regrew past exact counting. */
  private mark(before: Battle, after: Battle): void {
    for (const k of this.vast) if (!after.ord.some((t) => toText(t.exp) === k)) this.vast.delete(k);
    if (this.fighter.regrowth.kind !== "lin" || this.fighter.canopy) return;
    const at = this.rules.lull && !before.mark ? new Decimal(this.fighter.n0) : before.n;
    if (at.isFinite() && at.lte(EXACT)) return;
    for (const t of after.ord) {
      const had = before.ord.find((o) => cmp(o.exp, t.exp) === 0);
      if (!had || t.coef > had.coef) this.vast.add(toText(t.exp));
    }
  }

  private arrive(): void {
    if (!this.target || this.reached) return;
    const s = tally(this.rules, this.fighter, this.battle);
    if (!s || cmpStrength(s, this.target) < 0) return;
    this.reached = true;
    if (this.winState) this.battle = this.winState;
    else this.won = s;
  }
}
