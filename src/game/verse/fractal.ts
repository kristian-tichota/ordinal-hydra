import { FRACTAL_UPGRADES, ORB_TARGETS, VERSE } from "../../config";
import { HUGE_ZERO, OmegaNum, arrowIncrease, topArrow, topCount } from "../../math/hyper";
import { hasFunction } from "../rules";
import { type State, freshMachine } from "../state";
import { fractalUpgradeEffect, hasVerseUpgrade, orbCount, orbMult } from "./rules";

const DISCOUNT = 3;
const goals: OmegaNum[] = [];

/** Returns the charge a level-ℓ Fractal Engine fires at, 10^ℓ. */
export function machineGoal(level: number): OmegaNum {
  return (goals[level] ??= OmegaNum.pow(10, level));
}

export function fractalBase(s: State): number {
  return VERSE.fractalBase - s.verse.shifts;
}

/** Returns Function 141's Fractal Engine factor. */
export function shiftBoost(s: State): number {
  const fs = s.verse.shifts;
  return Math.max(2, fs - (fs <= 5.5 ? 2 : 0)) * 0.5;
}

export function orblessFactor(s: State): number {
  const fs = s.verse.shifts;
  return 1 + VERSE.orblessBoost * (fs - orbCount(fs));
}

export function machineMult(s: State, level: number): number {
  const v = s.verse;
  return (
    (v.orbs[level % 2 === 1 ? 1 : 2] ? orbMult(s) : 1) *
    fractalUpgradeEffect(s, 0) *
    (hasFunction(s, 131) ? orblessFactor(s) : 1) *
    (hasVerseUpgrade(s, 7) ? VERSE.engineUpgrade : 1) *
    (hasFunction(s, 141) ? shiftBoost(s) : 1)
  );
}

export function effectiveCopies(own: OmegaNum): OmegaNum {
  return own.gte(VERSE.ownCap) ? own.div(VERSE.ownCap).pow(VERSE.ownPower).mul(VERSE.ownCap) : own;
}

/** Returns the charge per second of Fractal Engine i, softcapped above 140 copies. */
export function machineSpeed(s: State, i: number): OmegaNum {
  const m = s.verse.engine[i];
  return effectiveCopies(m.own).mul(machineMult(s, m.level));
}

function fastGrowing(a: number, b: number): OmegaNum {
  if (a === 2) return OmegaNum.pow(2, b).mul(b);
  if (a === 3) return OmegaNum.fromArray([1e10, b - 1]);
  if (a === 4) return OmegaNum.fromArray([1e10, 8, b - 1]);
  const array = new Array<number>(a - 1).fill(0);
  array[0] = 10;
  array[a - 4] = 8;
  array[a - 3] = 8;
  array[a - 2] = b - 1;
  return OmegaNum.fromArray(array);
}

export function machineCostFactor(shifts: number): OmegaNum {
  return OmegaNum.tetr(shifts, 3);
}

export function machineCost(s: State, i: number): OmegaNum {
  return fastGrowing(s.verse.engine[i].level + 1, fractalBase(s)).mul(machineCostFactor(s.verse.shifts));
}

export function canBuyMachine(s: State, i: number): boolean {
  const v = s.verse;
  return v.active && hasVerseUpgrade(s, 4) && i >= 0 && i < v.engine.length && v.incrementy.gte(machineCost(s, i));
}

/** Buys a copy of Fractal Engine i; the last one opens the next level. */
export function buyMachine(s: State, i: number): boolean {
  if (!canBuyMachine(s, i)) return false;
  const v = s.verse;
  const m = v.engine[i];
  v.incrementy = v.incrementy.sub(machineCost(s, i));
  m.own = m.own.add(1);
  if (i === v.engine.length - 1 && v.shifts >= m.level) {
    v.engine.push(freshMachine(m.level + 1));
    if (v.engine.length > VERSE.machines) v.engine.splice(1, 1);
  }
  return true;
}

/** Charges every Fractal Engine and fires the full ones, highest level first. */
export function stepEngine(s: State, ms: number): void {
  const v = s.verse;
  const dt = ms / 1000;
  let high = 0;
  for (let i = v.engine.length - 1; i >= 0; i--) {
    const m = v.engine[i];
    if (m.level < high) m.own = m.own.add(v.incrementy);
    if (m.own.eq(0)) continue;
    m.charge = m.charge.add(effectiveCopies(m.own).mul(dt * machineMult(s, m.level)));
    const goal = machineGoal(m.level);
    if (m.charge.lt(goal)) continue;
    if (high === 0) high = m.level;
    const n = m.charge.div(goal).floor().sub(1);
    m.charge = n.div(Math.max(1, dt)).gte(VERSE.burst) ? goal.div(2) : m.charge.mod(goal);
    if (!n.eq(0)) v.incrementy = arrowIncrease(v.incrementy, m.level, n);
  }
  if (high === 0) return;
  for (let i = 0; i < v.iups.length; i++) v.iups[i] = v.incrementy.logBase(VERSE.iupCosts[i]).floor();
}

export function fractalShiftCost(s: State): OmegaNum {
  return OmegaNum.arrow(10, s.verse.shifts + 2, VERSE.shiftHeight);
}

export function canFractalShift(s: State): boolean {
  return s.verse.active && hasVerseUpgrade(s, 5) && s.verse.incrementy.gte(fractalShiftCost(s));
}

/** Resets the Incrementyverse run for one more Fractal Shift. */
export function fractalShift(s: State): boolean {
  if (!canFractalShift(s)) return false;
  const v = s.verse;
  v.incrementy = HUGE_ZERO;
  v.ord = HUGE_ZERO;
  v.multifolds = HUGE_ZERO;
  v.iups = [HUGE_ZERO, HUGE_ZERO, HUGE_ZERO];
  v.engine = [freshMachine(1)];
  for (let i = 0; i < DISCOUNT; i++) v.feups[i] = 0;
  v.shifts++;
  s.sing.bought = [];
  return true;
}

/** Returns how many arrows Incrementy needs for Fractal Upgrade i. */
export function fractalUpgradeCost(s: State, i: number): number {
  const lv = s.verse.feups;
  return FRACTAL_UPGRADES[i].base + FRACTAL_UPGRADES[i].step * lv[i] - (i < DISCOUNT ? lv[DISCOUNT] : 0);
}

export function canBuyFractalUpgrade(s: State, i: number): boolean {
  const v = s.verse;
  if (!v.active || !hasVerseUpgrade(s, 6) || i < 0 || i >= FRACTAL_UPGRADES.length) return false;
  const cost = fractalUpgradeCost(s, i);
  const t = topArrow(v.incrementy);
  return t >= cost || (t === cost - 1 && topCount(v.incrementy) >= VERSE.fractalRepeats);
}

/** Raises Fractal Upgrade i by one level; Incrementy is a threshold and is not spent. */
export function buyFractalUpgrade(s: State, i: number): boolean {
  if (!canBuyFractalUpgrade(s, i)) return false;
  s.verse.feups[i]++;
  return true;
}

/** Switches Energy Orbs on target i and restarts their effectiveness. */
export function toggleOrb(s: State, i: number): boolean {
  const v = s.verse;
  if (!v.active || v.shifts < 1 || i < 0 || i >= ORB_TARGETS.length) return false;
  v.orbs[i] = !v.orbs[i];
  v.orbExp = 0;
  return true;
}
