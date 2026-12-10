import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { STORY, STORY_LOOK, type StoryEntry, parseStory } from "../../src/config/story";
import { soloDuel } from "../../src/game/arena";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { StoryWatch, endStory, gateTest, lessons, opening, standardHead } from "../../src/game/story";
import { type Strength, tally } from "../../src/math/battle";
import { type Hy, ordOf, parse } from "../../src/math/cut";
import { reaches } from "../../src/math/tower";
import { SoloPace } from "../../src/view/duel/beats";
import { Plan } from "../../src/view/duel/plan";
import { Fronds } from "../../src/view/frond";
import { buildHydra, pairNodes } from "../../src/view/story";
import { TreeBuf } from "../../src/view/tree";

const entry = (id: string, when: string, extra: Partial<StoryEntry> = {}): StoryEntry => ({ id, title: id, when, quiet: false, draft: false, beats: [], lessons: [], scenes: [], spans: [], lines: [0, 0], ...extra });

describe("story manuscript", () => {
  it("parses with unique ids, known gates, and readable hydras", () => {
    expect(new Set(STORY.map((e) => e.id)).size).toBe(STORY.length);
    for (const e of STORY) {
      expect(gateTest(e.when), e.id).not.toBeNull();
      for (const b of e.beats) if (b.kind === "hydra") expect(() => parse(b.spec)).not.toThrow();
    }
  });

  it("reads headers, paragraphs, and directives", () => {
    const [e] = parseStory("# Story\nignored\n\n## The First Cut\nwhen: collapse\nquiet: yes\n\nOne line\nand its rest.\n[hydra 0(0)]\n\n\n[zoom 0.1]\n[tutorial]\nNext.\n[tutorial off]\n[highlight 2 copy]\n[highlight off]\n[wait cut mark]\n[fall]\n[zoom tip 4]\n[battle]\n[wait battle beat 4]\n[wait battle arrows 10]\n[count off]\n\n");
    expect(e).toMatchObject({ id: "the-first-cut", when: "collapse", quiet: true, draft: false });
    expect(e!.beats).toEqual([
      { kind: "say", html: "One line and its rest." },
      { kind: "hydra", spec: "0(0)" },
      { kind: "break" },
      { kind: "zoom", factor: 0.1, seconds: 3 },
      { kind: "say", html: "Next." },
      { kind: "highlight", leaf: 2, stage: "copy" },
      { kind: "highlight", leaf: null, stage: "all" },
      { kind: "wait", until: "cut", aim: "mark" },
      { kind: "fall" },
      { kind: "zoom", tip: true, seconds: 4 },
      { kind: "battle", seconds: STORY_LOOK.battleSeconds },
      { kind: "wait", until: "battle", mark: { stage: "beat", at: 4 } },
      { kind: "wait", until: "battle", mark: { stage: "arrows", at: 10 } },
      { kind: "count", on: false },
    ]);
    expect(e!.lessons).toEqual([[4, 5]]);
  });

  it("plays each tutorial segment alone from the scene where it begins", () => {
    const intro = STORY.find((e) => e.id === "intro")!;
    const parts = lessons(intro);
    expect(parts.length).toBe(intro.lessons.length);
    parts.forEach((p, k) => {
      const [from, to] = intro.lessons[k]!;
      expect(p.entry.beats.slice(-(to - from))).toEqual(intro.beats.slice(from, to));
    });
    expect(parts[0]!.spec).toBe("000");
    expect(parts[0]!.entry.beats[0]).toEqual({ kind: "hydra", spec: "000" });
    const battle = parts.find((p) => p.entry.beats.some((b) => b.kind === "battle"))!;
    expect(battle.spec).toBe("0(0(0)0)");
  });

  it("rejects unknown directives and entries without a gate", () => {
    expect(() => parseStory("## A\nwhen: start\n\n[fly 3]\n")).toThrow(/line 4/);
    expect(() => parseStory("## A\nwhen: start\n\n[highlight 1 bogus]\n")).toThrow(/line 4/);
    expect(() => parseStory("## A\n\nText.\n")).toThrow(/when/);
  });
});

