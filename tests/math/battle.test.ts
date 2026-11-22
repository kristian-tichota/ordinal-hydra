import { describe, expect, it } from "vitest";
import { type Battle, type Fighter, type Regrowth, type Rules, type TermBattle, TermUnfold, battle, cmpStrength, evaluate, hardy, prepare, seek, shaveTerm, shown, shownTerm, slow, strengthText, strike, strikeTerm, tally, termDepth, Unfold, BRISK, LITERAL, PACED, windingDown } from "../../src/math/battle";
import Decimal from "break_eternity.js";
import * as Bu from "../../src/math/buchholz";
import { bigText } from "../../src/math/magnitude";
import { OMEGA, ONE, type Ord, add, evalAt, fromInt, hydraStep, isZero, nat, omegaPow, toText } from "../../src/math/ordinal";
import { BHO, psiTerm } from "../../src/math/psi";

const LADDER: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 10 }, { kind: "lin" }, { kind: "exp" }];
const H = (a: Ord, n: number) => strengthText(hardy(a, new Decimal(n)));
const w = (e: Ord, c = 1) => omegaPow(e, c);
const fighter = (ord: Ord, n0: number, regrowth: Regrowth): Fighter => ({ ord, term: null, label: "", n0, regrowth });
const termFighter = (term: Bu.B, n0: number, regrowth: Regrowth): Fighter => ({ ord: [], term, label: "", n0, regrowth });

function countdown(a: Ord, n: number): number {
  while (!isZero(a)) ({ ord: a, n } = hydraStep(a, n));
  return n;
}

describe("magnitudes", () => {
  it("orders across tiers and prints the readout ladder", () => {
    const list = [new Decimal(5), new Decimal(1e87), Decimal.fromComponents(1, 1, 1e5), Decimal.fromComponents(1, 2, 87.3), Decimal.fromComponents(1, 12, 5e9)];
    for (let i = 1; i < list.length; i++) expect(list[i - 1].cmp(list[i])).toBeLessThan(0);
    expect(bigText(new Decimal(1234567))).toBe("1,234,567");
    expect(bigText(new Decimal(4.21e87))).toBe("4.21×10^87");
    expect(bigText(Decimal.fromComponents(1, 2, 87.3))).toBe("10^10^87.3");
    expect(bigText(Decimal.fromComponents(1, 11, 2e9))).toMatch(/^10↑↑1[23]\.\d\d$/);
  });

  it("keeps precision when a product overflows", () => {
    expect(bigText(new Decimal(1e200).mul(1e200))).toBe("1.00×10^400");
    expect(bigText(Decimal.pow(2, 10240))).toBe("3.52×10^3082");
  });
});

