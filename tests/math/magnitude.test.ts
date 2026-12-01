import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { addInPlace, bigText, log10Of, numText, powBig } from "../../src/math/magnitude";

function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const fields = (d: Decimal): number[] => [d.sign, d.layer, d.mag];

describe("magnitude", () => {
  it("adds in place exactly as Decimal.add does from 9e15 on", () => {
    const rand = seeded(7);
    for (let i = 0; i < 20000; i++) {
      const a = Decimal.pow10(15.96 + rand() * 400);
      const x = i % 7 === 0 ? 1 : Math.pow(10, rand() * 320 - 10);
      const want = a.add(x);
      const got = addInPlace(new Decimal(a), x);
      expect(fields(got)).toEqual(fields(want));
    }
  });

  it("covers equal magnitudes and the last significant digit", () => {
    for (const [a, x] of [[1e20, 1e20], [1e20, 1e3], [1e20, 1e2], [1e40, 1e23], [1e40, 1e22], [9e15, 1], [1e300, 1e300]]) {
      expect(fields(addInPlace(new Decimal(a), x))).toEqual(fields(new Decimal(a).add(x)));
    }
  });

  it("sums as doubles below 9e15 and keeps the Decimal", () => {
    const a = new Decimal(5e15);
    expect(addInPlace(a, 2e23)).toBe(a);
    expect(fields(a)).toEqual(fields(new Decimal(5e15 + 2e23)));
  });

  it("reads log10 without allocating and raises exactly in range", () => {
    expect([log10Of(new Decimal(1000)), log10Of(new Decimal("1e500")), log10Of(new Decimal(0))]).toEqual([3, 500, -Infinity]);
    expect(powBig(10, 5).toNumber()).toBe(1e5);
    expect(powBig(10, 400).eq(Decimal.pow10(400))).toBe(true);
  });

  it("carries a mantissa that rounds up to ten", () => {
    expect(numText(9.999e25)).toBe("1.00×10^26");
    expect(bigText(new Decimal("9.999e400"))).toBe("1.00×10^401");
  });
});
