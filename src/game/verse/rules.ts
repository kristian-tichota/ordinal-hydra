import { FUNCTIONS, type FunctionSpec, ORB_TARGETS, VERSE, VERSE_UPGRADES } from "../../config";
import { HUGE_ZERO, OmegaNum } from "../../math/hyper";
import { VERSE_TOP } from "../../math/psi";
import { hasFunction } from "../rules";
import type { State } from "../state";

const MULT_BASE = new OmegaNum(VERSE.multBase);
const DOUBLE_BASE = new OmegaNum(VERSE.doubleBase);
const POWER_STEP = new OmegaNum(VERSE.powerStep);
const UPGRADE_MULT = new OmegaNum(VERSE.upgradeMult);
const PRICES = new Map(FUNCTIONS.filter((f) => isVerseFunction(f.id)).map((f) => [f.id, new OmegaNum(f.big ?? f.cost)]));
const UPGRADE_COSTS = new Map(VERSE_UPGRADES.map((u) => [u.id, new OmegaNum(u.cost)]));

export const IUP_COSTS: readonly OmegaNum[] = VERSE.iupCosts.map((c) => new OmegaNum(c));

export function isVerseFunction(id: number): boolean {
  return id >= VERSE.firstFunction;
}

export function functionPrice(id: number): OmegaNum {
  return PRICES.get(id) ?? HUGE_ZERO;
}

let spentList: readonly number[] | null = null;
let spentLength = -1;
let spentSum = HUGE_ZERO;

/** Returns the functions spent inside the Incrementyverse, the prices of the Functions bought there. */
export function verseSpent(s: State): OmegaNum {
  const list = s.sing.bought;
  if (list !== spentList || list.length !== spentLength) {
    let sum = HUGE_ZERO;
    for (const id of list) if (isVerseFunction(id)) sum = sum.add(functionPrice(id));
    spentList = list;
    spentLength = list.length;
    spentSum = sum;
  }
  return spentSum;
}

/** Returns the Singularity level inside: Multifolds plus the fixed starting levels plus one. */
export function verseLevel(s: State): OmegaNum {
  return s.verse.multifolds.add(VERSE.startLevels + 1);
}

export function verseFunctions(s: State): OmegaNum {
  return verseLevel(s).sub(verseSpent(s));
}

export function hasVerseUpgrade(s: State, id: number): boolean {
  return s.verse.ups.includes(id);
}

export function verseUpgradeCost(id: number): OmegaNum | undefined {
  return UPGRADE_COSTS.get(id);
}

const row = (id: number): number => Math.floor(id / 10);

/** True when Function f is affordable and unlocked inside the Incrementyverse. */
export function canBuyVerseFunction(s: State, f: FunctionSpec): boolean {
  const unspent = verseFunctions(s);
  if (unspent.lt(functionPrice(f.id)) || (f.functions !== undefined && unspent.lt(f.functions))) return false;
  if (f.id !== VERSE.firstFunction && !f.after.some((p) => hasFunction(s, p))) return false;
  if (f.verseUpgrade !== undefined && !hasVerseUpgrade(s, f.verseUpgrade)) return false;
  if (f.fractalShifts !== undefined && s.verse.shifts < f.fractalShifts) return false;
  return !hasFunction(s, VERSE.rowLock) || !s.sing.bought.some((b) => row(b) === row(f.id));
}

/** Returns Function 101's factor on each Doubler level. */
export function doublerFactor(s: State): OmegaNum {
  return verseFunctions(s).max(3).div(3).floor();
}

/** Returns Function 102's factor on the Multiplier upgrade base. */
export function multiplierFactor(s: State): OmegaNum {
  return s.verse.incrementy.max(10).log10().pow(0.1);
}

/** Returns Incrementyverse upgrade 3's factor on Incrementy automation. */
export function automationFactor(s: State): OmegaNum {
  return s.verse.incrementy.max(1e10).log10().log10().sqrt();
}

