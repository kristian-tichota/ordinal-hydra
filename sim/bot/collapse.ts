import { ALEPH_UPGRADES, COLLAPSE, KEY_UPGRADES, UPGRADES } from "../../src/config";
import { buyUpgrade, canCollapse, collapse, refund, upgradeAvailable } from "../../src/game/actions";
import { alephAvailable, alephVisible, assign, boostRate, buyAleph, buyAutoprestiger, buyOmega, canDistribute, distribute, maxAutoprestigers } from "../../src/game/collapse";
import { boosters, completionSum, has, hasAleph, milestone, sluggish, spentBoosters } from "../../src/game/rules";
import { singularityCost, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const OMEGA_RESERVE = 1;
const AUTO_SPEND = 10;
const FIRST = 16;
const BULK_FROM = 20;
const EIGHT_TARGET = 20;
const MIN_SECONDS = 120;
const GRIND_S = 48 * 3600;
const AUTO_HEADROOM = 10;
const HALVINGS = 3;
const SHIFTS_PER_BOOST = 8;

/** Plays the Collapse layer: when to collapse, where Cardinals go, and what ℵω buys. */
export class CollapsePolicy {
  /** Whether Collapses wait, for previews of later Factor Boosts. */
  hold = false;
  /** Whether this Collapse attempts the next Sluggish Milestone. */
  attempting = false;
  /** Played time at which an attempt gives up. */
  giveUp = Infinity;
  private kept = 0;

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

  /** Returns the Factor Boost count of the next Sluggish Milestone, or Infinity. */
  next(s: State): number {
    const n = COLLAPSE.sluggish[sluggish(s)];
    return n >= 0 && n < COLLAPSE.bhoBoosts ? n : Infinity;
  }

  /** Returns the Factor Boost cap of a Sluggish Milestone attempt, or Infinity. */
  cap(s: State): number {
    return s.collapse.unlocked && this.attempting && s.playedMs < this.giveUp ? this.next(s) : Infinity;
  }

  /** Collapses for a new milestone at once, or when waiting no longer pays. */
  decide(s: State, count: number, keep: () => boolean): boolean {
    const c = s.collapse;
    if (this.hold || !canCollapse(s) || (s.challenge > 0 && !milestone(s, 1.5))) return false;
    const card = c.maxCard.toNumber();
    const secure = s.boosts <= COLLAPSE.sluggish[sluggish(s)];
    if (!secure && (card < 1 || c.seconds < MIN_SECONDS || this.grinding(s) || keep())) return false;
    const boosts = s.boosts;
    const before = sluggish(s);
    collapse(s);
    this.journal.note(s.playedMs, "collapse", `#${count + 1} · ${boosts} boosts · +${card} Cardinals`);
    this.journal.first(s.playedMs, `collapse ${count + 1}`);
    for (let k = before; k < sluggish(s); k++) this.journal.first(s.playedMs, `milestone ${k + 1}`, `≤ ${COLLAPSE.sluggish[k]} boosts`);
    return true;
  }

  /** Whether this Collapse waits for the Booster upgrade that unlocks the Singularity. */
  private grinding(s: State): boolean {
    if (!milestone(s, 1.5) || has(s, KEY_UPGRADES.singularity)) return false;
    const goal = UPGRADES[KEY_UPGRADES.singularity - 1].cost + spentBoosters(s);
    const left = Math.sqrt(2 * goal) - s.boosts;
    const rate = Math.max(boostRate(s), s.collapse.bestFbps);
    return !(rate > 0 && left / rate >= GRIND_S);
  }

  /** Spreads Cardinals, converts ℵ into ℵω, and spends ℵω on Aleph upgrades and automation. */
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
    const least = (): number => Math.min(c.points[0].toNumber(), c.points[1].toNumber(), c.points[2].toNumber());
    if (milestone(s, 10) && least() >= Math.max(2, 2 * this.kept)) {
      for (let i = 0; i < HALVINGS; i++) buyOmega(s, true);
      this.kept = least();
    }
    if (c.omega.lt(cost) && least() >= OMEGA_RESERVE * (cost - c.omega.toNumber())) while (c.omega.lt(cost) && buyOmega(s, cost - c.omega.toNumber() > 4));
    if (next >= 0 && alephAvailable(s, next + 1)) {
      buyAleph(s, next + 1);
      this.journal.note(s.playedMs, "aleph", `${next + 1}: ${ALEPH_UPGRADES[next].text}`);
    }
    const far = next < 0 || c.omega.toNumber() * AUTO_SPEND < ALEPH_UPGRADES[next].cost;
    const ample = Math.min(c.shiftAuto / SHIFTS_PER_BOOST, c.boostAuto) >= AUTO_HEADROOM * Math.max(1, c.bestFbps);
    if (!milestone(s, 10) || !far || ample) return;
    if (c.omega.gte(COLLAPSE.autoBulkCost * BULK_FROM)) maxAutoprestigers(s);
    else for (let i = 0; i < BULK_FROM && buyAutoprestiger(s, c.shiftAuto <= c.boostAuto ? "shiftAuto" : "boostAuto"); i++);
  }
}
