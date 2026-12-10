import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { analyze } from "../../scenes/analyze";
import { comparable, diffHtml, mergeScenes, rename, settle, wordDiff } from "../../scenes/text";
import { NEST_LOOK, SOLO_LOOK, STORY_LOOK, TOWER_LOOK, parseStory } from "../../src/config/story";
import { GROUPS, readTunables } from "../../scenes/tunables";
import { OwnWrites, archiveProposal, isSegment, listProposals, patchTunables, snapshot, version, versions, writeAtomic } from "../../scenes/server";

const SOURCE = [
  "export const A_LOOK = {",
  "  /** Seconds of a step. */",
  "  step: 1.5,",
  "  /** Shift, small value, and big value. */",
  "  shift: -2,",
  "  tiny: 1e-6,",
  "  big: 2.5E+21,",
  "  name: \"x\",",
  "} as const;",
  "",
  "export const B_LOOK = {",
  "  step: 3,",
  "} as const;",
  "",
].join("\n");

const scratch = mkdtempSync(path.join(tmpdir(), "scenes-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("patchTunables", () => {
  it("replaces numbers in every form, inside the named block only", () => {
    const out = patchTunables(SOURCE, [
      { object: "A_LOOK", key: "step", value: 0.25 },
      { object: "A_LOOK", key: "shift", value: 3 },
      { object: "A_LOOK", key: "tiny", value: -1e-7 },
      { object: "A_LOOK", key: "big", value: 1e21 },
    ]);
    expect(out.split("\n").slice(2, 7)).toEqual(["  step: 0.25,", "  /** Shift, small value, and big value. */", "  shift: 3,", "  tiny: -1e-7,", "  big: 1e+21,"]);
    expect(out).toContain("export const B_LOOK = {\n  step: 3,\n");
    expect(patchTunables(SOURCE, [{ object: "B_LOOK", key: "step", value: 4 }])).toContain("B_LOOK = {\n  step: 4,\n");
  });

  it("writes the shortest exact number", () => {
    const out = patchTunables(SOURCE, [{ object: "A_LOOK", key: "step", value: 0.1 + 0.2 }]);
    expect(out).toContain("  step: 0.30000000000000004,");
    expect(Number(/step: ([^,]+),/.exec(out)![1])).toBe(0.1 + 0.2);
  });

  it("keeps the source when nothing changes", () => {
    expect(patchTunables(SOURCE, [])).toBe(SOURCE);
    expect(patchTunables(SOURCE, [{ object: "A_LOOK", key: "shift", value: -2 }])).toBe(SOURCE);
  });

  it("throws on unknown objects, keys, and non-finite values", () => {
    expect(() => patchTunables(SOURCE, [{ object: "C_LOOK", key: "step", value: 1 }])).toThrow(/unknown tunable object C_LOOK/);
    expect(() => patchTunables(SOURCE, [{ object: "B_LOOK", key: "shift", value: 1 }])).toThrow(/unknown tunable B_LOOK\.shift/);
    expect(() => patchTunables(SOURCE, [{ object: "A_LOOK", key: "name", value: 1 }])).toThrow(/unknown tunable A_LOOK\.name/);
    expect(() => patchTunables(SOURCE, [{ object: "A_LOOK", key: "step", value: NaN }])).toThrow(/not a finite number/);
    expect(() => patchTunables(SOURCE, [{ object: "A_LOOK", key: "step", value: Infinity }])).toThrow(/not a finite number/);
  });
});

describe("isSegment", () => {
  it("accepts slugs and rejects paths", () => {
    expect(["intro", "graham-battle", "v2", "a_b"].every(isSegment)).toBe(true);
    expect(["", "..", ".", ".hidden", "a/b", "a\\b", "a.md", "é", " a", "-a", 3, null, "x".repeat(101)].some(isSegment)).toBe(false);
  });
});

describe("history", () => {
  it("lists versions newest first and keeps at most the cap", () => {
    const dir = path.join(scratch, "history", "story.md");
    const ids = Array.from({ length: 7 }, (_, i) => snapshot(dir, `text ${i}`, 5));
    const list = versions(dir);
    expect(list.map((v) => v.id)).toEqual(ids.slice(2).reverse());
    expect(list.map((v) => v.time)).toEqual([...list.map((v) => v.time)].sort((a, b) => b - a));
    expect(version(dir, list[0]!.id)).toBe("text 6");
    expect(list[0]!.size).toBe(6);
    expect(version(dir, ids[0]!)).toBeNull();
    expect(version(dir, "../x")).toBeNull();
    expect(versions(path.join(scratch, "missing"))).toEqual([]);
  });
});

describe("proposals", () => {
  it("lists valid proposals and archives one", () => {
    const data = path.join(scratch, "data");
    const at = path.join(data, "proposals", "intro", "first-cut");
    mkdirSync(at, { recursive: true });
    writeFileSync(path.join(at, "shorter.md"), "one");
    writeFileSync(path.join(at, "notes.txt"), "skip");
    expect(listProposals(path.join(data, "proposals")).map(({ entry, scene, name, text }) => [entry, scene, name, text])).toEqual([
      ["intro", "first-cut", "shorter", "one"],
    ]);
    expect(() => archiveProposal(data, "intro", "..", "shorter")).toThrow(/bad proposal path/);
    expect(() => archiveProposal(data, "intro", "first-cut", "none")).toThrow(/no such proposal/);
    const to = archiveProposal(data, "intro", "first-cut", "shorter");
    expect(readFileSync(to, "utf8")).toBe("one");
    expect(existsSync(path.join(at, "shorter.md"))).toBe(false);
    expect(listProposals(path.join(data, "proposals"))).toEqual([]);
  });
});

