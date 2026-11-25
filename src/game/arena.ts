import Decimal from "break_eternity.js";
import { ASPECTS, type Ability, BROOD, CLASSES, type ClassId, GIFT, type Gate, LAWS, OPPONENTS, type OpponentSpec, PERKS, type PerkId, REFUND_REST_MS, REGROWTH, REST_CAP_MS, REST_MS, STEADY, type Style, type TierGoal, type TierSpec } from "../config";
import { type AspectId, type Fighter, type GiftMode, type Regrowth, type Rules, type Strength, cmpStrength, evaluate, hardy, prepare } from "../math/battle";
import { type Ord, add, cmp, evalAt, fromInt, nat, omegaPow, parseOrd } from "../math/ordinal";
import { psiHtml, psiTerm } from "../math/psi";
import { base, psiMode } from "./rules";
import type { State } from "./state";

const goals = new WeakMap<object, Strength>();

export function goalStrength(goal: TierGoal): Strength {
  if (typeof goal === "number") return { kind: "num", mag: new Decimal(goal) };
  if ("e" in goal) return { kind: "num", mag: Decimal.pow10(goal.e) };
  if ("ee" in goal) return { kind: "num", mag: Decimal.pow10(Decimal.pow10(goal.ee)) };
  if ("tower" in goal) return { kind: "num", mag: Decimal.tetrate(10, goal.tower) };
  let out = goals.get(goal);
  if (!out) goals.set(goal, (out = { kind: "fgh", index: omegaPow(parseOrd(goal.fgh)), arg: new Decimal(10), approx: false }));
  return out;
}

/** Whether the main game has reached the ψ scale. */
export function psiOpen(s: State): boolean {
  return s.collapse.unlocked || psiMode(s);
}

export function gateMet(s: State, gate: Gate): boolean {
  return s.best.shifts >= (gate.shifts ?? 0) && s.boosts >= (gate.boosts ?? 0) && s.best.markups >= (gate.markups ?? 0) && (!gate.psi || psiOpen(s));
}

const ordMemo = { ord: -1, over: -1, base: -1, val: [] as Ord };

export function hydraOrd(s: State): Ord {
  const b = base(s);
  if (s.ord !== ordMemo.ord || s.over !== ordMemo.over || b !== ordMemo.base) {
    ordMemo.ord = s.ord;
    ordMemo.over = s.over;
    ordMemo.base = b;
    ordMemo.val = add(fromInt(s.ord, b), nat(s.over));
  }
  return ordMemo.val;
}

const limits = new Map<ClassId, Ord>();

/** Returns the largest hydra written in the class base below ω^bound. */
export function classLimit(id: ClassId): Ord {
  let out = limits.get(id);
  if (!out) {
    const { base: c, bound } = CLASSES[id];
    const terms = [];
    for (let e = evalAt(bound, c) - 1; e >= 0; e--) terms.push({ exp: fromInt(e, c), coef: c - 1 });
    limits.set(id, (out = terms));
  }
  return out;
}

export interface WeighIn {
  ord: Ord;
  base: number;
  /** Whether Zeus trimmed the hydra to the class limit. */
  trimmed: boolean;
}

/** Returns the hydra and base a duel in a class uses: the main hydra, or the class limit above it. */
export function weighIn(s: State, id: ClassId): WeighIn {
  if (!psiMode(s)) {
    const ord = hydraOrd(s);
    if (cmp(ord, classLimit(id)) <= 0) return { ord, base: base(s), trimmed: false };
  }
  return { ord: classLimit(id), base: CLASSES[id].base, trimmed: true };
}

/** Whether regrowth option i is owned. */
export function ownsRung(s: State, i: number): boolean {
  return i < STEADY.length ? i <= s.arena.steady : Boolean(s.arena.laws[i - STEADY.length]);
}

export function regrowthLabel(r: Regrowth): string {
  return REGROWTH.find((x) => x.value.kind === r.kind && (r.kind !== "const" || (x.value as { c: number }).c === r.c))?.label ?? "1";
}

export function pickedRung(s: State): number {
  return ownsRung(s, s.arena.pick) ? s.arena.pick : 0;
}

function pickedRegrowth(s: State): Regrowth {
  return REGROWTH[pickedRung(s)].value;
}

export function pickedGift(s: State): number {
  return Math.max(0, Math.min(s.arena.gift, s.arena.giftPick));
}

export function activeGiftMode(s: State): GiftMode {
  return s.arena.brood && s.arena.giftMode === "brood" ? "brood" : "rage";
}

