import Decimal from "break_eternity.js";
import { BASELESS, COLLAPSE, CORE, INCREMENTY_UPGRADES, KEY_ALEPHS, KEY_UPGRADES, OMEGA, PRESETS, PRESET_UPGRADES, UPGRADES } from "../config";
import { hasPerk } from "./arena";
import { noteBoost, noteCleared, noteCollapse, noteRun } from "./cleared";
import { EIGHT, NINE, austere, challengesUnlocked, incrementyExtended, incrementyUnlocked, autoCost, base, boostBulk, boosters, canMarkup, cardinalGain, challengeGoal, completionSum, factorCost, baselessLevel, boostMult, hadFunction, has, hasAleph, inAnyChal, inChal, inVerse, omegaComp, ordCap, psiMode, upgradeCost, incrementyCost, incrementyMult, manifoldGoal, markupGain, milestone, ordPoints, readBase, shiftAllowed, shiftCost, subBase, totalBoosters } from "./rules";
import type { State } from "./state";

const MAX_ROUNDS = 1000;
const EIGHT_KEPT = [2, 3];

export function successor(s: State, manual = false): boolean {
  if (inVerse(s) || psiMode(s)) return false;
  if (manual) {
    if (s.clicksLeft < 0.5) return false;
    if (austere(s)) s.clicksLeft--;
  }
  const b = base(s);
  if (s.ord % b === b - 1) {
    s.over++;
    if (manual && hasPerk(s, "smartMax")) maximize(s);
  } else {
    s.ord++;
  }
  return true;
}

export function canMaximize(s: State): boolean {
  const b = base(s);
  return s.ord % b === b - 1 && s.over >= 1 && !inVerse(s) && !psiMode(s);
}

/** Fuses the full last digit upward without changing the Hardy number. */
export function maximize(s: State): boolean {
  if (!canMaximize(s)) return false;
  const b = base(s);
  s.ord -= b - 1;
  s.over += b - 1;
  do {
    s.over -= Math.ceil((s.over + b) / 2 - 0.1);
    s.ord += b;
  } while (s.over + b >= b * 2 && s.ord % b ** 2 !== 0);
  if (s.ord % b ** 2 !== 0) s.ord += s.over;
  s.over = 0;
  return true;
}

function clearOrdinal(s: State): void {
  noteCleared(s);
  s.ord = 0;
  s.over = 0;
  s.dynamic = 1;
  s.decrementy = 0;
  s.acc.succ = 0;
  s.acc.lim = 0;
  s.clicksLeft = CORE.manualClicks;
  s.run.ms = 0;
  s.run.bestRate = 0;
}

/** Resets what a Factor Shift resets, without the shift. */
export function resetRun(s: State): void {
  noteRun(s);
  clearOrdinal(s);
  s.op = 0;
  s.succAuto = 0;
  s.limAuto = 0;
  s.acc.max = 0;
  s.acc.markup = 0;
  s.acc.psi = 0;
}

/** Resets what a Factor Boost resets, without the boost. */
export function resetBoost(s: State): void {
  noteBoost(s);
  resetRun(s);
  s.shifts = 0;
  s.factors = [];
  s.challenge = 0;
  s.incrementy = new Decimal(0);
}

/** Whether a Collapse keeps Booster upgrade u. */
export const collapseKeeps = (u: number): boolean => u % 4 === 0;

/** Resets everything a Collapse resets. */
export function resetCollapse(s: State): void {
  const c = s.collapse;
  resetBoost(s);
  s.upgrades = s.upgrades.filter(collapseKeeps);
  s.boosts = hasAleph(s, 9) ? Math.floor(s.boosts * COLLAPSE.keepBoosts) : 0;
  s.completions = [0, 0, 0, 0, 0, 0, 0, 0];
  c.seconds = 0;
  c.peak = false;
  c.maxCard = new Decimal(0);
  if (omegaComp(s, 1) < 1) s.nineCompletions = 0;
  if (milestone(s, 1.5)) return;
  s.manifolds = 0;
  s.iups = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  s.dark.ups = [0, 0, 0];
  s.dark.manifolds = 0;
}