export function verseIupBase(s: State, i: number): OmegaNum {
  if (i === 0) return POWER_STEP;
  if (i === 1) return hasFunction(s, 101) ? doublerFactor(s).mul(VERSE.doubleBase) : DOUBLE_BASE;
  return hasFunction(s, 102) ? multiplierFactor(s).mul(VERSE.multBase) : MULT_BASE;
}

export function verseIupEffect(s: State, i: number): OmegaNum {
  return verseIupBase(s, i).pow(s.verse.iups[i]);
}

export function verseUpgradeMult(count: number): OmegaNum {
  return UPGRADE_MULT.pow(count);
}

export function verseMult(s: State): OmegaNum {
  return s.verse.incrementy.add(10).log10().pow(verseIupEffect(s, 0)).mul(verseIupEffect(s, 2)).mul(VERSE.multBase);
}

export function verseRate(s: State): OmegaNum {
  const v = s.verse;
  const rate = v.ord.mul(verseIupEffect(s, 1));
  return hasVerseUpgrade(s, 1) ? rate.mul(verseUpgradeMult(v.ups.length)) : rate;
}

export function orbCount(shifts: number): number {
  return Math.floor(Math.max(2 * Math.sqrt(shifts + 0.26) - 1, 0));
}

export function orbEffect(s: State): number {
  return 1 - Math.exp(-s.verse.orbExp);
}

export function fractalUpgradeEffect(s: State, i: number): number {
  const n = s.verse.feups[i];
  if (i === 0) return Math.pow(2, n);
  if (i === 1) return 1 + VERSE.orbGrowth * n;
  if (i === 2) return VERSE.orbBase + VERSE.orbStep * n;
  return n;
}

export function orbMult(s: State): number {
  return Math.pow(fractalUpgradeEffect(s, 2), orbCount(s.verse.shifts) * orbEffect(s));
}

export function orbSpeed(s: State): number {
  let penalty = 1;
  for (let i = 0; i < ORB_TARGETS.length; i++) if (s.verse.orbs[i]) penalty *= ORB_TARGETS[i].penalty;
  return (fractalUpgradeEffect(s, 1) * (hasFunction(s, 132) ? VERSE.orbFunction : 1)) / penalty;
}

/** Returns the speed of every Incrementy upgrade autobuyer before Function 111. */
export function automationMult(s: State): OmegaNum {
  const b = VERSE.autoBoosts;
  let m = (hasFunction(s, 103) ? b[103] : 1) * (hasFunction(s, 115) ? b[115] : 1) * (s.verse.orbs[0] ? orbMult(s) : 1);
  if (hasFunction(s, 113)) m *= b[113] * (hasFunction(s, 114) ? b[114] : 1);
  const a = new OmegaNum(m);
  return hasVerseUpgrade(s, 3) ? a.mul(automationFactor(s)) : a;
}

export function doublerSpeedFactor(s: State, squared = hasFunction(s, 112)): OmegaNum {
  return verseFunctions(s).mul(VERSE.unspentSpeed).add(1).pow(squared ? 2 : 1);
}

export function autoSpeed(s: State, i: number, a = automationMult(s)): OmegaNum {
  if (!hasFunction(s, VERSE.autoFunctions[i]) || !s.verse.auto[i]) return HUGE_ZERO;
  if (i !== 1 || !hasFunction(s, 111)) return a;
  return a.mul(doublerSpeedFactor(s));
}

export function verseIupCost(s: State, i: number): OmegaNum {
  return IUP_COSTS[i].pow(s.verse.iups[i].add(1));
}

/** Returns the Ordinal Level inside: 154, 155 past ψ(Ω₂Ω2), or 156 at an infinite ordinal. */
export function verseOrdinalLevel(s: State): number {
  const ord = s.verse.ord;
  if (ord.lt(VERSE_TOP)) return VERSE.levels[0];
  return ord.isFinite() ? VERSE.levels[1] : VERSE.levels[2];
}
