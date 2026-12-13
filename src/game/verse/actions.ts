import Decimal from "break_eternity.js";
import { PORTAL_ACHIEVEMENTS, VERSE } from "../../config";
import { OmegaNum } from "../../math/hyper";
import { exitChallenge } from "../actions";
import { earnRefundPoints, exitOmega } from "../omega";
import { baselessLevel, hadFunction, hasFunction } from "../rules";
import type { State } from "../state";
import { stepEngine } from "./fractal";
import { IUP_COSTS, autoSpeed, automationMult, hasVerseUpgrade, isVerseFunction, orbSpeed, verseIupCost, verseMult, verseRate, verseUpgradeCost } from "./rules";

const ENTRY_BEST = new Decimal(VERSE.entryIncrementy);
const ENTRY_UPGRADES = VERSE.iupCosts.map((c) => Math.floor(ENTRY_BEST.log10().toNumber() / Math.log10(c)));
const AUTO_STOP = new OmegaNum(VERSE.autoStop);
const PAY_BELOW = new OmegaNum(VERSE.payBelow);
const mainFunction = (id: number): boolean => !isVerseFunction(id);

/** True once the Portal Function was bought, with 90 achievements and 1e540 best Incrementy. */
export function portalOpen(s: State): boolean {
  return !s.verse.active && hadFunction(s, VERSE.portalFunction) && s.records.achievements.length >= PORTAL_ACHIEVEMENTS && s.bestIncrementy.gte(ENTRY_BEST);
}

/** True once the portal is open and the Dark Manifold and ℵω levels reach the entry level. */
export function canEnterVerse(s: State): boolean {
  return portalOpen(s) && s.sing.dm + s.sing.nw >= VERSE.entryLevels;
}

/** Leaves any Challenge and freezes the main game for good; every entry starts from the same state. */
export function enterVerse(s: State): boolean {
  if (!canEnterVerse(s)) return false;
  exitOmega(s);
  exitChallenge(s);
  const v = s.verse;
  v.active = true;
  v.incrementy = new OmegaNum(VERSE.entryIncrementy);
  for (let i = 0; i < v.iups.length; i++) v.iups[i] = new OmegaNum(ENTRY_UPGRADES[i]);
  s.sing.bought = [];
  return true;
}

export function resetVerseOrdinal(s: State): void {
  s.verse.ord = new OmegaNum(0);
}

export function canBuyVerseIncrementy(s: State, i: number): boolean {
  return s.verse.active && i >= 0 && i < IUP_COSTS.length && hasFunction(s, VERSE.autoFunctions[i]) && s.verse.incrementy.gte(verseIupCost(s, i));
}

/** Buys one level of Incrementy upgrade i once its autobuyer Function is owned. */
export function buyVerseIncrementy(s: State, i: number): boolean {
  if (!canBuyVerseIncrementy(s, i)) return false;
  const v = s.verse;
  if (baselessLevel(s) < 4) v.incrementy = v.incrementy.sub(verseIupCost(s, i));
  v.iups[i] = v.iups[i].add(1);
  return true;
}

export function toggleVerseAuto(s: State, i: number): boolean {
  if (!s.verse.active || i < 0 || i >= s.verse.auto.length) return false;
  s.verse.auto[i] = !s.verse.auto[i];
  return true;
}

export function canBuyVerseUpgrade(s: State, id: number): boolean {
  const cost = verseUpgradeCost(id);
  return s.verse.active && cost !== undefined && !hasVerseUpgrade(s, id) && s.verse.incrementy.gte(cost);
}

export function buyVerseUpgrade(s: State, id: number): boolean {
  const cost = verseUpgradeCost(id);
  if (!cost || !canBuyVerseUpgrade(s, id)) return false;
  s.verse.incrementy = s.verse.incrementy.sub(cost);
  s.verse.ups.push(id);
  return true;
}

export function autoPaused(s: State): boolean {
  return s.verse.incrementy.gte(AUTO_STOP);
}

function autobuy(s: State, ms: number): void {
  const v = s.verse;
  if (autoPaused(s)) return;
  const a = automationMult(s);
  for (let i = 0; i < v.acc.length; i++) {
    const speed = autoSpeed(s, i, a);
    if (!speed.eq(0)) v.acc[i] = v.acc[i].add(speed.mul(ms / 1000));
  }
  for (let i = 0; i < v.acc.length; i++) {
    if (v.acc[i].lt(1)) continue;
    const c = IUP_COSTS[i];
    const bulk = v.acc[i].floor().min(OmegaNum.affordGeometricSeries(v.incrementy, c, c, v.iups[i]));
    if (v.incrementy.lt(PAY_BELOW)) v.incrementy = v.incrementy.sub(OmegaNum.sumGeometricSeries(bulk, c, c, v.iups[i]));
    v.iups[i] = v.iups[i].add(bulk);
    v.acc[i] = v.acc[i].mod(1);
  }
}

function buyCapped(s: State): void {
  const v = s.verse;
  for (let i = 0; i < v.iups.length; i++) {
    const cap = VERSE.iupCaps[i];
    if (v.iups[i].gte(cap)) continue;
    const c = IUP_COSTS[i];
    let x = OmegaNum.affordGeometricSeries(v.incrementy, c, c, v.iups[i]);
    if (x.eq(0)) continue;
    if (v.iups[i].add(x).gte(cap)) x = new OmegaNum(cap).sub(v.iups[i]);
    v.incrementy = v.incrementy.sub(OmegaNum.sumGeometricSeries(x, c, c, v.iups[i]));
    v.iups[i] = v.iups[i].add(x);
  }
}

/** Advances the Incrementyverse: Refund Points, orbs, ordinal, Incrementy, Multifolds, upgrades, and the Fractal Engine. */
export function stepVerse(s: State, ms: number): void {
  const v = s.verse;
  if (s.sing.bought.some(mainFunction)) s.sing.bought = s.sing.bought.filter(isVerseFunction);
  earnRefundPoints(s, ms);
  if (v.shifts >= 1) v.orbExp += (ms / 1000) * orbSpeed(s);
  v.ord = v.ord.add(verseMult(s).mul((VERSE.ordPerMult * ms) / 1000));
  v.incrementy = v.incrementy.add(verseRate(s).mul(ms / 1000));
  v.multifolds = v.multifolds.max(verseMult(s).logBase(3)).floor();
  autobuy(s, ms);
  buyCapped(s);
  stepEngine(s, ms);
}
