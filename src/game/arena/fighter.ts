import { ASPECTS, CLASSES, type ClassId, GIFT, REGROWTH, STEADY } from "../../config";
import type { AspectId, Fighter, GiftMode, Regrowth } from "../../math/battle";
import { type Ord, add, cmp, evalAt, fromInt, nat } from "../../math/ordinal";
import { base, psiMode } from "../rules";
import type { State } from "../state";

const ordMemo = { ord: -1, over: -1, base: -1, val: [] as Ord };

function hydraOrd(s: State): Ord {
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

/** Returns a class duel's hydra and base: the main hydra, capped at the class limit. */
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
function giftValue(s: State): number {
  return GIFT[pickedGift(s)].value;
}

/** Returns the starting counter before Aspects and opponent rules, from a base. */
export function startCount(s: State, from = base(s)): number {
  return from + (activeGiftMode(s) === "rage" ? giftValue(s) : 0);
}

/** Returns the bare root heads added by Brood. */
function broodCount(s: State): number {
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