describe("story unlocks", () => {
  it("plays the opening only on a save that has not begun and has not read it", () => {
    const list = [entry("open", "start")];
    const s = fresh();
    expect(opening(s, list, false)?.id).toBe("open");
    endStory(s, "open");
    expect(opening(s, list, false)).toBeNull();
    const begun = fresh();
    begun.markupUnlocked = true;
    expect(opening(begun, list, false)).toBeNull();
    expect(opening(fresh(), [entry("open", "start", { draft: true })], false)).toBeNull();
  });

  it("queues only gates met during play, the latest of a step, and reports quiet ones", () => {
    const watch = new StoryWatch([entry("boost", "boost"), entry("collapse", "collapse"), entry("note", "markup", { quiet: true })]);
    const old = fresh();
    old.records.achievements.push(21);
    watch.step(old, false);
    expect(old.story.due).toEqual([]);
    old.records.achievements.push(61);
    old.markupUnlocked = true;
    const quiet: string[] = [];
    watch.step(old, false, (e) => quiet.push(e.id));
    expect(old.story.due).toEqual(["collapse"]);
    expect(quiet).toEqual(["note"]);
    endStory(old, "collapse");
    expect(old.story).toEqual({ read: ["collapse"], due: [] });
  });

  it("gives an older save an empty story record and keeps it through a save", () => {
    const raw = JSON.parse(serialize(fresh())) as Record<string, unknown>;
    Reflect.deleteProperty(raw, "story");
    expect(deserialize(JSON.stringify(raw)).story).toEqual({ read: [], due: [] });
    const s = fresh();
    s.story.read.push("a");
    s.story.due.push("b");
    expect(deserialize(serialize(s)).story).toEqual({ read: ["a"], due: ["b"] });
  });
});

describe("story stage", () => {
  it("pairs drawn nodes with hydra nodes and cuts the last head first", () => {
    const buf = new TreeBuf();
    const nodes: Hy[] = [];
    const taken = new Int16Array(VIEW.maxNodes);
    for (const spec of ["0(0)0", "0(00)0(00)0", "0(0(0)0)", "1(0)0(1)"]) {
      const root = parse(spec);
      buildHydra(buf, root);
      expect(pairNodes(buf, root, nodes, taken), spec).toBe(true);
      expect(nodes.length).toBe(root.size);
    }
    const root = parse("0(0(0)0)0");
    const kid = root.kids[root.kids.length - 1]!;
    expect(standardHead(root)).toBe(kid.id);
    expect(standardHead(parse(""))).toBe(-1);
  });

  it("hits every intro battle mark in order and drops post-layer-2 copies singly without decelerating", () => {
    const intro = STORY.find((e) => e.id === "intro")!;
    const marks = intro.beats.filter((b): b is Extract<typeof b, { kind: "wait"; until: "battle" }> => b.kind === "wait" && b.until === "battle" && b.mark !== null).map((b) => b.mark!);
    expect(marks.length).toBeGreaterThan(10);
    const res = soloDuel(ordOf(parse("0(0(0)0)")), 64, { kind: "lin" });
    const plan = new Plan();
    const fronds = new Fronds();
    const pace = new SoloPace();
    plan.start(res.fighter, res.rules, null, null);
    let lone: { coef: number; n: typeof plan.battle.n } | null = null;
    let elapsed = 1.15;
    let nextMark = 0;
    let beat = 0;
    let fallCount = 0;
    let prevFallRate = 0;
    while (!plan.over && beat < 300) {
      const before = plan.battle;
      const rate = pace.step(plan, lone?.coef ?? 0, elapsed, STORY_LOOK.battleSeconds);
      expect(plan.step(fronds, 1)).toBe(true);
      beat++;
      elapsed += fronds.dur / rate;
      const b = plan.battle;
      if (plan.most === 1 && before.ord.length === 1) {
        const afterCoef = b.ord.length === 1 ? b.ord[0].coef : 0;
        expect(before.ord[0].coef - afterCoef).toBe(1);
        expect(rate).toBeGreaterThanOrEqual(prevFallRate - 0.05);
        prevFallRate = rate;
        fallCount++;
      }
      if (b.ord.length === 1 && !lone && b.ord[0].coef > 1) lone = { coef: b.ord[0].coef, n: b.n };
      const s: Strength | null = b.ord.length === 1 && lone && b.ord[0].coef <= lone.coef - 2 && !b.n.isFinite() ? { kind: "fgh", index: [{ exp: b.ord[0].exp, coef: lone.coef - b.ord[0].coef }], arg: lone.n, approx: true } : tally(res.rules, res.fighter, b);
      const m = marks[nextMark];
      if (m && (m.stage === "beat" ? beat >= m.at : s !== null && reaches(s, m.stage, m.at))) nextMark++;
    }
    expect(nextMark).toBe(marks.length);
    expect(fallCount).toBe(62);
    expect(plan.over).toBe(true);
    expect(elapsed).toBeLessThan(STORY_LOOK.battleSeconds);
  });
});
