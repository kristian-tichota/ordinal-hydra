import { describe, expect, it } from "vitest";
import { cmp } from "../../src/math/ordinal";
import { BHO, MARKS, type PNode, PSI_START, markValue, psiHtml, psiTree, slowIndex } from "../../src/math/psi";

const strip = (s: string) => s.replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")").replace(/<[^>]+>/g, "");
const shape = (n: PNode): string => `${"0Ωε"[n.label]}[${n.kids.map(shape).join("")}]`;

describe("post-epsilon ordinals", () => {
  it("has 41 marks with 26 coefficient marks", () => {
    expect(MARKS.length).toBe(41);
    expect(MARKS.filter((m) => m.hole === "coef").length).toBe(26);
    expect(markValue(3)).toBe(PSI_START * 27);
    expect(markValue(4)).toBe(PSI_START * 81);
    expect(markValue(6)).toBe(PSI_START * 3 ** 7);
    expect(markValue(27)).toBe(BHO);
  });

  it("labels the scale", () => {
    expect(strip(psiHtml(4e270))).toBe("ψ(Ω)");
    expect(strip(psiHtml(5e270))).toBe("ψ(Ω·ω)");
    expect(strip(psiHtml(8e270))).toBe("ψ(Ω·ψ(Ω))");
    expect(strip(psiHtml(1.2e271))).toBe("ψ(Ω^(2))");
    expect(strip(psiHtml(PSI_START * 9))).toBe("ψ(Ω^(ω))");
    expect(strip(psiHtml(PSI_START * 27))).toBe("ψ(Ω^(Ω))");
    expect(strip(psiHtml(PSI_START * 3 ** 24))).toBe("ψ(Ω^(Ω^(2)+Ω·ω))");
    expect(psiHtml(BHO)).toBe("BHO");
  });

  it("draws Buchholz hydras", () => {
    expect(shape(psiTree(4e270))).toBe("0[0[Ω[]]]");
    expect(shape(psiTree(1.2e271))).toBe("0[0[Ω[Ω[]]]]");
    expect(shape(psiTree(PSI_START * 27))).toBe("0[0[Ω[Ω[Ω[]]]]]");
    expect(shape(psiTree(8e270))).toBe("0[0[Ω[0[Ω[]]]]]");
    expect(shape(psiTree(BHO))).toBe("0[0[ε[]]]");
  });

  it("keeps the slow-growing index monotone", () => {
    for (let k = 1; k <= 40; k++) expect(cmp(slowIndex(PSI_START * 3 ** (k - 1)), slowIndex(PSI_START * 3 ** k))).toBeLessThanOrEqual(0);
  });

  it("labels ordinals past the BHO with Ordinal Markup's marks", () => {
    const plain = (x: number) => psiHtml(BHO * x).replace(/<\/?su[pb]>/g, "");
    expect([plain(1), plain(2), plain(86), plain(1e6)]).toEqual(["BHO", "ψ(Ω2Ω+ψ1(Ω2Ω))", "ψ(Ω2Ω+ψ1(Ω2Ω+ψ1(Ω2Ω)))", "Hacker Alert "]);
  });
});
