import { LEAVES, ROOT, ROUTE, ROUTES, TOP } from "../config";
import { resetBoost, resetCollapse, resetRun } from "./actions";
import { applesEarned } from "./arena";
import { lemmasEarned } from "./lemmas";
import { belowPeak, completionSum, holds, inVerse, singLevel, topLayer } from "./rules";
import { type State, deserialize, serialize } from "./state";
import { resetVerseOrdinal } from "./verse";

export type Purse = "apples" | "lemmas";

const SEEN = { shifts: 0, boosts: 1, completions: 2, sing: 3, collapse: 4, fractal: 5, verse: 6 } as const;

/** Returns a held set's cost in one currency: holding routes times base costs. */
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

/** Returns how many routes hold a currency: the tax factor on that currency. */
function taxOf(held: readonly number[], purse: Purse): number {
  let routes = 0;
  for (let r = 0; r < ROUTES.length; r++) if (ROUTES[r].leaves.some((leaf, k) => leaf[purse] > 0 && ((held[r] >> k) & 1) === 1)) routes++;
  return routes;
}

function rootCost(level: number, purse: Purse): number {
  let sum = 0;
  for (let k = 0; k < level; k++) sum += ROOT[purse][k];
  return sum;
}

/** Returns the Golden Apples held neither by the root nor by leaves. */
export function apples(s: State): number {
  return applesEarned(s) - rootCost(s.tree.root, "apples") - heldCost(s.tree.held, "apples");
}

/** Returns the Lemmas held neither by the root nor by leaves. */
export function lemmas(s: State): number {
  return lemmasEarned(s) - rootCost(s.tree.root, "lemmas") - heldCost(s.tree.held, "lemmas");
}

/** Whether leaf k of route r has support from the leaves below it. */
export function supported(r: number, held: number, k: number): boolean {
  if (k === TOP) return ((held >> (TOP - 2)) & 3) === 3;
  if (k === 1 && ROUTES[r].lemmasNeedBase) return (held & 1) === 1;
  const layer = k >> 1;
  return layer === 0 || ((held >> (2 * layer - 2)) & 3) !== 0;
}

/** Returns the leaves leaf k of route r specifically needs, or none. */
export function needs(r: number, k: number): number[] {
  if (k === TOP) return [TOP - 2, TOP - 1];
  return k === 1 && ROUTES[r].lemmasNeedBase ? [0] : [];
}

function withLeaf(s: State, r: number, k: number): number[] {
  const next = s.tree.held.slice();
  next[r] |= 1 << k;
  return next;
}

/** Returns the cost of placing leaf k of route r, tax on held leaves included. */
export function leafPrice(s: State, r: number, k: number): { apples: number; lemmas: number } {
  const next = withLeaf(s, r, k);
  return {
    apples: heldCost(next, "apples") - heldCost(s.tree.held, "apples"),
    lemmas: heldCost(next, "lemmas") - heldCost(s.tree.held, "lemmas"),
  };
}

/** Returns the tax factors on each currency after placing leaf k of route r. */
export function leafTax(s: State, r: number, k: number): { apples: number; lemmas: number } {
  const next = withLeaf(s, r, k);
  const spec = ROUTES[r].leaves[k];
  return { apples: spec.apples > 0 ? taxOf(next, "apples") : 0, lemmas: spec.lemmas > 0 ? taxOf(next, "lemmas") : 0 };
}

export function canPlace(s: State, r: number, k: number): boolean {
  if (holds(s, r, k) || !supported(r, s.tree.held[r], k)) return false;
  const price = leafPrice(s, r, k);
  return apples(s) >= price.apples && lemmas(s) >= price.lemmas;
}

export function placeLeaf(s: State, r: number, k: number): boolean {
  if (!canPlace(s, r, k)) return false;
  s.tree.held[r] |= 1 << k;
  return true;
}

/** Returns a route's held leaves after removing leaf k and every unsupported leaf. */
function without(r: number, held: number, k: number): number {
  let left = held & ~(1 << k);
  for (let j = 0; j < LEAVES; j++) if (((left >> j) & 1) === 1 && !supported(r, left, j)) left &= ~(1 << j);
  return left;
}

/** Returns the reset that removing a set of leaves causes, capped by the deepest reached. */
function resetOf(s: State, removed: number): Reset {
  if (inVerse(s)) return RESET.verse;
  let depth = 0;
  for (let k = 0; k < LEAVES; k++) if (((removed >> k) & 1) === 1) depth = Math.max(depth, leafReset(k));
  return Math.min(depth, topLayer(s), RESET.collapse) as Reset;
}

export const RESET = { shift: 1, boost: 2, collapse: 3, verse: 4 } as const;
export type Reset = (typeof RESET)[keyof typeof RESET];
const leafReset = (k: number): Reset => (k === TOP ? RESET.collapse : k < 2 ? RESET.shift : RESET.boost);

