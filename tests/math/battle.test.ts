import { describe, expect, it } from "vitest";
import { type Battle, type Fighter, type Regrowth, type Style, cmpStrength, duel, hardy, shown, slow, strengthText, strike } from "../../src/math/battle";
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

describe("opponent styles", () => {
  const hydra = fromInt(1234, 10);

  it("gives Apollo the slow-growing value, equal to the weight at regrowth 10", () => {
    const s = duel("apollo", fighter(hydra, 0, { kind: "const", c: 10 }), LADDER);
    expect(strengthText(s)).toBe(evalAt(hydra, 10).toLocaleString("en-US"));
    expect(strengthText(duel("apollo", fighter(w(nat(2)), 7, { kind: "lin" }), LADDER))).toBe("56");
    expect(bigText(slow(w(w(OMEGA)), 3))).toBe((3 ** 27).toLocaleString("en-US"));
  });

  it("sums necks for Orpheus instead of composing them", () => {
    const two = add(w(nat(2)), OMEGA);
    expect(strengthText(duel("orpheus", fighter(two, 3, { kind: "lin" }), LADDER))).toBe(String(3 + 21 + 3));
    expect(strengthText(duel("hercules", fighter(two, 3, { kind: "lin" }), LADDER))).toBe("384");
  });

  it("strips one tower level for Iolaus", () => {
    const s = duel("iolaus", fighter(w(w(nat(2))), 3, { kind: "lin" }), LADDER);
    expect(strengthText(s)).toBe(String(3 * 2 ** 3 + 1));
  });

  it("drops Medea one rung on the regrowth ladder", () => {
    const a = w(nat(2));
    expect(strengthText(duel("medea", fighter(a, 3, { kind: "lin" }), LADDER))).toBe("103");
    expect(strengthText(duel("medea", fighter(a, 3, { kind: "exp" }), LADDER))).toBe("24");
    expect(strengthText(duel("medea", fighter(a, 3, { kind: "const", c: 2 }), LADDER))).toBe("4");
  });

  it("orders strengths across kinds", () => {
    const num = duel("hercules", fighter(w(nat(3)), 10, { kind: "lin" }), LADDER);
    const fgh = duel("hercules", fighter(w(OMEGA), 10, { kind: "lin" }), LADDER);
    const psi = duel("hercules", { ord: [], psi: 4e270, n0: 3, regrowth: { kind: "lin" } }, LADDER);
    expect(cmpStrength(num, fgh)).toBeLessThan(0);
    expect(cmpStrength(fgh, psi)).toBeLessThan(0);
    expect(cmpStrength(fgh, fgh)).toBe(0);
  });

  it("raises low hydras with exponential regrowth", () => {
    const lin = duel("hercules", fighter(w(nat(2)), 5, { kind: "lin" }), LADDER);
    const exp = duel("hercules", fighter(w(nat(2)), 5, { kind: "exp" }), LADDER);
    expect(cmpStrength(lin, exp)).toBeLessThan(0);
  });
});

describe("battle playback", () => {
  const styles: Style[] = ["hercules", "orpheus", "iolaus", "apollo"];
  const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 3 }, { kind: "lin" }];
  it("ends at the evaluated count for every style", () => {
    for (const style of styles) {
      for (const regrowth of regrowths) {
        for (const [n, base] of [[23, 10], [111, 10], [100, 10], [120, 10]]) {
          const ord = fromInt(n, base);
          const n0 = 3;
          const r = duel(style, { ord, psi: 0, n0, regrowth }, []);
          let b: Battle = { ord, n: n0, regrew: 0, gain: 0, mark: null };
          for (let i = 0; i < 1e5 && b.ord.length > 0; i++) b = strike(b, style, regrowth, n0, i % 3 === 0 ? 1 : 7);
          expect(b.ord.length).toBe(0);
          expect(r.kind === "num" ? r.mag.toNumber() : NaN).toBe(shown(b, style, n0));
        }
      }
    }
  });
});
