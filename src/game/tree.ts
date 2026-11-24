import { LEAVES, ROOT, ROUTE, ROUTES, TOP } from "../config";
import { resetBoost, resetCollapse, resetRun } from "./actions";
import { applesEarned } from "./arena";
import { lemmasEarned } from "./lemmas";
import { belowPeak, completionSum, holds, inVerse, singLevel, topLayer } from "./rules";
import type { State } from "./state";

export type Purse = "apples" | "lemmas";

const SEEN = { shifts: 0, boosts: 1, completions: 2, sing: 3, collapse: 4 } as const;
const RUN = { op: 2 } as const;

/** Returns a held set's cost in one currency: routes holding that currency times its base costs. */
export function heldCost(held: readonly number[], purse: Purse): number {
  let routes = 0;
  let sum = 0;
  for (let r = 0; r < ROUTES.length; r++) {
    let any = false;
    for (let k = 0; k < LEAVES; k++) {
      const cost = ROUTES[r].leaves[k][purse];
      if (((held[r] >> k) & 1) === 0 || cost === 0) continue;
      sum += cost;
      any = true;
    }
    if (any) routes++;
  }
  return routes * sum;
}

function rootCost(level: number): number {
  let sum = 0;
  for (let k = 0; k < level; k++) sum += ROOT.costs[k];
  return sum;
}

/** Returns the Golden Apples held neither by the root nor by leaves. */
export function apples(s: State): number {
  return applesEarned(s) - rootCost(s.tree.root) - heldCost(s.tree.held, "apples");
}

/** Returns the Lemmas not held by leaves. */
export function lemmas(s: State): number {
  return lemmasEarned(s) - heldCost(s.tree.held, "lemmas");
}

/** Whether leaf k of route r has support: layer 1 always, a later layer when the layer below holds a leaf, the top when both leaves below are held. */
export function supported(held: number, k: number): boolean {
  if (k === TOP) return ((held >> (TOP - 2)) & 3) === 3;
  const layer = k >> 1;
  return layer === 0 || ((held >> (2 * layer - 2)) & 3) !== 0;
}

function withLeaf(s: State, r: number, k: number): number[] {
  const next = s.tree.held.slice();
  next[r] |= 1 << k;
  return next;
}

/** Returns what placing leaf k of route r costs now in each currency, the tax on held leaves included. */
export function leafPrice(s: State, r: number, k: number): { apples: number; lemmas: number } {
  const next = withLeaf(s, r, k);
  return {
    apples: heldCost(next, "apples") - heldCost(s.tree.held, "apples"),
    lemmas: heldCost(next, "lemmas") - heldCost(s.tree.held, "lemmas"),
  };
}

export function canPlace(s: State, r: number, k: number): boolean {
  if (holds(s, r, k) || !supported(s.tree.held[r], k)) return false;
  const price = leafPrice(s, r, k);
  return apples(s) >= price.apples && lemmas(s) >= price.lemmas;
}

export function placeLeaf(s: State, r: number, k: number): boolean {
  if (!canPlace(s, r, k)) return false;
  s.tree.held[r] |= 1 << k;
  return true;
}

/** Returns the held leaves of a route left after removing leaf k and every leaf that loses its support. */
function without(held: number, k: number): number {
  let left = held & ~(1 << k);
  for (let j = 0; j < LEAVES; j++) if (((left >> j) & 1) === 1 && !supported(left, j)) left &= ~(1 << j);
  return left;
}

/** Returns the reset removing a set of leaves causes: 1 Factor Shift, 2 Factor Boost, 3 Collapse, capped by the largest reset reached. */
function resetOf(s: State, removed: number): Reset {
  let depth = 0;
  for (let k = 0; k < LEAVES; k++) if (((removed >> k) & 1) === 1) depth = Math.max(depth, LEAF_RESET[k]);
  return Math.min(depth, topLayer(s), RESET.collapse) as Reset;
}

export const RESET = { shift: 1, boost: 2, collapse: 3 } as const;
export type Reset = (typeof RESET)[keyof typeof RESET];
const LEAF_RESET: readonly Reset[] = [1, 1, 2, 2, 2, 2, 3];

