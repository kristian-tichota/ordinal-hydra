import { describe, expect, it } from "vitest";
import { byHand, watchCleared } from "../../src/game/cleared";
import { fresh } from "../../src/game/state";
import { factorShift, refund } from "../../src/game/actions";
import { RESET } from "../../src/game/tree";
import { FALL_MS, Peak, Rate, Steady } from "../../src/ui/steady";

describe("loop peak", () => {
  it("follows the live value outside a loop", () => {
    const p = new Peak();
    expect(p.see(5, 0, false)).toBe(5);
    expect(p.see(1, 100, false)).toBe(1);
  });

  it("rises at once and holds through a loop until unmet for FALL_MS, then falls to the best value since", () => {
    const p = new Peak();
    expect(p.see(10, 0, true)).toBe(10);
    expect(p.see(2, 100, true)).toBe(10);
    expect(p.see(7, 200, true)).toBe(10);
    expect(p.see(3, FALL_MS, true)).toBe(7);
    expect(p.see(12, FALL_MS + 100, true)).toBe(12);
  });
});

describe("event rate", () => {
  it("counts events per second over its span and restarts with its counter", () => {
    const r = new Rate(1000);
    let rate = 0;
    for (let t = 0; t <= 3000; t += 83) rate = r.see(Math.floor(t / 250), t);
    expect(rate).toBeGreaterThan(3.5);
    expect(rate).toBeLessThan(4.5);
    expect(r.see(0, 3100)).toBe(0);
  });
});

describe("steady state", () => {
  it("shows live values in normal play and run peaks while Factor Shifts loop fast", () => {
    const s = fresh();
    s.collapse.unlocked = true;
    s.collapse.least = 1;
    s.collapse.autoShift = true;
    const cleared = watchCleared(s);
    const steady = new Steady();
    expect(steady.update(s, 0)).toBe(s);
    let shown = s;
    for (let t = 83, k = 0; t < 2000; t += 83, k++) {
      cleared.runs++;
      s.shifts = k % 4;
      s.factors = Array.from({ length: s.shifts }, () => 1);
      s.op = 10 ** s.shifts;
      shown = steady.update(s, t);
    }
    expect(steady.looping).toBe(true);
    expect(steady.depth).toBe(RESET.shift);
    expect(shown).not.toBe(s);
    expect(shown.op).toBe(1000);
    expect(shown.factors.length).toBe(3);
    expect(shown.settings).toBe(s.settings);
    for (let t = 2000; t < 6000; t += 83) shown = steady.update(s, t);
    expect(steady.looping).toBe(false);
    expect(steady.depth).toBe(0);
    expect(shown).toBe(s);
  });

  it("reads the deepest automatic reset that loops fast, not bulk Factor Boosts, and keeps it while resets stay above one a second", () => {
    const s = fresh();
    s.collapse.unlocked = true;
    s.collapse.least = 1;
    s.collapse.autoShift = false;
    s.collapse.autoBoost = false;
    const cleared = watchCleared(s);
    const steady = new Steady();
    for (let t = 0; t < 2000; t += 83) {
      s.boosts += 1000;
      cleared.runs += 2;
      steady.update(s, t);
    }
    expect(steady.depth).toBe(0);
    s.collapse.autoBoost = true;
    s.collapse.qol.autoCollapse = true;
    for (let t = 2000; t < 4000; t += 83) {
      cleared.runs += 2;
      cleared.boosts++;
      steady.update(s, t);
    }
    expect(steady.depth).toBe(RESET.boost);
    for (let t = 4000; t < 6000; t += 83) {
      cleared.collapses++;
      cleared.boosts++;
      cleared.runs++;
      steady.update(s, t);
    }
    expect(steady.depth).toBe(RESET.collapse);
    for (let t = 6000; t < 9000; t += 700) {
      cleared.collapses++;
      cleared.boosts++;
      cleared.runs++;
      steady.update(s, t);
    }
    expect(steady.depth).toBe(RESET.collapse);
    s.collapse.qol.autoCollapse = false;
    steady.update(s, 9083);
    expect(steady.depth).toBe(RESET.boost);
  });

  it("never counts player resets as a loop and shows a player reset at once", () => {
    const s = fresh();
    s.collapse.unlocked = true;
    s.collapse.least = 1;
    s.collapse.autoShift = true;
    const cleared = watchCleared(s);
    const steady = new Steady();
    for (let t = 0; t < 2000; t += 83) {
      s.op = 1e10;
      byHand(s, () => factorShift(s));
      expect(steady.update(s, t)).toBe(s);
    }
    expect([steady.looping, steady.depth]).toEqual([false, 0]);
    for (let t = 2000, k = 0; t < 4000; t += 83, k++) {
      cleared.runs++;
      s.shifts = k % 4;
      steady.update(s, t);
    }
    s.shifts = 3;
    expect(steady.update(s, 4000).shifts).toBe(3);
    byHand(s, () => refund(s));
    expect([steady.update(s, 4083).shifts, steady.looping]).toEqual([0, true]);
  });

  it("never holds values while automatic resets are locked", () => {
    const s = fresh();
    const steady = new Steady();
    for (let t = 0, k = 0; t < 2000; t += 83, k++) {
      s.shifts = k % 4;
      expect(steady.update(s, t)).toBe(s);
    }
  });
});
