import Decimal from "break_eternity.js";
import { CORE, INCREMENTY_UPGRADES } from "../../src/config";
import { canManifold, manifold, maxIncrementy } from "../../src/game/actions";
import { boostCost, has, incrementyCost, incrementyRateLog, tier2Speed } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { PSI_UNIT } from "../../src/math/psi";
import type { Journal } from "./journal";

const FARM_SHARE = 0.25;
const KEEP_SHARE = 0.5;
const DWELL_MS = 60_000;
const ONE_TIME_FROM = 3;

/** Spends Incrementy and turns the Markup autobuyer off while farming is worth the wait. */
export class IncrementyPolicy {
  private farming = false;
  private since = -Infinity;

  constructor(private readonly journal: Journal) {}

  private target(s: State): Decimal | null {
    let best: Decimal | null = null;
    const last = has(s, 12) ? INCREMENTY_UPGRADES.length : ONE_TIME_FROM;
    for (let i = 0; i < last; i++) {
      if (!INCREMENTY_UPGRADES[i].repeat && s.iups[i] > 0) continue;
      const cost = incrementyCost(s, i);
      if (!best || cost.lt(best)) best = cost;
    }
    return best;
  }

  /** Seconds until the target at the farming rate, where the ordinal equals OP. */
  private farmSeconds(s: State, target: Decimal): number {
    const rateLog = incrementyRateLog({ ...s, ord: Math.max(s.op, s.ord) });
    const missing = target.sub(s.incrementy);
    if (missing.lte(0)) return 0;
    return Math.pow(10, Math.log10(Math.max(missing.toNumber(), 1)) - rateLog);
  }

  step(s: State): void {
    maxIncrementy(s);
    if (canManifold(s)) manifold(s);
    const psi = s.op >= CORE.overflowOp && s.challenge === 0;
    const target = has(s, 8) && psi ? this.target(s) : null;
    if (!target) return this.toggle(s, false);
    const boostEta = (boostCost(s) - s.op) / (tier2Speed(s) * PSI_UNIT);
    const share = this.farming ? KEEP_SHARE : FARM_SHARE;
    this.toggle(s, this.farmSeconds(s, target) < share * boostEta);
  }

  private toggle(s: State, farm: boolean): void {
    if (farm === this.farming || s.playedMs - this.since < DWELL_MS) return;
    this.farming = farm;
    this.since = s.playedMs;
    s.autoMarkup = !farm;
    this.journal.note(s.playedMs, farm ? "farm" : "unfarm", `Incrementy ${s.incrementy}`);
  }
}
