import { MILESTONES } from "../config";
import { type Beat, STORY_LOOK, type StoryEntry, type StoryLaw } from "../config/story";
import type { Regrowth } from "../math/battle";
import { type Hy, parse, spec } from "../math/cut";
import { strike } from "./dummy";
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

/** Returns the regrowth of a scene law. */
export function regrowthOf(law: StoryLaw): Regrowth {
  return law === "n" ? { kind: "lin" } : law === "root" ? { kind: "chorus" } : { kind: "const", c: law };
}

/** Returns the head id the standard order cuts: last children down to a head. */
export function standardHead(root: Hy): number {
  let at = root;
  while (at.kids.length > 0) at = at.kids[at.kids.length - 1]!;
  return at === root ? -1 : at.id;
}

/** A tutorial segment that plays alone, and the hydra its first paragraph shows. */
export interface Lesson {
  readonly entry: StoryEntry;
  readonly spec: string;
}

/** Returns the tutorial segments of an entry, each opening on the scene as it stands there. */
export function lessons(e: StoryEntry): Lesson[] {
  return e.lessons.map(([from, to]) => lesson(e, from, to));
}

function lesson(e: StoryEntry, from: number, to: number): Lesson {
  const at: { root: Hy | null; n: number; counter: boolean; law: StoryLaw; ordinal: boolean; count: boolean; battle: Beat | null } = { root: null, n: 0, counter: false, law: "n", ordinal: false, count: false, battle: null };
  const cutOnce = (): void => {
    const hit = at.root && strike(at.root, Math.min(at.n, STORY_LOOK.cutCap), standardHead(at.root), regrowthOf(at.law));
    if (hit) [at.root, at.n] = [hit.hydra, hit.cut ? at.n : at.n + 1];
  };
  const scene = (b: Beat): void => {
    if (b.kind === "hydra") [at.root, at.battle] = [parse(b.spec), null];
    else if (b.kind === "law") at.law = b.law;
    else if (b.kind === "counter") [at.counter, at.n] = [b.n !== null, b.n ?? at.n];
    else if (b.kind === "ordinal") at.ordinal = b.on;
    else if (b.kind === "count") at.count = b.on;
    else if (b.kind === "battle") at.battle = b;
    else if (b.kind === "cut") for (let k = 0; k < b.times; k++) cutOnce();
    else if (b.kind === "wait" && b.until === "battle" && b.mark === null) [at.root, at.battle] = [parse(""), null];
    else if (b.kind === "wait" && b.until === "cut" && b.aim === "any") cutOnce();
  };
  for (let i = 0; i < from; i++) scene(e.beats[i]!);
  const setup: Beat[] = [{ kind: "law", law: at.law }, { kind: "counter", n: at.n }, { kind: "ordinal", on: at.ordinal }, { kind: "count", on: at.count }];
  if (at.root) setup.unshift({ kind: "hydra", spec: spec(at.root) });
  if (!at.counter) setup.push({ kind: "counter", n: null });
  if (at.battle) setup.push(at.battle);
  for (let i = from; i < to && e.beats[i]!.kind !== "say"; i++) scene(e.beats[i]!);
  return { entry: { ...e, beats: [...setup, ...e.beats.slice(from, to)], lessons: [] }, spec: at.root ? spec(at.root) : "" };
}
