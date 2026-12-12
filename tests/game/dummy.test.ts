import { describe, expect, it } from "vitest";
import { DUMMY_CEILINGS, DUMMY_LIMITS, DUMMY_START, LAWS, MILESTONES } from "../../src/config";
import { type DummyActions, type DummyKit, LAW_OPTIONS, actionsAt, dummyOpen, dummyTerm, fits, grow, kitOf, prune, relabel, sizeOf, strike, valueOf } from "../../src/game/dummy";
import { fresh } from "../../src/game/state";
import { big, termHtml } from "../../src/math/buchholz";
import { type Hy, chainTo, heads, parse, spec } from "../../src/math/cut";

const law = (label: string) => LAW_OPTIONS.find((l) => l.label === label)!.law;
const idAt = (root: Hy, ...path: number[]): number => path.reduce((n, k) => n.kids[k]!, root).id;
const wide: DummyKit = { nodes: 12, depth: 3, label: 2, ceiling: big(9), laws: LAW_OPTIONS.map(() => true) };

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
    s.playground.milestones.push(...MILESTONES.filter((m) => m.at).map((m) => m.id));
    const all = kitOf(s);
    expect([all.nodes, all.depth, all.label]).toEqual([DUMMY_LIMITS["bho"]!.nodes, DUMMY_LIMITS["bho"]!.depth, 2]);
  });

  it("opens the counter and labels from solved puzzles", () => {
    const s = fresh();
    s.puzzles.push("exact-1");
    expect(kitOf(s).laws[LAW_OPTIONS.findIndex((l) => l.law.kind === "lin")]).toBe(true);
    s.puzzles.push("tools-1");
    expect(kitOf(s).label).toBe(2);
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

  it("steps a label back to plain when the next label passes the ceiling", () => {
    const kit: DummyKit = { ...wide, ceiling: valueOf(parse("0(1(00))")) };
    const plain = parse("0(0(00))");
    const one = relabel(plain, idAt(plain, 0, 0), kit)!;
    expect(spec(one)).toBe("0(1(00))");
    expect(spec(relabel(one, idAt(one, 0, 0), kit)!)).toBe("0(0(00))");
    const a: DummyActions = { hasCut: false, hasGrow: false, hasLabel: false, hasPrune: false, canGrow: false, canLabel: false, nextLabel: 0 };
    actionsAt(a, plain, idAt(plain, 0, 0), kit);
    expect([a.canLabel, a.nextLabel]).toEqual([true, 1]);
    actionsAt(a, one, idAt(one, 0, 0), kit);
    expect([a.canLabel, a.nextLabel]).toEqual([true, 0]);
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

  it("keeps the text short after nested labelled regrowth", () => {
    let root = parse("0(0(2(2(1(0(20)))1)1)0(0(10(2(2(2)0(20))0))0(0(0(2(0)0))))0)");
    let at = heads(root).filter((c) => c[c.length - 1]!.label === 2)[1]!;
    for (let i = 0; i < 2; i++) {
      root = strike(root, 12, at[at.length - 1]!.id, law("= counter"))!.hydra;
      at = heads(root)
        .filter((c) => c[c.length - 1]!.label > 0)
        .sort((a, b) => b.length - a.length)[0]!;
    }
    expect(sizeOf(root)).toBe(1204);
    for (const text of dummyTerm(root)) expect(text.length).toBeLessThan(500);
  });
});

describe("dummy cuts", () => {
  it("drops a root head and raises the counter", () => {
    const root = parse("0(0)0");
    const hit = strike(root, 2, idAt(root, 1), law("2"))!;
    expect([spec(hit.hydra), hit.n, hit.cut]).toEqual(["0(0)", 3, null]);
  });

  it("regrows the trimmed parent by the law", () => {
    const root = parse("0(0(00))0");
    const head = idAt(root, 0, 0, 0);
    expect(spec(strike(root, 1, head, law("2"))!.hydra)).toBe("0(0(0)0(0))0");
    expect(spec(strike(root, 1, head, LAWS[0]!.value)!.hydra)).toBe("0(0(0))0");
    expect(spec(strike(root, 1, head, LAWS[1]!.value)!.hydra)).toBe("0(0(0)0(0))0");
    expect(spec(strike(root, 1, head, law("0"))!.hydra)).toBe("00");
  });

  it("starts every copy from a node of the hydra before the cut", () => {
    for (const [text, path] of [["0(0(1(0)0))", [0, 0, 0, 0]], ["0(0(0(1)0))", [0, 0, 0, 0]]] as const) {
      const root = parse(text);
      const hit = strike(root, 0, idAt(root, ...path), law("2"))!;
      expect(hit.cut!.fresh.size).toBeGreaterThan(0);
      for (const source of hit.cut!.fresh.values()) expect(chainTo(root, source)).not.toBeNull();
    }
  });

  it("refuses cuts on knots and the body", () => {
    const root = parse("0(0(2))");
    expect(strike(root, 1, root.id, law("2"))).toBeNull();
    expect(strike(root, 1, idAt(root, 0), law("2"))).toBeNull();
    expect(strike(root, 1, idAt(root, 0, 0), law("2"))).toBeNull();
  });
});

describe("dummy node actions", () => {
  const acts = (): DummyActions => ({ hasCut: false, hasGrow: false, hasLabel: false, hasPrune: false, canGrow: false, canLabel: false, nextLabel: 0 });

  it("offers Add on the body, Cut and Prune on heads, and Label from two edges up", () => {
    const root = parse("0(0)0");
    const a = acts();
    actionsAt(a, root, root.id, wide);
    expect([a.hasCut, a.hasGrow, a.hasLabel, a.hasPrune]).toEqual([false, true, false, false]);
    actionsAt(a, root, idAt(root, 1), wide);
    expect([a.hasCut, a.hasGrow, a.hasLabel, a.hasPrune]).toEqual([true, true, false, true]);
    actionsAt(a, root, idAt(root, 0, 0), wide);
    expect([a.hasCut, a.hasLabel, a.canLabel]).toEqual([true, true, true]);
    actionsAt(a, root, idAt(root, 0, 0), { ...wide, label: 0 });
    expect(a.hasLabel).toBe(false);
  });

  it("refuses growth past the build limit", () => {
    const root = parse(`0(${"0".repeat(20)})`);
    const a = acts();
    actionsAt(a, root, idAt(root, 0, 0), wide);
    expect([a.hasCut, a.canGrow]).toEqual([true, false]);
  });
});
