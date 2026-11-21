import { CORE, INCREMENTY } from "../config";
import { BHO, PSI_START, PSI_UNIT } from "../math/psi";
import { factorShift, markup, maxAll, maximize, successor } from "./actions";
import { hasPerk } from "./arena";
import { base, canMarkup, challengeGoal, has, inChal, incrementyRate, manifoldEffect, markupGain, ordPoints, passiveOp, shiftAllowed, shiftCost, tier1Mult, tier2Speed } from "./rules";
import type { State } from "./state";

const MAX_RATE = 1e300;
const RATE_MS = 100;

function stepDynamic(s: State, ms: number): void {
  if (s.dynamicUnlocked) s.dynamic += ms * CORE.dynamicPerMs * (s.iups[6] ? INCREMENTY.dynamicSpeedup : 1);
  if (inChal(s, 6)) s.dynamic -= (CORE.dynamicDrainPerMs / (has(s, 14) ? CORE.dynamicDrainSlow : 1) / manifoldEffect(s)) * ms;
  s.dynamic = Math.max(0, Math.min(CORE.dynamicCap, s.dynamic));
}

function psiJump(s: State, b: number): boolean {
  const overflow = s.succAuto >= CORE.overflowOp && s.limAuto >= CORE.overflowOp;
  if (!overflow && !(s.ord >= CORE.epsilonOrd && b <= 3)) return false;
  s.over = 0;
  s.ord = Math.max(Math.min(s.succAuto, s.limAuto), PSI_START);
  return true;
}

function tierOne(s: State, ms: number, b: number): void {
  if (psiJump(s, b)) return;
  autoclick(s, ms, b);
  psiJump(s, b);
}

function autoclick(s: State, ms: number, b: number): void {
  const mult = tier1Mult(s);
  const rs = Math.min(MAX_RATE, s.succAuto * mult);
  const rl = Math.min(MAX_RATE, s.limAuto * mult);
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
  s.ord = Math.min(BHO, s.ord + count * PSI_UNIT);
  s.op = Math.min(BHO, s.op + count * PSI_UNIT);
}

function tierTwo(s: State, ms: number): void {
  const period = 1000 / Math.min(MAX_RATE, tier2Speed(s));
  const runMax = has(s, 2) && s.autoMax;
  const runMarkup = has(s, 3) && s.autoMarkup;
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
      if (s.op + s.ord >= CORE.overflowOp && !inChal(s, 1)) markup(s);
    }
  }
  if (runMax && runMarkup && s.acc.max >= period && s.acc.markup >= period) {
    const count = Math.min(s.acc.max / period, s.acc.markup / period);
    s.acc.max %= period;
    s.acc.markup %= period;
    bulkTierTwo(s, count);
  } else {
    s.acc.max = Math.min(s.acc.max, period);
    s.acc.markup = Math.min(s.acc.markup, period);
  }
}

function perks(s: State, ms: number): void {
  if (s.settings.perkAutoShift && hasPerk(s, "autoShift") && s.shifts < 7 && s.op >= shiftCost(s)) factorShift(s);
  if (!s.settings.perkAutoMarkup || !hasPerk(s, "autoMarkup") || s.op >= CORE.overflowOp) return;
  s.acc.perk += ms;
  if (s.acc.perk < 5000) return;
  s.acc.perk = 0;
  if (canMarkup(s) && markupGain(s) >= Math.max(s.op, 1)) markup(s);
}

export function tick(s: State, ms: number): void {
  if (!(ms > 0)) return;
  if (s.challenge === 8 && s.decrementy < CORE.decrementyStepUntil) ms = Math.min(ms, CORE.decrementyStepMs);
  s.playedMs += ms;
  s.run.ms += ms;
  const b = base(s);
  if (b <= 4) s.dynamicUnlocked = true;
  stepDynamic(s, ms);
  if (s.challenge === 8) s.decrementy += CORE.decrementyPerMs * ms * Math.pow(ordPoints(s.ord, b, s.over), 0.2);
  if (s.boostUnlocked && s.limAuto === 0) s.limAuto = 1;
  const tipped = s.ord >= b ** (3 * b);
  tierOne(s, ms, b);
  if (s.challenge === 8 && !tipped && ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp) s.ord = b ** (3 * b);
  tierTwo(s, ms);
  const passive = passiveOp(s);
  if (passive > 0) {
    s.acc.passive += (ms / 1000) * passive;
    const whole = Math.floor(s.acc.passive);
    s.op += whole;
    s.acc.passive -= whole;
  }
  s.incrementy += (incrementyRate(s) * ms) / 1000;
  s.op = Math.min(s.op, BHO);
  s.ord = Math.min(s.ord, BHO);
  perks(s, ms);
  if (s.run.ms > 1000 && Math.floor(s.run.ms / RATE_MS) !== Math.floor((s.run.ms - ms) / RATE_MS)) s.run.bestRate = Math.max(s.run.bestRate, markupGain(s) / (s.run.ms / 1000));
  if (s.op >= BHO || s.boosts >= CORE.endBoosts) s.ended = true;
}

export function offline(s: State, now: number): number {
  const elapsed = Math.min(CORE.offlineCapMs, Math.max(0, now - s.lastTick));
  s.lastTick = now;
  if (elapsed < 1000) return 0;
  const step = elapsed / CORE.offlineSteps;
  for (let i = 0; i < CORE.offlineSteps; i++) tick(s, step);
  return elapsed;
}
