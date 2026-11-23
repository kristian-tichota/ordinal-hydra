import { describe, expect, it } from "vitest";
import { MILESTONES, OPPONENTS, PUZZLES } from "../../src/config";
import { stepPlayground } from "../../src/game/playground";
import { fresh } from "../../src/game/state";
import { parse, spec } from "../../src/math/cut";
import { type Ord, fromInt } from "../../src/math/ordinal";
import { BHO, type PNode, PSI_START, psiTree } from "../../src/math/psi";

const cnf = (o: Ord): string => o.map((t) => `0${t.exp.length > 0 ? `(${cnf(t.exp)})` : ""}`.repeat(t.coef)).join("");
const psi = (n: PNode): string => n.kids.map((k) => `${k.label}${k.kids.length > 0 ? `(${psi(k)})` : ""}`.repeat(k.copies ?? 1)).join("");
const POW: Record<string, number> = { "2": 2, "3": 3, w: 10, "w+1": 11 };

describe("playground", () => {
  it("shows each milestone as the game's own hydra at its first ordinal", () => {
    for (const m of MILESTONES) {
      if (!m.at || !m.hydra) {
        expect([m.id, m.at, m.hydra]).toEqual([m.id, null, null]);
        continue;
      }
      const own = "pow" in m.at ? cnf(fromInt(10 ** POW[m.at.pow], 10)) : psi(psiTree("mark" in m.at ? PSI_START * 3 ** m.at.mark : BHO));
      expect([m.id, spec(parse(own))]).toEqual([m.id, spec(parse(m.hydra))]);
    }
  });

  it("records milestones as the ordinal passes them and keeps them after a reset", () => {
    const s = fresh();
    s.ord = 1e10;
    stepPlayground(s);
    expect(s.playground.milestones).toEqual(["exponential", "tower", "ackermann"]);
    s.shifts = 7;
    s.ord = PSI_START * 3 ** 12;
    stepPlayground(s);
    s.ord = 0;
    stepPlayground(s);
    expect(s.playground.milestones).toEqual(["exponential", "tower", "ackermann", "graham", "kirby-paris", "feferman", "ackermann-ordinal"]);
  });

  it("earns toys by feats", () => {
    const s = fresh();
    s.puzzles = PUZZLES.filter((p) => p.kind === "contest").map((p) => p.id);
    stepPlayground(s);
    expect(s.playground.toys).toEqual(["ball"]);
    for (const o of OPPONENTS) s.arena.tiers[o.id] = o.tiers.length;
    stepPlayground(s);
    expect(s.playground.toys).toEqual(["ball", "hoop"]);
  });
});
