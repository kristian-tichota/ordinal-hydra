import { describe, expect, it } from "vitest";
import { type Regrowth, type Rules, type TermBattle, prepare } from "../../../src/math/battle/core";
import { battle } from "../../../src/math/battle/evaluate";
import { slow } from "../../../src/math/battle/hardy";
import { cmpStrength, strengthText } from "../../../src/math/battle/strength";
import { shaveTerm, shownTerm, strikeTerm, termDepth } from "../../../src/math/battle/term";
import { TermUnfold } from "../../../src/math/battle/term-unfold";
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

  it("cuts a hydra down to its root heads one layer at a time", () => {
    let term = Bu.add(psi(0, psi(0, bnat(2))), psi(0, Bu.ZERO));
    expect(termDepth(term)).toBe(3);
    term = shaveTerm(term, 3);
    expect(termDepth(term)).toBe(2);
    term = shaveTerm(term, termDepth(term));
    expect(term).toEqual([{ v: 0, a: Bu.ZERO, n: 2 }]);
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

  it("clears huge Buchholz sibling runs without stalling on one multiplier", () => {
    const f = prepare({}, mkTerm(psi(0, Bu.add(big(1), bnat(1))), 1000, { kind: "const", c: 1e6 }));
    let b: TermBattle = { term: f.term!, n: 1000, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    let changed = 0;
    let prev = Bu.termHtml(b.term);
    for (let i = 0; i < 10 && b.term.length > 0; i++) {
      b = u.step(b, {}, f, false);
      const now = Bu.termHtml(b.term);
      if (now !== prev) changed++;
      prev = now;
    }
    expect(changed).toBeGreaterThanOrEqual(4);
  });

  it("unfolds ε₀ without repeats, then calms down to the final bare heads", () => {
    const f = prepare({}, mkTerm(eps0, 10, lin));
    let b: TermBattle = { term: f.term!, n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      b = u.step(b, {}, f, i < 4);
      const sig = Bu.termHtml(b.term);
      expect(seen.has(sig)).toBe(false);
      seen.add(sig);
    }
    const heads: number[] = [];
    let calm = 0;
    for (; calm < 30 && b.term.length > 0; calm++) {
      b = u.step(b, {}, f, false, true);
      if (termDepth(b.term) === 1) heads.push(b.term[0].n);
    }
    expect(b.term.length).toBe(0);
    expect(calm).toBeLessThanOrEqual(16);
    expect(heads).toEqual([5, 4, 3, 2, 1]);
  });

  it("counts exact strikes only, then holds the count through shortcuts and the calm", () => {
    const f = prepare({}, mkTerm(Bu.add(eps0, bnat(3)), 10, lin));
    let b: TermBattle = { term: f.term!, n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const counts: number[] = [];
    for (let i = 0; i < 80 && b.term.length > 0; i++) {
      b = u.step(b, {}, f, i < 4, i >= 40);
      counts.push(shownTerm(b, {}, f.n0));
    }
    expect(b.term.length).toBe(0);
    expect(counts.slice(0, 3)).toEqual([11, 12, 13]);
    expect(new Set(counts.slice(3))).toEqual(new Set([13]));
  });

  it("unfolds deep Buchholz terms without cleaving loops or two-beat oscillations", () => {
    const cases: [Bu.B, Rules, Regrowth, number][] = [
      [psiTerm(3.5515531597201663e275), {}, lin, 35],
      [psiTerm(3.5515531597201663e275), { volley: true }, chorus, 35],
      [psiTerm(BHO), { blood: true }, lin, 35],
    ];
    for (const [term, rules, regrowth, n0] of cases) {
      const f = prepare(rules, mkTerm(term, n0, regrowth, rules.blood ? "hydria" : "none"));
      let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
      const u = new TermUnfold();
      const seen = new Set<string>();
      const depths: number[] = [];
      for (let i = 0; i < 40 && b.term.length > 0 && !b.collapsed; i++) {
        b = u.step(b, rules, f, i < 4);
        const sig = Bu.termHtml(b.term);
        expect(seen.has(sig)).toBe(false);
        seen.add(sig);
        depths.push(termDepth(b.term));
      }
      expect(new Set(depths.slice(4)).size).toBeGreaterThanOrEqual(3);
    }
  });
});
