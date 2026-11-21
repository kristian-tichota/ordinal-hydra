import { describe, expect, it } from "vitest";
import { OPPONENTS, REGROWTH } from "../../src/config";
import { buyRegrowth, fight, gateMet, goalStrength, hasPerk, hydraNumber, laurels, pickRegrowth } from "../../src/game/arena";
import { vigorMult } from "../../src/game/rules";
import { fresh } from "../../src/game/state";
import { cmpStrength, strengthText } from "../../src/math/battle";

describe("arena", () => {
  it("orders every tier ladder", () => {
    for (const o of OPPONENTS)
      for (let i = 1; i < o.tiers.length; i++) expect(cmpStrength(goalStrength(o.tiers[i - 1].goal), goalStrength(o.tiers[i].goal))).toBeLessThan(0);
  });

  it("shows the Ordinal Markup number as the Hercules count at regrowth n", () => {
    const s = fresh();
    s.ord = 100;
    expect(strengthText(hydraNumber(s))).toBe("10,240");
  });

  it("pays laurels once per tier and unlocks the tier perk", () => {
    const s = fresh();
    s.ord = 49;
    const first = fight(s, "hercules")!;
    expect([first.before, first.after, first.laurels, first.perks]).toEqual([0, 1, 1, ["holdRepeat"]]);
    expect(fight(s, "hercules")!.laurels).toBe(0);
    expect(laurels(s)).toBe(1);
    expect(hasPerk(s, "holdRepeat")).toBe(true);
    expect(hasPerk(s, "smartMax")).toBe(false);
  });

  it("gates opponents and abilities by main progress", () => {
    const s = fresh();
    s.ord = 99;
    expect(fight(s, "orpheus")).toBeNull();
    fight(s, "hercules");
    expect(buyRegrowth(s)).toBe(false);
    s.best.markups = 1;
    expect(gateMet(s, REGROWTH[1].gate)).toBe(true);
    expect(buyRegrowth(s)).toBe(true);
    expect([s.arena.regrowth, s.arena.pick, laurels(s)]).toEqual([1, 1, 0]);
    expect(pickRegrowth(s, 0)).toBe(true);
    expect(pickRegrowth(s, 2)).toBe(false);
  });

  it("turns vigor into a bounded speed multiplier", () => {
    const s = fresh();
    s.arena.vigor = 12;
    expect(vigorMult(s)).toBeCloseTo(1.796, 2);
  });
});
