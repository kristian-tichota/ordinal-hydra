import { describe, expect, it } from "vitest";
import { termHtml } from "../../src/math/buchholz";
import { ordOf, parse, termOf } from "../../src/math/cut";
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
