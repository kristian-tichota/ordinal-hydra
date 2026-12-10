import { describe, expect, it } from "vitest";
import { Beats, Pace, RESET, STEADY, TOUCHED, rank } from "../../src/view/pace";

const DT = 1 / 60;

/** Runs a pace over a live ordinal per frame and returns every shown value. */
function run(seconds: number, live: (frame: number) => number, base = 10, pace = new Pace()): number[] {
  const shown: number[] = [];
  for (let f = 0; f < seconds * 60; f++) if (pace.step(live(f), 0, base, false, DT, STEADY)) shown.push(pace.ord);
  return shown;
}

describe("pace", () => {
  it("passes slow growth through unchanged", () => {
    const shown = run(10, (f) => Math.floor(f / 30));
    expect(shown).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
  });

  it("shows fast growth in whole heads of a higher tier, at most five a second", () => {
    for (const base of [3, 5, 10]) {
      const shown = run(20, (f) => 5 + f * 700, base).slice(8);
      expect(shown.length).toBeLessThanOrEqual(20 * 5.5);
      expect(shown.length).toBeGreaterThan(20 * 0.4);
      for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThan(shown[i - 1]);
      const tier = Math.ceil(Math.log(700 * 60 / 5) / Math.log(base));
      for (const v of shown.slice(-5)) expect(v % base ** tier).toBe(0);
    }
  });

  it("counts a slow tier up in one head of the tier below", () => {
    const pace = new Pace();
    const shown = run(20, (f) => 5 + f * 100, 10, pace).slice(8);
    expect(pace.tier).toBe(4);
    expect(pace.lump).toBe(3);
    expect(shown.length).toBeLessThanOrEqual(20 * 5.6);
    expect(shown.length).toBeGreaterThan(20 * 4);
    for (const v of shown.slice(-5)) expect(v % 1000).toBe(0);
  });

  it("reveals the hidden terms once growth stops", () => {
    const pace = new Pace();
    run(8, (f) => Math.min(f, 240) * 700 + 123, 10, pace);
    expect(pace.ord).toBe(240 * 700 + 123);
    expect(pace.tier).toBe(0);
  });

  it("holds the hydra through one-frame resets", () => {
    const shown = run(10, (f) => (f % 6 === 0 ? 0 : 4e9 + f));
    expect(Math.min(...shown.slice(1))).toBeGreaterThan(1e9);
  });

  it("shows the peak of a fast reset cycle and follows a slow one", () => {
    const saw = (period: number) => (f: number) => (f % period) * 50;
    const fast = run(12, saw(24)).slice(12);
    expect(Math.min(...fast)).toBeGreaterThanOrEqual(500);
    const slow = run(12, saw(240));
    expect(slow.filter((v, i) => i > 0 && v < slow[i - 1] / 2).length).toBe(2);
  });

  it("holds the ψ peak of a cycle that passes through several bases", () => {
    const pace = new Pace();
    let held = true;
    for (let f = 0; f < 600; f++) {
      const k = f % 36;
      const base = k < 6 ? 10 : k < 12 ? 5 : k < 24 ? 4 : 3;
      const ord = k === 35 ? (f % 72 === 35 ? 5e291 : 4.9e291) : k >= 18 && k < 24 ? 3e60 : 0;
      pace.step(ord, 0, base, k === 35, DT, STEADY);
      if (f >= 120) held &&= pace.psi;
    }
    expect(held).toBe(true);
  });

  it("holds a loop's peak until the loop lapses, and shows a flushed stage at once", () => {
    const pace = new Pace();
    const loop = (seconds: number, peak: number): void => {
      for (let f = 0; f < seconds * 60; f++) pace.step(f % 12 === 11 ? peak : 0, 0, 3, f % 12 === 11, DT, STEADY);
    };
    loop(4, 6e291);
    loop(6, 5e291);
    expect(pace.ord).toBe(6e291);
    pace.flush();
    loop(0.4, 5e291);
    expect(pace.ord).toBe(5e291);
    for (let f = 0; f < 240; f++) pace.step(0, 0, 10, false, DT, STEADY);
    expect(pace.ord).toBe(0);
  });

  it("ranks the ψ scale above every base and nested powers across bases", () => {
    expect(rank(4e270, 3, true)).toBeGreaterThan(rank(1e300, 3, false));
    expect(rank(27, 3, false)).toBeGreaterThan(rank(99999, 10, false));
    expect(rank(9, 10, false)).toBeGreaterThan(rank(8, 9, false));
  });

  it("plays one beat per Collapse, at most five a second", () => {
    const count = (every: number): number => {
      const beats = new Beats();
      let n = 0;
      for (let f = 0; f < 600; f++) if (beats.step(f % every === 0 ? 1 : 0, DT) > 0) n++;
      return n;
    };
    expect(count(30)).toBe(20);
    expect(count(3)).toBeLessThanOrEqual(51);
    expect(count(3)).toBeGreaterThanOrEqual(49);
  });

  it("shows an automatic reset after a short hold and a manual one at once", () => {
    const pace = new Pace();
    run(2, () => 5000, 10, pace);
    let frames = 0;
    while (!pace.step(0, 0, 10, false, DT, STEADY)) frames++;
    expect(frames * DT).toBeGreaterThan(0.2);
    expect(frames * DT).toBeLessThan(0.3);
    run(2, () => 5000, 10, pace);
    expect(pace.step(0, 0, 10, false, DT, RESET)).toBe(true);
    expect(pace.ord).toBe(0);
  });

  it("shows manual clicks at once and keeps them out of the rate", () => {
    const pace = new Pace();
    for (let n = 1; n <= 40; n++) {
      expect(pace.step(n, 0, 10, false, DT, TOUCHED)).toBe(true);
      expect(pace.ord).toBe(n);
    }
    expect(pace.tier).toBe(0);
  });
});
