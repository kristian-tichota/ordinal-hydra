import { MILESTONES } from "../config";
import { type Aim, type Beat, STORY_LOOK, type StoryEntry, type StoryLaw } from "../config/story";
import { type Regrowth, type Strength, evaluate, prepare } from "../math/battle";
import { type Hy, MARK, PORTAL_IN, PORTAL_OUT, chainTo, hasPortal, maxLabel, node, ordOf, parse, spec, stack, termOf } from "../math/cut";
import { type Hit, copiesOf, strike } from "./dummy";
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

/** Returns the counter a hydra dies at from counter n, or null when unknown. */
export function deathCount(root: Hy, n: number, law: Regrowth): Strength | null {
  const plain = maxLabel(root) === 0;
  const f = { ord: plain ? ordOf(root) : [], term: plain ? null : termOf(root), label: "", n0: n, rawN0: n, regrowth: law, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  try {
    return evaluate({}, prepare({}, f));
  } catch {
    return null;
  }
}

/** Returns the hydra left when its unmarked branches fall, and their death counter. */
export function fallen(root: Hy, n: number, law: Regrowth): { root: Hy; strength: Strength; n: number } | null {
  const plain = root.kids.filter((k) => maxLabel(k) === 0);
  const s = plain.length > 0 ? deathCount(node(root.label, plain), n, law) : null;
  if (!s) return null;
  const big = s.kind !== "num" || !s.mag.lt(Number.MAX_SAFE_INTEGER);
  return { root: node(root.label, root.kids.filter((k) => maxLabel(k) > 0), root.id), strength: s, n: big ? Infinity : s.mag.toNumber() };
}

/** Whether cutting head id starts the endless nest of a lone one-head index. */
export function nestsAt(root: Hy, n: number, id: number): boolean {
  if (n <= STORY_LOOK.cutCap || root.kids.length !== 1) return false;
  const chain = chainTo(root, id);
  return chain !== null && chain.length === 3 && chain[2]!.label === 1 && chain[1]!.label === 0;
}

/** Cuts head id as the story shows it, stacking index-cut copies on the head. */
export function storyStrike(root: Hy, n: number, id: number, law: Regrowth): Hit | null {
  const chain = chainTo(root, id);
  const head = chain?.at(-1);
  if (!chain || !head || chain.length < 3 || head.label === 0 || head.kids.length > 0 || hasPortal(root, PORTAL_IN) || hasPortal(root, PORTAL_OUT)) return strike(root, n, id, law);
  const c = stack(chain, copiesOf(law, n, root));
  return { hydra: c.stages.at(-1)!, n, cut: c };
}

/** Returns the ids of a hydra's heads in drawing order. */
export function headIds(root: Hy, out: number[] = []): number[] {
  for (const k of root.kids) {
    if (k.kids.length === 0) out.push(k.id);
    else headIds(k, out);
  }
  return out;
}

/** Returns the head a reader cuts: the highlighted one if allowed, else a default head. */
export function readerHead(root: Hy, aim: Aim, leaf: number | null): number {
  const heads = headIds(root);
  const ok = (id: number | undefined): boolean => id !== undefined && (aim === "any" || (chainTo(root, id)?.at(-1)?.label ?? 0) > 0);
  const lit = leaf === null ? undefined : leaf === 0 ? heads.at(-1) : heads[leaf - 1];
  if (ok(lit)) return lit!;
  if (aim === "any") return standardHead(root);
  for (let k = heads.length - 1; k >= 0; k--) if (ok(heads[k])) return heads[k]!;
  return -1;
}

/** Returns the first beat of each step, the beats between two reader pauses. */
export function storySteps(e: StoryEntry): number[] {
  const out = [0];
  const sim = new SceneSim();
  let answered = true;
  e.beats.forEach((b, i) => {
    let pause = false;
    if (b.kind === "say") answered = false;
    else if (b.kind === "break") pause = !answered;
    else if (b.kind === "wait" && b.until === "click") pause = true;
    else if (b.kind === "wait" && b.until === "cut") answered ||= !(pause = (sim.root?.kids.length ?? 0) > 0);
    else if (b.kind === "wait" && b.until === "grow") {
      pause = sim.holding;
      if (!pause) answered = true;
    }
    sim.apply(b);
    if (!pause) return;
    answered = true;
    let next = i + 1;
    while (e.beats[next]?.kind === "break") next++;
    if (next < e.beats.length) out.push(next);
  });
  return out;
}

/** Bespoke animation code a beat runs, beyond the standard directives over the game's renderer. */
export type StoryModule = "battle" | "fall" | "nest" | "zoom";

/** The scene as beats leave it, with reader cuts taken by `readerHead`. */
export class SceneSim {
  root: Hy | null = null;
  n = 0;
  counter = false;
  law: StoryLaw = "n";
  ordinal = false;
  count = false;
  battle: Beat | null = null;
  /** Bespoke picture still shown after its beat: a battle's or fall's counter, or the nest. */
  lingers: StoryModule | null = null;
  private leaf: number | null = null;
  /** Stages of a held index cut and the one shown. */
  private stages: readonly Hy[] = [];
  private shown = 0;

  /** Applies a beat; returns the bespoke module it runs, or null. */
  apply(b: Beat): StoryModule | null {
    switch (b.kind) {
      case "hydra":
        this.stages = [];
        [this.root, this.battle, this.leaf, this.lingers] = [parse(b.spec), null, null, null];
        return null;
      case "grow":
        this.grow(b.copies ?? Infinity);
        return null;
      case "law":
        this.law = b.law;
        return null;
      case "counter":
        [this.counter, this.n] = [b.n !== null, b.n ?? this.n];
        if (this.lingers !== "nest") this.lingers = null;
        return null;
      case "ordinal":
        this.ordinal = b.on;
        return null;
      case "count":
        this.count = b.on;
        return null;
      case "highlight":
        this.leaf = b.leaf;
        return null;
      case "battle":
        this.battle = b;
        return "battle";
      case "cut": {
        let out: StoryModule | null = null;
        for (let k = 0; k < b.times; k++) out = this.cut(this.root ? standardHead(this.root) : -1) ?? out;
        return out;
      }
      case "fall": {
        const f = this.root && fallen(this.root, this.n, regrowthOf(this.law));
        if (f) [this.root, this.n, this.lingers] = [f.root, f.n, "fall"];
        return "fall";
      }
      case "zoom":
        return "zoom";
      case "wait":
        if (b.until === "battle") {
          if (b.mark === null) [this.root, this.battle, this.lingers] = [parse(""), null, "battle"];
          return "battle";
        }
        if (b.until === "grow") {
          this.grow(1);
          return null;
        }
        return b.until === "cut" && this.root ? this.cut(readerHead(this.root, b.aim, this.leaf), b.hold ?? Infinity) : null;
      default:
        return null;
    }
  }

  private cut(id: number, hold = Infinity): StoryModule | null {
    this.grow(Infinity);
    const root = this.root;
    if (!root || id < 0) return null;
    this.leaf = null;
    if (nestsAt(root, this.n, id)) return (this.lingers = "nest");
    const hit = storyStrike(root, Math.min(this.n, STORY_LOOK.cutCap), id, regrowthOf(this.law));
    if (!hit) return null;
    [this.root, this.n] = [hit.hydra, hit.cut ? this.n : this.n + 1];
    if (hit.cut?.rule === MARK && hold < hit.cut.stages.length - 1) {
      this.stages = hit.cut.stages;
      this.shown = 0;
      this.grow(hold);
    }
    return null;
  }

  /** Whether an index cut holds copies yet to grow. */
  get holding(): boolean {
    return this.stages.length > 0;
  }

  /** Shows more copies of a held index cut, all of them for Infinity. */
  private grow(copies: number): void {
    if (this.stages.length === 0) return;
    this.shown = Math.min(this.stages.length - 1, this.shown + copies);
    this.root = this.stages[this.shown]!;
    if (this.shown === this.stages.length - 1) this.stages = [];
  }
}

/** Returns the bespoke module each beat of an entry runs, or null. */
export function storyModules(e: StoryEntry): (StoryModule | null)[] {
  const sim = new SceneSim();
  return e.beats.map((b) => sim.apply(b) ?? sim.lingers);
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
  const at = new SceneSim();
  for (let i = 0; i < from; i++) at.apply(e.beats[i]!);
  const setup: Beat[] = [{ kind: "law", law: at.law }, { kind: "counter", n: at.n }, { kind: "ordinal", on: at.ordinal }, { kind: "count", on: at.count }];
  if (at.root) setup.unshift({ kind: "hydra", spec: spec(at.root) });
  if (!at.counter) setup.push({ kind: "counter", n: null });
  if (at.battle) setup.push(at.battle);
  for (let i = from; i < to && e.beats[i]!.kind !== "say"; i++) at.apply(e.beats[i]!);
  return { entry: { ...e, beats: [...setup, ...e.beats.slice(from, to)], lessons: [], scenes: [], spans: [] }, spec: at.root ? spec(at.root) : "" };
}
