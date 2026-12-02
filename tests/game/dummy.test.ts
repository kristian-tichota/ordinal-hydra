import { describe, expect, it } from "vitest";
import { DUMMY_CEILINGS, DUMMY_LIMITS, DUMMY_START, MILESTONES } from "../../src/config";
import { type DummyKit, LAW_OPTIONS, dummyOpen, dummyTerm, fits, grow, kitOf, prune, relabel, sizeOf, strike, toolOpen, valueOf } from "../../src/game/dummy";
import { fresh } from "../../src/game/state";
import { big, termHtml } from "../../src/math/buchholz";
import { type Hy, chainTo, parse, spec } from "../../src/math/cut";

const law = (label: string) => LAW_OPTIONS.find((l) => l.label === label)!.law;
const idAt = (root: Hy, ...path: number[]): number => path.reduce((n, k) => n.kids[k]!, root).id;
const wide: DummyKit = { nodes: 12, depth: 3, label: 2, ceiling: big(9), laws: LAW_OPTIONS.map(() => true), brand: true, drain: true };

describe("dummy unlocks", () => {
  it("opens once a hydra has been cut in a puzzle or a duel", () => {
    const s = fresh();
    expect(dummyOpen(s)).toBe(false);
    s.puzzles.push("exact-1");
    expect(dummyOpen(s)).toBe(true);
    const t = fresh();
    t.arena.tiers.heracles = 1;
    expect(dummyOpen(t)).toBe(true);
  });

  it("starts small with fixed regrowth only and grows with milestones", () => {
    const s = fresh();
    const kit = kitOf(s);
    expect([kit.nodes, kit.depth, kit.label]).toEqual([DUMMY_START.nodes, DUMMY_START.depth, 0]);
    expect(LAW_OPTIONS.filter((_, i) => kit.laws[i]).map((l) => l.label)).toEqual(["0", "1", "2"]);
    expect(kit.brand || kit.drain || toolOpen(kit, "label")).toBe(false);
    s.playground.milestones.push(...MILESTONES.filter((m) => m.at).map((m) => m.id));
    const all = kitOf(s);
    expect([all.nodes, all.depth, all.label]).toEqual([DUMMY_LIMITS["bho"]!.nodes, DUMMY_LIMITS["bho"]!.depth, 2]);
  });

  it("opens the counter, labels, and tools from solved puzzles", () => {
    const s = fresh();
    s.puzzles.push("exact-1");
    expect(kitOf(s).laws[LAW_OPTIONS.findIndex((l) => l.law.kind === "lin")]).toBe(true);
    s.puzzles.push("arms-d");
    expect(kitOf(s).brand).toBe(true);
    s.puzzles.push("tools-1");
    const kit = kitOf(s);
    expect([kit.label, kit.drain]).toEqual([2, true]);
  });

  it("opens Brand once a Torch opponent is beaten", () => {
    const s = fresh();
    s.arena.tiers.iolaus = 1;
    expect(kitOf(s).brand).toBe(true);
  });
});

describe("dummy ceiling", () => {
  it("pins each milestone's hydra to the milestone's first ordinal", () => {
    for (const m of MILESTONES.filter((x) => x.at)) expect([m.id, termHtml(valueOf(parse(DUMMY_CEILINGS[m.id]!)))]).toEqual([m.id, m.ord]);
  });

  it("refuses builds past the largest ordinal the save has met", () => {
    const s = fresh();
    s.puzzles.push("exact-1");
    s.playground.milestones.push("exponential", "tower", "ackermann", "graham", "kirby-paris");
    const kit = kitOf(s);
    expect(fits(parse("0(1)"), kit)).toBe(true);
    expect(fits(parse("0(1(1))"), kit)).toBe(false);
    const eps = parse("0(1)");
    expect(grow(eps, idAt(eps, 0, 0), kit)).toBeNull();
    s.playground.milestones.push("feferman");
    expect(fits(parse("0(1(1))"), kitOf(s))).toBe(true);
  });
});

