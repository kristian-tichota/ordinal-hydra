import { BASELESS, CORE, INCREMENTY_UPGRADES } from "../config";
import { canManifold, incrementyAvailable } from "../game/actions";
import { base, boostCost, canMarkup, challengeGoal, clockSpeed, hadFunction, has, inChal, incrementyUnlocked, markupGain, markupMult, passiveOp, psiDriftRate, psiMode, shiftAllowed, shiftCost, tier2Speed } from "../game/rules";
import type { State } from "../game/state";
import { ceilOrd, toHtml } from "../math/ordinal";
import { PSI_START, PSI_UNIT, psiHtml } from "../math/psi";
import { challengeName } from "./format";

export interface Goal {
  name: string;
  cost: number;
}

/** Whether the player has reached Markup, a Factor Shift, or Factor Boosts. */
export function begun(s: State): boolean {
  return s.markupUnlocked || s.boostUnlocked || s.shifts > 0;
}

/** Returns the finite Challenge goal, next Factor Shift, or next Factor Boost. */
export function nextGoal(s: State): Goal | null {
  if (s.challenge > 0) {
    const cost = challengeGoal(s);
    return Number.isFinite(cost) ? { name: challengeName(s.challenge), cost } : null;
  }
  if (shiftAllowed(s) && Number.isFinite(shiftCost(s))) return { name: "Factor Shift", cost: shiftCost(s) };
  if (s.boostUnlocked) return { name: "Factor Boost", cost: boostCost(s) };
  return null;
}

/** Returns the smallest ordinal whose Markup reaches cost, as html. */
export function targetHtml(s: State, cost: number): string {
  if (s.op >= cost) return "✓";
  if (cost >= CORE.overflowOp) return psiHtml(cost);
  const needed = Math.max(1, (cost - s.op) / markupMult(s));
  return toHtml(ceilOrd(needed, base(s)), 1, 3);
}

/** Returns progress toward cost in [0, 1] on a logarithmic scale, counting pending Markup OP. */
export function progress(s: State, cost: number): number {
  const have = s.op + (canMarkup(s) && s.op < CORE.overflowOp ? markupGain(s) : 0);
  if (have >= cost) return 1;
  const floor = PSI_START - PSI_UNIT;
  if (cost >= CORE.overflowOp && have >= PSI_START) return Math.log(have / floor) / Math.log(cost / floor);
  return Math.max(0, Math.log10(have + 1) / Math.log10(cost + 1));
}

/** Estimates real seconds until OP reaches cost at the current rate. */
export function eta(s: State, cost: number): number {
  if (s.op >= cost) return 0;
  if ((psiMode(s) || s.op >= CORE.overflowOp) && !inChal(s, 1)) {
    const t2 = has(s, 3) && s.autoMarkup ? tier2Speed(s) : 0;
    const rate = (t2 + psiDriftRate(s)) * PSI_UNIT * clockSpeed(s);
    return rate > 0 ? Math.max(0, cost - Math.max(s.op, s.ord)) / rate : Infinity;
  }
  const rate = Math.max(passiveOp(s), s.run.ms > 500 ? markupGain(s) / (s.run.ms / 1000) : 0) * clockSpeed(s);
  return rate > 0 ? (cost - s.op) / rate : Infinity;
}

/** Whether Incrementy can buy an upgrade or a Manifold. */
export function incrementyReady(s: State): boolean {
  if (s.incrementy.lte(0) || !incrementyUnlocked(s)) return false;
  for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) if (incrementyAvailable(s, i)) return true;
  return canManifold(s);
}

/** Whether Refund Points exist: Function 11 was ever owned. */
export function refundUnlocked(s: State): boolean {
  return hadFunction(s, BASELESS.refundFunction);
}

/** Whether Baseless Milestones and Challenge re-entry exist: Function 51 was ever owned. */
export function baselessUnlocked(s: State): boolean {
  return hadFunction(s, BASELESS.unlockFunction);
}