describe("Hardy battle count", () => {
  it("matches closed forms", () => {
    expect(H(OMEGA, 7)).toBe("14");
    expect(H(w(ONE, 2), 7)).toBe("28");
    expect(H(w(nat(2)), 10)).toBe("10,240");
    expect(H(w(nat(3)), 2)).toBe("2,048");
    expect(H(w(OMEGA), 2)).toBe("8");
  });

  it("equals the step-by-step countdown and the phase identity", () => {
    for (const [a, n] of [[add(w(nat(2)), nat(3)), 2], [w(ONE, 3), 5], [add(w(nat(2)), OMEGA), 2], [w(nat(3)), 1]] as [Ord, number][]) {
      expect(H(a, n)).toBe(countdown(a, n).toLocaleString("en-US"));
    }
    const beta = w(nat(2));
    const inner = countdown(OMEGA, 3);
    expect(countdown(add(beta, OMEGA), 3)).toBe(countdown(beta, inner));
  });

  it("falls back to towers and symbols", () => {
    expect(H(w(nat(3)), 10)).toMatch(/^10↑↑1[01]\.\d\d$/);
    expect(H(w(nat(3), 2), 10)).toMatch(/^f_3\(10↑↑/);
    expect(H(add(w(add(OMEGA, ONE)), nat(1)), 6)).toBe("f_ω+1(7)");
  });
});

describe("opponent rules", () => {
  const hydra = fromInt(1234, 10);

  it("reads the hydra in base c under Volley, the slow-growing value", () => {
    const s = battle({ volley: true }, fighter(hydra, 0, { kind: "const", c: 10 }), LADDER);
    expect(strengthText(s)).toBe(evalAt(hydra, 10).toLocaleString("en-US"));
    expect(strengthText(battle({ volley: true }, fighter(w(nat(2)), 7, { kind: "lin" }), LADDER))).toBe("56");
    expect(bigText(slow(w(w(OMEGA)), 3))).toBe((3 ** 27).toLocaleString("en-US"));
  });

  it("starts Lull at 1, sums the root necks, and ignores the starting counter", () => {
    const a = add(w(ONE, 3), nat(2));
    expect(strengthText(battle({ lull: true }, fighter(a, 3, { kind: "lin" }), LADDER))).toBe("6");
    expect(strengthText(battle({ lull: true }, fighter(a, 30, { kind: "lin" }), LADDER))).toBe("6");
    expect(strengthText(battle({}, fighter(add(w(nat(2)), OMEGA), 3, { kind: "lin" }), LADDER))).toBe("384");
  });

  it("strips one tower level under Torch", () => {
    const s = battle({ torch: true }, fighter(w(w(nat(2))), 3, { kind: "lin" }), LADDER);
    expect(strengthText(s)).toBe(String(3 * 2 ** 3 + 1));
  });

  it("drops one owned rung under Drain", () => {
    const a = w(nat(2));
    expect(strengthText(battle({ drain: true }, fighter(a, 3, { kind: "lin" }), LADDER))).toBe("103");
    expect(strengthText(battle({ drain: true }, fighter(a, 3, { kind: "exp" }), LADDER))).toBe("24");
    expect(strengthText(battle({ drain: true }, fighter(a, 3, { kind: "const", c: 2 }), LADDER))).toBe("4");
  });

  it("makes n beat 2ⁿ against Drain and Volley together", () => {
    const ladder: Regrowth[] = [{ kind: "const", c: 1e10 }, { kind: "lin" }, { kind: "exp" }];
    const a = w(w(nat(2)));
    const lin = battle({ drain: true, volley: true }, fighter(a, 10, { kind: "lin" }), ladder);
    const exp = battle({ drain: true, volley: true }, fighter(a, 10, { kind: "exp" }), ladder);
    expect(cmpStrength(exp, lin)).toBeLessThan(0);
  });

  it("orders strengths across kinds", () => {
    const num = battle({}, fighter(w(nat(3)), 10, { kind: "lin" }), LADDER);
    const fgh = battle({}, fighter(w(OMEGA), 10, { kind: "lin" }), LADDER);
    const psi = battle({}, termFighter(psiTerm(4e270), 3, { kind: "lin" }), LADDER);
    expect(cmpStrength(num, fgh)).toBeLessThan(0);
    expect(cmpStrength(fgh, psi)).toBeLessThan(0);
    expect(cmpStrength(fgh, fgh)).toBe(0);
  });

  it("raises low hydras with exponential regrowth", () => {
    const lin = battle({}, fighter(w(nat(2)), 5, { kind: "lin" }), LADDER);
    const exp = battle({}, fighter(w(nat(2)), 5, { kind: "exp" }), LADDER);
    expect(cmpStrength(lin, exp)).toBeLessThan(0);
  });
});

describe("battle playback", () => {
  const sets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { lull: true, torch: true }];
  const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 3 }, { kind: "lin" }];
  it("ends at the evaluated count under every rule set", () => {
    for (const rules of sets) {
      for (const regrowth of regrowths) {
        for (const [n, base] of [[23, 10], [111, 10], [100, 10], [120, 10]]) {
          const f = prepare(rules, fighter(fromInt(n, base), 3, regrowth), []);
          const r = evaluate(rules, f);
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          for (let i = 0; i < 1e5 && b.ord.length > 0; i++) b = strike(b, rules, regrowth, f.n0, i % 3 === 0 ? 1 : 7);
          expect(b.ord.length).toBe(0);
          expect(r.kind === "num" ? r.mag.toNumber() : NaN).toBe(shown(b, rules, f.n0).toNumber());
        }
      }
    }
  });

  it("unfolds in snapshots to the same count", () => {
    const unfold = new Unfold();
    for (const rules of sets) {
      for (const regrowth of regrowths) {
        for (const [n, base] of [[23, 10], [111, 10], [100, 10], [120, 10], [1203, 10]]) {
          const f = prepare(rules, fighter(fromInt(n, base), 3, regrowth), []);
          const r = evaluate(rules, f);
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          let beats = 0;
          unfold.reset();
          for (; beats < 2000 && b.ord.length > 0; beats++) b = unfold.step(b, rules, regrowth, f.n0);
          expect(b.ord.length).toBe(0);
          expect(beats).toBeLessThan(120);
          if (r.kind === "num" && r.mag.lt(2 ** 53)) expect(shown(b, rules, f.n0).toNumber()).toBe(r.mag.toNumber());
        }
      }
    }
  });

  it("keeps an exact rising count past doubles and ends at the evaluated count", () => {
    const unfold = new Unfold();
    const growing: Regrowth[] = [{ kind: "const", c: 10 }, { kind: "lin" }, { kind: "exp" }];
    for (const rules of sets) {
      for (const regrowth of growing) {
        for (const tempo of [PACED, BRISK, LITERAL] as const) {
          const f = prepare(rules, fighter(fromInt(159632, 5), 7, regrowth), []);
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          let last = tally(rules, f, b)!;
          let beats = 0;
          unfold.reset();
          for (; beats < 400 && b.ord.length > 0; beats++) {
            b = unfold.step(b, rules, regrowth, f.n0, tempo === LITERAL && beats >= 9 ? PACED : tempo);
            const now = tally(rules, f, b);
            expect(now).not.toBeNull();
            expect(cmpStrength(last, now!)).toBeLessThanOrEqual(0);
            last = now!;
          }
          expect(b.ord.length).toBe(0);
          expect(beats).toBeLessThan(tempo === BRISK ? 12 : 240);
          expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
        }
      }
    }
  });

  it("bursts astronomical necks, sweeps huge runs, and eases down for the final blows", () => {
    const f = fighter(add(w(nat(4)), w(nat(3))), 10, { kind: "lin" });
    let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    const u = new Unfold();
    let sawAstro = false;
    let sawEase = false;
    let beats = 0;
    for (; beats < 80 && b.ord.length > 0; beats++) {
      if (windingDown(b, {}, f.regrowth, f.n0)) sawEase = true;
      b = u.step(b, {}, f.regrowth, f.n0, PACED);
      if (b.base) sawAstro = true;
      expect(tally({}, f, b)).not.toBeNull();
    }
    expect([b.ord.length, sawAstro]).toEqual([0, true]);
    expect(beats).toBeLessThan(30);
    expect(sawEase).toBe(true);

    const small = fighter(w(ONE), 20, { kind: "const", c: 20 });
    let sb: Battle = { ord: small.ord, n: new Decimal(20), regrew: 0, gain: new Decimal(0), mark: null };
    u.reset();
    sb = u.step(sb, {}, small.regrowth, 20, PACED);
    expect(sb.ord).toEqual([{ exp: [], coef: 20 }]);
    expect(windingDown(sb, {}, small.regrowth, 20)).toBe(true);
    sb = u.step(sb, {}, small.regrowth, 20, PACED);
    expect(sb.ord).toEqual([{ exp: [], coef: 5 }]);
    for (let left = 4; left >= 0; left--) {
      sb = u.step(sb, {}, small.regrowth, 20, PACED);
      expect(sb.ord.length ? sb.ord[0].coef : 0).toBe(left);
    }
  });

  it("turns calm at any beat, keeps the count rising, and ends at the evaluated count", () => {
    const calmSets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }];
    for (const rules of calmSets) {
      for (const [n, base, regrowth] of [[159632, 5, { kind: "lin" }], [3 ** 27 - 1, 3, { kind: "exp" }]] as const) {
        for (const crazy of [0, 12, 40]) {
          const f = prepare(rules, fighter(fromInt(n, base), 7, regrowth), []);
          const u = new Unfold();
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          let last = tally(rules, f, b)!;
          let calm = 0;
          for (let beat = 0; beat < 400 && b.ord.length > 0; beat++) {
            const late = beat >= crazy;
            if (late) calm++;
            b = u.step(b, rules, f.regrowth, f.n0, PACED, late);
            const now = tally(rules, f, b)!;
            expect(cmpStrength(last, now)).toBeLessThanOrEqual(0);
            last = now;
          }
          expect(b.ord.length).toBe(0);
          expect(calm).toBeLessThanOrEqual(22);
          expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
        }
      }
    }
  });

  it("avoids large finite-tail stalls and finishes calm wind-down for 10¹⁰ steady regrowth", () => {
    const steady: Regrowth = { kind: "const", c: 1e10 };
    for (const rules of [{ volley: true }, { torch: true }, { drain: true }] as Rules[]) {
      const f = prepare(rules, fighter(fromInt(1e12, 5), 5, steady), []);
      const u = new Unfold();
      let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
      let prev = "";
      let calm = 0;
      for (let beat = 0; beat < 80 && b.ord.length > 0; beat++) {
        const late = beat >= 25;
        if (late) calm++;
        b = u.step(b, rules, f.regrowth, f.n0, beat < 4 ? LITERAL : PACED, late);
        const sig = b.ord.map((t) => `${t.coef}:${t.exp.length}`).join(",");
        if (beat >= 4 && !late && prev === sig && b.ord.length > 1) {
          let streak = 1;
          while (streak < 4 && b.ord.length > 0) {
            b = u.step(b, rules, f.regrowth, f.n0, PACED, false);
            if (b.ord.map((t) => `${t.coef}:${t.exp.length}`).join(",") !== sig) break;
            streak++;
          }
          expect(streak).toBeLessThan(4);
        }
        prev = sig;
      }
      expect(b.ord.length).toBe(0);
      expect(calm).toBeLessThanOrEqual(22);
      expect(strengthText(tally(rules, f, b)!)).toBe(strengthText(evaluate(rules, f)));
    }
  });
});