describe("dummy building", () => {
  it("grows heads within the node and depth limits", () => {
    const kit: DummyKit = { ...wide, nodes: 5, depth: 2 };
    const root = parse("0(0)0");
    const deeper = grow(root, idAt(root, 0), kit)!;
    expect(spec(deeper)).toBe("0(00)0");
    expect(grow(deeper, idAt(deeper, 0, 0), kit)).toBeNull();
    const full = grow(deeper, root.id, kit)!;
    expect(sizeOf(full)).toBe(5);
    expect(grow(full, root.id, kit)).toBeNull();
  });

  it("prunes a branch with everything above it but never the body", () => {
    const root = parse("0(0(00))0");
    expect(spec(prune(root, idAt(root, 0))!)).toBe("0");
    expect(prune(root, root.id)).toBeNull();
  });

  it("cycles labels above the root necks only", () => {
    const root = parse("0(0)");
    const head = idAt(root, 0, 0);
    const one = relabel(root, head, { ...wide, label: 1 })!;
    expect(spec(one)).toBe("0(1)");
    expect(spec(relabel(one, head, { ...wide, label: 1 })!)).toBe("0(0)");
    expect(relabel(root, idAt(root, 0), wide)).toBeNull();
  });

  it("keeps a stored build only while it fits", () => {
    expect(fits(parse("0(0(1))"), wide)).toBe(true);
    expect(fits(parse("0(0(1))"), { ...wide, label: 0 })).toBe(false);
    expect(fits(parse("1(0)"), wide)).toBe(false);
    expect(fits(parse("0(0(0(0)))"), wide)).toBe(false);
  });
});

describe("dummy terms", () => {
  it("names a plain dummy in Cantor normal form and a labelled one as a ψ term, each with a short form", () => {
    expect(dummyTerm(parse("0(0(00)0(0))0(0)0"))).toEqual(["ω<sup>ω<sup>2</sup>+ω</sup>+ω+1", "ω<sup>ω<sup>2</sup>+ω</sup>+ω+…"]);
    expect(dummyTerm(parse("0(2(0))0(1)0"))).toEqual(["ψ(Ω<sub>2</sub>ω)+ψ(Ω)+1", "ψ(Ω<sub>2</sub>ω)+ψ(Ω)+1"]);
    expect(dummyTerm(parse("0(0(2))"))[0]).toBe("ψ(ψ(Ω<sub>2</sub>))");
  });
});

describe("dummy cuts", () => {
  it("drops a root head and raises the counter", () => {
    const root = parse("0(0)0");
    const hit = strike(root, 2, idAt(root, 1), "club", law("2"))!;
    expect([spec(hit.hydra), hit.n, hit.cut]).toEqual(["0(0)", 3, null]);
  });

  it("regrows the trimmed parent by the law", () => {
    const root = parse("0(0(00))0");
    const head = idAt(root, 0, 0, 0);
    expect(spec(strike(root, 1, head, "club", law("3"))!.hydra)).toBe("0(0(0)0(0)0(0))0");
    expect(spec(strike(root, 1, head, "club", law("Counter"))!.hydra)).toBe("0(0(0))0");
    expect(spec(strike(root, 1, head, "club", law("Root necks + root heads"))!.hydra)).toBe("0(0(0)0(0))0");
    expect(spec(strike(root, 1, head, "club", law("0"))!.hydra)).toBe("00");
  });

  it("starts every copy from a node of the hydra before the cut", () => {
    for (const [text, path] of [["0(0(1(0)0))", [0, 0, 0, 0]], ["0(0(0(1)0))", [0, 0, 0, 0]]] as const) {
      const root = parse(text);
      const hit = strike(root, 0, idAt(root, ...path), "club", law("2"))!;
      expect(hit.cut!.fresh.size).toBeGreaterThan(0);
      for (const source of hit.cut!.fresh.values()) expect(chainTo(root, source)).not.toBeNull();
    }
  });

  it("brands only plain heads on root necks and drains only labels", () => {
    const root = parse("0(0(0)0)");
    const branded = strike(root, 1, idAt(root, 0, 1), "brand", law("10"))!;
    expect([spec(branded.hydra), branded.n]).toEqual(["0(0(0))", 2]);
    expect(strike(root, 1, idAt(root, 0, 0, 0), "brand", law("10"))).toBeNull();
    expect(strike(root, 1, idAt(root, 0, 0, 0), "drain", law("10"))).toBeNull();
    const marked = parse("0(0(2))");
    expect(spec(strike(marked, 1, idAt(marked, 0, 0, 0), "drain", law("2"))!.hydra)).toBe("0(0(1))");
    expect(strike(marked, 1, idAt(marked, 0), "club", law("2"))).toBeNull();
  });
});
