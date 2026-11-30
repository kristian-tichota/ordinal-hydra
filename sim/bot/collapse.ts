import Decimal from "break_eternity.js";
import { ALEPH_UPGRADES, BASELESS, COLLAPSE, KEY_UPGRADES, UPGRADES } from "../../src/config";
import { buyUpgrade, canCollapse, collapse, refund, upgradeAvailable } from "../../src/game/actions";
import { alephAvailable, alephVisible, assign, boostRate, buyAleph, buyAutoprestiger, buyOmega, canDistribute, distribute, maxAutoprestigers } from "../../src/game/collapse";
import { baselessLevel, boostMult, boosters, cardExponent, completionSum, hadFunction, has, hasAleph, milestone, sluggish, spentBoosters, treeCardinalMult } from "../../src/game/rules";
import { functionsUnlocked, singularityCost, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";
import { KEEP_ALEPH, endgame, span } from "./shared";

const OMEGA_RESERVE = 1;
/** ℵ₂ power before the first ℵω, so Challenge 8 still reaches 3 completions. */
const OMEGA_POWER = 9990;
const AUTO_SPEND = 10;
const FIRST = 16;
const BULK_FROM = 20;
const EIGHT_TARGET = 20;
const MIN_SECONDS = 120;
const GRIND_S = 48 * 3600;
const AUTO_HEADROOM = 10;
const HALVINGS = 3;
const SHIFTS_PER_BOOST = 8;
const HARVEST_GAIN = 10;
const LATE_GAIN = 2;
const LONG_S = 24 * 3600;
const STALE_S = 3 * LONG_S;
const OMEGA_WAIT_S = 3600;
/** Played time an endgame Collapse builds Factor Boosts before its harvest. */
const ENDGAME_HARVEST_MS = 60 * 3600e3;
const BURST_POINTS = 6;
const BURST_S = 300;

/** Whether a harvest beats the best Collapse enough, or the Collapse ran three days. */
export function harvestDue(s: State): boolean {
  const c = s.collapse;
  if (!hasAleph(s, KEEP_ALEPH) || c.seconds < MIN_SECONDS) return false;
  return keptGain(s) >= (c.seconds >= LONG_S ? LATE_GAIN : HARVEST_GAIN) * c.mostOnce.toNumber() || c.seconds >= STALE_S;
}

/** Returns the Cardinals a harvest of the kept Factor Boosts pays. */
function keptGain(s: State): number {
  const kept = Math.floor(s.boosts * COLLAPSE.keepBoosts);
  return Math.pow(Math.max(kept - COLLAPSE.cardOffset, 1), cardExponent(0)) * treeCardinalMult(s);
}

/** Returns the index of the next visible Aleph upgrade not yet bought, or -1. */
function nextAleph(s: State): number {
  return ALEPH_UPGRADES.findIndex((u, i) => !u.locked && !hasAleph(s, i + 1) && alephVisible(s, i + 1));
}

/** Plays the Collapse layer: when to collapse, where Cardinals go, and what ℵω buys. */
export class CollapsePolicy {
  /** Whether Collapses wait, for previews of later Factor Boosts. */
  hold = false;
  /** Whether this Collapse attempts the next Sluggish Milestone. */
  attempting = false;
  /** Played time at which an attempt gives up. */
  giveUp = Infinity;
  /** Whether no Challenge completions are pending, so a Collapse loses nothing. */
  settled = true;
  private kept = 0;
  private harvest = false;
  /** Played time of the last harvest Collapse. */
  harvestedAt = -Infinity;
  private runFrom = 0;
  private runSeconds = Infinity;
  private bursts = 0;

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
    if (singularityUnlocked(s) && this.burst(s)) {
      this.bursts++;
      collapse(s);
      this.journal.note(s.playedMs, "burst", `${s.baseless.points} Refund Points`);
      return true;
    }
    if (singularityUnlocked(s)) {
      if (s.omega.active > 0 || (!this.harvest && !this.settled)) return false;
      if (!(hasAleph(s, KEEP_ALEPH) ? this.ripe(s) : this.better(s, card))) return false;
      if (this.harvest) this.harvestedAt = s.playedMs;
      this.harvest = hasAleph(s, KEEP_ALEPH) && !this.harvest;
    } else {
      const secure = s.boosts <= COLLAPSE.sluggish[sluggish(s)];
      if (!secure && (card < 1 || c.seconds < MIN_SECONDS || this.grinding(s) || keep())) return false;
    }
    const boosts = s.boosts;
    const before = sluggish(s);
    this.bursts = 0;
    collapse(s);
    this.journal.note(s.playedMs, "collapse", `#${count + 1} · ${boosts} boosts · +${card} Cardinals`);
    this.journal.first(s.playedMs, `collapse ${count + 1}`);
    for (let k = before; k < sluggish(s); k++) this.journal.first(s.playedMs, `milestone ${k + 1}`, `≤ ${COLLAPSE.sluggish[k]} boosts`);
    return true;
  }

  /** Whether a Collapse without kept Factor Boosts beats the best one, or ran three days. */
  private better(s: State, card: number): boolean {
    const c = s.collapse;
    if (s.challenge !== 0 || c.seconds < MIN_SECONDS || card < 1) return false;
    const most = c.mostOnce.toNumber();
    return card >= HARVEST_GAIN * most || (c.seconds >= LONG_S && card >= LATE_GAIN * most) || c.seconds >= STALE_S;
  }

  /** Whether a quick Collapse pays a Refund Point that respecs still need. */
  private burst(s: State): boolean {
    return this.bursts < BURST_POINTS && functionsUnlocked(s) && hadFunction(s, BASELESS.refundFunction) && baselessLevel(s) < 1 && s.baseless.points < BURST_POINTS && s.collapse.seconds < BURST_S && s.challenge === 0 && s.omega.active === 0 && this.settled;
  }

  /** Whether this Collapse waits for the Booster upgrade that unlocks the Singularity. */
  private grinding(s: State): boolean {
    if (!milestone(s, 1.5) || has(s, KEY_UPGRADES.singularity)) return false;
    const goal = UPGRADES[KEY_UPGRADES.singularity - 1].cost + spentBoosters(s);
    const left = Math.sqrt(2 * goal) - s.boosts;
    const rate = Math.max(boostRate(s), s.collapse.bestFbps);
    return !(rate > 0 && left / rate >= GRIND_S);
  }

  /** Whether a long Collapse can end in a harvest, or a harvest can bank. */
  private ripe(s: State): boolean {
    const c = s.collapse;
    if (this.harvest) return c.seconds >= MIN_SECONDS && c.maxCard.gte(1);
    if (endgame(s)) return s.challenge === 0 && this.runMs(s) >= span(s, ENDGAME_HARVEST_MS) && keptGain(s) > c.mostOnce.toNumber();
    return s.challenge === 0 && harvestDue(s) && !this.nearOmega(s);
  }

  /** Returns the played time since the current Collapse began. */
  private runMs(s: State): number {
    if (s.collapse.seconds < this.runSeconds) this.runFrom = s.playedMs - s.collapse.seconds * 1000;
    this.runSeconds = s.collapse.seconds;
    return s.playedMs - this.runFrom;
  }

  /** Whether Booster upgrade 24 comes within as long again as this Collapse has run. */
  private nearOmega(s: State): boolean {
    const u = UPGRADES[KEY_UPGRADES.omega - 1];
    if (has(s, KEY_UPGRADES.omega) || completionSum(s) < (u.completions ?? 0)) return false;
    const rate = boostRate(s);
    return rate > 0 && (Math.sqrt(2 * u.cost) - s.boosts) / rate <= Math.max(OMEGA_WAIT_S, s.collapse.seconds);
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
    if (singularityUnlocked(s)) return this.spendLate(s);
    const next = nextAleph(s);
    const cost = next >= 0 ? ALEPH_UPGRADES[next].cost : Infinity;
    const least = (): number => Math.min(c.points[0].toNumber(), c.points[1].toNumber(), c.points[2].toNumber());
    if (milestone(s, 10) && least() >= Math.max(2, 2 * this.kept)) {
      for (let i = 0; i < HALVINGS; i++) buyOmega(s, true);
      this.kept = least();
    }
    if (c.omega.lt(cost) && c.power[2].gte(OMEGA_POWER) && least() >= OMEGA_RESERVE * (cost - c.omega.toNumber())) while (c.omega.lt(cost) && buyOmega(s, cost - c.omega.toNumber() > 4));
    this.buyAleph(s, next);
    const far = next < 0 || c.omega.toNumber() * AUTO_SPEND < ALEPH_UPGRADES[next].cost;
    const ample = Math.min(c.shiftAuto / SHIFTS_PER_BOOST, c.boostAuto) >= AUTO_HEADROOM * Math.max(1, c.bestFbps);
    if (!milestone(s, 10) || !far || ample) return;
    if (c.omega.gte(COLLAPSE.autoBulkCost * BULK_FROM)) maxAutoprestigers(s);
    else for (let i = 0; i < BULK_FROM && buyAutoprestiger(s, c.shiftAuto <= c.boostAuto ? "shiftAuto" : "boostAuto"); i++);
  }

  private buyAleph(s: State, next: number): void {
    if (next < 0 || !alephAvailable(s, next + 1)) return;
    buyAleph(s, next + 1);
    this.journal.note(s.playedMs, "aleph", `${next + 1}: ${ALEPH_UPGRADES[next].text}`);
  }

  /** Halves ℵ into ℵω only to buy an Aleph upgrade, a level, or autobuyers. */
  private spendLate(s: State): void {
    const c = s.collapse;
    const least = Decimal.min(Decimal.min(c.points[0], c.points[1]), c.points[2]);
    if (endgame(s)) {
      if (least.div(2).floor().gte(c.omega)) buyOmega(s, true);
      return;
    }
    const next = nextAleph(s);
    const aleph = next >= 0 ? new Decimal(ALEPH_UPGRADES[next].cost) : new Decimal(Infinity);
    const level = singularityCost(s, "nw");
    const ample = Math.min(c.shiftAuto / SHIFTS_PER_BOOST, c.boostAuto) >= AUTO_HEADROOM * Math.max(1, c.bestFbps / boostMult(s));
    const auto = ample ? new Decimal(Infinity) : new Decimal(2 * COLLAPSE.autoBulkCost);
    const want = Decimal.min(Decimal.min(aleph, level), auto);
    if (c.omega.lt(want) && c.omega.add(least.div(2).floor()).gte(want)) buyOmega(s, true);
    this.buyAleph(s, next);
    if (auto.isFinite() && c.omega.gte(auto) && c.omega.lt(level) && (next < 0 || c.omega.mul(AUTO_SPEND).lt(aleph))) maxAutoprestigers(s);
  }
}