describe("winning blow", () => {
  it("finds the exact state at every count that single blows pass through", () => {
    const sets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { lull: true, torch: true }];
    const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 20 }, { kind: "lin" }];
    for (const rules of sets) {
      for (const regrowth of regrowths) {
        const f = prepare(rules, fighter(fromInt(121, 10), 3, regrowth), []);
        const start: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
        let b = start;
        for (let blows = 0; blows < 3000 && b.ord.length > 0; blows++) {
          const next = strike(b, rules, regrowth, f.n0, 1);
          const total = shown(next, rules, f.n0);
          if (total.gt(shown(b, rules, f.n0))) {
            const found = seek(start, rules, regrowth, f.n0, total);
            expect(found && shown(found, rules, f.n0).eq(total)).toBe(true);
            expect(found && toText(found.ord)).toBe(toText(next.ord));
          }
          b = next;
        }
      }
    }
  });
});

describe("Buchholz duels", () => {
  const { big, psi, nat: bnat } = Bu;
  const eps0 = psi(0, big(1));
  const gamma0 = psi(0, psi(1, psi(1, big(1))));
  const lin: Regrowth = { kind: "lin" };
  const play = (term: Bu.B, rules: Rules, regrowth: Regrowth, n0: number): number => {
    let b: TermBattle = { term, n: n0, regrew: 0, gain: 0, mark: null };
    for (let i = 0; i < 1e5 && b.term.length > 0; i++) b = strikeTerm(b, rules, regrowth, n0, 1e9);
    expect(b.term.length).toBe(0);
    return shownTerm(b, rules, n0);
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

  it("counts H_T from 1 and 2 per root neck under Lull", () => {
    expect(play(eps0, {}, lin, 1)).toBe(2);
    for (const t of [eps0, gamma0, psiTerm(BHO)]) {
      expect(play(t, { lull: true }, lin, 1)).toBe(2);
      expect(strengthText(battle({ lull: true }, termFighter(t, 9, lin), LADDER))).toBe("2");
    }
  });

  it("lowers Ω₂ necks under Drain and ranks G one cardinal level lower past the BHO", () => {
    const bho = termFighter(psiTerm(BHO), 3, { kind: "exp" });
    expect(prepare({ drain: true }, bho, LADDER).term).toEqual(eps0);
    const h = battle({}, termFighter(eps0, 3, lin), LADDER);
    const gBho = (c: number) => battle({}, termFighter(psiTerm(BHO), 3, { kind: "const", c }), LADDER);
    expect([cmpStrength(gBho(1e10), h), cmpStrength(gBho(2), h)]).toEqual([1, -1]);
    expect(cmpStrength(battle({ volley: true }, bho, LADDER), battle({}, bho, LADDER))).toBeLessThan(0);
    expect(strengthText(battle({ drain: true }, bho, LADDER))).toBe("H_ψ(Ω)(3)");
  });

  it("clears huge Buchholz sibling runs without stalling on one multiplier", () => {
    let b: TermBattle = { term: psi(0, Bu.add(big(1), bnat(1))), n: 1000, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    let changed = 0;
    let prev = Bu.termHtml(b.term);
    for (let i = 0; i < 10 && b.term.length > 0; i++) {
      b = u.step(b, {}, { kind: "const", c: 1e6 }, 1000, false);
      const now = Bu.termHtml(b.term);
      if (now !== prev) changed++;
      prev = now;
    }
    expect(changed).toBeGreaterThanOrEqual(4);
  });

  it("unfolds ε₀ without repeats, then calms down to the final bare heads", () => {
    let b: TermBattle = { term: eps0, n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      b = u.step(b, {}, lin, 10, i < 4);
      const sig = Bu.termHtml(b.term);
      expect(seen.has(sig)).toBe(false);
      seen.add(sig);
    }
    const heads: number[] = [];
    let calm = 0;
    for (; calm < 30 && b.term.length > 0; calm++) {
      b = u.step(b, {}, lin, 10, false, true);
      if (termDepth(b.term) === 1) heads.push(b.term[0].n);
    }
    expect(b.term.length).toBe(0);
    expect(calm).toBeLessThanOrEqual(16);
    expect(heads).toEqual([5, 4, 3, 2, 1]);
  });

  it("counts exact strikes only, then holds the count through shortcuts and the calm", () => {
    let b: TermBattle = { term: Bu.add(eps0, bnat(3)), n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const counts: number[] = [];
    for (let i = 0; i < 80 && b.term.length > 0; i++) {
      b = u.step(b, {}, lin, 10, i < 4, i >= 40);
      counts.push(shownTerm(b, {}, 10));
    }
    expect(b.term.length).toBe(0);
    expect(counts.slice(0, 3)).toEqual([11, 12, 13]);
    expect(new Set(counts.slice(3))).toEqual(new Set([13]));
  });

  it("unfolds deep Buchholz terms without cleaving loops or two-beat oscillations", () => {
    const cases: [Bu.B, Rules, Regrowth, number][] = [
      [psiTerm(3.5515531597201663e275), {}, lin, 35],
      [psiTerm(3.5515531597201663e275), {}, { kind: "exp" }, 35],
      [psiTerm(BHO), { volley: true }, { kind: "exp" }, 35],
    ];
    for (const [term, rules, regrowth, n0] of cases) {
      let b: TermBattle = { term, n: n0, regrew: 0, gain: 0, mark: null };
      const u = new TermUnfold();
      const seen = new Set<string>();
      const depths: number[] = [];
      for (let i = 0; i < 40 && b.term.length > 0; i++) {
        b = u.step(b, rules, regrowth, n0, i < 4);
        const sig = Bu.termHtml(b.term);
        expect(seen.has(sig)).toBe(false);
        seen.add(sig);
        depths.push(termDepth(b.term));
      }
      expect(new Set(depths.slice(4)).size).toBeGreaterThanOrEqual(3);
    }
  });
});