function bank(s: State, cards: Decimal): void {
  noteCollapse(s);
  const c = s.collapse;
  c.cardinals = c.cardinals.add(cards);
  if (cards.gte(c.mostOnce)) c.mostOnce = cards;
  c.least = Math.min(c.least, s.boosts);
  if (hadFunction(s, BASELESS.refundFunction) && c.unlocked) s.baseless.points++;
  resetCollapse(s);
}

function firstCollapse(s: State): void {
  s.upgrades = [4, 8, 12, 16];
  bank(s, new Decimal(Math.floor(Math.sqrt(Math.max(s.boosts - COLLAPSE.cardOffset, COLLAPSE.firstCardMin)))));
  s.collapse.unlocked = true;
}

export function canCollapse(s: State): boolean {
  return s.collapse.unlocked && s.collapse.peak && !inVerse(s);
}

/** Raises the run's best Cardinal value to what the run is worth now. */
export function ratchetCardinals(s: State): void {
  const gain = cardinalGain(s);
  if (gain > s.collapse.maxCard.toNumber()) s.collapse.maxCard = new Decimal(gain);
}

/** Trades the run for its peak Cardinal count. */
export function collapse(s: State): boolean {
  if (!canCollapse(s)) return false;
  ratchetCardinals(s);
  bank(s, s.collapse.maxCard);
  return true;
}

/** Whether the current Collapse can restart without Cardinals: only before its peak. */
export function canRestartCollapse(s: State): boolean {
  return s.collapse.unlocked && !s.collapse.peak && !inVerse(s);
}

/** Restarts the current Collapse without Cardinals. */
export function restartCollapse(s: State): boolean {
  if (!canRestartCollapse(s)) return false;
  resetCollapse(s);
  return true;
}

export function markup(s: State, reset = false): boolean {
  if (!canMarkup(s)) return false;
  const pending = ordPoints(s.ord, base(s), s.over, subBase(s), readBase(s));
  const psi = pending >= CORE.overflowOp && !inChal(s, 1);
  if (pending >= CORE.overflowOp) {
    s.op = Math.max(s.op, pending);
  } else {
    if (austere(s)) s.op = 0;
    s.op += markupGain(s);
  }
  s.op = Math.min(s.op, ordCap(s));
  if (psi && !reset) {
    s.ord = Math.max(s.ord, s.op);
    s.over = 0;
    s.succAuto = Math.max(s.succAuto, s.op);
    s.limAuto = Math.max(s.limAuto, s.op);
    s.clicksLeft = CORE.manualClicks;
    s.run.ms = 0;
    s.run.bestRate = 0;
  } else {
    clearOrdinal(s);
  }
  s.markupUnlocked = true;
  s.best.markups++;
  return true;
}

function buyAuto(s: State, key: "succAuto" | "limAuto"): boolean {
  if (inVerse(s)) return false;
  if (s.op > CORE.overflowOp && !inChal(s, 1)) {
    if (s[key] === s.op) return false;
    s[key] = s.op;
    return true;
  }
  const cost = autoCost(s, s[key]);
  if (s.op < cost) return false;
  s.op -= cost;
  s[key]++;
  return true;
}

export const buySucc = (s: State): boolean => buyAuto(s, "succAuto");
export const buyLim = (s: State): boolean => buyAuto(s, "limAuto");

function bulkAuto(s: State, key: "succAuto" | "limAuto"): void {
  const next = CORE.autoCost * Math.pow(2, s[key]);
  const n = Math.floor(Math.log2(1 + s.op / next));
  if (n <= 0) return;
  s.op = Math.max(0, s.op - (Math.pow(2, n) - 1) * next);
  s[key] += n;
}

export function buyFactor(s: State, i: number): boolean {
  if (inChal(s, 2) || i >= s.factors.length || inVerse(s)) return false;
  const cost = factorCost(i, s.factors[i]);
  if (s.op < cost) return false;
  if (s.op < CORE.overflowOp) s.op -= cost;
  s.factors[i]++;
  return true;
}

/** Buys every affordable Factor level. */
export function maxFactors(s: State): void {
  if (inChal(s, 2) || inVerse(s)) return;
  if (s.factors.length >= 7 && s.op >= CORE.maxFactorsOp) {
    s.factors = [...CORE.factorMax];
    return;
  }
  for (let i = 0; i < s.factors.length; i++) while (buyFactor(s, i));
}

