import { CORE, INCREMENTY, INCREMENTY_UPGRADES, UPGRADES, VIGOR } from "../config";
import { BHO_MARK, PSI_UNIT, markValue } from "../math/psi";
import type { State } from "./state";

export function has(s: State, upgrade: number): boolean {
  return s.upgrades.includes(upgrade);
}

export function inChal(s: State, x: number): boolean {
  return s.challenge === x || (x <= 6 && s.challenge === 7);
}

/** Challenges 6 to 8 reset OP on Markup, cap clicks, and lock the Quadrupler and upgrades. */
export function austere(s: State): boolean {
  return inChal(s, 6) || s.challenge === 8;
}

function oddChallenge(s: State): boolean {
  return s.challenge === 1 || s.challenge === 3 || s.challenge === 5 || s.challenge === 7;
}

export function base(s: State): number {
  let b = CORE.startBase - s.shifts + (inChal(s, 3) ? 5 : 0) + (inChal(s, 4) ? s.shifts : 0);
  if (b >= 8 && has(s, 9)) b -= 4;
  if (has(s, 10) && s.op <= PSI_UNIT) b = 5;
  return b;
}

export function spentBoosters(s: State): number {
  let sum = 0;
  for (const u of s.upgrades) if (!UPGRADES[u - 1].free) sum += UPGRADES[u - 1].cost;
  return sum;
}

export function boosters(s: State): number {
  return (s.boosts * (s.boosts + 1)) / 2 - spentBoosters(s);
}

export function completionSum(s: State): number {
  let sum = 0;
  for (const c of s.completions) sum += c;
  return sum;
}

function dynamicPower(s: State): number {
  return has(s, 13) && oddChallenge(s) ? 2 : 1;
}

export function manifoldEffect(s: State): number {
  return Math.pow(Math.max(1, s.manifolds + 1), INCREMENTY.manifoldPower) * (s.iups[3] ? 3 : 1) * (s.iups[4] ? 1.26 : 1);
}

export function dynamicCap(s: State): number {
  return Math.pow(CORE.dynamicCap * manifoldEffect(s), dynamicPower(s));
}

export function dynamicValue(s: State): number {
  return Math.pow(s.dynamic * manifoldEffect(s), dynamicPower(s));
}

export function incrementyMult(s: State): number {
  const m = Math.pow(Math.log10(s.incrementy + 10), Math.pow(INCREMENTY.powerStep, s.iups[0])) * Math.pow(1.2, s.iups[2]) * INCREMENTY.multBase;
  return Math.min(INCREMENTY.multCap, m);
}

export function incrementyRate(s: State): number {
  if (!has(s, 8) || s.ord < INCREMENTY.startOrd) return 0;
  return (s.ord / INCREMENTY.startOrd) * Math.pow(2, s.iups[1]) * (s.iups[7] ? dynamicCap(s) : 1);
}

export function incrementyCost(s: State, i: number): number {
  const cost = INCREMENTY_UPGRADES[i].cost;
  return INCREMENTY_UPGRADES[i].repeat ? Math.pow(cost, s.iups[i] + 1) : cost;
}

export function manifoldGoal(s: State): number {
  const scale = s.iups[5] ? INCREMENTY.manifoldScaleReduced : INCREMENTY.manifoldScale;
  return INCREMENTY.multBase * Math.pow(scale, s.manifolds + 1);
}

function boosterBoost(s: State): number {
  return has(s, 6) ? 10 + Math.pow(Math.max(boosters(s), 0), 0.9) : 1;
}

export function quadrupler(s: State): number {
  return (s.boostUnlocked || s.shifts === 7) && !austere(s) ? CORE.quadrupler : 1;
}

export function factorLevelMult(s: State, i: number): number {
  const free = has(s, 11) ? 3 * (inChal(s, 3) ? 2 : 1) : 0;
  return (1 + s.factors[i] + free) * (has(s, 1) ? 2 : 1);
}

export function factorMult(s: State): number {
  let m = 1;
  for (let i = 0; i < s.factors.length; i++) m *= factorLevelMult(s, i);
  return m;
}

export function challengeReward(s: State, i: number): number {
  if (s.challenge === 8 || (i === 0 && inChal(s, 2))) return 1;
  if (i === 7) return Math.pow(dynamicCap(s), CORE.challengeCurve[Math.min(3, s.completions[7])]);
  const owned = i < s.factors.length;
  const level = 1 + (owned ? s.factors[i] + (has(s, 11) ? 3 : 0) : 0);
  return Math.pow(level * (owned && has(s, 1) ? 2 : 1), CORE.challengeCurve[s.completions[i]]);
}

export function challengeMult(s: State): number {
  let m = 1;
  for (let i = 0; i < 8; i++) m *= challengeReward(s, i);
  return m;
}

const VIGOR_MULTS = Array.from({ length: VIGOR.max + 1 }, (_, level) => Math.pow(VIGOR.mult, level));

export function vigorMult(s: State): number {
  return VIGOR_MULTS[s.arena.vigor];
}

export function tier1Mult(s: State): number {
  const drain = s.challenge === 8 ? Math.pow(10, s.decrementy) : 1;
  return (factorMult(s) * boosterBoost(s) * challengeMult(s) * dynamicValue(s) * quadrupler(s) * vigorMult(s)) / drain;
}

