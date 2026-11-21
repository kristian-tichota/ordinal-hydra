import { describe, expect, it } from "vitest";
import { type Battle, type Fighter, type Regrowth, type Rules, battle, cmpStrength, evaluate, hardy, prepare, shown, slow, strengthText, strike } from "../../src/math/battle";
import Decimal from "break_eternity.js";
import { bigText } from "../../src/math/magnitude";
import { OMEGA, ONE, type Ord, add, evalAt, fromInt, hydraStep, isZero, nat, omegaPow } from "../../src/math/ordinal";

const LADDER: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 10 }, { kind: "lin" }, { kind: "exp" }];
const H = (a: Ord, n: number) => strengthText(hardy(a, new Decimal(n)));
const w = (e: Ord, c = 1) => omegaPow(e, c);
const fighter = (ord: Ord, n0: number, regrowth: Regrowth): Fighter => ({ ord, psi: 0, n0, regrowth });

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
    const psi = battle({}, { ord: [], psi: 4e270, n0: 3, regrowth: { kind: "lin" } }, LADDER);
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
          const f = prepare(rules, { ord: fromInt(n, base), psi: 0, n0: 3, regrowth }, []);
          const r = evaluate(rules, f);
          let b: Battle = { ord: f.ord, n: f.n0, regrew: 0, gain: 0, mark: null };
          for (let i = 0; i < 1e5 && b.ord.length > 0; i++) b = strike(b, rules, regrowth, f.n0, i % 3 === 0 ? 1 : 7);
          expect(b.ord.length).toBe(0);
          expect(r.kind === "num" ? r.mag.toNumber() : NaN).toBe(shown(b, rules, f.n0));
        }
      }
    }
  });
});
