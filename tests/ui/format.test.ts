import { describe, expect, it } from "vitest";
import { CHALLENGES, OMEGA_CHALLENGES } from "../../src/config";
import { BHO, PSI_START } from "../../src/math/psi";
import { TAB_ICON, challengeSvg, duration, gainHtml, omegaChallengeSvg, ordinalHtml, prose, shortHtml, speedHtml } from "../../src/ui/format";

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
  it("escapes html", () => {
    expect(prose("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });

  it("formats e-notation and keeps other numbers", () => {
    expect(prose("Base 5 below 1e270 OP")).toBe("Base 5 below 10<sup>270</sup> OP");
    expect(prose("Tier 2 +5e8/s · ×1.26")).toBe("Tier 2 +5.00×10<sup>8</sup>/s\u00a0· ×1.26");
  });
});

describe("short costs", () => {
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
