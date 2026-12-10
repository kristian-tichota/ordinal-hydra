import Decimal from "break_eternity.js";
import { COLLAPSE, CORE, INCREMENTY, SINGULARITY } from "../config";
import { addInPlace, log10Of } from "../math/magnitude";
import { BHO, PSI_START, PSI_UNIT, addStored, storedOf } from "../math/psi";
import { factorShift, markup, maxAll, maximize, successor } from "./actions";
import { hasPerk } from "./arena";
import { stepCollapse } from "./collapse";
import { stepOmega } from "./omega";
import { stepOracle } from "./oracle";
import { stepRecords } from "./records";
import { NINE, base, eightCapOrd, canMarkup, clockSpeed, double, inAnyChal, challengeGoal, has, hasAleph, functionCount, hasFunction, inChal, inOracle, inVerse, incrementyRateLog, manifoldEffect, markupGain, milestone, ordCap, psiDriftRate, singLevel, dynamicCap, ordPoints, passiveOp, rawDynamicCap, shiftAllowed, shiftCost, tier1Mult, tier2Speed, treeDynamicSpeed } from "./rules";
import type { State } from "./state";
import { tape } from "../math/tape";
import { stepTree } from "./tree";
import { stepVerse } from "./verse";

const MAX_RATE = 1e300;
const RATE_MS = 100;

function stepDynamic(s: State, ms: number): void {
  const speed = treeDynamicSpeed(s) * (s.iups[6] ? INCREMENTY.dynamicSpeedup * (hasFunction(s, 32) ? INCREMENTY.dynamicSpeedup : 1) : 1);
  if (s.dynamicUnlocked) s.dynamic += ms * CORE.dynamicPerMs * speed;
  if (inChal(s, 6)) s.dynamic -= (CORE.dynamicDrainPerMs / (has(s, 14) ? CORE.dynamicDrainSlow : 1) / manifoldEffect(s)) * ms;
  s.dynamic = Math.max(0, Math.min(rawDynamicCap(s), s.dynamic));
}

function psiJump(s: State, b: number): boolean {
  const overflow = (s.succAuto >= CORE.overflowOp && s.limAuto >= CORE.overflowOp) || (s.op >= CORE.overflowOp && b <= 3 && !inChal(s, 1));
  if (!overflow && !(s.ord >= CORE.epsilonOrd && b <= 3)) return false;
  s.over = 0;
  s.ord = Math.max(s.ord, Math.min(s.succAuto, s.limAuto), PSI_START);
  return true;
}

function stepPsiDrift(s: State, ms: number): void {
  const rate = psiDriftRate(s);
  if (rate <= 0) {
    s.acc.psi = 0;
    return;
  }
  s.acc.psi += (ms / 1000) * rate;
  const steps = Math.floor(s.acc.psi);
  if (steps < 1) return;
  s.acc.psi -= steps;
  const linear = steps * PSI_UNIT;
  const gain = linear <= BHO ? linear : storedOf(Math.log10(steps) + Math.log10(PSI_UNIT));
  const next = Math.min(ordCap(s), addStored(Math.max(s.ord, s.op), gain));
  s.ord = next;
  s.op = Math.max(s.op, next);
  s.succAuto = Math.max(s.succAuto, s.op);
  s.limAuto = Math.max(s.limAuto, s.op);
  s.markupUnlocked = true;
}

function tierOne(s: State, ms: number, b: number): void {
  if (psiJump(s, b)) {
    stepPsiDrift(s, ms);
    return;
  }
  autoclick(s, ms, b);
  if (psiJump(s, b)) stepPsiDrift(s, ms);
}

function autoclick(s: State, ms: number, b: number): void {
  const mult = tier1Mult(s);
  const mutual = hasAleph(s, 2);
  const rs = Math.min(MAX_RATE, s.succAuto * mult * (mutual ? Math.max(Math.sqrt(s.limAuto), 1) : 1));
  const rl = Math.min(MAX_RATE, s.limAuto * mult * (mutual ? Math.max(Math.sqrt(s.succAuto), 1) : 1));
  const ps = 1000 / rs;
  const pl = 1000 / rl;
  if (rs > 0) {
    s.acc.succ += ms;
    if (s.acc.succ >= ps) {
      s.acc.succ -= ps;
      successor(s);
    }
  }
  if (rl > 0) {
    s.acc.lim += ms;
    if (s.acc.lim >= pl) {
      s.acc.lim -= pl;
      maximize(s);
    }
  }
  if (!(rs > 0) || s.acc.succ < ps) return;
  const ns = Math.floor(s.acc.succ / ps);
  s.acc.succ %= ps;
  if (rl > 0 && s.acc.lim >= pl) {
    s.over = 0;
    s.ord += Math.min(ns, b * Math.floor(s.acc.lim / pl));
    s.acc.lim %= pl;
  } else if (ns >= b - (s.ord % b)) {
    s.ord += b - (s.ord % b) - 1;
    s.over += ns;
  } else {
    s.ord += ns;
  }
}

