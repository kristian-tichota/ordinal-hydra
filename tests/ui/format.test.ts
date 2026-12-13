import { describe, expect, it } from "vitest";
import { CHALLENGES, OMEGA_CHALLENGES } from "../../src/config";
import { OmegaNum } from "../../src/math/hyper";
import { BHO, PSI_START } from "../../src/math/psi";
import { TAB_ICON, challengeSvg, duration, gainHtml, omegaChallengeSvg, ordinalHtml, prose, shortHtml, shortText, speedHtml } from "../../src/ui/format";

describe("duration", () => {
  it("uses one unit chosen by size", () => {
    const seconds = [0, 89.2, 90, 5399, 5400, 172799, 172800, 3.15e7, 3.16e7];
    expect(seconds.map(duration)).toEqual(["0 s", "90 s", "2 min", "90 min", "1.5 h", "48.0 h", "2.0 d", "364.6 d", "1 y"]);
  });

  it("shows infinity for unreachable goals", () => {
    expect(duration(Infinity)).toBe("∞");
    expect(duration(NaN)).toBe("∞");
  });
});

describe("prose", () => {
  const tex = (html: string): string[] => [...html.matchAll(/x-tex">(.*?)<\/annotation>/g)].map((m) => m[1]!);

  it("escapes html", () => {
    expect(prose("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });

  it("typesets multipliers, signed amounts, powers, ordinals, and e-notation as TeX", () => {
    expect(tex(prose("Base 5 below 1e270 OP"))).toEqual(["10^{\\scriptstyle 270}"]);
    expect(tex(prose("Tier 2 +5e8/s · ×1.26"))).toEqual(["+5.00\\times 10^{\\scriptstyle 8}/\\mathrm{s}", "\\times 1.26"]);
    expect(tex(prose("Growth ×0.5 below ω^(ω3), −5%"))).toEqual(["\\times 0.5", "\\omega ^{\\scriptstyle \\omega 3}", "-5\\%"]);
    expect(tex(prose("Multiplier ^1.05 · Factor² · $\\sqrt{B}$"))).toEqual(["{}^{1.05}", "{}^{2}", "\\sqrt{B}"]);
    expect(tex(prose("drop 1e300/s → 10/s, 3% faster"))).toEqual(["10^{\\scriptstyle 300}/\\mathrm{s}", "10/\\mathrm{s}", "3\\%"]);
    expect(tex(prose("regrowth ÷2 by ⅓ · ℵ₁ and ℵω"))).toEqual(["\\div 2", "\\tfrac{1}{3}", "\\aleph_{1}", "\\aleph_{\\omega}"]);
    expect(prose("1e4 Factor Boosts at Tier 2")).toBe("10,000 Factor Boosts at Tier 2");
    expect(prose("Base 5 below 1e270 OP")).toMatch(/^Base 5 below <span class="tx-g">.*<\/span> OP$/);
  });

  it("typesets complete tooltip values, including tiny rates and nested powers", () => {
    const text = `×${shortText(8e8)}, ${shortText(1e-10)}/s, ${shortText(new OmegaNum("ee7"))}, 10↑↑10, 10{5}11`;
    expect(tex(prose(text))).toEqual([
      "\\times 8.00\\times 10^{\\scriptstyle 8}",
      "1.00\\times 10^{-10}/\\mathrm{s}",
      "10^{\\scriptstyle 10^{\\scriptstyle 7}}",
      "10{\\uparrow}{\\uparrow}10",
      "10\\{5\\}11",
    ]);
  });

  it("keeps a formula on one line with its punctuation and its base word", () => {
    expect(prose("rises ×2, then")).toMatch(/<span class="tx-g"><span class="katex">.*<\/span>,<\/span> then$/);
    expect(prose("Multiplier ^1.05")).toMatch(/^<span class="tx-g">Multiplier<span class="katex">/);
  });
});

describe("short costs", () => {
  it("preserves nested powers and small rates in tooltips", () => {
    expect(shortText(new OmegaNum("ee7"))).toBe("10^(10^(7))");
    expect(shortText(0.01332)).toBe("0.01332");
    expect(shortText(1e-10)).toBe("1.00e-10");
    expect(shortText(1e20)).toBe("10²⁰");
  });

  it("switches to scientific notation from a million", () => {
    expect([324, 999999, 8e8, 2 ** 32, 1e11].map(shortHtml)).toEqual(["324", "999,999", "8.00×10<sup>8</sup>", "4.29×10<sup>9</sup>", "10<sup>11</sup>"]);
  });
});

describe("ordinals", () => {
  it("uses Cantor normal form, ψ marks past the ψ threshold in base 3, and BHO multiples", () => {
    expect([ordinalHtml(1e10, 10), ordinalHtml(200, 10), ordinalHtml(PSI_START, 3), ordinalHtml(BHO, 3), ordinalHtml(2 * BHO, 3)]).toEqual(["ω<sup>ω</sup>", "ω<sup>2</sup>2", "ψ(Ω)", "BHO", "BHO ×2"]);
    expect(ordinalHtml(Infinity, 10)).toBe("—");
  });
});

describe("rates and ink icons", () => {
  it("uses short notation for large speeds and gains", () => {
    expect(speedHtml(43860.55)).toBe("43,861/s");
    expect(speedHtml(2.46e11)).toBe("2.46×10<sup>11</sup>/s");
    expect(gainHtml(1e9)).toBe("+10<sup>9</sup>/s");
  });

  it("renders distinct ink vector icons for tabs and every Challenge", () => {
    const tabs = Object.values(TAB_ICON);
    expect(new Set(tabs).size).toBe(tabs.length);
    for (const svg of tabs) {
      expect(svg).toContain('class="g tab-g"');
    }
    const main = Array.from({ length: CHALLENGES.length + 1 }, (_, i) => challengeSvg(i + 1));
    expect(new Set(main).size).toBe(CHALLENGES.length + 1);
    expect(challengeSvg(0)).toBe("");
    const omega = Array.from({ length: OMEGA_CHALLENGES.length }, (_, i) => omegaChallengeSvg(i + 1));
    expect(new Set(omega).size).toBe(OMEGA_CHALLENGES.length);
    expect(omegaChallengeSvg(0)).toBe("");
  });
});
