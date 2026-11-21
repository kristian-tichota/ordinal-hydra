import { describe, expect, it } from "vitest";
import { duration, prose } from "../../src/ui/format";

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