/** Buys every affordable Tier 1 autoclicker. */
export function maxAutos(s: State): void {
  if (inVerse(s)) return;
  buySucc(s);
  buyLim(s);
  if (inChal(s, 1) || s.op >= CORE.overflowOp) return;
  bulkAuto(s, "succAuto");
  bulkAuto(s, "limAuto");
}

/** Buys one autoclicker of each kind first, then every Factor level and autoclicker. */
export function maxAll(s: State): void {
  if (inVerse(s)) return;
  if (s.succAuto === 0) buySucc(s);
  if (s.limAuto === 0) buyLim(s);
  maxFactors(s);
  maxAutos(s);
}

function headStart(s: State): void {
  if (!hasPerk(s, "headStart")) return;
  s.succAuto = 1;
  s.limAuto = 1;
}

export function factorShift(s: State): boolean {
  if (s.op < shiftCost(s) || !shiftAllowed(s) || inVerse(s)) return false;
  if (s.shifts < 7) {
    resetRun(s);
    s.shifts++;
    s.factors = new Array<number>(s.shifts).fill(0);
    s.best.shifts = Math.max(s.best.shifts, s.shifts);
    headStart(s);
    return true;
  }
  s.boostUnlocked = true;
  s.boosts++;
  resetBoost(s);
  return true;
}

export function canBoost(s: State): boolean {
  return s.boostUnlocked && !inAnyChal(s) && !inVerse(s) && boostBulk(s) > 0;
}

export function factorBoost(s: State): boolean {
  if (!canBoost(s)) return false;
  s.boosts += boostBulk(s) * boostMult(s);
  resetBoost(s);
  return true;
}

function stripUpgrades(s: State, keep: readonly number[] = []): void {
  s.upgrades = s.upgrades.filter((u) => UPGRADES[u - 1].free || keep.includes(u));
}

/** Returns paid Booster upgrades and resets what a Factor Boost resets, boosting first if set. */
export function refund(s: State): boolean {
  if (inVerse(s)) return false;
  if (s.settings.boostOnRefund) factorBoost(s);
  stripUpgrades(s);
  resetBoost(s);
  return true;
}

export function upgradeVisible(s: State, u: number): boolean {
  return u <= 16 || milestone(s, 1.5);
}

export function upgradeAvailable(s: State, u: number): boolean {
  const spec = UPGRADES[u - 1];
  if (has(s, u) || spec.locked || !upgradeVisible(s, u) || s.omega.active === 3 || inVerse(s)) return false;
  if ((s.challenge === 8 && !spec.free) || (inChal(s, 6) && !milestone(s, 1.5))) return false;
  if (spec.completions && completionSum(s) < spec.completions) return false;
  if (u > 4 && !has(s, u - 4)) return false;
  return !((spec.free ? totalBoosters(s) : boosters(s)) < upgradeCost(s, u));
}

export function buyUpgrade(s: State, u: number): boolean {
  if (!upgradeAvailable(s, u)) return false;
  if (u === KEY_UPGRADES.collapse && !s.collapse.unlocked) {
    firstCollapse(s);
    return true;
  }
  s.upgrades.push(u);
  if (u === 9 || u === 10) {
    s.ord = 0;
    s.over = 0;
  }
  return true;
}

/** Returns the Booster cost of every upgrade in a preset. */
export function presetCost(s: State, ups: readonly number[]): number {
  let sum = 0;
  for (const u of ups) sum += upgradeCost(s, u);
  return sum;
}

/** Returns the first preset upgrade not owned, or 0 when all are owned. */
export function presetNext(s: State, ups: readonly number[]): number {
  for (const u of ups) if (!has(s, u)) return u;
  return 0;
}

export function canApplyPreset(s: State, ups: readonly number[]): boolean {
  const next = presetNext(s, ups);
  return next > 0 && upgradeAvailable(s, next);
}

