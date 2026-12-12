import { describe, expect, it } from "vitest";
import { CORE, VIEW } from "../../src/config";
import { story, STORY_LOOK, type StoryEntry, parseStory, texHtml } from "../../src/config/story";
import { soloDuel } from "../../src/game/arena";
import { stepRecords } from "../../src/game/records";
import { psiMode } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { SceneSim, StoryWatch, endStory, gateTest, headIds, lessons, opening, readerHead, standardHead, storyModules, storySteps, storyStrike } from "../../src/game/story";
import { strike } from "../../src/game/dummy";
import { type Strength, tally } from "../../src/math/battle";
import { type Hy, chainTo, ordOf, parse } from "../../src/math/cut";
import { BHO, PSI_START, type PNode, psiTree } from "../../src/math/psi";
import { reaches } from "../../src/math/tower";
import { SoloPace } from "../../src/view/duel/beats";
import { Plan } from "../../src/view/duel/plan";
import { Fronds } from "../../src/view/frond";
import { buildHydra, pairNodes } from "../../src/view/story";
import { TreeBuf } from "../../src/view/tree";

const entry = (id: string, when: string, extra: Partial<StoryEntry> = {}): StoryEntry => ({ id, title: id, when, quiet: false, draft: false, beats: [], lessons: [], scenes: [], spans: [], lines: [0, 0], ...extra });