/** Returns the reset removing leaf k of route r causes. */
export function pickReset(s: State, r: number, k: number): Reset {
  return resetOf(s, s.tree.held[r] & ~without(s.tree.held[r], k));
}

function reset(s: State, kind: Reset): void {
  if (kind === RESET.collapse) resetCollapse(s);
  else if (kind === RESET.boost) resetBoost(s);
  else resetRun(s);
}

/** Removes leaf k of route r and every leaf that loses its support; their currency returns at once and the run resets by the deepest leaf removed. */
export function pickLeaf(s: State, r: number, k: number): boolean {
  if (!holds(s, r, k) || inVerse(s)) return false;
  const kind = pickReset(s, r, k);
  s.tree.held[r] = without(s.tree.held[r], k);
  reset(s, kind);
  return true;
}

export function raiseRoot(s: State): boolean {
  const cost = ROOT.costs[s.tree.root];
  if (cost === undefined || apples(s) < cost) return false;
  s.tree.root++;
  return true;
}

/** Lowers the root a level; the run resets as a Factor Shift does. */
export function lowerRoot(s: State): boolean {
  if (!(s.tree.root > 0) || inVerse(s)) return false;
  s.tree.root--;
  resetRun(s);
  return true;
}

/** Pushes a finished run's peak into the three most recent peaks of run kind i. */
function pushPeak(s: State, i: number, peak: number): void {
  const p = s.tree.peaks;
  p[3 * i + 2] = p[3 * i + 1];
  p[3 * i + 1] = p[3 * i];
  p[3 * i] = peak;
}

const MILESTONE = { shift: 1, completion: 2, boost: 3, collapse: 4, singularity: 5 } as const;

/** Returns the largest milestone the counters show since the last step, or 0. */
function milestoneLayer(s: State): number {
  const seen = s.tree.seen;
  let layer = 0;
  if (s.shifts > seen[SEEN.shifts]) layer = MILESTONE.shift;
  if (completionSum(s) + s.nineCompletions > seen[SEEN.completions]) layer = MILESTONE.completion;
  if (s.boosts > seen[SEEN.boosts]) layer = MILESTONE.boost;
  if (s.collapse.seconds < seen[SEEN.collapse]) layer = MILESTONE.collapse;
  if (singLevel(s) > seen[SEEN.sing]) layer = MILESTONE.singularity;
  return layer;
}

/** Whether a milestone clears Fixed Point's rise; its Lemma leaves exempt Factor Shifts and Challenge completions. */
function interrupts(s: State, layer: number): boolean {
  if (layer === MILESTONE.shift) return !holds(s, ROUTE.fixed, 5);
  if (layer === MILESTONE.completion) return !holds(s, ROUTE.fixed, 3);
  return true;
}

/** Tracks runs and milestones and ripens leaves, by real milliseconds. */
export function stepTree(s: State, real: number): void {
  const t = s.tree;
  const seen = t.seen;
  const layer = milestoneLayer(s);
  if (s.shifts < seen[SEEN.shifts]) pushPeak(s, 0, seen[SEEN.shifts]);
  if (s.boosts < seen[SEEN.boosts]) pushPeak(s, 1, seen[SEEN.boosts]);
  if (s.shifts !== seen[SEEN.shifts] || s.boosts !== seen[SEEN.boosts]) {
    pushPeak(s, RUN.op, t.run[RUN.op]);
    t.run[RUN.op] = 0;
  }
  t.run[RUN.op] = Math.max(t.run[RUN.op], s.op);
  t.still += real;
  if (layer > 0 && interrupts(s, layer)) t.still = 0;
  t.fade = belowPeak(s) ? 0 : t.fade + real;
  seen[SEEN.shifts] = s.shifts;
  seen[SEEN.boosts] = s.boosts;
  seen[SEEN.completions] = completionSum(s) + s.nineCompletions;
  seen[SEEN.sing] = singLevel(s);
  seen[SEEN.collapse] = s.collapse.seconds;
}