function bulkTierTwo(s: State, count: number): void {
  if (s.ord + s.op <= CORE.overflowOp || inChal(s, 1)) return;
  const linear = count * PSI_UNIT;
  const gain = linear <= BHO ? linear : storedOf(Math.log10(count) + Math.log10(PSI_UNIT));
  const cap = ordCap(s);
  s.ord = Math.min(cap, addStored(s.ord, gain));
  s.op = Math.min(cap, addStored(s.op, gain));
}

function tierTwo(s: State, ms: number, b: number): void {
  const period = 1000 / Math.min(MAX_RATE, tier2Speed(s));
  const runMax = (has(s, 2) || milestone(s, 1.5)) && s.autoMax;
  const runMarkup = has(s, 3) && s.autoMarkup;
  const free = milestone(s, 1e10);
  if (runMax) {
    s.acc.max += ms;
    if (s.acc.max >= period) {
      s.acc.max -= period;
      const cap = shiftAllowed(s) && s.shifts < 7 ? shiftCost(s) : Infinity;
      const goal = s.challenge > 0 ? challengeGoal(s) : Infinity;
      if ((s.op < cap && s.op < goal) || s.op >= CORE.overflowOp) maxAll(s);
    }
  }
  if (runMarkup) {
    s.acc.markup += ms;
    if (s.acc.markup >= period) {
      s.acc.markup -= period;
      if (s.op + s.ord >= CORE.overflowOp && !inChal(s, 1)) {
        markup(s, runMax);
        psiJump(s, b);
      } else if (s.op + s.ord <= CORE.overflowOp && milestone(s, 1.5) && tier1Mult(s) <= COLLAPSE.idleTier1 && !inChal(s, 8)) markup(s, true);
    }
  }
  if (runMax && s.acc.max >= period && (free || (runMarkup && s.acc.markup >= period))) {
    const count = Math.min(s.acc.max / period, free ? Infinity : s.acc.markup / period);
    s.acc.max %= period;
    s.acc.markup %= period;
    bulkTierTwo(s, count);
  } else if (!runMax && runMarkup && s.acc.markup >= period) {
    const count = s.acc.markup / period;
    s.acc.markup %= period;
    bulkTierTwo(s, count);
    if (s.op >= CORE.overflowOp && !inChal(s, 1)) {
      s.succAuto = Math.max(s.succAuto, s.op);
      s.limAuto = Math.max(s.limAuto, s.op);
    }
  } else {
    s.acc.max = Math.min(s.acc.max, period);
    s.acc.markup = Math.min(s.acc.markup, period);
  }
}

function perks(s: State, ms: number): void {
  if (hasPerk(s, "autoShift") && s.shifts < 7 && s.op >= shiftCost(s)) factorShift(s);
  if (!hasPerk(s, "autoMarkup") || s.op >= CORE.overflowOp || (s.settings.tidyOffInChallenges && inAnyChal(s))) return;
  s.acc.perk += ms;
  if (s.acc.perk < 5000) return;
  s.acc.perk = 0;
  if (canMarkup(s) && markupGain(s) >= Math.max(s.op, 1)) markup(s);
}

const growthKey = { double: NaN, power: NaN, value: 1 };

/** Returns Dark Upgrade 2's factor on decrementy, keyed by the doubling and the signed level. */
function decrementyGrowth(twice: number, power: number): number {
  const k = growthKey;
  if (twice !== k.double || power !== k.power) {
    k.double = twice;
    k.power = power;
    k.value = Math.pow(twice, power);
  }
  return k.value;
}

function decrementyRate(s: State, b: number): number {
  const pending = ordPoints(s.ord, b, s.over);
  const growth = decrementyGrowth(double(s), pending < CORE.challengeEightCapOp ? -s.dark.ups[1] : s.dark.ups[1]);
  const boosts = (hasFunction(s, 22) ? manifoldEffect(s) : 1) * (hasFunction(s, 32) ? dynamicCap(s) : 1) * (hasFunction(s, 42) ? 4 : 1);
  return CORE.decrementyPerMs * Math.pow(pending, 0.2) * growth * boosts;
}

