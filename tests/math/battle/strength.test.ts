import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { battle } from "../../../src/math/battle/evaluate";
import { cmpStrength } from "../../../src/math/battle/strength";
import { bigText } from "../../../src/math/magnitude";
import { OMEGA, nat } from "../../../src/math/ordinal";
import { psiTerm } from "../../../src/math/psi";
import { lin, mkFighter, mkTerm, w } from "./fighters";

describe("strength", () => {
  it("prints the readout ladder and keeps precision when a product overflows", () => {
    expect(bigText(new Decimal(1234567))).toBe("1,234,567");
    expect(bigText(new Decimal(4.21e87))).toBe("4.21×10^87");
    expect(bigText(Decimal.fromComponents(1, 2, 87.3))).toBe("10^10^87.3");
    expect(bigText(Decimal.fromComponents(1, 11, 2e9))).toMatch(/^10↑↑1[23]\.\d\d$/);
    expect(bigText(new Decimal(1e200).mul(1e200))).toBe("1.00×10^400");
    expect(bigText(Decimal.pow(2, 10240))).toBe("3.52×10^3082");
  });

  it("orders strengths across kinds", () => {
    const num = battle({}, mkFighter(w(nat(3)), 10, lin));
    const fgh = battle({}, mkFighter(w(OMEGA), 10, lin));
    const psi = battle({}, mkTerm(psiTerm(4e270), 3, lin));
    expect(cmpStrength(num, fgh)).toBeLessThan(0);
    expect(cmpStrength(fgh, psi)).toBeLessThan(0);
    expect(cmpStrength(fgh, fgh)).toBe(0);
  });
});
