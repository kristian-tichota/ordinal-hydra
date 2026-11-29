import Decimal from "break_eternity.js";
import { INCREMENTY_UPGRADES } from "../../src/config";
import { buyIncrementy, canManifold, manifold } from "../../src/game/actions";
import { has, incrementyCost } from "../../src/game/rules";
import type { State } from "../../src/game/state";

const ONE_TIME_FROM = 3;
const SPARE = 0.01;
const INFINITE = new Decimal(Infinity);

/** Returns how many Incrementy upgrades the interface offers. */
const offered = (s: State): number => (has(s, 12) ? INCREMENTY_UPGRADES.length : ONE_TIME_FROM);
/** Whether upgrade i is a one-time upgrade already bought. */
const owned = (s: State, i: number): boolean => !INCREMENTY_UPGRADES[i].repeat && s.iups[i] > 0;
/** Returns the one-time upgrades bought plus the Manifolds. */
const gains = (s: State): number => s.iups.reduce((n, v, i) => n + (INCREMENTY_UPGRADES[i].repeat ? 0 : v), 0) + s.manifolds;

/** Saves Incrementy for one-time upgrades first and takes Manifolds when offered. */
export class IncrementyPolicy {
  private key = "";
  private low = INFINITE;

  /** Returns the cheapest one-time upgrade left, else the cheapest repeatable one. */
  private target(s: State): number {
    let once = -1;
    let again = -1;
    const last = offered(s);
    for (let i = 0; i < last; i++) {
      const repeat = INCREMENTY_UPGRADES[i].repeat;
      if (owned(s, i)) continue;
      const cost = incrementyCost(s, i);
      if (repeat && (again < 0 || cost.lt(incrementyCost(s, again)))) again = i;
      if (!repeat && (once < 0 || cost.lt(incrementyCost(s, once)))) once = i;
    }
    return once >= 0 ? once : again;
  }

  /** Buys the target upgrade and anything costing at most a small share of it. */
  private spend(s: State): void {
    const last = offered(s);
    for (let bought = true; bought; ) {
      bought = false;
      const target = this.target(s);
      if (target < 0) return;
      const spare = incrementyCost(s, target).mul(SPARE);
      for (let i = 0; i < last; i++) {
        if (owned(s, i)) continue;
        const cost = incrementyCost(s, i);
        if (i === target || cost.lte(spare)) bought = buyIncrementy(s, i) || bought;
      }
    }
  }

  /** Returns the cheapest upgrade cost still open, or Infinity. */
  private floor(s: State): Decimal {
    const last = offered(s);
    let low: Decimal | null = null;
    for (let i = 0; i < last; i++) {
      if (owned(s, i)) continue;
      const cost = incrementyCost(s, i);
      if (!low || cost.lt(low)) low = cost;
    }
    return low ?? INFINITE;
  }

  /** Spends Incrementy and returns whether a one-time upgrade or a Manifold was gained. */
  step(s: State): boolean {
    const key = s.iups.join() + s.upgrades.length + s.omega.active;
    if (key === this.key && s.incrementy.lt(this.low) && !canManifold(s)) return false;
    const before = gains(s);
    this.spend(s);
    if (canManifold(s)) manifold(s);
    this.key = s.iups.join() + s.upgrades.length + s.omega.active;
    this.low = this.floor(s);
    return gains(s) > before;
  }
}
