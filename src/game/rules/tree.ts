import { CLOCK_BASE, KEY_UPGRADES, LEAVES, OPPONENTS, ROUTE, TOP, TREE } from "../../config";
import type { State } from "../state";
import { completionSum, hadFunction, has, inVerse, singLevel } from "./status";

const D = ROUTE.dilation * LEAVES;
const R = ROUTE.recurrence * LEAVES;
const F = ROUTE.fixed * LEAVES;
const I = ROUTE.induction * LEAVES;
const MIN_MS = 60000;
const PORTAL = 41;

/** Whether leaf k of route r is held. */
export function holds(s: State, r: number, k: number): boolean {
  return ((s.tree.held[r] >> k) & 1) === 1;
}

const on = (s: State, id: number): boolean => holds(s, Math.floor(id / LEAVES), id % LEAVES);

/** Whether a Challenge or an Omega Challenge runs. */
function inside(s: State): boolean {
  return s.challenge > 0 || s.omega.active > 0;
}

/** Returns the highest reset layer reached: 1 Factor Shift, 2 Factor Boost, 3 Collapse, 4 Singularity. */
export function topLayer(s: State): number {
  if (singLevel(s) > 1 || s.sing.most > 1) return 4;
  if (s.collapse.unlocked) return 3;
  return s.boostUnlocked ? 2 : 1;
}

/** Returns the most recent peak of run kind i (0 shifts, 1 boosts), or the best of the last three with the Lemma leaf. */
export function peakOf(s: State, i: number): number {
  const p = s.tree.peaks;
  return on(s, R + 5) ? Math.max(p[3 * i], p[3 * i + 1], p[3 * i + 2]) : p[3 * i];
}

/** Whether the current run is still below the last run's peak; never inside the Incrementyverse, where the main game stands still. */
export function belowPeak(s: State): boolean {
  if (inVerse(s)) return false;
  if (s.boostUnlocked && s.shifts < peakOf(s, 0)) return true;
  return s.boosts < peakOf(s, 1);
}

function recurrence(s: State): number {
  const r = TREE.recurrence;
  const leaves = Number(on(s, R)) + Number(on(s, R + 4));
  if (leaves === 0) return 1;
  const base = Math.pow(r.base, leaves);
  const lift = Math.pow(on(s, R + 3) ? r.amplitude : r.below, leaves);
  if (belowPeak(s)) {
    const deep = on(s, R + TOP) && ((s.boostUnlocked && s.shifts < peakOf(s, 0) / 2) || s.boosts < peakOf(s, 1) / 2);
    return base * lift * (deep ? r.top : 1);
  }
  if (!on(s, R + 1)) return base;
  return base * (1 + (lift - 1) * Math.max(0, 1 - s.tree.fade / (r.fadeMin * MIN_MS)));
}

/** Returns the share of Fixed Point's rise reached since the last milestone. */
export function riseShare(s: State): number {
  const ms = (TREE.fixed.rampMin * MIN_MS) / (on(s, F + 1) ? 2 : 1);
  return Math.min(1, s.tree.still / ms);
}

function fixedPoint(s: State): number {
  if (!on(s, F)) return 1;
  const peak = on(s, F + TOP) ? TREE.fixed.top : on(s, F + 4) ? TREE.fixed.high : TREE.fixed.low;
  return 1 + (peak - 1) * riseShare(s);
}

/** Returns the count Induction multiplies by: achievements, and with Lemma leaves puzzles, Arena tiers, and Challenge completions. */
export function inductionCount(s: State): number {
  let n = s.records.achievements.length;
  if (on(s, I + 1)) {
    n += s.puzzles.length;
    for (const o of OPPONENTS) n += s.arena.tiers[o.id];
  }
  if (on(s, I + 5)) n += completionSum(s) + s.nineCompletions;
  return n;
}

/** Returns the layers reached from Collapse on: Collapse, Singularity, Omega Challenges, and the Incrementyverse. */
function layersFromCollapse(s: State): number {
  return Number(s.collapse.unlocked) + Number(topLayer(s) === 4) + Number(has(s, KEY_UPGRADES.omega)) + Number(hadFunction(s, PORTAL));
}

function induction(s: State): number {
  if (!on(s, I)) return 1;
  const high = on(s, I + 4);
  const rate = (high ? TREE.induction.high : TREE.induction.rate) / 100;
  const n = inductionCount(s);
  const m = Math.pow(TREE.induction.base, high ? 2 : 1) * (on(s, I + 3) ? Math.pow(1 + rate, n) : 1 + rate * n);
  return on(s, I + TOP) ? m * Math.pow(TREE.induction.layer, layersFromCollapse(s)) : m;
}

/** Returns the number of leaves a route's bit mask holds. */
export function leafCount(mask: number): number {
  let n = 0;
  for (let m = mask; m > 0; m >>= 1) n += m & 1;
  return n;
}

function dilation(s: State): number {
  const d = TREE.dilation;
  let m = 1;
  if (on(s, D)) m *= d.clock;
  if (on(s, D + 3)) m *= d.flat;
  if (on(s, D + 4)) m *= d.clock;
  if (on(s, D + TOP)) m *= Math.pow(d.perLeaf, leafCount(s.tree.held[ROUTE.dilation]));
  if (inside(s) ? on(s, D + 1) : on(s, D + 5)) m *= inside(s) ? d.challenge : d.outside;
  return m;
}

/** Returns each route's clock factor, in the order of ROUTES. */
export function routeClocks(s: State): [number, number, number, number] {
  return [dilation(s), recurrence(s), fixedPoint(s), induction(s)];
}

/** Whether a conditional leaf raises the clock now: Recurrence, Fixed Point, or the Challenge leaf. */
export function clockLifted(s: State): boolean {
  return recurrence(s) > 1 || fixedPoint(s) > 1 || (inside(s) && on(s, D + 1));
}

/** Returns the root's clock factor. */
export function rootClock(s: State): number {
  return 1 + s.tree.root;
}

/** Returns the tree's clock factor: the root times every route. */
export function treeClock(s: State): number {
  return rootClock(s) * dilation(s) * recurrence(s) * fixedPoint(s) * induction(s);
}

/** Returns game seconds per real second: the base clock raised by the tree. */
export function clockSpeed(s: State): number {
  return CLOCK_BASE * treeClock(s);
}

export function treeTierMult(s: State): number {
  return on(s, D + 2) ? TREE.dilation.tiers : 1;
}

export function treeDynamicSpeed(s: State): number {
  return on(s, F + 2) ? TREE.fixed.dynamic : 1;
}

export function treeIncrementyLog(s: State): number {
  return on(s, I + 2) ? Math.log10(TREE.induction.incrementy) : 0;
}

export function treeCardinalMult(s: State): number {
  return on(s, R + 2) ? TREE.recurrence.cardinals : 1;
}
