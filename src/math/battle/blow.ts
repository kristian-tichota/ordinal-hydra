import Decimal from "break_eternity.js";
import { type Ord, cmp, isZero } from "../ordinal";
import { type Battle, type DuelLevel, EXACT_INT, type Fighter, type Rules, effRegrowth, rootNecksOrd } from "./core";

function rawCopiesOrd(f: Fighter, ord: Ord, n: Decimal): number {
  if (f.regrowth.kind === "const") return f.regrowth.c;
  if (f.regrowth.kind === "chorus") return rootNecksOrd(ord);
  const x = n.toNumber();
  return x <= EXACT_INT ? x : Infinity;
}

export function copiesAt(f: Fighter, ord: Ord, n: Decimal): number {
  const raw = rawCopiesOrd(f, ord, n);
  if (!Number.isFinite(raw)) return Infinity;
  return effRegrowth(raw, f.divisor, f.pulse);
}

export function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: new Decimal(n0), regrew: b.regrew, gain: b.gain.add(b.n).sub(n0), mark: null, floor: b.floor, exactCount: b.exactCount };
}

/** Returns the counter the next blow sees: n₀ on a fresh Lull root neck, else n. */
export function counter(b: Battle, rules: Rules, f: Fighter): Decimal {
  return rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
}

/** Returns the running total of a battle, monotonic even under Lull or Blood-Price. */
export function shown(b: Battle, rules: Rules, n0: number): Decimal {
  return rules.lull ? b.gain.add(n0).add(b.mark ? b.n.sub(n0) : 0) : b.n.add(b.gain);
}

/** Returns the running total when finite, else the last finite one. */
export function floorOf(b: Battle, rules: Rules, f: Fighter): Decimal | undefined {
  const cur = shown(b, rules, f.n0);
  return cur.isFinite() ? cur : b.floor;
}

/** Classifies a CNF exponent into one of the five discrete Arena blow levels. */
export function expScale(exp: Ord): DuelLevel {
  if (exp.length === 0) return 1;
  const top = exp[0];
  if (exp.length === 1 && isZero(top.exp)) return top.coef === 1 ? 2 : 3;
  if (top.exp.length === 1 && isZero(top.exp[0].exp) && top.exp[0].coef === 1) return 4;
  return 5;
}