function inflow(s: State, ms: number): void {
  if (!milestone(s, 1e10)) return;
  const gain = markupGain(s);
  if (s.op >= gain) return;
  s.op = Math.min(gain, gain >= PSI_UNIT ? Infinity : s.op + (gain / 1e5) * ms);
}

function growIncrementy(s: State, ms: number): void {
  const rate = incrementyRateLog(s);
  if (rate === -Infinity) return;
  const lg = rate + Math.log10(ms / 1000);
  s.incrementy = lg < 300 ? addInPlace(s.incrementy, Math.pow(10, lg)) : s.incrementy.add(Decimal.pow10(lg));
  const tracked = !inAnyChal(s) || inChal(s, 2) || inChal(s, 4) || inChal(s, 6) || inChal(s, 8);
  if (tracked && rate > log10Of(s.maxIncrementyRate)) s.maxIncrementyRate = rate < 300 ? s.maxIncrementyRate.fromNumber(Math.pow(10, rate)) : Decimal.pow10(rate);
  if (s.incrementy.gt(s.bestIncrementy)) s.bestIncrementy.fromDecimal(s.incrementy);
}

/** Advances the game by real milliseconds through the clock, splitting steps that decrementy caps. */
export function play(s: State, real: number, away = false): void {
  if (!(real > 0)) return;
  s.playedMs += real;
  if (inOracle(s)) {
    tick(s, real, away);
    return;
  }
  stepTree(s, real);
  let ms = real * clockSpeed(s);
  while (ms > CORE.decrementyStepMs && inChal(s, 8) && s.decrementy < CORE.decrementyStepUntil) {
    tick(s, CORE.decrementyStepMs, away);
    ms -= CORE.decrementyStepMs;
  }
  tick(s, ms, away);
}

/** Advances the game by game milliseconds. */
export function tick(s: State, ms: number, away = false): void {
  if (!(ms > 0)) return;
  s.gameMs += ms;
  if (inOracle(s)) {
    stepOracle(s, ms);
    return;
  }
  if (inVerse(s)) {
    stepVerse(s, ms);
    stepRecords(s, ms);
    return;
  }
  if (inChal(s, 8) && s.decrementy < CORE.decrementyStepUntil) ms = Math.min(ms, CORE.decrementyStepMs);
  if (s.challenge === NINE) ms /= CORE.nineSlowdown;
  s.run.ms += ms;
  const b = base(s);
  if (b <= 4) s.dynamicUnlocked = true;
  stepDynamic(s, ms);
  inflow(s, ms);
  if (inChal(s, 8)) s.decrementy += decrementyRate(s, b) * ms;
  if (s.boostUnlocked && s.limAuto === 0) s.limAuto = 1;
  const wide = b === SINGULARITY.cappedEight && hasFunction(s, 61);
  const eightCap = eightCapOrd(b, wide);
  const tipped = s.ord >= eightCap;
  tierOne(s, ms, b);
  if (inChal(s, 8) && !tipped && ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp * (wide ? SINGULARITY.wideEightOp : 1)) s.ord = eightCap;
  tierTwo(s, ms, b);
  const passive = passiveOp(s);
  if (passive > 0) {
    s.acc.passive += (ms / 1000) * passive;
    const whole = Math.floor(s.acc.passive);
    s.op += whole;
    s.acc.passive -= whole;
  }
  growIncrementy(s, ms);
  const cap = ordCap(s);
  s.op = Math.min(s.op, cap);
  s.ord = Math.min(s.ord, cap);
  s.sing.most = Math.min(Math.max(s.sing.most, singLevel(s)), functionCount(s) + s.sing.spent);
  perks(s, ms);
  if (s.run.ms > 1000 && Math.floor(s.run.ms / RATE_MS) !== Math.floor((s.run.ms - ms) / RATE_MS)) s.run.bestRate = Math.max(s.run.bestRate, markupGain(s) / (s.run.ms / 1000));
  stepCollapse(s, ms, away);
  stepOmega(s, ms);
  stepRecords(s, ms);
}

/** Plays real milliseconds as time away, in equal offline steps. */
export function away(s: State, ms: number): void {
  const step = ms / CORE.offlineSteps;
  for (let i = 0; i < CORE.offlineSteps; i++) play(s, step, true);
}

export function offline(s: State, now: number): number {
  const elapsed = Math.min(CORE.offlineCapMs, Math.max(0, now - s.lastTick));
  s.lastTick = now;
  if (elapsed < 1000 || !s.settings.offline) return 0;
  if (inOracle(s) && s.oracle.limit) {
    tape(s.oracle.tape);
    if (s.oracle.ownTape !== s.oracle.tape) tape(s.oracle.ownTape);
  }
  away(s, elapsed);
  return elapsed;
}