/** Returns the worn Aspects that are owned, as a bit mask over ASPECTS. */
export function wornMask(s: State): number {
  let mask = 0;
  ASPECTS.forEach((_, i) => s.arena.aspects[i] && s.arena.worn & (1 << i) && (mask |= 1 << i));
  return mask;
}

/** Returns the worn Aspects in ASPECTS order. */
export function wornAspects(s: State): AspectId[] {
  const mask = wornMask(s);
  return ASPECTS.filter((_, i) => mask & (1 << i)).map((a) => a.id);
}

/** Returns the gift value spent as Rage or Brood. */
export function giftValue(s: State): number {
  return GIFT[pickedGift(s)].value;
}

/** Returns the starting counter before Aspects and opponent rules, from a base. */
export function startCount(s: State, from = base(s)): number {
  return from + (activeGiftMode(s) === "rage" ? giftValue(s) : 0);
}

/** Returns the bare root heads added by Brood. */
export function broodCount(s: State): number {
  return activeGiftMode(s) === "brood" ? giftValue(s) : 0;
}

/** Returns the hydra copy weighed in for a class, before Aspect transforms and opponent rules. */
export function fighter(s: State, id: ClassId): Fighter {
  const w = weighIn(s, id);
  const n0 = startCount(s, w.base);
  return {
    ord: w.ord,
    term: null,
    label: "",
    n0,
    rawN0: n0,
    regrowth: pickedRegrowth(s),
    aspects: wornAspects(s),
    brood: broodCount(s),
    divisor: 1,
    canopy: false,
    pulse: false,
  };
}

export interface Loadout {
  rules: Rules;
  fighter: Fighter;
}

/** Returns the rules of an opponent joined by the allies of one of its tiers. */
export function tierRules(style: Style, tier?: TierSpec): Rules {
  const rules: Rules = { ...opponent(style).rules };
  for (const ally of tier?.allies ?? []) Object.assign(rules, opponent(ally).rules);
  return rules;
}

/** Returns the rules of the duel for an opponent's next tier. */
export function duelRules(s: State, style: Style): Rules {
  return tierRules(style, nextTier(s, style) ?? undefined);
}

/** Returns the class of an opponent's next tier, or its last tier once the ladder is won. */
export function duelClass(s: State, style: Style): ClassId {
  const spec = opponent(style);
  return (nextTier(s, style) ?? spec.tiers[spec.tiers.length - 1]).cls;
}

export function loadout(s: State, style: Style): Loadout {
  const rules = duelRules(s, style);
  return { rules, fighter: prepare(rules, fighter(s, duelClass(s, style))) };
}

/** Returns the effective starting parameters shown on an opponent row. */
export function duelStart(s: State, style: Style): { regrowth: Regrowth; n0: number; rawN0: number; brood: number; divisor: number; canopy: boolean; pulse: boolean; aspects: AspectId[]; from: number; trimmed: boolean } {
  const rules = duelRules(s, style);
  const w = weighIn(s, duelClass(s, style));
  const aspects = wornAspects(s);
  const brood = broodCount(s);
  const from = startCount(s, w.base);
  const rawN0 = from;
  const n0 = rules.lull || aspects.includes("spire") ? 1 : rawN0;
  const divisor = rules.hubris ? Math.max(1, rawN0) : 1;
  return { regrowth: pickedRegrowth(s), n0, rawN0, brood, divisor, canopy: Boolean(rules.volley || aspects.includes("aegis")), pulse: aspects.includes("hydria"), aspects, from, trimmed: w.trimmed };
}

export function strengthVs(s: State, style: Style): Strength {
  const l = loadout(s, style);
  return evaluate(l.rules, l.fighter);
}

/** Returns the Hardy number of the current hydra at its base. */
export function hydraNumber(s: State): Strength {
  if (psiMode(s)) {
    const term = psiTerm(s.ord);
    return { kind: "term", term, key: term, label: psiHtml(s.ord), arg: new Decimal(base(s)), slow: false, approx: false, add: 0 };
  }
  return hardy(hydraOrd(s), new Decimal(base(s)));
}

export function opponent(style: Style): OpponentSpec {
  return OPPONENTS.find((o) => o.id === style)!;
}

export function restLeft(s: State, style: Style): number {
  return Math.max(0, s.arena.rest[style] - s.playedMs);
}

/** Whether the Arena is accessible outside Challenges and Omega Challenges. */
export function arenaOpen(s: State): boolean {
  return s.challenge === 0 && s.omega.active === 0;
}

