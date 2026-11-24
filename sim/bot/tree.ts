import { KEY_UPGRADES, LEAVES, ROUTE, ROUTES, TOP } from "../../src/config";
import { belowPeak, has, holds, topLayer } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { RESET, pickLeaf, pickReset, placeLeaf, raiseRoot } from "../../src/game/tree";
import type { Journal } from "./journal";

/** Routes each currency fills, first route first. */
export interface Plan {
  apples: readonly number[];
  lemmas: readonly number[];
}

/** What the player remembers: the real time between the last two milestones of the highest reset reached. */
export interface Memory {
  gapMs: number;
}

export type Planner = (s: State, m: Memory) => Plan;

const MIN = 60000;
const FRESH_MS = 30000;
const IMPATIENT_MS = 20 * MIN;
const one = (r: number): Plan => ({ apples: [r], lemmas: [r] });
const NONE: Plan = { apples: [], lemmas: [] };

/** Routes a watching player picks: Induction for Omega Challenges, Dilation through the Singularity, Recurrence while re-climbing after a Collapse, Dilation while milestones come fast, Fixed Point otherwise. */
function watcher(s: State, m: Memory): Plan {
  if (has(s, KEY_UPGRADES.omega)) return one(ROUTE.induction);
  if (topLayer(s) >= 4) return one(ROUTE.dilation);
  if (topLayer(s) === 3 && belowPeak(s)) return one(ROUTE.recurrence);
  if (topLayer(s) === 3 || m.gapMs > 20 * MIN) return one(ROUTE.fixed);
  return one(ROUTE.dilation);
}

export const PLANNERS: Readonly<Record<string, Planner>> = {
  root: () => NONE,
  dilation: () => one(ROUTE.dilation),
  recurrence: () => one(ROUTE.recurrence),
  fixed: () => one(ROUTE.fixed),
  induction: () => one(ROUTE.induction),
  watcher,
  "fixed+dilation": () => ({ apples: [ROUTE.fixed], lemmas: [ROUTE.dilation] }),
  "dilation+fixed": () => ({ apples: [ROUTE.dilation], lemmas: [ROUTE.fixed] }),
  "fixed+recurrence": () => ({ apples: [ROUTE.fixed], lemmas: [ROUTE.recurrence] }),
  "both:fixed,dilation": () => ({ apples: [ROUTE.fixed, ROUTE.dilation], lemmas: [ROUTE.fixed, ROUTE.dilation] }),
};

const sameList = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const samePlan = (a: Plan, b: Plan): boolean => sameList(a.apples, b.apples) && sameList(a.lemmas, b.lemmas);

/** Whether the plan keeps leaf k of route r. */
function keeps(plan: Plan, r: number, k: number): boolean {
  return k === TOP ? plan.apples.includes(r) && plan.lemmas.includes(r) : (k % 2 === 0 ? plan.apples : plan.lemmas).includes(r);
}

/** Moves the tree's leaves to follow a planner, switching routes right after the reset a switch costs, or after wanting the switch for a while when that costs less than a Collapse. */
export class TreePolicy {
  private held: Plan = NONE;
  private readonly memory: Memory = { gapMs: 0 };
  private readonly resetAt = [0, -Infinity, -Infinity, -Infinity];
  private seen = { shifts: 0, boosts: 0, seconds: 0, layerAt: 0 };
  private wantedAt = 0;

  constructor(
    private readonly plan: Planner,
    private readonly journal: Journal,
  ) {}

  step(s: State): void {
    this.watch(s);
    while (raiseRoot(s));
    const plan = this.plan(s, this.memory);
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
    const top = topLayer(s);
    if ((top === 1 && shifted) || (top === 2 && boosted) || (top >= 3 && collapsed)) {
      this.memory.gapMs = s.playedMs - this.seen.layerAt;
      this.seen.layerAt = s.playedMs;
    }
    this.seen.shifts = s.shifts;
    this.seen.boosts = s.boosts;
    this.seen.seconds = s.collapse.seconds;
  }
}
