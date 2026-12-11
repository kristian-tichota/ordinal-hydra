import { describe, expect, it } from "vitest";
import * as Bu from "../../src/math/buchholz";
import { slowKey } from "../../src/math/battle";
import { OmegaNum } from "../../src/math/hyper";
import { BHO, MARKS, type PNode, PSI_START, VERSE_LEVEL_TERMS, VERSE_TOP, markValue, psiHtml, psiTerm, psiTree, verseCapTerm, verseTerm } from "../../src/math/psi";

const strip = (s: string) => s.replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")").replace(/<[^>]+>/g, "");
const shape = (n: PNode): string => `${["0", "Ω", "Ω₂"][n.label]}${(n.copies ?? 1) > 1 ? `×${n.copies}` : ""}[${n.kids.map(shape).join("")}]`;
const { ONE, big, psi, nat, add, mul, omegaPow, log } = Bu;
const W = big(1);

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
    const nested = (ks: number[]) => ks.reduce((a, k) => a + PSI_START * 3 ** k, 0);
    const depth = (ord: number) => psiHtml(ord).split("ψ(").length - 1;
    expect(depth(nested([24, 20, 16, 12, 8, 5, 2, 0]))).toBe(7);
    expect(psiHtml(nested([24, 20, 16, 12, 8, 5, 2]))).not.toBe(psiHtml(nested([24, 20, 16, 12, 8, 5, 1])));
  });

  it("draws Buchholz hydras", () => {
    expect(shape(psiTree(4e270))).toBe("0[0[Ω[]]]");
    expect(shape(psiTree(1.2e271))).toBe("0[0[Ω[Ω[]]]]");
    expect(shape(psiTree(PSI_START * 27))).toBe("0[0[Ω[Ω[Ω[]]]]]");
    expect(shape(psiTree(8e270))).toBe("0[0[Ω[0[Ω[]]]]]");
    expect(shape(psiTree(BHO))).toBe("0[0[Ω₂[]]]");
  });

  it("hides remainders below a floor", () => {
    const mark = PSI_START * 3 ** 20;
    const ord = mark + PSI_START * 3 ** 12 + PSI_START * 9;
    expect(shape(psiTree(ord, Math.log10(PSI_START * 3 ** 30)))).toBe(shape(psiTree(mark)));
    expect(shape(psiTree(ord, Math.log10(PSI_START * 3 ** 11)))).toBe(shape(psiTree(mark + PSI_START * 3 ** 12)));
    expect(shape(psiTree(ord, 0))).toBe(shape(psiTree(ord)));
    expect(shape(psiTree(BHO * 2.5, Math.log10(BHO) + 2))).toBe(shape(psiTree(BHO * 2)));
    expect(shape(psiTree(BHO * 2.5, 0))).toBe(shape(psiTree(BHO * 2.5)));
  });

  it("keeps the slow-growing rank monotone over the marks", () => {
    let prev = slowKey(psiTerm(PSI_START));
    for (let k = 1; k <= 40; k++) {
      const next = slowKey(psiTerm(PSI_START * 3 ** k));
      expect(Bu.cmp(prev, next)).toBeLessThanOrEqual(0);
      prev = next;
    }
    for (const L of [2, 3, 6, 10, 15, 20, 28, 44, 57]) {
      const next = slowKey(psiTerm(BHO * L));
      expect(Bu.cmp(prev, next)).toBeLessThan(0);
      prev = next;
    }
  });

  it("computes Buchholz terms", () => {
    const omega = psi(0, ONE);
    const eps0 = psi(0, W);
    expect(omegaPow(ONE)).toEqual(omega);
    expect(omegaPow(W)).toEqual(W);
    expect(omegaPow(eps0)).toEqual(eps0);
    expect(mul(omega, omega)).toEqual(psi(0, nat(2)));
    expect(mul(W, omega)).toEqual(psi(1, ONE));
    expect(mul(W, W)).toEqual(psi(1, W));
    expect(mul(eps0, omega)).toEqual(psi(0, add(W, ONE)));
    expect(mul(big(2), W)).toEqual(psi(2, W));
    expect(add(ONE, omega)).toEqual(omega);
    expect(Bu.cmp(add(omega, ONE), omega)).toBeGreaterThan(0);
    for (const t of [omega, eps0, psi(0, add(W, ONE)), psi(1, ONE), psi(1, W), psi(1, big(2)), psi(0, big(2))]) expect(omegaPow(log(t[0]))).toEqual(t);
    expect(Bu.normal(psi(0, add(W, psi(0, add(W, ONE)))))).toBe(true);
    expect(Bu.normal(psi(0, eps0))).toBe(false);
    expect(Bu.normal(psi(1, psi(1, big(2))))).toBe(false);
  });

  it("draws exact Buchholz hydras past the BHO, ordered and in normal form", () => {
    expect(shape(psiTree(BHO * 2))).toBe("0[0[Ω₂[Ω[]]Ω[Ω₂[Ω[]]]]]");
    let prev = psiTerm(BHO * (1 - 1e-6));
    for (let i = 0; i <= 3000; i++) {
      const next = psiTerm(BHO * (1 + i * 0.25));
      expect(Bu.normal(next)).toBe(true);
      expect(Bu.cmp(prev, next)).toBeLessThanOrEqual(0);
      prev = next;
    }
  });

  it("labels ordinals past the BHO with Ordinal Markup's marks, holding at the last one", () => {
    const plain = (x: number) => psiHtml(BHO * x).replace(/<\/?su[pb]>/g, "");
    expect([plain(1), plain(2), plain(86)]).toEqual(["BHO", "ψ(Ω2Ω+ψ1(Ω2Ω))", "ψ(Ω2Ω+ψ1(Ω2Ω+ψ1(Ω2Ω)))"]);
    expect(plain(1e6)).toBe(plain(721.95));
  });

  it("writes the Incrementyverse ordinal as Ordinal Markup does, rising to ψ(Ω₂Ω2) and Ω", () => {
    const text = (x: number | string | OmegaNum) => strip(Bu.termHtml(verseTerm(x instanceof OmegaNum ? x : new OmegaNum(x))));
    expect([text(0), text(12), text(40)]).toEqual(["1", "ψ(Ω)", "ψ(Ω^(2)+1)"]);
    expect(text("1e1000")).toBe("ψ(Ω2Ω+ψ1(Ω2Ω+ψ1(Ω2Ω+Ω^(2))))");
    expect([text(VERSE_TOP.mul(4)), text(Infinity)]).toEqual(["ψ(Ω2Ω2)", "Ω"]);
    const xs = [0, 4, 40, 4 * 3 ** 26, "1e1000", "1e24520", "ee1001493", "ee10008634235", "eee12", VERSE_TOP.mul(4)];
    const terms = xs.map((x) => verseTerm(x instanceof OmegaNum ? x : new OmegaNum(x)));
    for (let i = 1; i < terms.length; i++) expect(Bu.cmp(terms[i], terms[i - 1])).toBeGreaterThan(0);
  });

  it("names the Incrementyverse cap and the marks past Ordinal Level 154", () => {
    const cap = (l: number | string) => strip(Bu.termHtml(verseCapTerm(new OmegaNum(l))));
    expect([cap(251), cap(500), cap("10^^100")]).toEqual(["ψ(Ω2Ω+ψ1(Ω2Ω+ψ1(Ω2Ω+Ω)))", "ψ(Ω2Ω+ψ1(Ω2Ω+ψ1(Ω2Ω+Ω2)))", "ψ(Ω2Ω2)"]);
    expect(VERSE_LEVEL_TERMS.map((t) => strip(Bu.termHtml(t)))).toEqual(["ψ(Ω2Ω2)", "Ω"]);
  });
});