/** Returns an opponent's lowest unwon tier, or null once its ladder is won. */
export function nextTier(s: State, style: Style): TierSpec | null {
  return opponent(style).tiers[s.arena.tiers[style]] ?? null;
}

/** Whether an opponent's next tier is open: its opponent's and its own progress gates are met. */
export function tierOpen(s: State, style: Style): boolean {
  const tier = nextTier(s, style);
  return !!tier && gateMet(s, opponent(style).gate) && gateMet(s, tier.gate ?? {});
}

export function canDuel(s: State, style: Style): boolean {
  return arenaOpen(s) && tierOpen(s, style) && restLeft(s, style) === 0;
}

export interface DuelResult extends Loadout {
  style: Style;
  raw: Fighter;
  strength: Strength;
  before: number;
  after: number;
  /** Whether Zeus trimmed the hydra to the class limit. */
  trimmed: boolean;
  restMs: number;
  laurels: number;
  apples: number;
  perks: PerkId[];
}

/** Resolves a duel against an opponent's next tier without mutating state. */
export function resolve(s: State, style: Style): DuelResult | null {
  if (!canDuel(s, style)) return null;
  const tier = nextTier(s, style)!;
  const raw = fighter(s, tier.cls);
  const rules = tierRules(style, tier);
  const prepared = prepare(rules, raw);
  const strength = evaluate(rules, prepared);
  const win = cmpStrength(strength, goalStrength(tier.goal)) >= 0;
  const before = s.arena.tiers[style];
  return {
    rules,
    fighter: prepared,
    style,
    raw,
    strength,
    before,
    after: before + (win ? 1 : 0),
    trimmed: weighIn(s, tier.cls).trimmed,
    restMs: win ? 0 : restFor(s.arena.losses[style] + 1),
    laurels: win ? tier.laurels : 0,
    apples: win ? tier.apples : 0,
    perks: win && tier.perk ? [tier.perk] : [],
  };
}

/** Returns the rest after a given number of consecutive lost duels. */
export function restFor(losses: number): number {
  return Math.min(REST_CAP_MS, REST_MS * 2 ** Math.max(0, losses - 1));
}

/** Pays a resolved duel, or rests a losing opponent longer per consecutive loss. */
export function payout(s: State, r: DuelResult): void {
  if (r.after === r.before) {
    const losses = ++s.arena.losses[r.style];
    s.arena.rest[r.style] = s.playedMs + restFor(losses);
  } else {
    s.arena.losses[r.style] = 0;
    if (!r.trimmed) s.arena.early[r.style] |= 1 << r.before;
  }
  s.arena.tiers[r.style] = r.after;
}

/** Resolves and pays a duel immediately. */
export function fight(s: State, style: Style): DuelResult | null {
  const r = resolve(s, style);
  if (r) payout(s, r);
  return r;
}

function wonTiers(s: State, o: OpponentSpec): TierSpec[] {
  return o.tiers.slice(0, s.arena.tiers[o.id]);
}

function sumCost(steps: readonly { cost: number }[], level: number): number {
  let sum = 0;
  for (let i = 1; i <= level; i++) sum += steps[i].cost;
  return sum;
}

function earned(s: State, key: "laurels" | "apples"): number {
  let sum = 0;
  for (const o of OPPONENTS) for (const t of wonTiers(s, o)) sum += t[key];
  return sum;
}

export function laurelsEarned(s: State): number {
  return earned(s, "laurels");
}

export function applesEarned(s: State): number {
  return earned(s, "apples");
}

/** Returns the Laurels currently spent on owned abilities. */
export function laurelsSpent(s: State): number {
  const a = s.arena;
  let spent = sumCost(STEADY, a.steady) + sumCost(GIFT, a.gift) + (a.brood ? BROOD.cost : 0);
  LAWS.forEach((l, i) => (spent += a.laws[i] ? l.cost : 0));
  ASPECTS.forEach((x, i) => (spent += a.aspects[i] ? x.cost : 0));
  return spent;
}

/** Returns the unspent Laurels. */
export function laurels(s: State): number {
  return laurelsEarned(s) - laurelsSpent(s);
}

function restAll(s: State): void {
  const until = s.playedMs + REFUND_REST_MS;
  for (const o of OPPONENTS) s.arena.rest[o.id] = Math.max(s.arena.rest[o.id], until);
}

/** Refunds all owned Arena abilities and rests every opponent for REFUND_REST_MS. */
export function refundAll(s: State): boolean {
  if (!arenaOpen(s) || laurelsSpent(s) === 0) return false;
  const a = s.arena;
  a.steady = 0;
  a.laws.fill(false);
  a.pick = 0;
  a.gift = 0;
  a.giftPick = 0;
  a.brood = false;
  a.giftMode = "rage";
  a.aspects.fill(false);
  a.worn = 0;
  restAll(s);
  return true;
}

