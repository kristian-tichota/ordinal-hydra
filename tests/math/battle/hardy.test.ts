import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { hardy, slow } from "../../../src/math/battle/hardy";
import { strengthText } from "../../../src/math/battle/strength";
import { bigText } from "../../../src/math/magnitude";
import { OMEGA, ONE, type Ord, add, fund, isSucc, isZero, nat, pred } from "../../../src/math/ordinal";
import { w } from "./fighters";

const H = (a: Ord, n: number) => strengthText(hardy(a, new Decimal(n)));

/** Steps H_α(n) down to H_0: successors raise n, limits take the n-th fundamental term. */
function countdown(a: Ord, n: number): number {
  while (!isZero(a)) {
    if (isSucc(a)) {
      a = pred(a);
      n++;
    } else a = fund(a, n);
  }
  return n;
}

describe("Hardy battle count", () => {
  it("matches closed forms", () => {
    expect(H(OMEGA, 7)).toBe("14");
    expect(H(w(ONE, 2), 7)).toBe("28");
    expect(H(w(nat(2)), 10)).toBe("10,240");
    expect(H(w(nat(3)), 2)).toBe("2,048");
    expect(H(w(OMEGA), 2)).toBe("8");
  });

  it("equals the step-by-step countdown", () => {
    for (const [a, n] of [[add(w(nat(2)), nat(3)), 2], [w(ONE, 3), 5], [add(w(nat(2)), OMEGA), 2], [w(nat(3)), 1]] as [Ord, number][]) {
      expect(H(a, n)).toBe(countdown(a, n).toLocaleString("en-US"));
    }
  });

  it("falls back to towers and symbols", () => {
    expect(H(w(nat(3)), 10)).toMatch(/^10↑↑1[01]\.\d\d$/);
    expect(H(w(nat(3), 2), 10)).toMatch(/^f_3\(10↑↑/);
    expect(H(add(w(add(OMEGA, ONE)), nat(1)), 6)).toBe("f_ω+1(7)");
  });

  it("reads the slow-growing hierarchy", () => {
    expect(bigText(slow(w(w(OMEGA)), 3))).toBe((3 ** 27).toLocaleString("en-US"));
  });
});
