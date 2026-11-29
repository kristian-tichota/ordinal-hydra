import Decimal from "break_eternity.js";
import { type Battle, type Fighter, type Rules, type Strength, Unfold, cmpStrength, effRegrowth, rootNecksOrd, tally } from "../../math/battle";
import { type Ord, type Term, ZERO, cmp, finiteValue, fund, isOne, isSucc, isZero, nat, natSum, pred, toText } from "../../math/ordinal";
import { Stride, crown } from "../../math/stride";
import { type Fronds, IDLE, MORPH } from "../frond";
import { EXACT, clamp01 } from "../num";

/** Elision levels of a plan: every beat, or whole runs. */
export const FULL = 0;
export const WHOLE = 1;

/** Highest playback rate of a duel that fits its time. */
export const RATE_MAX = 45;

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
const FORWARD = 400;
const STALLS = 3;
const LADDER = 60;
const LADDER_COPIES = 6;
const TAIL_STEPS = 600;
const TAIL_RUNS = 48;
const LAND_COST = 8;

/** Returns the rate, rising from 1 over span, that plays rest beat seconds in left seconds. */
export function paceRate(rest: number, left: number, span: number): number {
  if (rest <= left) return 1;
  const x = clamp01(1 - left / span);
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
  /** Whether every beat is one cut on the real engine. */
  literal = false;
  /** Whether the last beat cut one copy, and whether that copy was a successor neck. */
  single = false;
  stumped = false;
  /** Sound pitch class of the last beat. */
  pitch = 0;
  private fighter!: Fighter;
  private rules: Rules = {};
  private target: Strength | null = null;
  private winState: Battle | null = null;
  /** Fight of the hydra that the first Spire stem carries, while that stem stands. */
  private inner: Plan | null = null;
  private stem: Ord = ZERO;
  /** Waiting stems that one cut of a head on the stem adds, and the stems waiting. */
  private spawn = 0;
  private queue = 0;
  /** Whether cuts of heads on the stem raise the counter: the stem is seared and regrows no stem. */
  private counted = false;
  private landing = false;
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
    this.queue = 0;
    this.landing = false;
    const on = Object.entries(rules).filter(([, v]) => v);
    this.counted = on.length === 1 && on[0][0] === "torch";
    const calm = on.every(([k]) => k === "lull");
    const stem = !this.literal && f.aspects.includes("spire") && (calm || this.counted) && f.ord.length === 1 && f.ord[0].coef === 1 ? f.ord[0].exp : ZERO;
    this.stem = stem;
    this.inner = null;
    if (stem.length > 0) {
      const copies = this.regrown(this.battle);
      const c = Number.isFinite(copies) ? copies : 1;
      this.spawn = this.counted || c < 2 ? 0 : c - 1;
      this.inner = new Plan();
      if (this.counted) this.inner.start({ ...f, ord: stem, aspects: [] }, {}, target, null);
      else this.inner.start({ ...f, ord: stem, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false, regrowth: { kind: "const", c } }, {}, null, null);
    }
    this.lifted = this.inner !== null;
    this.winState = this.lifted ? null : winState;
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
    this.literal = from.literal;
    this.count = from.count;
    this.stalls = from.stalls;
    this.stem = from.stem;
    this.spawn = from.spawn;
    this.counted = from.counted;
    this.queue = from.queue;
    this.landing = from.landing;
    if (from.inner) (this.inner ??= new Plan()).copy(from.inner);
    else this.inner = null;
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
    if (this.inner) return this.reached;
    return this.reached || Boolean(this.battle.collapsed) || isZero(this.battle.ord) || this.stalls >= STALLS;
  }

  /** Engine step kind of the last beat. */
  get kind(): number {
    return (this.inner ?? this).unfold.kind;
  }

  get clean(): boolean {
    return (this.inner ?? this).unfold.clean;
  }

  /** Returns the runs that fronds shows: the hydra on the stem, or the root runs. */
  runs(): Term[] {
    return this.inner ? this.inner.runs() : this.terms(this.battle);
  }

  /** Sets the form in which fronds draws this plan. */
  pose(fronds: Fronds): void {
    fronds.lift = this.lifted;
    fronds.canopy = this.fighter.canopy && !this.lifted;
    fronds.stemmed = this.fighter.aspects.includes("spire") && !this.lifted;
  }

  /** Shows the hydra at rest. */
  still(fronds: Fronds): void {
    fronds.trunkFrom = fronds.trunkTo = this.inner ? 1 : 0;
    this.line(fronds, this.queue, this.queue, false);
    fronds.rest(this.runs());
  }

  /** Plays the next beat on fronds; a sweep drains up to group runs. */
  step(fronds: Fronds, group = 1): boolean {
    if (this.landing) {
      this.landing = false;
      fronds.armed = true;
      this.line(fronds, 0, 0, false);
    }
    if (this.inner) return !this.reached && this.crown(fronds, this.inner, group);
    const before = this.battle;
    const root = this.terms(before);
    if (root.length === 0 || this.over) return false;
    this.from = before;
    this.count++;
    this.root(fronds, root, group);
    if (fronds.kind === IDLE) fronds.dur = STAND_S;
    this.stalls = same(before, this.battle) ? this.stalls + 1 : 0;
    return true;
  }

  /** Plays every run that is left draining in one sweep. */
  raze(fronds: Fronds): void {
    const runs = this.runs();
    fronds.trunkFrom = this.inner ? 1 : 0;
    fronds.trunkTo = 0;
    this.line(fronds, this.queue, 0, false);
    fronds.sweep(runs, NONE);
    if (fronds.kind === IDLE) fronds.clear(runs);
  }

  /** Returns the number of whole-run sweeps that end the duel from here. */
  cost(): number {
    if (this.inner) return this.inner.cost() + LAND_COST;
    const root = this.terms(this.battle);
    if (root.length === 0) return 0;
    return this.fighter.canopy ? ladder(root[0].exp, this.regrown(this.battle)) : root.length;
  }

  /** Jumps to the goal, or as far as coarse steps reach. */
  forward(): void {
    if (this.inner) this.settle();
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
    const whole = !this.literal && this.stride.whole(top.exp, top.coef, f.canopy, this.hurried());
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
      fronds.wilt(was);
    } else if (veiled) fronds.rush(was, rest, heads, low, true);
    else if (chained) fronds.rush(was, rest, heads, low);
    else if (whole) fronds.sweep(was, rest, group > 1 || rules.torch || f.canopy || f.aspects.includes("spire") ? 0 : this.regrown(before));
    else {
      fronds.cut(was, rest, Boolean(rules.torch));
      if (fronds.kind === MORPH) fronds.sweep(was, rest);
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

  /** Cuts down a chain of crowns to three heads and returns the crown it reached. */
  private stepDown(heads: number): number {
    while (heads > RUSH_UNTIL && !this.reached && !this.battle.collapsed) {
      this.advance(1);
      const terms = this.terms(this.battle);
      const top = terms[terms.length - 1];
      if (!top || crown(top.exp) !== heads - 1) break;
      heads--;
    }
    this.stride.chain = 0;
    return heads;
  }

  /** Plays one beat of the hydra on the Spire stem and counts the stems that it adds. */
  private crown(fronds: Fronds, inner: Plan, group: number): boolean {
    this.from = this.battle;
    this.count++;
    if (inner.over) {
      this.land(fronds);
      return true;
    }
    const was = inner.runs();
    const top = was[was.length - 1];
    const heads = top.exp.length === 0 ? top.coef : 0;
    inner.level = this.level;
    inner.step(fronds, group);
    const cuts = heads > 0 ? (inner.single ? 1 : group > 1 ? Infinity : heads) : inner.single ? 0 : Infinity;
    const before = this.queue;
    if (this.spawn > 0 && cuts > 0) this.queue = before + cuts * this.spawn;
    if (this.counted) {
      this.battle = { ...this.battle, n: inner.battle.n, floor: inner.battle.floor, exactCount: inner.battle.exactCount };
      this.reached = inner.reached;
      this.won = inner.won;
    }
    this.single = inner.single;
    this.stumped = inner.stumped;
    this.pitch = inner.pitch;
    fronds.trunkFrom = fronds.trunkTo = 1;
    this.line(fronds, before, this.queue, this.spawn > 0 && cuts > 0);
    return true;
  }

  /** Sets the queue of waiting stems behind the Spire stem. */
  private line(fronds: Fronds, before: number, after: number, spawned: boolean): void {
    fronds.setQueue(this.stem, before, after, spawned);
  }

  /** Replaces the spent stem by the smallest waiting stems as root runs. */
  private settle(): void {
    const b = this.battle;
    this.inner = null;
    this.lifted = false;
    this.battle = { ord: this.tail(), n: b.n, regrew: 0, gain: new Decimal(0), mark: null, floor: b.floor, exactCount: b.exactCount };
  }

  /** Plays the spent stem retracting while the waiting stems stand up as root runs. */
  private land(fronds: Fronds): void {
    const queue = this.queue;
    this.settle();
    this.pose(fronds);
    this.line(fronds, queue, 0, false);
    this.single = false;
    this.stumped = false;
    this.pitch = 0;
    fronds.trunkFrom = 1;
    fronds.trunkTo = 0;
    fronds.armed = false;
    this.landing = true;
    fronds.morph(NONE, this.runs());
  }

  /** Returns the root runs left when the first stem is spent: its bare head and the smallest waiting stems. */
  private tail(): Ord {
    const spent: Ord = [{ exp: ZERO, coef: 1 }];
    if (this.spawn === 0) return spent;
    const f: Fighter = { ...this.fighter, ord: this.stem, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false, regrowth: { kind: "const", c: this.spawn + 1 } };
    const copies = this.spawn + 1;
    const high = finiteValue(this.stem[0].exp) ?? copies;
    let tall = 2;
    while (tall < high && copies ** (tall + 1) <= TAIL_RUNS) tall++;
    const unfold = new Unfold();
    const out: Term[] = [];
    let b: Battle = { ord: high < 2 ? this.stem : [{ exp: nat(tall), coef: 1 }], n: new Decimal(1), regrew: 0, gain: new Decimal(0), mark: null };
    for (let i = 0; i < TAIL_STEPS && b.ord.length > 0; i++) {
      const bare = isZero(b.ord[b.ord.length - 1].exp);
      b = unfold.step(b, {}, f, 1);
      if (bare) out.push({ exp: b.ord, coef: this.spawn });
    }
    return natSum(out.slice(-TAIL_RUNS), spent);
  }

  /** Returns the copies a cut neck of b regrows. */
  regrown(b: Battle): number {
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
