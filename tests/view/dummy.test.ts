import { describe, expect, it } from "vitest";
import { DUMMY_FIRST, DUMMY_FOLD as F, VIEW } from "../../src/config";
import { sizeOf } from "../../src/game/dummy";
import { type Hy, parse } from "../../src/math/cut";
import { DummyFold, Laid } from "../../src/view/dummy/fold";
import { arcZone, pickTurn, turnAt } from "../../src/view/dummy";

const fold = new DummyFold();
const lay = (root: Hy, focus = root.id): Laid => {
  const out = new Laid();
  fold.lay(out, root, focus);
  return out;
};
const all = (h: Hy, out: Hy[] = []): Hy[] => {
  out.push(h);
  for (const k of h.kids) all(k, out);
  return out;
};
const ends = (l: Laid): number => {
  let e = 0;
  for (let i = 1; i < l.buf.count; i++) if (l.buf.kids[i] === 0) e++;
  return e;
};

/** Returns a dummy of n distinct root necks, the k-th carrying k heads under a knot. */
const wide = (n: number): Hy => parse(Array.from({ length: n }, (_, k) => `0(0(${"0".repeat(k + 1)}))`).join(""));

describe("dummy fold", () => {
  it("draws every node of a build, whatever the focus", () => {
    for (const spec of [DUMMY_FIRST, "0(0(00)0(0(00)))0(0(0(0)0)0)0(0(0)0)0(00)", "0(0(0(0(0(0(00)0)0)0)0)0)0(00)0"]) {
      const root = parse(spec);
      for (const n of all(root)) expect(lay(root, n.id).indexOf.size).toBe(root.size);
    }
  });

  it("stacks a long run of identical copies behind its oldest member", () => {
    const root = parse("0(00)".repeat(F.splitMax + 4));
    const l = lay(root);
    expect(l.buf.count).toBe(4);
    expect(l.run[1]).toBe(F.splitMax + 4);
    expect(l.ids[1]).toBe(Math.min(...root.kids.map((k) => k.id)));
    for (const n of all(root)) expect(l.repOf.has(n.id)).toBe(true);
  });

  it("keeps a grown dummy within the drawn limits and its focus open", () => {
    const root = wide(20);
    expect(sizeOf(root)).toBeGreaterThan(3 * F.nodes);
    const l = lay(root);
    expect(ends(l)).toBeLessThanOrEqual(F.ends);
    expect(l.buf.count).toBeLessThanOrEqual(F.nodes);
    const deep = all(root).reduce((a, b) => (b.id > a.id ? b : a));
    const focused = lay(root, deep.id);
    expect(focused.repOf.get(deep.id)).toBeDefined();
    let at = focused.repOf.get(deep.id)!;
    while (at > 0) {
      expect(focused.buf.stub[at]).toBe(0);
      at = focused.buf.parent[at];
    }
  });

  it("draws only real heads as heads and keeps a deep focus whole", () => {
    const root = parse(`${"0(".repeat(80)}0${")".repeat(80)}`);
    const byId = new Map(all(root).map((n) => [n.id, n]));
    const tip = all(root).find((n) => n.kids.length === 0)!;
    for (const focus of [root.id, tip.id]) {
      const l = lay(root, focus);
      for (let i = 1; i < l.buf.count; i++) if (l.buf.kids[i] === 0 && !l.buf.stub[i]) expect(byId.get(l.ids[i])!.kids.length).toBe(0);
      for (let i = 1; i < l.buf.count; i++) expect(l.rings.scale[i]).toBeGreaterThanOrEqual(Math.min(F.trunkMin, F.recedeMin));
    }
  });

  it("forms no trunk for a far branch that only passes the open depth", () => {
    const root = parse(`0(0(0(0(00)0)0)0)${"0(".repeat(F.reach + 2)}0${")".repeat(F.reach + 2)}0(00)`);
    const focus = all(root).find((n) => n.kids.length === 2 && n.kids.every((k) => k.kids.length === 0))!;
    const l = lay(root, focus.id);
    expect(l.indexOf.size).toBe(root.size - 3);
  });

  it("forms no trunk for a far knot past the open depth whose children would overflow", () => {
    const knot = (m: number): string => `0(${Array.from({ length: m }, (_, k) => (k ? `0(${"0".repeat(k)})` : "0")).join("")})`;
    const far = `${"0(".repeat(9)}${knot(6)}${")".repeat(9)}`;
    const root = parse(`0(0(0(0(0(00)0)0)0)0)${far}${[2, 3, 4, 5, 6].map(knot).join("")}`);
    const nodes = all(root);
    const focus = nodes.find((n) => n.kids.length === 2 && n.kids.every((k) => k.kids.length === 0) && nodes.some((m) => m.kids.length === 2 && m.kids[0] === n))!;
    expect(lay(root, focus.id).buf.count).toBeGreaterThan(40);
  });

  it("forms a trunk below a focus past the open depth and keeps its crown above the body", () => {
    const b = "0(0(00)0(00)0(000)0(0(00))0(00)0)";
    const root = parse(`00(${"0(0(00)".repeat(10)}${b}${b}0${"0)".repeat(10)})0`);
    const focus = all(root).find((n) => n.kids.length === 6)!;
    const l = lay(root, focus.id);
    let beads = 0;
    for (let i = 1; i < l.buf.count; i++) {
      expect(l.buf.y[i]).toBeLessThan(VIEW.bodyRadius);
      if (l.buf.stub[i] && l.buf.kids[i] === 1) beads++;
    }
    expect(beads).toBeGreaterThan(0);
  });

  it("shortens links deep in a single-child chain", () => {
    const l = lay(parse("0(0(0(0(0(0)))))"));
    const step = (i: number): number => l.rings.ring[i] - l.rings.ring[i - 1];
    expect(step(5)).toBeLessThan(step(2) * 0.6);
    expect(step(2)).toBeGreaterThan(0);
  });
});

describe("dummy hover arc zone", () => {
  it("holds on the button band, bridges the sector from the node, and releases outside", () => {
    const zone = (x: number, y: number): number => arcZone(x, y, 300, 200, 20, 50, 22, -Math.PI / 2, 1);
    expect(zone(300, 150)).toBe(2);
    expect(zone(300, 175)).toBe(1);
    expect(zone(300, 205)).toBe(1);
    expect(zone(300, 250)).toBe(0);
    expect(zone(300, 100)).toBe(0);
    expect(zone(360, 200)).toBe(0);
  });

  it("tries outward first, then alternates sides starting with the preferred one", () => {
    expect([0, 1, 2, 3, 4].map((k) => turnAt(k, 1))).toEqual([0, 1, -1, 2, -2]);
    expect([1, 2].map((k) => turnAt(k, -1))).toEqual([-1, 1]);
  });

  it("keeps the earlier turn unless a later one is clearly cheaper", () => {
    const pick = (...c: number[]): number => pickTurn(Float64Array.from(c), c.length, 0.01);
    expect(pick(1, 1 - 1e-15, 1)).toBe(0);
    expect(pick(1, 0.995, 1)).toBe(0);
    expect(pick(1, 0.98, 0.5)).toBe(2);
    expect(pick(Infinity, 2, 2)).toBe(1);
  });
});
