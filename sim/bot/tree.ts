import { KEY_UPGRADES, LEAVES, ROUTE, ROUTES, TOP } from "../../src/config";
import { has, holds, inVerse, topLayer } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { RESET, pickLeaf, pickReset, placeLeaf, raiseRoot } from "../../src/game/tree";
import type { Journal } from "./journal";

/** Routes each currency fills, first route first. */
export interface Plan {
  apples: readonly number[];
  lemmas: readonly number[];
}

export type Planner = (s: State) => Plan;

const MIN = 60000;
const FRESH_MS = 30000;
const IMPATIENT_MS = 20 * MIN;
const one = (r: number): Plan => ({ apples: [r], lemmas: [r] });
const NONE: Plan = { apples: [], lemmas: [] };

const LATE_LEVEL = 100;
const SPLIT: Plan = { apples: [ROUTE.fixed, ROUTE.dilation], lemmas: [ROUTE.fixed, ROUTE.dilation] };

/** Routes a watching player picks: Induction in the Incrementyverse and in the Omega Challenges from Singularity level 100, Recurrence from a Collapse, Fixed Point with Dilation before. */
function watcher(s: State): Plan {
  if (inVerse(s) || (has(s, KEY_UPGRADES.omega) && s.sing.most >= LATE_LEVEL)) return one(ROUTE.induction);
  return topLayer(s) >= 3 ? one(ROUTE.recurrence) : SPLIT;
}

const ROUTE_NAMES: Readonly<Record<string, number>> = ROUTE;

/** Parses a route list such as "fixed,dilation". */
function routes(list: string): number[] {
  return list.split(",").map((name) => {
    const r = ROUTE_NAMES[name];
    if (r === undefined) throw new Error(`unknown route ${name}`);
    return r;
  });
}

/** Returns the planner a name gives: root, watcher, a route list for both currencies, or Apple routes+Lemma routes. */
export function plannerOf(name: string): Planner {
  if (name === "root") return () => NONE;
  if (name === "watcher") return watcher;
  const [a, l] = name.split("+");
  const plan: Plan = { apples: routes(a), lemmas: routes(l ?? a) };
  return () => plan;
}

const sameList = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const samePlan = (a: Plan, b: Plan): boolean => sameList(a.apples, b.apples) && sameList(a.lemmas, b.lemmas);

/** Whether the plan keeps leaf k of route r. */
function keeps(plan: Plan, r: number, k: number): boolean {
  return k === TOP ? plan.apples.includes(r) && plan.lemmas.includes(r) : (k % 2 === 0 ? plan.apples : plan.lemmas).includes(r);
}

/** Moves the tree's leaves to follow a planner, switching routes when the reset is cheap. */
export class TreePolicy {
  private held: Plan = NONE;
  private readonly resetAt = [0, -Infinity, -Infinity, -Infinity, -Infinity];
  private seen = { shifts: 0, boosts: 0, seconds: 0, fractal: 0, verse: false };
  private wantedAt = 0;

  constructor(
    private readonly plan: Planner,
    private readonly journal: Journal,
  ) {}

  step(s: State): void {
    this.watch(s);
    while (raiseRoot(s));
    const plan = this.plan(s);
    if (samePlan(plan, this.held)) this.wantedAt = s.playedMs;
    else if (this.cheap(s, plan) || (s.playedMs - this.wantedAt > IMPATIENT_MS && this.reset(s, plan) < RESET.collapse)) {
      for (let r = 0; r < ROUTES.length; r++) for (let k = LEAVES - 1; k >= 0; k--) if (holds(s, r, k) && !keeps(plan, r, k)) pickLeaf(s, r, k);
      this.journal.note(s.playedMs, "tree", `apples ${plan.apples.map((r) => ROUTES[r].name).join("+") || "-"} · lemmas ${plan.lemmas.map((r) => ROUTES[r].name).join("+") || "-"}`);
      this.held = plan;
    }
    for (const r of new Set([...this.held.apples, ...this.held.lemmas])) for (let k = 0; k < LEAVES; k++) if (!holds(s, r, k) && keeps(this.held, r, k)) placeLeaf(s, r, k);
  }

  /** Returns the reset that leaving the held routes for a plan causes, or 0. */
  private reset(s: State, plan: Plan): number {
    let kind = 0;
    for (let r = 0; r < ROUTES.length; r++) for (let k = 0; k < LEAVES; k++) if (holds(s, r, k) && !keeps(plan, r, k)) kind = Math.max(kind, pickReset(s, r, k));
    return kind;
  }

  /** Whether the reset that leaving the held routes causes happened naturally just now. */
  private cheap(s: State, plan: Plan): boolean {
    const kind = this.reset(s, plan);
    return kind === 0 || s.playedMs - this.resetAt[kind] < FRESH_MS;
  }

  private watch(s: State): void {
    const shifted = s.shifts > this.seen.shifts;
    const boosted = s.boosts > this.seen.boosts;
    const collapsed = s.collapse.seconds < this.seen.seconds;
    if (shifted || boosted || collapsed) this.resetAt[1] = s.playedMs;
    if (boosted || collapsed) this.resetAt[2] = s.playedMs;
    if (collapsed) this.resetAt[3] = s.playedMs;
    if (s.verse.shifts > this.seen.fractal || s.verse.active !== this.seen.verse) this.resetAt[RESET.verse] = s.playedMs;
    this.seen.shifts = s.shifts;
    this.seen.boosts = s.boosts;
    this.seen.seconds = s.collapse.seconds;
    this.seen.fractal = s.verse.shifts;
    this.seen.verse = s.verse.active;
  }
}