describe("own writes", () => {
  it("count as own until the disk text changes", () => {
    const file = path.join(scratch, "own.md");
    const own = new OwnWrites();
    expect(own.has(file)).toBe(false);
    own.note(file, "mine");
    writeAtomic(file, "mine", path.join(scratch, "tmp"));
    expect(own.has(file)).toBe(true);
    expect(own.has(file)).toBe(true);
    writeFileSync(file, "theirs");
    expect(own.has(file)).toBe(false);
    writeFileSync(file, "mine");
    expect(own.has(file)).toBe(false);
  });
});

describe("scene analysis", () => {
  it("splits the manuscript into scenes that start at reader pauses, marking bespoke code", () => {
    const text = readFileSync("src/config/story.md", "utf8");
    const { analysis } = analyze({ "story.md": text, "story.local.md": null });
    expect(analysis.errors).toEqual([]);
    const intro = analysis.entries.find((e) => e.id === "intro")!;
    const steps = intro.scenes.flatMap((c) => c.steps);
    expect(steps.map((s) => s.index)).toEqual([...Array(intro.steps).keys()]);
    for (const c of intro.scenes) for (const s of c.steps) expect(s.lines[0] >= c.lines[0] && s.lines[1] <= c.lines[1]).toBe(true);
    expect(intro.scenes.filter((c) => c.modules.length > 0).map((c) => c.title)).toEqual(["Graham battle", "Beyond Graham"]);
    const lines = text.split("\n");
    for (const s of steps) for (const i of s.items) expect(i.source).toBe(lines.slice(i.lines[0], i.lines[1]).join("\n"));
  });
});

describe("manuscript edits", () => {
  const text = "## A\nwhen: start\n\nOne.\n\n### Two\n[hydra 0]\nTwo.\n";
  it("settles and renames named and implicit scenes into manuscripts that still parse", () => {
    const named = settle(text, 5, "Two", true, false);
    expect(named).toContain("### Two\nsettled: yes\n[hydra 0]");
    expect(settle(named, 5, "Two", false, false)).toBe(text);
    const implicit = settle(text, 3, "Opening", true, true);
    expect(parseStory(implicit)[0]!.scenes.map((c) => [c.title, c.settled])).toEqual([["Opening", true], ["Two", false]]);
    expect(parseStory(rename(text, 5, "Second", false))[0]!.scenes[0]!.id).toBe("second");
    expect(parseStory(rename(text, 3, "First", true))[0]!.scenes.map((c) => c.id)).toEqual(["first", "two"]);
  });

  it("diffs by words, keeping a space between a removed and an added word", () => {
    expect(diffHtml(wordDiff("cut the head", "Cut the head"))).toBe("<del>cut</del> <ins>Cut</ins> the head");
    expect(comparable("### A\nsettled: yes\nText.\n")).toBe("### A\nText.");
  });
});

describe("scene merge", () => {
  const base = "## A\nwhen: start\n\n### One\nFirst.\n\n### Two\nSecond.\n";
  const scenes = (text: string): Map<string, readonly [number, number]> => {
    const { analysis } = analyze({ "story.md": text, "story.local.md": null });
    return new Map(analysis.entries[0]!.scenes.map((c) => [c.id, c.lines] as const));
  };
  const merge = (disk: string, work: string) => mergeScenes(base, disk, work, [base, disk, work].map(scenes));
  it("keeps edits here and outside changes when they touch different scenes", () => {
    const out = merge(base.replace("Second.", "Second, outside."), base.replace("First.", "First, here."));
    expect(out?.text).toBe(base.replace("Second.", "Second, outside.").replace("First.", "First, here."));
    expect(out?.outside).toEqual(["two"]);
  });

  it("takes a scene added outside while edits here touch another scene", () => {
    const disk = base.replace("### Two", "### Three\n[hydra 0]\nThird.\n\n### Two");
    const out = merge(disk, base.replace("First.", "First, here."));
    expect(out?.text).toBe(disk.replace("First.", "First, here."));
    expect(merge(base.replace("### Two\nSecond.\n", ""), base.replace("Second.", "Second, here."))).toBeNull();
    expect(merge(base.replace("\n### Two\n", "\n"), base.replace("First.", "First, here."))).toBeNull();
  });

  it("keeps the version here of a scene both sides changed, and lists it", () => {
    const out = merge(base.replace("First.", "First, outside.").replace("Second.", "Second, outside."), base.replace("First.", "First, here."));
    expect(out?.text).toBe(base.replace("First.", "First, here.").replace("Second.", "Second, outside."));
    expect(out?.both).toEqual(["one"]);
  });
});

describe("tunables", () => {
  it("reads every knob of the story config as the game holds it", () => {
    const read = readTunables(readFileSync("src/config/story.ts", "utf8"));
    const looks: Record<string, object> = { STORY_LOOK, NEST_LOOK, SOLO_LOOK, TOWER_LOOK };
    for (const k of GROUPS.flatMap((g) => g.knobs)) expect(read[k.object]?.[k.key], `${k.object}.${k.key}`).toBe((looks[k.object] as Record<string, number>)[k.key]);
  });
});

