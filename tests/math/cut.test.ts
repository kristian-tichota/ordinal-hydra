import { describe, expect, it } from "vitest";
import { termHtml } from "../../src/math/buchholz";
import { headIds } from "../../src/game/story";
import { chainTo, cut, ordOf, parse, stack, termOf } from "../../src/math/cut";
import { toHtml } from "../../src/math/ordinal";

const cnf = (spec: string): string => toHtml(ordOf(parse(spec)), 99);
const psi = (spec: string, depth?: number): string => termHtml(termOf(parse(spec)), depth);

describe("hydra terms", () => {
  it("reads a plain hydra as its Kirby–Paris ordinal in Cantor normal form", () => {
    expect(cnf("0(00)0")).toBe("ω<sup>2</sup>+1");
    expect(cnf("0(0)0(0)0(0)")).toBe("ω3");
    expect(cnf("0(0(0)0)")).toBe("ω<sup>ω+1</sup>");
    expect(cnf("0(0(0(0)))")).toBe("ω<sup>ω<sup>ω</sup></sup>");
  });

  it("gives a plain hydra the same Buchholz term as its Cantor normal form", () => {
    for (const spec of ["0(00)0", "0(0)0(0)0(0)", "0(0(00)0(0))0(0)0", "0(0(0(0)))"]) expect(psi(spec)).toBe(cnf(spec));
  });

  it("reads labelled hydras as Buchholz ψ terms", () => {
    expect(psi("0(1)")).toBe("ψ(Ω)");
    expect(psi("0(1)0(0)")).toBe("ψ(Ω)+ω");
    expect(psi("0(1(1(1)))")).toBe("ψ(Ω<sup>Ω</sup>)");
    expect(psi("0(2)")).toBe("ψ(Ω<sub>2</sub>)");
    expect(psi("0(2(1))")).toBe("ψ(Ω<sub>2</sub>Ω)");
  });

  it("abbreviates slots nested past a depth", () => {
    expect(psi("0(1(1))", 2)).toBe("ψ(Ω<sup>…</sup>)");
    expect(psi("0(1(1))")).toBe("ψ(Ω<sup>2</sup>)");
  });
});

describe("stacked index cuts", () => {
  it("keep the cut head in place and grow copies on it, ending as the standard cut", () => {
    for (const spec of ["0(1)", "0(0(0)1)", "0(1(1))", "0(0(0)2)", "0(2(1))", "0(0(1(0)1))"]) {
      const root = parse(spec);
      for (const id of headIds(root)) {
        const chain = chainTo(root, id)!;
        if (chain.at(-1)!.label === 0 || chain.length < 3) continue;
        for (const r of [0, 1, 3]) {
          const s = stack(chain, r);
          expect(s.stages.at(-1)!.key, `${spec} ×${r}`).toBe(cut(chain, r).stages.at(-1)!.key);
          expect([s.stages.length, s.spots!.length]).toEqual([r + 1, r + 1]);
          for (const st of s.stages) expect(chainTo(st, id)!.length).toBe(chain.length);
        }
      }
    }
  });
});