/** Returns the reset removing leaf k of route r causes. */
export function pickReset(s: State, r: number, k: number): Reset {
  return resetOf(s, s.tree.held[r] & ~without(r, s.tree.held[r], k));
}

function reset(s: State, kind: Reset): void {
  if (kind === RESET.verse) resetVerseOrdinal(s);
  else if (kind === RESET.collapse) resetCollapse(s);
  else if (kind === RESET.boost) resetBoost(s);
  else resetRun(s);
}

/** Removes leaf k of route r and unsupported leaves, refunds them, and resets the run. */
export function pickLeaf(s: State, r: number, k: number): boolean {
  if (!holds(s, r, k)) return false;
  const kind = pickReset(s, r, k);
  s.tree.held[r] = without(r, s.tree.held[r], k);
  reset(s, kind);
  s.tree.resets[kind - 1] = s.playedMs;
  return true;
}

/** Returns the state removing leaf k of route r leads to, computed on a copy. */
export function pickPreview(s: State, r: number, k: number): State {
  const copy = deserialize(serialize(s));
  pickLeaf(copy, r, k);
  return copy;
}

/** Returns the next root level's price, or null at the last level. */
export function rootPrice(s: State): { apples: number; lemmas: number } | null {
  const n = s.tree.root;
  return n < ROOT.apples.length ? { apples: ROOT.apples[n], lemmas: ROOT.lemmas[n] } : null;
}

export function canRaiseRoot(s: State): boolean {
  const price = rootPrice(s);
  return price !== null && apples(s) >= price.apples && lemmas(s) >= price.lemmas;
}

export function raiseRoot(s: State): boolean {
  if (!canRaiseRoot(s)) return false;
  s.tree.root++;
  return true;
}

/** Pushes a finished run's peak into the three most recent peaks of run kind i. */
function pushPeak(s: State, i: number, peak: number): void {
  const p = s.tree.peaks;
  p[3 * i + 2] = p[3 * i + 1];
  p[3 * i + 1] = p[3 * i];
  p[3 * i] = peak;
}

const MILESTONE = { shift: 1, completion: 2, boost: 3, collapse: 4, singularity: 5, fractal: 6 } as const;

/** Returns the largest milestone the counters show since the last step, or 0. */
function milestoneLayer(s: State): number {
  const seen = s.tree.seen;
  let layer = 0;
  if (s.shifts > seen[SEEN.shifts]) layer = MILESTONE.shift;
  if (completionSum(s) + s.nineCompletions > seen[SEEN.completions]) layer = MILESTONE.completion;
  if (s.boosts > seen[SEEN.boosts]) layer = MILESTONE.boost;
  if (s.collapse.seconds < seen[SEEN.collapse]) layer = MILESTONE.collapse;
  if (singLevel(s) > seen[SEEN.sing]) layer = MILESTONE.singularity;
  if (s.verse.shifts > seen[SEEN.fractal]) layer = MILESTONE.fractal;
  return layer;
}

/** Whether a milestone clears Fixed Point's rise, net of its Lemma leaf exemptions. */
function interrupts(s: State, layer: number): boolean {
  if (layer === MILESTONE.shift) return !holds(s, ROUTE.fixed, 5);
  if (layer === MILESTONE.completion) return !holds(s, ROUTE.fixed, 3);
  return true;
}

/** Tracks run peaks, milestones, and the time of each kind of reset, by real milliseconds. */
export function stepTree(s: State, real: number): void {
  const t = s.tree;
  const seen = t.seen;
  const layer = milestoneLayer(s);
  if (s.shifts < seen[SEEN.shifts]) pushPeak(s, 0, seen[SEEN.shifts]);
  if (s.boosts < seen[SEEN.boosts]) pushPeak(s, 1, seen[SEEN.boosts]);
  const collapsed = s.collapse.seconds < seen[SEEN.collapse];
  const boosted = s.boosts > seen[SEEN.boosts] || s.shifts < seen[SEEN.shifts] || collapsed;
  if (boosted || s.shifts > seen[SEEN.shifts]) t.resets[RESET.shift - 1] = s.playedMs;
  if (boosted) t.resets[RESET.boost - 1] = s.playedMs;
  if (collapsed) t.resets[RESET.collapse - 1] = s.playedMs;
  if (s.verse.shifts > seen[SEEN.fractal] || Number(s.verse.active) > seen[SEEN.verse]) t.resets[RESET.verse - 1] = s.playedMs;
  t.still += real;
  if (layer > 0 && interrupts(s, layer)) t.still = 0;
  t.fade = belowPeak(s) ? 0 : t.fade + real;
  seen[SEEN.shifts] = s.shifts;
  seen[SEEN.boosts] = s.boosts;
  seen[SEEN.completions] = completionSum(s) + s.nineCompletions;
  seen[SEEN.sing] = singLevel(s);
  seen[SEEN.collapse] = s.collapse.seconds;
  seen[SEEN.fractal] = s.verse.shifts;
  seen[SEEN.verse] = Number(s.verse.active);
}
