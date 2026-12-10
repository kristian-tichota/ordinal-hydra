import { describe, expect, it } from "vitest";
import { HELD, Pace, RESET, STEADY, TOUCHED, rank } from "../../src/view/pace";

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

  it("holds a loop's peak for at most two seconds after the loop peaks lower", () => {
    const pace = new Pace();
    const shown: number[] = [];
    const loop = (seconds: number, peak: number): void => {
      for (let f = 0; f < seconds * 60; f++) {
        pace.step(f % 12 === 11 ? peak : 0, 0, 3, f % 12 === 11, DT, STEADY);
        shown.push(pace.ord);
      }
    };
    loop(4, 6e291);
    expect(new Set(shown.slice(60))).toEqual(new Set([6e291]));
    shown.length = 0;
    loop(4, 5e291);
    const drop = shown.indexOf(5e291);
    expect(drop * DT).toBeGreaterThan(1.5);
    expect(drop * DT).toBeLessThan(2.1);
    expect(new Set(shown.slice(drop))).toEqual(new Set([5e291]));
    for (let f = 0; f < 240; f++) pace.step(0, 0, 10, false, DT, STEADY);
    expect(pace.ord).toBe(0);
  });

  it("shows a restaged loop's peak at once, up or down, and holds it", () => {
    const pace = new Pace();
    const loop = (frames: number, peak: number, psi: boolean): void => {
      for (let f = 0; f < frames; f++) {
        pace.step(f % 12 === 11 ? peak : 0, 0, psi ? 3 : 4, psi && f % 12 === 11, DT, STEADY);
        expect(pace.ord).toBe(peak);
      }
    };
    loop(1, 0, false);
    for (let f = 0; f < 240; f++) pace.step(f % 12 === 11 ? 6e291 : 0, 0, 3, f % 12 === 11, DT, STEADY);
    for (const [peak, psi] of [[3e41, false], [5e291, true], [7e291, true], [3e41, false]] as const) {
      pace.restage(peak, 0, psi ? 3 : 4, psi, 0.2);
      expect(pace.step(1, 0, 10, false, DT, RESET)).toBe(true);
      expect(pace.ord).toBe(peak);
      loop(600, peak, psi);
    }
  });

  it("shows the live ordinal at once after a restage without a loop", () => {
    const pace = new Pace();
    run(2, () => 5e9, 10, pace);
    pace.restage();
    expect(pace.step(40, 0, 10, false, DT, STEADY)).toBe(true);
    expect(pace.ord).toBe(40);
  });

  it("keeps a restaged peak through held frames, then follows the run", () => {
    const pace = new Pace();
    run(2, () => 5e9, 10, pace);
    pace.restage(7e291, 0, 3, true, 0.2);
    pace.step(0, 0, 10, false, DT, STEADY);
    for (let f = 0; f < 120; f++) expect(pace.step(1, 0, 10, false, DT, HELD)).toBe(false);
    expect(pace.ord).toBe(7e291);
    for (let f = 0; f < 600; f++) pace.step(f % 12 === 11 ? 7e291 : 0, 0, 3, f % 12 === 11, DT, STEADY);
    expect(pace.ord).toBe(7e291);
    expect(pace.tier).toBe(0);
  });

  it("shows a held loop's peak in full once its climbs only return to it", () => {
    const pace = new Pace();
    const tiers: number[] = [];
    for (let f = 0; f < 900; f++) {
      const peak = 6e291 * (1 - 0.05 * Math.floor(f / 240));
      const k = f % 12;
      pace.step(k >= 8 ? peak * (1 - 0.001 * (11 - k)) : 0, 0, 3, k >= 8, DT, STEADY);
      if (f >= 300) tiers.push(pace.tier);
    }
    expect(Math.max(...tiers)).toBe(0);
  });

  it("reveals a ψ remainder hidden by one fast step at once instead of halving", () => {
    const pace = new Pace();
    const shown = new Set<number>();
    for (let f = 0; f < 600; f++) {
      pace.step(f < 30 ? 9e290 : 9.1e290, 0, 3, true, DT, STEADY);
      if (f >= 30) shown.add(pace.floor);
    }
    expect(pace.floor).toBe(-Infinity);
    expect(shown.size).toBeLessThanOrEqual(3);
  });

  it("ranks the ψ scale above every base and nested powers across bases", () => {
    expect(rank(4e270, 3, true)).toBeGreaterThan(rank(1e300, 3, false));
    expect(rank(27, 3, false)).toBeGreaterThan(rank(99999, 10, false));
    expect(rank(9, 10, false)).toBeGreaterThan(rank(8, 9, false));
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