export function tier2Speed(s: State): number {
  const flat = (s.iups[3] ? INCREMENTY.tier2Flat[0] : 0) + (s.iups[8] ? INCREMENTY.tier2Flat[1] : 0);
  return 2 * incrementyMult(s) * challengeMult(s) * boosterBoost(s) * vigorMult(s) + flat;
}

const SCALE_SIZE = 1100;
const scales: Float64Array[] = [];
const heads = new Float64Array(4096);
let top = 0;

const powerTables: Float64Array[] = [];

function powers(b: number): Float64Array {
  let table = powerTables[b];
  if (!table) {
    table = powerTables[b] = new Float64Array(SCALE_SIZE);
    for (let e = 0; e < SCALE_SIZE; e++) table[e] = Math.pow(b, e);
  }
  return table;
}

function digitScale(e: number, b: number): number {
  if (e >= SCALE_SIZE) return Math.pow(10, ordPoints(e, b, 0));
  let table = scales[b];
  if (!table) table = scales[b] = new Float64Array(SCALE_SIZE).fill(NaN);
  if (Number.isNaN(table[e])) table[e] = Math.pow(10, ordPoints(e, b, 0));
  return table[e];
}

/** Returns the ordinal read in base 10, the Ordinal Points value of a hydra. */
export function ordPoints(ord: number, b: number, over: number): number {
  if (ord > CORE.epsilonOrd && b <= 3) return Math.round(ord / PSI_UNIT + 1) * PSI_UNIT;
  const start = top;
  if (ord >= b) {
    const pows = powers(b);
    for (let e = Math.floor(Math.log(ord + 0.1) / Math.log(b)); e > 0 && ord >= b; e--) {
      const p = e < SCALE_SIZE ? pows[e] : Math.pow(b, e);
      const c = Math.floor((ord + 0.1) / p);
      if (c < 1) continue;
      heads[top++] = digitScale(e, b) * c;
      ord -= p * c;
    }
  }
  let out = ord + over;
  while (top > start) out = Math.min(CORE.opCap, heads[--top] + out);
  return out;
}

export function markupMult(s: State): number {
  return (
    (has(s, 5) ? 5 : 1) *
    (has(s, 15) && base(s) < 6 ? 666666 : 1) *
    (s.challenge === 7 ? Math.max(s.completions[5], 1) : 1) *
    (s.challenge === 8 ? Math.max(s.completions[6], 1) : 1) *
    (s.iups[8] ? 2 : 1)
  );
}

export function markupGain(s: State): number {
  const pending = ordPoints(s.ord, base(s), s.over);
  if (pending >= 9e257 && pending <= 1.1e258) return CORE.opCap;
  return pending * (pending >= CORE.overflowOp ? 1 : markupMult(s));
}

function tetrate(times: number, on: number): number {
  if (times < 1) return on;
  return times < 5 ? tetrate(times - 1, Math.pow(2, on) * on) : Infinity;
}

/** Returns the Hardy number of an ordinal below omega cubed in closed form. */
export function smallNumber(ord: number, over: number, b: number): number {
  return tetrate(((ord % b ** 3) + 0.1) / b ** 2, Math.pow(2, Math.floor(((ord % b ** 2) + 0.1) / b)) * (b + over + (ord % b)));
}

export function canMarkup(s: State): boolean {
  const b = base(s);
  return s.ord >= b ** 3 || smallNumber(s.ord, s.over, b) >= CORE.markupNumber;
}

export function autoCost(s: State, owned: number): number {
  if (inChal(s, 1)) return owned === 0 ? CORE.challengeAutoCost : Infinity;
  return CORE.autoCost * Math.pow(2, owned);
}

const FACTOR_COSTS = CORE.factorCostExp.map((x, i) => Array.from({ length: 32 }, (_, level) => Math.pow(Math.pow(10, i + 1), Math.pow(x, level))));

export function factorCost(i: number, level: number): number {
  return level < 32 ? FACTOR_COSTS[i][level] : Infinity;
}

export function shiftCost(s: State): number {
  return CORE.shiftCosts[s.shifts];
}

export function shiftAllowed(s: State): boolean {
  if (inChal(s, 5) && s.shifts >= 2) return false;
  return s.shifts < 7 || !s.boostUnlocked;
}

export function boostCost(s: State): number {
  return markValue(s.boosts + 3);
}

export function boostBulk(s: State): number {
  let n = 0;
  while (s.boosts + 3 + n <= BHO_MARK && s.op >= markValue(s.boosts + 3 + n)) n++;
  return n;
}

export function challengeGoal(s: State, c = s.challenge): number {
  const done = s.completions[c - 1];
  if (done >= 3) return Infinity;
  if (c === 8) return Math.pow(2, (done * (done + 1)) / 2) * CORE.challengeEightGoal;
  return CORE.challengeGoals[c - 1][done];
}

export function passiveOp(s: State): number {
  return has(s, 7) ? CORE.passiveOp * (has(s, 5) ? Math.pow(5, inChal(s, 1) ? 4 : 1) : 1) : 0;
}

export function psiMode(s: State): boolean {
  return s.ord >= CORE.psiModeOrd && base(s) <= 3;
}
