import { describe, expect, it } from "vitest";
import { OMEGA, ONE, type Ord, ZERO, add, cmp, evalAt, fromInt, fund, nat, omegaPow, toText } from "../../src/math/ordinal";

const w = (e: Ord, c = 1) => omegaPow(e, c);

describe("CNF ordinals", () => {
  it("orders by leading exponent, then coefficient, then tail", () => {
    const list = [ZERO, ONE, nat(5), OMEGA, add(OMEGA, ONE), w(ONE, 2), w(nat(2)), w(OMEGA), w(w(OMEGA))];
    for (let i = 0; i < list.length; i++)
      for (let j = 0; j < list.length; j++) expect(Math.sign(cmp(list[i], list[j]))).toBe(Math.sign(i - j));
  });

  it("absorbs smaller terms on the left of a sum", () => {
    expect(toText(add(nat(3), OMEGA))).toBe("ω");
    expect(toText(add(OMEGA, OMEGA))).toBe("ω·2");
    expect(toText(add(w(nat(2)), add(OMEGA, nat(3))))).toBe("ω^2+ω+3");
  });

  it("reads hereditary base-b integers", () => {
    expect(toText(fromInt(100, 10))).toBe("ω^2");
    expect(toText(fromInt(3 ** 27, 3))).toBe("ω^(ω^ω)");
    expect(toText(fromInt(4 ** 16, 4))).toBe("ω^(ω^2)");
    expect(toText(fromInt(1234, 10))).toBe("ω^3+ω^2·2+ω·3+4");
    for (const n of [0, 1, 9, 10, 99, 12345, 3 ** 20 + 17]) expect(evalAt(fromInt(n, 7), 7)).toBe(n);
    expect(evalAt(fromInt(4 ** 16, 4), 10)).toBe(1e100);
  });

  it("follows Wainer fundamental sequences", () => {
    expect(toText(fund(OMEGA, 5))).toBe("5");
    expect(toText(fund(w(nat(2)), 3))).toBe("ω·3");
    expect(toText(fund(w(w(nat(2))), 3))).toBe("ω^(ω·3)");
    expect(toText(fund(add(w(OMEGA), w(ONE, 2)), 4))).toBe("ω^ω+ω+4");
    expect(toText(fund(w(OMEGA), 3))).toBe("ω^3");
  });
});
