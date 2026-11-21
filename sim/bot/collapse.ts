import { ALEPH_UPGRADES, COLLAPSE, UPGRADES } from "../../src/config";
import { buyUpgrade, canCollapse, collapse, refund, upgradeAvailable } from "../../src/game/actions";
import { alephAvailable, alephVisible, assign, buyAleph, buyAutoprestiger, buyOmega, canDistribute, distribute, maxAutoprestigers } from "../../src/game/collapse";
import { boosters, completionSum, has, hasAleph, milestone, sluggish, spentBoosters } from "../../src/game/rules";
import { singularityCost, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const RATE_DROP = 0.8;
const STALE_MS = 5 * 60_000;
const OMEGA_RESERVE = 3;
const AUTO_SPEND = 10;
const FIRST = 16;
const BULK_FROM = 20;
const EIGHT_TARGET = 20;
const MIN_SECONDS = 120;

/** Plays the Collapse layer: when to collapse, where Cardinals go, and what ℵω buys. */
export class CollapsePolicy {
  private bestRate = 0;
  private grewAt = 0;
  private lastCard = 0;

  constructor(private readonly journal: Journal) {}

  /** Collapses for the first time as soon as Booster upgrade 16 is affordable. */
  first(s: State): boolean {
    if (s.collapse.unlocked || has(s, FIRST)) return false;
    if (!upgradeAvailable(s, FIRST)) {
      if (completionSum(s) < (UPGRADES[FIRST - 1].completions ?? 0) || boosters(s) + spentBoosters(s) < UPGRADES[FIRST - 1].cost || !has(s, 12)) return false;
      refund(s);
      if (!upgradeAvailable(s, FIRST)) return false;
    }
    const boosts = s.boosts;
    buyUpgrade(s, FIRST);
    this.journal.first(s.playedMs, "collapse 1", `${boosts} boosts · ${s.collapse.cardinals} Cardinals`);
    return true;
  }

  /** Collapses for a new milestone at once, or when Cardinals per second start to fall. */
  decide(s: State, count: number): boolean {
    const c = s.collapse;
    if (!canCollapse(s) || (s.challenge > 0 && !milestone(s, 1.5))) {
      this.bestRate = 0;
      this.grewAt = s.playedMs;
      this.lastCard = 0;
      return false;
    }
    const card = c.maxCard.toNumber();
    if (card > this.lastCard) {
      this.lastCard = card;
      this.grewAt = s.playedMs;
    }
    const rate = card / Math.max(c.seconds, 1);
    this.bestRate = Math.max(this.bestRate, rate);
    const nextMilestone = COLLAPSE.sluggish[sluggish(s)];
    const secure = s.boosts <= nextMilestone;
    const fading = card >= 1 && c.seconds >= MIN_SECONDS && (rate < RATE_DROP * this.bestRate || s.playedMs - this.grewAt > STALE_MS);
    if (!secure && !fading) return false;
    const boosts = s.boosts;
    const before = sluggish(s);
    collapse(s);
    this.journal.note(s.playedMs, "collapse", `#${count + 1} · ${boosts} boosts · +${card} Cardinals`);
    this.journal.first(s.playedMs, `collapse ${count + 1}`);
    for (let k = before; k < sluggish(s); k++) this.journal.first(s.playedMs, `milestone ${k + 1}`, `≤ ${COLLAPSE.sluggish[k]} boosts`);
    return true;
  }

  /** Spreads Cardinals, converts ℵ into ℵω for the next Aleph upgrade, and buys automation. */
  spend(s: State): void {
    const c = s.collapse;
    if (canDistribute(s)) distribute(s);
    if (c.cardinals.gte(1)) {
      let low = 1;
      for (let i = 0; i < 3; i++) if (c.points[i].lt(c.points[low])) low = i;
      assign(s, low, true);
    }
    if (milestone(s, 1.5)) {
      c.qol.completeAt = 3;
      c.qol.eightAt = EIGHT_TARGET;
    }
    const next = ALEPH_UPGRADES.findIndex((u, i) => !u.locked && !hasAleph(s, i + 1) && alephVisible(s, i + 1));
    const cost = next >= 0 ? ALEPH_UPGRADES[next].cost : singularityUnlocked(s) ? singularityCost(s, "nw").toNumber() : Infinity;
    const least = Math.min(c.points[0].toNumber(), c.points[1].toNumber(), c.points[2].toNumber());
    if (c.omega.lt(cost) && least >= OMEGA_RESERVE * (cost - c.omega.toNumber())) while (c.omega.lt(cost) && buyOmega(s, cost - c.omega.toNumber() > 4));
    if (next >= 0) {
      if (alephAvailable(s, next + 1)) {
        buyAleph(s, next + 1);
        this.journal.note(s.playedMs, "aleph", `${next + 1}: ${ALEPH_UPGRADES[next].text}`);
      }
    }
    const far = next < 0 || c.omega.toNumber() * AUTO_SPEND < ALEPH_UPGRADES[next].cost;
    if (!milestone(s, 10) || !far) return;
    if (c.omega.gte(COLLAPSE.autoBulkCost * BULK_FROM)) maxAutoprestigers(s);
    else for (let i = 0; i < BULK_FROM && buyAutoprestiger(s, c.shiftAuto <= c.boostAuto ? "shiftAuto" : "boostAuto"); i++);
  }
}
