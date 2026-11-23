import { describe, expect, it } from "vitest";
import { render, stepHz } from "../../src/audio/synth";
import { CUES, VOICES } from "../../src/config/sound";

describe("synth", () => {
  it("renders every voice with a unit peak and a silent end", () => {
    for (const voice of Object.values(VOICES)) {
      const data = render(voice, 48000);
      const peak = data.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      expect(peak).toBeCloseTo(1, 6);
      expect(Math.abs(data[data.length - 1]!)).toBe(0);
      expect(Math.abs(data[0]!)).toBeLessThan(0.05);
    }
  });

  it("walks a pentatonic scale and keeps cues in a mild register", () => {
    expect(stepHz(5) / stepHz(0)).toBeCloseTo(2, 9);
    for (const notes of Object.values(CUES)) for (const [, step] of notes) expect(stepHz(step + 6)).toBeLessThan(5000);
  });
});
