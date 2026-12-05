import { describe, expect, it } from "vitest";
import { MILESTONES, OPPONENTS, PUZZLES } from "../../src/config";
import { firstOrd, stepPlayground } from "../../src/game/playground";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { fromInt, toHtml } from "../../src/math/ordinal";
import { PSI_START, psiHtml, psiTerm } from "../../src/math/psi";

const PSI_ACK = PSI_START * 3 ** 12;

describe("playground", () => {
  it("names the ordinal that the game shows at each milestone", () => {
    for (const m of MILESTONES) {
      if (!m.at) continue;
      const ord = firstOrd(m.at);
      const shown = "pow" in m.at ? toHtml(fromInt(ord, 10)) : "mark" in m.at ? psiHtml(ord) : JSON.stringify(psiTerm(ord));
      const named = "bho" in m.at ? JSON.stringify([{ v: 0, a: [{ v: 2, a: [], n: 1 }], n: 1 }]) : m.ord;
      expect([m.id, shown]).toEqual([m.id, named]);
    }
  });

  it("records milestones as the ordinal passes them and keeps them after a reset", () => {
    const s = fresh();
    s.ord = 1e10;
    stepPlayground(s);
    expect(s.playground.milestones).toEqual(["exponential", "tower", "ackermann"]);
    s.shifts = 7;
    s.ord = PSI_ACK;
    stepPlayground(s);
    s.ord = 0;
    stepPlayground(s);
    expect(s.playground.milestones).toEqual(["exponential", "tower", "ackermann", "graham", "kirby-paris", "feferman", "ackermann-ordinal"]);
  });

  it("restores milestones of older saves from their achievements", () => {
    const s = fresh();
    s.records.achievements = [1, 2, 5, 21];
    expect(deserialize(serialize(s)).playground.milestones).toEqual(["exponential", "tower", "ackermann", "graham", "kirby-paris"]);
  });

  it("earns toys by feats", () => {
    const s = fresh();
    s.puzzles = [PUZZLES[0].id];
    stepPlayground(s);
    expect(s.playground.toys).toEqual(["ball"]);
    s.puzzles = PUZZLES.filter((p) => p.kind === "contest").map((p) => p.id);
    for (const o of OPPONENTS) s.arena.tiers[o.id] = o.tiers.length;
    stepPlayground(s);
    expect(s.playground.toys).toEqual(["ball", "hoop", "kite"]);
    s.collapse.unlocked = true;
    stepPlayground(s);
    expect(s.playground.toys).toEqual(["ball", "hoop", "kite", "top"]);
  });
});
