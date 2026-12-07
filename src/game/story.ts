import Decimal from "break_eternity.js";
import { MILESTONES } from "../config";
import type { StoryEntry } from "../config/story";
import { type Strength, hardy } from "../math/battle";
import { type Ord, fund } from "../math/ordinal";
import type { State } from "./state";

type Test = (s: State) => boolean;

const has = (s: State, achievement: number): boolean => s.records.achievements.includes(achievement);

/** Layer gates by the achievement that first proves each layer. */
const LAYERS: Readonly<Record<string, number>> = { boost: 21, challenge: 31, manifold: 41, aleph: 51, collapse: 61, singularity: 71, omega: 81, verse: 91 };

const NAMED: Readonly<Record<string, Test>> = {
  start: () => true,
  markup: (s) => s.markupUnlocked || s.best.markups > 0 || s.collapse.unlocked,
  puzzle: (s) => s.puzzles.length > 0,
  duel: (s) => Object.values(s.arena.tiers).some((t) => t > 0),
};

/** Returns the test of a gate word, or null for an unknown gate. */
export function gateTest(when: string): Test | null {
  if (when in NAMED) return NAMED[when]!;
  if (when in LAYERS) return (s) => has(s, LAYERS[when]!);
  if (MILESTONES.some((m) => m.id === when)) return (s) => s.playground.milestones.includes(when);
  const m = /^achievement (\d+)$/.exec(when);
  if (m) return (s) => has(s, Number(m[1]));
  return null;
}

export function gateMet(s: State, when: string): boolean {
  return gateTest(when)?.(s) ?? false;
}

/** Whether the save shows an entry: met or due; drafts only with debug on. */
export function storyShown(s: State, e: StoryEntry, debug: boolean): boolean {
  return (debug || !e.draft) && (s.story.due.includes(e.id) || gateMet(s, e.when));
}

/** Returns the opening that plays on a save that has not begun, or null. */
export function opening(s: State, entries: readonly StoryEntry[], debug: boolean): StoryEntry | null {
  if (s.markupUnlocked || s.boostUnlocked || s.shifts > 0 || s.best.markups > 0 || s.collapse.unlocked) return null;
  return entries.find((e) => e.when === "start" && !e.quiet && (debug || !e.draft) && !s.story.read.includes(e.id)) ?? null;
}

/** Records an entry as read and no longer due. */
export function endStory(s: State, id: string): void {
  if (!s.story.read.includes(id)) s.story.read.push(id);
  s.story.due = s.story.due.filter((d) => d !== id);
}

/** Watches gates in play: the latest full entry of a step becomes due. */
export class StoryWatch {
  private readonly tests: Test[];
  private readonly met: Uint8Array;
  private state: State | null = null;

  constructor(private readonly entries: readonly StoryEntry[]) {
    this.tests = entries.map((e) => gateTest(e.when) ?? (() => false));
    this.met = new Uint8Array(entries.length);
  }

  /** Reports quiet entries newly met; a new state only sets the baseline. */
  step(s: State, debug: boolean, quiet: (e: StoryEntry) => void = () => undefined): void {
    const fresh = s !== this.state;
    this.state = s;
    let due = -1;
    for (let i = 0; i < this.entries.length; i++) {
      if (this.met[i] && !fresh) continue;
      const on = this.tests[i]!(s);
      this.met[i] = on ? 1 : 0;
      if (!on || fresh) continue;
      const e = this.entries[i]!;
      if (e.draft && !debug) continue;
      if (e.quiet) quiet(e);
      else due = i;
    }
    if (due < 0) return;
    const id = this.entries[due]!.id;
    if (!s.story.due.includes(id) && !s.story.read.includes(id)) s.story.due.push(id);
  }
}

/** Counter up to which a play step cuts single heads; above it, whole last terms fall at once. */
const SINGLE = 1024;

/** One hydra state of a self-play: its ordinal, its counter, and the overflowing count, if any. */
export interface Play {
  ord: Ord;
  n: Decimal;
  over: Strength | null;
}

/** Advances a self-play exactly: a single cut, all root heads, or the whole last term unit. */
export function playStep(p: Play): void {
  const a = p.ord;
  const last = a[a.length - 1];
  if (!last || p.over) return;
  const rest = a.slice(0, -1);
  if (last.exp.length === 0) {
    p.ord = rest;
    p.n = p.n.add(last.coef);
    return;
  }
  if (p.n.lte(SINGLE)) {
    p.ord = fund(a, p.n.toNumber());
    return;
  }
  const h = hardy([{ exp: last.exp, coef: 1 }], p.n);
  if (h.kind !== "num") {
    p.over = h;
    return;
  }
  if (last.coef > 1) rest.push({ exp: last.exp, coef: last.coef - 1 });
  p.ord = rest;
  p.n = h.mag;
}

export const playStart = (ord: Ord, n: number): Play => ({ ord, n: new Decimal(n), over: null });
