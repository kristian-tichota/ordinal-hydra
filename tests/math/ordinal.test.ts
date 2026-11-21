import { describe, expect, it } from "vitest";
import { OMEGA, ONE, type Ord, type Tree, ZERO, add, chop, cmp, evalAt, fromInt, fromTree, fund, hydraStep, nat, omegaPow, toText, toTree } from "../../src/math/ordinal";

const path = (n: number): Tree => (n === 0 ? [] : [path(n - 1)]);
const leaves = (k: number): Tree => Array.from({ length: k }, () => []);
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

  it("maps trees to ordinals", () => {
    expect([1, 2, 3, 4].map((n) => toText(fromTree(path(n))))).toEqual(["1", "ω", "ω^ω", "ω^(ω^ω)"]);
    expect(toText(fromTree([leaves(4)]))).toBe("ω^4");
    expect(toText(fromTree([[], [[[], []]]]))).toBe("ω^(ω^2)+1");
    expect(cmp(fromTree(toTree(fromTree([[], [[[], []]]]))), fromTree([[], [[[], []]]]))).toBe(0);
  });

  it("grows strictly when a leaf is added anywhere", () => {
    const grow = (t: Tree, out: Tree[], rebuild: (s: Tree) => Tree) => {
      out.push(rebuild([...t, []]));
      t.forEach((kid, i) => grow(kid, out, (s) => rebuild(t.map((k, j) => (j === i ? s : k)))));
    };
    for (const n of [1, 7, 26, 100, 3000]) {
      const t = toTree(fromInt(n, 3));
      const grown: Tree[] = [];
      grow(t, grown, (s) => s);
      for (const g of grown) expect(cmp(fromTree(g), fromTree(t))).toBeGreaterThan(0);
    }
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

  it("matches the hydra picture of a limit step", () => {
    for (const n of [9, 27, 30, 81, 3 ** 9, 3 ** 27, 3 ** 9 + 3 ** 4]) {
      const a = fromInt(n, 3);
      for (const k of [1, 2, 5]) expect(cmp(fromTree(chop(toTree(a), k)), fund(a, k))).toBe(0);
    }
    expect(hydraStep(add(OMEGA, ONE), 4)).toEqual({ ord: OMEGA, n: 5 });
  });
});