describe("story manuscript", () => {
  it("parses with unique ids, known gates, and readable hydras", () => {
    expect(new Set(story().map((e) => e.id)).size).toBe(story().length);
    for (const e of story()) {
      expect(gateTest(e.when), e.id).not.toBeNull();
      for (const b of e.beats) if (b.kind === "hydra") expect(() => parse(b.spec)).not.toThrow();
    }
  });

  it("reads headers, paragraphs, and directives", () => {
    const [e] = parseStory("# Story\nignored\n\n## The First Cut\nwhen: collapse\nquiet: yes\n\nOne line\nand its rest.\n[hydra 0(0)]\n\n\n[zoom 0.1]\n[tutorial]\nNext.\n[tutorial off]\n[highlight 2 copy]\n[highlight 1 knot]\n[highlight off]\n[wait cut mark]\n[wait cut mark 1]\n[wait grow]\n[grow]\n[grow 2]\n[cut 3 grown]\n[fall]\n[zoom tip 4]\n[battle]\n[wait battle beat 4]\n[wait battle arrows 10]\n[count off]\n\n");
    expect(e).toMatchObject({ id: "the-first-cut", when: "collapse", quiet: true, draft: false });
    expect(e!.beats).toEqual([
      { kind: "say", html: "One line and its rest." },
      { kind: "hydra", spec: "0(0)" },
      { kind: "break" },
      { kind: "zoom", factor: 0.1, seconds: 3 },
      { kind: "say", html: "Next." },
      { kind: "highlight", leaf: 2, stage: "copy" },
      { kind: "highlight", leaf: 1, stage: "knot" },
      { kind: "highlight", leaf: null, stage: "all" },
      { kind: "wait", until: "cut", aim: "mark" },
      { kind: "wait", until: "cut", aim: "mark", hold: 1 },
      { kind: "wait", until: "grow" },
      { kind: "grow", copies: null },
      { kind: "grow", copies: 2 },
      { kind: "cut", times: 3, grown: true },
      { kind: "fall" },
      { kind: "zoom", tip: true, seconds: 4 },
      { kind: "battle", seconds: STORY_LOOK.battleSeconds },
      { kind: "wait", until: "battle", mark: { stage: "beat", at: 4 } },
      { kind: "wait", until: "battle", mark: { stage: "arrows", at: 10 } },
      { kind: "count", on: false },
    ]);
    expect(e!.lessons).toEqual([[4, 5]]);
  });

  it("typesets ordinal labels as TeX and passes other HTML through", () => {
    expect(texHtml("ω<sup>ω<sup>ω</sup></sup>")).toContain('class="katex"');
    expect(texHtml("ψ(Ω<sub>2</sub>)")).toContain("\\boldsymbol{\\psi (\\Omega _{\\scriptstyle 2})}");
    expect(texHtml('<span class="x">1</span>')).toBe('<span class="x">1</span>');
  });

  it("keeps punctuation after inline TeX and hyphenated counts on one line", () => {
    const [e] = parseStory("## Glue\nwhen: collapse\n\nIs $\\Omega$, a 2-head hat.\n");
    const html = (e!.beats[0] as { html: string }).html;
    expect(html).toMatch(/^Is <span class="tx-g"><span class="tx-m">.*<\/span>,<\/span> a <span class="tx-g">2-head<\/span> hat\.$/);
  });

  it("plays each tutorial segment alone from the scene where it begins", () => {
    const intro = story().find((e) => e.id === "intro")!;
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

  it("keeps named scenes and source lines without changing the beats", () => {
    const plain = "## A\nwhen: start\n\n[hydra 00]\nOne.\n[wait cut]\n\n[hydra 0(0)]\nTwo.\n";
    const named = "## A\nwhen: start\n\n### First\n[hydra 00]\nOne.\n[wait cut]\n\n### Second\nsettled: yes\n[hydra 0(0)]\nTwo.\n";
    const [a] = parseStory(plain);
    const [b] = parseStory(named);
    expect(b!.beats).toEqual(a!.beats);
    expect(b!.scenes).toEqual([
      { id: "first", title: "First", from: 0, settled: false, line: 3 },
      { id: "second", title: "Second", from: 4, settled: true, line: 8 },
    ]);
    expect(b!.spans).toEqual([[4, 4], [5, 5], [6, 6], [7, 7], [10, 10], [11, 11]]);
    expect(storySteps(b!)).toEqual([0, 4]);
    expect(storySteps(a!)).toEqual([0, 4]);
    expect(storySteps(parseStory("## A\nwhen: start\n\nOne.\n[wait cut]\nTwo.\n")[0]!)).toEqual([0]);
    expect(() => parseStory("## A\nwhen: start\n\nOne.\n### Glued\nTwo.\n")).toThrow(/line 5/);
    expect(storySteps(parseStory("## A\nwhen: start\n\nOne.\n\nTwo.\n[wait]\n[hydra 0]\n")[0]!)).toEqual([0, 2, 4]);
  });

  it("names the bespoke code each beat runs and the head a reader takes", () => {
    const [e] = parseStory("## A\nwhen: start\n\n[hydra 0(0(0)0)]\n[counter 64]\n[battle]\n[wait battle]\n[zoom 0.5]\n[hydra 0(0(0)0)0(0(0)1)]\n[fall]\n[wait cut mark]\n[hydra 0(00)]\n[counter 3]\n[cut 2]\n");
    expect(storyModules(e!)).toEqual([null, null, "battle", "battle", "zoom", null, "fall", "nest", null, null, null]);
    const root = parse("0(0)0(1)0");
    const heads = headIds(root);
    const marked = heads.findIndex((id) => chainTo(root, id)!.at(-1)!.label > 0);
    const plain = heads.findIndex((id) => chainTo(root, id)!.at(-1)!.label === 0);
    expect(readerHead(root, "any", 2)).toBe(heads[1]);
    expect(readerHead(root, "mark", plain + 1)).toBe(heads[marked]);
    expect(readerHead(root, "any", null)).toBe(standardHead(root));
  });

  it("holds an index cut's copies until grow and keeps the cut head in place", () => {
    const [e] = parseStory("## A\nwhen: start\n\n[hydra 0(0(0)1)]\n[counter 3]\n[wait cut mark 1]\n[grow 1]\n[grow]\n");
    const sim = new SceneSim();
    const keys: string[] = [];
    for (const b of e!.beats) {
      sim.apply(b);
      keys.push(sim.root!.key);
    }
    const root = parse("0(0(0)1)");
    const head = headIds(root).find((id) => chainTo(root, id)!.at(-1)!.label > 0)!;
    const full = storyStrike(root, 3, head, { kind: "lin" })!;
    expect(keys.slice(2)).toEqual(full.cut!.stages.slice(1).map((s) => s.key));
    expect(full.hydra.key).toBe(strike(root, 3, head, { kind: "lin" })!.hydra.key);
    expect(chainTo(full.hydra, head)!.length).toBe(chainTo(root, head)!.length);
    const [clicks] = parseStory("## A\nwhen: start\n\n[hydra 0(1)]\n[counter 3]\nCut.\n[wait cut mark 1]\n[wait grow]\n[wait grow]\n[wait grow]\n\nDone.\n");
    expect(storySteps(clicks!)).toEqual([0, 4, 5, 6]);
  });

  it("rejects unknown directives and entries without a gate", () => {
    expect(() => parseStory("## A\nwhen: start\n\n[fly 3]\n")).toThrow(/line 4/);
    expect(() => parseStory("## A\nwhen: start\n\n[highlight 1 bogus]\n")).toThrow(/line 4/);
    expect(() => parseStory("## A\nwhen: start\n\n[cut 3 bogus]\n")).toThrow(/line 4/);
    expect(() => parseStory("## A\nwhen: start\n\n[hydra 0(00]\n")).toThrow(/line 4: bad hydra/);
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

  it("opens Indices at the main hydra's first index and Bachmann–Howard at its first 2-head index", () => {
    const peak = (p: PNode): number => p.kids.reduce((m, k) => Math.max(m, peak(k)), p.label);
    const at = (s: State, ord: number): number[] => {
      s.ord = ord;
      stepRecords(s, 250);
      return [psiMode(s) ? peak(psiTree(ord)) : 0, Number(gateTest("kirby-paris")!(s)), Number(gateTest("bho")!(s))];
    };
    expect(story().filter((e) => !e.draft && (e.when === "kirby-paris" || e.when === "bho")).map((e) => e.id)).toEqual(["marks", "bachmann-howard"]);
    const s = fresh();
    s.shifts = 7;
    expect(at(s, CORE.epsilonOrd - 1)).toEqual([0, 0, 0]);
    expect(at(s, PSI_START)).toEqual([1, 1, 0]);
    expect(at(s, BHO * (1 - 1e-6))).toEqual([1, 1, 0]);
    const raw = JSON.parse(serialize(s)) as { playground: { milestones: string[] } };
    raw.playground.milestones = [];
    const loaded = deserialize(JSON.stringify(raw));
    const watch = new StoryWatch(story());
    watch.step(loaded, false);
    expect(loaded.story.due).toEqual([]);
    expect(at(loaded, BHO)).toEqual([2, 1, 1]);
    watch.step(loaded, false);
    expect(loaded.story.due).toEqual(["bachmann-howard"]);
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
    const intro = story().find((e) => e.id === "intro")!;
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
