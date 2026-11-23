import { BASELESS, BOON, BOON_EFFECT, CLOCK_BASE, COLLAPSE, KEY_UPGRADES, OMEGA, SINGULARITY, THEOREM, THEOREM_EFFECT } from "../../config";
import { log10Of } from "../../math/magnitude";
import { BHO } from "../../math/psi";
import type { State } from "../state";

/** The game clock's factors: the base, the Arena boons, the puzzle Theorems, and the extra inside a Challenge. */
export function clockParts(s: State): { base: number; arena: number; puzzles: number; challenge: number } {
  const b = s.arena.boons;
  const t = s.theorems;
  const inside = s.challenge > 0 || s.omega.active > 0;
  const thread = s.challenge > 0 && !s.collapse.unlocked ? Math.pow(BOON_EFFECT.thread, b[BOON.thread]) : 1;
  return {
    base: CLOCK_BASE,
    arena: (1 + BOON_EFFECT.sandals * b[BOON.sandals]) * Math.pow(BOON_EFFECT.chariot, b[BOON.chariot]),
    puzzles: Math.pow(THEOREM_EFFECT.hardy, t[THEOREM.hardy] ?? 0),
    challenge: thread * (inside ? Math.pow(THEOREM_EFFECT.ackermann, t[THEOREM.ackermann] ?? 0) : 1),
  };
}

/** Returns game seconds per real second: the base clock raised by the Sandals and Chariot boons and Hardy, and in a Challenge by Thread before Collapse and by Ackermann. */
export function clockSpeed(s: State): number {
  const b = s.arena.boons;
  const t = s.theorems;
  const thread = s.challenge > 0 && !s.collapse.unlocked ? Math.pow(BOON_EFFECT.thread, b[BOON.thread]) : 1;
  const proof = s.challenge > 0 || s.omega.active > 0 ? Math.pow(THEOREM_EFFECT.ackermann, t[THEOREM.ackermann] ?? 0) : 1;
  return CLOCK_BASE * (1 + BOON_EFFECT.sandals * b[BOON.sandals]) * Math.pow(BOON_EFFECT.chariot, b[BOON.chariot]) * thread * Math.pow(THEOREM_EFFECT.hardy, t[THEOREM.hardy] ?? 0) * proof;
}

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

export const NINE = 9;

/** True inside the Incrementyverse, where the main game is frozen. */
export function inVerse(s: State): boolean {
  return s.verse.active;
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

/** Returns Omega Challenge n's completions: log of the best Incrementy over log of the goal, or 0 below one. */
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

export function omegaSum(s: State): number {
  let sum = 0;
  for (let n = 1; n <= OMEGA.goals.length; n++) sum += omegaComp(s, n);
  return sum;
}

/** Returns the doubling factor: 1 in Omega Challenge 2, otherwise 2 plus its completions. */
export function double(s: State): number {
  return s.omega.active === 2 ? 1 : 2 + omegaComp(s, 2);
}

export function baselessLevel(s: State): number {
  if (!hadFunction(s, BASELESS.unlockFunction)) return 0;
  let k = 0;
  while (k < BASELESS.thresholds.length && s.baseless.mostChal4 > BASELESS.thresholds[k]) k++;
  return k;
}

/** Challenges 6 to 8 reset OP on Markup, cap clicks, and lock the Quadrupler and upgrades. */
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
