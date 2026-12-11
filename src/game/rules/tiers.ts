import { COLLAPSE, CORE, DARK, INCREMENTY } from "../../config";
import type { State } from "../state";
import { inReplay, replayBoost } from "./status";
import { boosters } from "./costs";
import { dynamicCap, dynamicValue, incrementyMult, manifoldEffect } from "./incrementy";
import { base, psiMode } from "./ordinal";
import { treeTierMult } from "./tree";
import { austere, double, has, hasAleph, inChal, milestone } from "./status";

/** Returns Booster upgrade 6's factor on Tier 1 and Tier 2, owned or not. */
export function boosterFactor(s: State): number {
  const b = Math.max(boosters(s), 0);
  return Math.max(milestone(s, 12) ? 10 + COLLAPSE.boosterRoot * Math.sqrt(b) : 0, 10 + Math.pow(b, 0.9));
}

function boosterBoost(s: State): number {
  return has(s, 6) ? boosterFactor(s) : 1;
}

export function quadrupler(s: State): number {
  return (s.boostUnlocked || s.shifts === 7) && !austere(s) ? CORE.quadrupler : 1;
}

export function factorLevelMult(s: State, i: number): number {
  const free = has(s, 11) ? 3 * (inChal(s, 3) ? double(s) : 1) : 0;
  return (1 + s.factors[i] + free) * (has(s, 1) ? double(s) : 1);
}

export function factorMult(s: State): number {
  if (s.omega.active === 1) return 1;
  let m = 1;
  for (let i = 0; i < s.factors.length; i++) m *= factorLevelMult(s, i);
  return m;
}

export function challengeReward(s: State, i: number): number {
  if (inChal(s, 8) || (i === 0 && inChal(s, 2))) return 1;
  if (i === 7) return Math.pow(dynamicCap(s), CORE.challengeCurve[Math.min(3, s.completions[7])]);
  const owned = i < s.factors.length;
  const level = 1 + (owned ? s.factors[i] + (has(s, 11) ? 3 : 0) : 0);
  const done = s.completions[i];
  const curve = milestone(s, 20) && done === 0 ? 0.25 : CORE.challengeCurve[done];
  return Math.pow(level * (owned && has(s, 1) ? double(s) : 1), curve);
}

export function challengeMult(s: State): number {
  let m = 1;
  for (let i = 0; i < 8; i++) m *= challengeReward(s, i);
  return m;
}

const opKey = { op: NaN, value: 1 };

/** Returns Aleph upgrade 4's factor on Tier 1 and Tier 2. */
/** Returns log₁₀(log₁₀(OP + 10¹⁰)), Aleph upgrade 4's factor once owned. */
export function opFactor(s: State): number {
  if (s.op !== opKey.op) {
    opKey.op = s.op;
    opKey.value = Math.log10(Math.log10(1e10 + s.op));
  }
  return opKey.value;
}

function opBoost(s: State): number {
  return hasAleph(s, 4) ? opFactor(s) : 1;
}

const tierKey = { level: NaN, value: 1 };

/** Returns Dark Upgrade 3's factor on Tier 1 and Tier 2. */
function darkTier(s: State): number {
  const level = s.dark.ups[2];
  if (level !== tierKey.level) {
    tierKey.level = level;
    tierKey.value = Math.pow(DARK.tierMult, level);
  }
  return tierKey.value;
}

const potencyKey = { level: NaN, value: 1 };

/** Returns Dark Upgrade 1's factor on decrementy's drain. */
function potency(s: State): number {
  const level = s.dark.ups[0];
  if (level !== potencyKey.level) {
    potencyKey.level = level;
    potencyKey.value = Math.pow(DARK.potency, level);
  }
  return potencyKey.value;
}

/** Returns Aleph upgrade 2's factor on one kind of Tier 1 autoclicker: √ of the other kind's count, at least 1. */
export function mutualBoost(s: State, other: number): number {
  return hasAleph(s, 2) ? Math.max(Math.sqrt(other), 1) : 1;
}

/** Returns the Tier 1 multiplier without Factors. */
export function tier1Base(s: State): number {
  const drain = inChal(s, 8) ? Math.pow(10, s.decrementy * potency(s)) : 1;
  const replay = inReplay(s) ? replayBoost(s) : 1;
  return (boosterBoost(s) * challengeMult(s) * dynamicValue(s) * quadrupler(s) * treeTierMult(s) * s.collapse.mult[0] * opBoost(s) * darkTier(s) * replay) / drain;
}

export function tier1Mult(s: State): number {
  return factorMult(s) * tier1Base(s);
}

/** True once both Tier 2 autobuyers are owned or replaced by Collapse milestones. */
export function tier2Owned(s: State): boolean {
  return (has(s, 2) || milestone(s, 1.5)) && (has(s, 3) || milestone(s, 1e10));
}

/** Returns passive Tier-1 ψ steps per game second before Tier 2 is owned. */
export function psiDriftRate(s: State): number {
  if (tier2Owned(s) || inChal(s, 1) || !(psiMode(s) || (s.op >= CORE.overflowOp && base(s) <= 3))) return 0;
  return Math.max(CORE.psiDriftMin, Math.log10(Math.max(1, tier1Mult(s))) / CORE.psiDriftDivisor);
}

/** Returns ψ steps per game second: Tier 2 ticks plus the passive Tier 1 drift. */
export function psiStepRate(s: State): number {
  if (inChal(s, 1)) return 0;
  const runMax = (has(s, 2) || milestone(s, 1.5)) && s.autoMax;
  const runMarkup = has(s, 3) && s.autoMarkup;
  return (runMarkup || (runMax && milestone(s, 1e10)) ? tier2Speed(s) : 0) + psiDriftRate(s);
}

/** Returns the Tier 2 multiplier without Challenge rewards and Incrementy. */
export function tier2Base(s: State): number {
  return 2 * boosterBoost(s) * s.collapse.mult[1] * (hasAleph(s, 1) ? Math.max(manifoldEffect(s), 1) : 1) * darkTier(s);
}

export function tier2Speed(s: State): number {
  const flat = (s.iups[3] ? INCREMENTY.tier2Flat[0] : 0) + (s.iups[8] ? INCREMENTY.tier2Flat[1] : 0);
  return tier2Base(s) * incrementyMult(s) * challengeMult(s) * treeTierMult(s) * opBoost(s) + flat;
}