/** Buys a preset's upgrades in order until one is unavailable, and returns the count bought. */
export function applyPreset(s: State, ups: readonly number[]): number {
  let bought = 0;
  for (const u of ups) {
    if (has(s, u)) continue;
    if (!buyUpgrade(s, u)) break;
    bought++;
  }
  return bought;
}

/** Toggles an upgrade in a buy order with its column prerequisites or dependants. */
export function togglePresetUpgrade(ups: readonly number[], u: number): number[] {
  if (ups.includes(u)) return ups.filter((x) => x % 4 !== u % 4 || x < u);
  const added: number[] = [];
  for (let p = u; p >= 1; p -= 4) if (!ups.includes(p)) added.unshift(p);
  return [...ups, ...added];
}

/** Appends an empty preset and returns its index, or -1 at the limit. */
export function addPreset(s: State): number {
  if (s.presets.length >= PRESETS.limit) return -1;
  return s.presets.push({ name: "", ups: [] }) - 1;
}

export function renamePreset(s: State, i: number, name: string): void {
  const p = s.presets[i];
  if (p) p.name = name.slice(0, PRESETS.nameLength);
}

export function pickPresetUpgrade(s: State, i: number, u: number): void {
  const p = s.presets[i];
  if (p && PRESET_UPGRADES.has(u)) p.ups = togglePresetUpgrade(p.ups, u);
}

export function deletePreset(s: State, i: number): void {
  s.presets.splice(i, 1);
}

export function canEnter(s: State, c: number): boolean {
  const o = s.omega.active;
  if (s.challenge !== 0 || o === OMEGA.pairChallenge || o === 6 || (o === 2 && c % 2 === 0) || inVerse(s)) return false;
  if (c === NINE) return hasAleph(s, KEY_ALEPHS.nine) && o === 0;
  const open = c === EIGHT || s.completions[c - 1] < CORE.completions || hadFunction(s, BASELESS.unlockFunction);
  return challengesUnlocked(s) && open;
}

function autoRefund(s: State): void {
  if (milestone(s, 1.5) && s.collapse.qol.autoBuy) stripUpgrades(s);
}

export function enterChallenge(s: State, c: number): boolean {
  if (!canEnter(s, c)) return false;
  if (s.settings.boostOnChallenge) factorBoost(s);
  if (c === 8) stripUpgrades(s, EIGHT_KEPT);
  else if (c === NINE) stripUpgrades(s);
  else autoRefund(s);
  resetBoost(s);
  s.challenge = c;
  return true;
}

export function exitChallenge(s: State): boolean {
  if (s.challenge === 0) return false;
  autoRefund(s);
  resetBoost(s);
  return true;
}

export function canComplete(s: State): boolean {
  return s.challenge > 0 && s.op >= challengeGoal(s);
}

export function completeChallenge(s: State): boolean {
  if (!canComplete(s)) return false;
  const i = s.challenge - 1;
  s.completions[i]++;
  if (milestone(s, 15)) while (s.op >= challengeGoal(s)) s.completions[i]++;
  autoRefund(s);
  resetBoost(s);
  return true;
}

export function incrementyAvailable(s: State, i: number): boolean {
  if (!(i < 3 ? incrementyUnlocked(s) : incrementyExtended(s)) || inVerse(s)) return false;
  if (!INCREMENTY_UPGRADES[i].repeat && s.iups[i] > 0) return false;
  return s.incrementy.gte(incrementyCost(s, i));
}

export function buyIncrementy(s: State, i: number): boolean {
  if (!incrementyAvailable(s, i)) return false;
  if (baselessLevel(s) < 4) s.incrementy = s.incrementy.sub(incrementyCost(s, i));
  s.iups[i]++;
  return true;
}

export function maxIncrementy(s: State): void {
  let bought = true;
  for (let round = 0; bought && round < MAX_ROUNDS; round++) {
    bought = false;
    for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) bought = buyIncrementy(s, i) || bought;
  }
}

export function canManifold(s: State): boolean {
  return incrementyExtended(s) && !inVerse(s) && incrementyMult(s) >= manifoldGoal(s);
}

export function manifold(s: State): boolean {
  if (!canManifold(s)) return false;
  if (baselessLevel(s) < 4) s.incrementy = new Decimal(0);
  s.manifolds++;
  return true;
}
