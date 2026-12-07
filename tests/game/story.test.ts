import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { STORY, type StoryEntry, parseStory } from "../../src/config/story";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { StoryWatch, endStory, gateTest, opening, playStart, playStep } from "../../src/game/story";
import { type Hy, ordOf, parse } from "../../src/math/cut";
import { cmp } from "../../src/math/ordinal";
import { buildHydra, pairNodes, standardHead } from "../../src/view/story";
import { TreeBuf } from "../../src/view/tree";

const entry = (id: string, when: string, extra: Partial<StoryEntry> = {}): StoryEntry => ({ id, title: id, when, quiet: false, draft: false, beats: [], ...extra });

describe("story manuscript", () => {
  it("parses with unique ids, known gates, and readable hydras", () => {
    expect(new Set(STORY.map((e) => e.id)).size).toBe(STORY.length);
    for (const e of STORY) {
      expect(gateTest(e.when), e.id).not.toBeNull();
      for (const b of e.beats) if (b.kind === "hydra") expect(() => parse(b.spec)).not.toThrow();
    }
  });

  it("reads headers, paragraphs, and directives", () => {
    const [e] = parseStory("# Story\nignored\n\n## The First Cut\nwhen: collapse\nquiet: yes\n\nOne line\nand its rest.\n[hydra 0(0)]\n\n\n[zoom 0.1]\nNext.\n[wait cut]\n\n");
    expect(e).toMatchObject({ id: "the-first-cut", when: "collapse", quiet: true, draft: false });
    expect(e!.beats).toEqual([
      { kind: "say", html: "One line and its rest." },
      { kind: "hydra", spec: "0(0)" },
      { kind: "break" },
      { kind: "zoom", factor: 0.1, seconds: 3 },
      { kind: "say", html: "Next." },
      { kind: "wait", cut: true },
    ]);
  });

  it("rejects unknown directives and entries without a gate", () => {
    expect(() => parseStory("## A\nwhen: start\n\n[fly 3]\n")).toThrow(/line 4/);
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
});

describe("story self-play", () => {
  it("ends at the counter the cut rule reaches and only lowers the ordinal", () => {
    for (const [spec, n0, end] of [["0(00)", 3, 24], ["0(000)", 2, 2048]] as const) {
      const p = playStart(ordOf(parse(spec)), n0);
      while (p.ord.length > 0) playStep(p);
      expect(p.n.toNumber(), spec).toBe(end);
    }
    const p = playStart(ordOf(parse("0(0(0)0)")), 64);
    for (let k = 0; k < 2000 && !p.over; k++) {
      const before = p.ord;
      playStep(p);
      if (!p.over) expect(cmp(p.ord, before)).toBeLessThan(0);
    }
    expect(p.over).not.toBeNull();
    expect(p.n.gt(1e300)).toBe(true);
  });
});
