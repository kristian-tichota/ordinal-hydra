import { describe, expect, it } from "vitest";
import { type Regrowth, type Rules, type TermBattle, prepare } from "../../../src/math/battle/core";
import { battle } from "../../../src/math/battle/evaluate";
import { slow } from "../../../src/math/battle/hardy";
import { cmpStrength, strengthText } from "../../../src/math/battle/strength";
import { shownTerm, strikeTerm, termDepth } from "../../../src/math/battle/term";
import * as Bu from "../../../src/math/buchholz";
import { OMEGA, nat, omegaPow } from "../../../src/math/ordinal";
import { BHO, psiTerm } from "../../../src/math/psi";
import { chorus, lin, mkTerm } from "./fighters";

describe("Buchholz duels", () => {
  const { big, psi, nat: bnat } = Bu;
  const eps0 = psi(0, big(1));
  const gamma0 = psi(0, psi(1, psi(1, big(1))));
  const play = (term: Bu.B, rules: Rules, regrowth: Regrowth, n0: number): number => {
    const f = prepare(rules, mkTerm(term, n0, regrowth));
    let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
    for (let i = 0; i < 1e5 && b.term.length > 0 && !b.collapsed; i++) b = strikeTerm(b, rules, f, 1e9);
    expect(b.term.length === 0 || Boolean(b.collapsed)).toBe(true);
    return shownTerm(b, rules, f.n0);
  };

  it("measures the depth of the deepest head", () => {
    expect(termDepth(Bu.add(psi(0, psi(0, bnat(2))), psi(0, Bu.ZERO)))).toBe(3);
  });

  it("counts n₀ + G_T(c) with constant regrowth in either cutting order", () => {
    const two: Regrowth = { kind: "const", c: 2 };
    expect(play(eps0, {}, two, 0)).toBe(slow(omegaPow(omegaPow(OMEGA)), 2).toNumber());
    for (const t of [eps0, psi(0, big(1)).concat(bnat(2)), psi(0, Bu.add(big(1), bnat(1)))]) expect(play(t, { volley: true }, two, 3)).toBe(play(t, {}, two, 3));
    const cnf = psi(0, psi(0, bnat(2)));
    expect(play(cnf, {}, { kind: "const", c: 3 }, 0)).toBe(slow(omegaPow(omegaPow(nat(2))), 3).toNumber());
  });

  it("solves all 8 super-opponents on the ψ scale with their distinct builds", () => {
    const bho = psiTerm(BHO);
    expect(battle({}, mkTerm(bho, 3, lin)).kind).toBe("term");
    expect(strengthText(battle({ lull: true }, mkTerm(bho, 9, lin)))).toBe("2");
    expect(battle({ lull: true }, mkTerm(bho, 3, chorus, "aegis", 4)).kind).toBe("term");
    expect(battle({ torch: true }, mkTerm(bho, 3, lin, "spire", 4)).kind).toBe("term");
    expect(battle({ blood: true }, mkTerm(bho, 40, lin)).kind).toBe("num");
    expect(battle({ blood: true }, mkTerm(bho, 10, lin, "hydria")).kind).toBe("term");
    expect(battle({ volley: true }, mkTerm(bho, 3, chorus, "none", 4)).kind).toBe("term");
    expect(battle({ hubris: true }, mkTerm(bho, 3, lin, "none", 8)).kind).toBe("term");
    expect(battle({ lull: true, hubris: true }, mkTerm(bho, 3, chorus, "aegis", 16)).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 10, lin, "hydria")).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 3, { kind: "const", c: 5 }, "hydria")).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 3, { kind: "const", c: 10 }, "hydria")).kind).toBe("num");
    for (const t of [eps0, gamma0, bho]) expect(play(t, { lull: true }, lin, 1)).toBe(2);
  });

  it("ranks G one cardinal level lower past the BHO", () => {
    const h = battle({}, mkTerm(eps0, 3, lin));
    const gBho = (c: number) => battle({}, mkTerm(psiTerm(BHO), 3, { kind: "const", c }));
    expect([cmpStrength(gBho(1e10), h), cmpStrength(gBho(2), h)]).toEqual([1, -1]);
  });
});
