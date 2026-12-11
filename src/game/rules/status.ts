import { BASELESS, COLLAPSE, KEY_UPGRADES, OMEGA, ORACLE, SINGULARITY } from "../../config";
import { log10Of } from "../../math/magnitude";
import { BHO } from "../../math/psi";
import { climbOf } from "../oracle/machine";
import type { State } from "../state";

export function has(s: State, upgrade: number): boolean {
  return s.upgrades.includes(upgrade);
}

export function challengesUnlocked(s: State): boolean {
  return has(s, KEY_UPGRADES.challenges);
}

export function incrementyUnlocked(s: State): boolean {
  return has(s, KEY_UPGRADES.incrementy);
}

/** True once Incrementy has six more upgrades and Manifolds. */
export function incrementyExtended(s: State): boolean {
  return has(s, KEY_UPGRADES.extend);
}

export const EIGHT = 8;
export const NINE = 9;

/** True inside the Incrementyverse, where the main game is frozen. */
export function inVerse(s: State): boolean {
  return s.verse.active && !s.oracle.active;
}

/** True inside the post-endgame Oracle stage, where earlier layers are hidden. */
/** True on the Oracle stage outside a replay. */
export function inOracle(s: State): boolean {
  return s.oracle.active && s.oracle.replay === 0;
}

/** True while a replay runs the main game in place of the Oracle stage. */
export function inReplay(s: State): boolean {
  return s.oracle.active && s.oracle.replay > 0;
}

/** Returns the replay Tier 1 factor: ×2 per tape ceiling the current run reached, up to ×1000. */
export function replayBoost(s: State): number {
  return Math.min(ORACLE.replayBoost, ORACLE.replayStep ** climbOf(s.oracle));
}

export function hasAleph(s: State, upgrade: number): boolean {
  return s.collapse.aups.includes(upgrade);
}

export function hasFunction(s: State, id: number): boolean {
  return s.sing.bought.includes(id);
}

/** True once Function id was ever bought, even if refunded since. */
export function hadFunction(s: State, id: number): boolean {
  return s.sing.ever.includes(id);
}

export function singLevel(s: State): number {
  return 1 + s.sing.dm + s.sing.m + s.sing.nw;
}

/** Returns the Factor Boosts each boost grants at the current Singularity level. */
export function boostMult(s: State): number {
  if (s.omega.active > 0) return 1;
  return Math.round(Math.pow(2 * singLevel(s) - 1, hasFunction(s, 72) ? SINGULARITY.boostPower : 1));
}

/** Returns the stored OP and ordinal cap, the BHO raised by the Singularity. */
export function ordCap(s: State): number {
  return BHO * singLevel(s);
}

export function functionCount(s: State): number {
  return 1 + s.sing.dm + s.sing.nw + s.manifolds - s.sing.spent;
}

/** True when some Collapse happened with at most the given number of Factor Boosts. */
export function milestone(s: State, boosts: number): boolean {
  return s.collapse.least <= boosts;
}

export function sluggish(s: State): number {
  let k = 0;
  while (s.collapse.least <= COLLAPSE.sluggish[k]) k++;
  return k;
}

/** True when Challenge x was entered directly or paired by Omega Challenge 1. */
export function entered(s: State, x: number): boolean {
  return s.challenge === x || (s.omega.active === OMEGA.pairChallenge && (s.omega.pair[0] === x || s.omega.pair[1] === x));
}

export function inChal(s: State, x: number): boolean {
  return entered(s, x) || (x <= 6 && entered(s, 7));
}

/** True inside a Challenge or Omega Challenge 1, which blocks Factor Boosts. */
export function inAnyChal(s: State): boolean {
  return s.challenge > 0 || s.omega.active === OMEGA.pairChallenge;
}

const GOAL_LOGS = OMEGA.goals.map((goal) => Math.log10(goal));
const compKeys = new Float64Array(3 * OMEGA.goals.length).fill(NaN);
const comps = new Float64Array(OMEGA.goals.length);

/** Returns Omega Challenge n's completions: log best Incrementy over log goal, 0 below one. */
export function omegaComp(s: State, n: number): number {
  const b = s.omega.best[n - 1];
  const k = 3 * (n - 1);
  if (b.mag !== compKeys[k] || b.layer !== compKeys[k + 1] || b.sign !== compKeys[k + 2]) {
    compKeys[k] = b.mag;
    compKeys[k + 1] = b.layer;
    compKeys[k + 2] = b.sign;
    const best = log10Of(b);
    const goal = GOAL_LOGS[n - 1];
    comps[n - 1] = best >= goal ? best / goal : 0;
  }
  return comps[n - 1];
}

/** Returns Omega Challenge n's live reward: Challenge 8 completions, the doubling, or an exponent. */
export function omegaReward(s: State, n: number): number {
  const c = omegaComp(s, n);
  if (n === 1) return c < 1 ? 0 : Math.min(Math.max(s.baseless.mostEight, s.completions[7], OMEGA.eightFloor), Math.floor(Math.pow(c, OMEGA.firstReward) * 3));
  if (n === 2) return 2 + c;
  if (n === 3) return Math.pow(0.5, c);
  if (n === 4) return 1 / (1 + c);
  if (n === 5) return Math.max(1, 2 - Math.exp(0.5 - 0.5 * c));
  return Math.max(1, Math.sqrt(Math.min(c, OMEGA.incrementyCap)));
}

export function omegaSum(s: State): number {
  let sum = 0;
  for (let n = 1; n <= OMEGA.goals.length; n++) sum += omegaComp(s, n);
  return sum;
}

/** Returns the doubling factor: 1 in Omega Challenge 2, otherwise 2 plus its completions. */
export function double(s: State): number {
  return s.omega.active === 2 ? 1 : omegaReward(s, 2);
}

export function baselessLevel(s: State): number {
  if (!hadFunction(s, BASELESS.unlockFunction)) return 0;
  let k = 0;
  while (k < BASELESS.thresholds.length && s.baseless.mostChal4 > BASELESS.thresholds[k]) k++;
  return k;
}

/** Whether Challenges 6 to 8 apply: Markup resets OP, clicks cap, upgrades lock. */
export function austere(s: State): boolean {
  return inChal(s, 6) || inChal(s, 8);
}

export function oddChallenge(s: State): boolean {
  return inChal(s, 1) || inChal(s, 3) || inChal(s, 5) || inChal(s, 7) || inChal(s, 9);
}

export function completionSum(s: State): number {
  let sum = 0;
  for (const c of s.completions) sum += c;
  return sum;
}