/** Refunds an Arena ability and rests every opponent for REFUND_REST_MS. */
export function refundAbility(s: State, kind: Ability, i = 0): boolean {
  if (!arenaOpen(s)) return false;
  const a = s.arena;
  if (kind === "steady" && a.steady > 0) a.steady--;
  else if (kind === "law" && i >= 0 && i < LAWS.length && a.laws[i]) a.laws[i] = false;
  else if (kind === "gift" && a.gift > 0) {
    a.gift--;
    if (a.giftPick > a.gift) a.giftPick = a.gift;
  } else if (kind === "brood" && a.brood) {
    a.brood = false;
    a.giftMode = "rage";
  } else if (kind === "aspect" && i >= 0 && i < ASPECTS.length && a.aspects[i]) {
    a.aspects[i] = false;
    a.worn &= ~(1 << i);
  } else return false;
  if (!ownsRung(s, a.pick)) for (a.pick = REGROWTH.length - 1; !ownsRung(s, a.pick); a.pick--);
  restAll(s);
  return true;
}

function affordable(s: State, step: { cost: number; gate: Gate } | undefined): boolean {
  return arenaOpen(s) && !!step && laurels(s) >= step.cost && gateMet(s, step.gate);
}

/** Buys the next steady rung and selects it. */
export function buySteady(s: State): boolean {
  if (!affordable(s, STEADY[s.arena.steady + 1])) return false;
  s.arena.pick = ++s.arena.steady;
  return true;
}

/** Buys regrowth law i and selects it. */
export function buyLaw(s: State, i: number): boolean {
  if (i < 0 || i >= LAWS.length || s.arena.laws[i] || !affordable(s, LAWS[i])) return false;
  s.arena.laws[i] = true;
  s.arena.pick = STEADY.length + i;
  return true;
}

export function pickRegrowth(s: State, rung: number): boolean {
  if (!arenaOpen(s) || rung < 0 || rung >= REGROWTH.length || !ownsRung(s, rung)) return false;
  s.arena.pick = rung;
  return true;
}

/** Buys the next Gift rank and selects it. */
export function buyGift(s: State): boolean {
  if (!affordable(s, GIFT[s.arena.gift + 1])) return false;
  s.arena.giftPick = ++s.arena.gift;
  return true;
}

/** Selects any owned Gift rank without cooldown. */
export function pickGift(s: State, rank: number): boolean {
  if (!arenaOpen(s) || rank < 0 || rank > s.arena.gift) return false;
  s.arena.giftPick = rank;
  return true;
}

/** Buys Brood mode and selects it. */
export function buyBrood(s: State): boolean {
  if (s.arena.brood || !affordable(s, BROOD)) return false;
  s.arena.brood = true;
  s.arena.giftMode = "brood";
  return true;
}

/** Switches between Rage and Brood when owned. */
export function pickGiftMode(s: State, mode: GiftMode): boolean {
  if (!arenaOpen(s) || (mode === "brood" && !s.arena.brood)) return false;
  s.arena.giftMode = mode;
  return true;
}

function wear(s: State, i: number): void {
  s.arena.worn = 1 << i;
}

/** Buys Aspect i, or toggles it once owned; only one Aspect is worn at a time. */
export function useAspect(s: State, i: number): boolean {
  if (!arenaOpen(s) || i < 0 || i >= ASPECTS.length) return false;
  if (s.arena.aspects[i]) {
    if (s.arena.worn & (1 << i)) s.arena.worn &= ~(1 << i);
    else wear(s, i);
    return true;
  }
  if (!affordable(s, ASPECTS[i])) return false;
  s.arena.aspects[i] = true;
  wear(s, i);
  return true;
}

export function earnedPerk(s: State, id: PerkId): boolean {
  for (const o of OPPONENTS) {
    const n = Math.min(s.arena.tiers[o.id], o.tiers.length);
    for (let i = 0; i < n; i++) if (o.tiers[i].perk === id) return true;
  }
  return false;
}

export function hasPerk(s: State, id: PerkId): boolean {
  return s.settings.perks[id] && earnedPerk(s, id);
}

export function togglePerk(s: State, id: PerkId): boolean {
  if (!arenaOpen(s) || !earnedPerk(s, id)) return false;
  s.settings.perks[id] = !s.settings.perks[id];
  return true;
}

export const PERK_IDS = Object.keys(PERKS) as PerkId[];
