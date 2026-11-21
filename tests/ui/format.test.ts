import { describe, expect, it } from "vitest";
import { BHO, PSI_START } from "../../src/math/psi";
import { duration, ordinalHtml, prose, shortHtml } from "../../src/ui/format";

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
    expect(prose("Base 5 below 1e270 OP")).toBe("Base 5 below 1.00×10<sup>270</sup> OP");
    expect(prose("Tier 2 +5e8/s · ×1.26")).toBe("Tier 2 +500,000,000/s · ×1.26");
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
