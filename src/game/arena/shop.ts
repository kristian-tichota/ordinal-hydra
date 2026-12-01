import { ASPECTS, type Ability, BROOD, GIFT, type Gate, LAWS, OPPONENTS, type OpponentSpec, REFUND_REST_MS, REGROWTH, STEADY, type TierSpec } from "../../config";
import type { GiftMode } from "../../math/battle";
import type { State } from "../state";
import { arenaOpen, gateMet } from "./duel";
import { ownsRung } from "./fighter";

function wonTiers(s: State, o: OpponentSpec): TierSpec[] {
  return o.tiers.slice(0, s.arena.tiers[o.id]);
}

/** Returns the Laurels of ladder steps 1 to level. */
export function sumCost(steps: readonly { cost: number }[], level: number): number {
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

function clearAbilities(a: State["arena"]): void {
  a.steady = 0;
  a.laws.fill(false);
  a.pick = 0;
  a.gift = 0;
  a.giftPick = 0;
  a.brood = false;
  a.giftMode = "rage";
  a.aspects.fill(false);
  a.worn = 0;
}

/** Refunds all owned Arena abilities and rests every opponent for REFUND_REST_MS. */
export function refundAll(s: State): boolean {
  if (!arenaOpen(s) || laurelsSpent(s) === 0) return false;
  clearAbilities(s.arena);
  restAll(s);
  return true;
}

/** Refunds every ability without rest when a loaded save spends more Laurels than it earned. */
export function settleLaurels(s: State): void {
  if (laurels(s) < 0) clearAbilities(s.arena);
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

/** Buys Aspect i, or toggles it once owned; at most one Aspect is worn. */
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
