import { describe, expect, it } from "vitest";
import { OPPONENTS, REST_MS, STEADY } from "../../src/config";
import { buyGrowing, buySteady, canDuel, fight, goalStrength, hasPerk, hydraNumber, laurels, loadout, pickRegrowth, restLeft, useCharm } from "../../src/game/arena";
import { vigorMult } from "../../src/game/rules";
import { deserialize, fresh, serialize } from "../../src/game/state";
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
    expect(laurels(s)).toBe(1);
    expect(hasPerk(s, "holdRepeat")).toBe(true);
    expect(hasPerk(s, "smartMax")).toBe(false);
  });

  it("rests an opponent after a duel that wins nothing", () => {
    const s = fresh();
    s.ord = 49;
    fight(s, "hercules");
    expect(fight(s, "hercules")!.laurels).toBe(0);
    expect([canDuel(s, "hercules"), restLeft(s, "hercules")]).toEqual([false, REST_MS]);
    expect(fight(s, "hercules")).toBeNull();
    s.playedMs += REST_MS;
    expect(canDuel(s, "hercules")).toBe(true);
  });

  it("gates opponents and regrowth rungs by main progress", () => {
    const s = fresh();
    s.ord = 99;
    expect(fight(s, "orpheus")).toBeNull();
    fight(s, "hercules");
    expect(buySteady(s)).toBe(false);
    s.best.markups = 1;
    expect(buySteady(s)).toBe(true);
    expect([s.arena.steady, s.arena.pick, laurels(s)]).toEqual([1, 1, 0]);
    expect(pickRegrowth(s, 0)).toBe(true);
    expect(pickRegrowth(s, STEADY.length)).toBe(false);
    s.arena.tiers.hercules = 6;
    expect(buyGrowing(s)).toBe(false);
    s.best.shifts = 3;
    expect(buyGrowing(s)).toBe(true);
    expect(s.arena.pick).toBe(STEADY.length);
  });

  it("lets a worn charm cancel its rule for one rung", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.arena.tiers.hercules = 9;
    s.arena.steady = 3;
    s.arena.growing = 1;
    s.arena.pick = STEADY.length;
    expect(useCharm(s, 0)).toBe(true);
    const iolaus = loadout(s, "iolaus");
    expect([iolaus.rules, iolaus.fighter.regrowth]).toEqual([{}, { kind: "const", c: 10 }]);
    expect(loadout(s, "hercules").fighter.regrowth).toEqual({ kind: "lin" });
    useCharm(s, 0);
    expect(loadout(s, "iolaus").rules).toEqual({ torch: true });
  });

  it("restarts the Arena of a save from before the rework", () => {
    const s = fresh();
    s.arena.tiers.hercules = 5;
    const old = JSON.parse(serialize(s));
    old.version = 1;
    old.arena = { regrowth: 4, pick: 4, rage: 2, vigor: 3, tiers: { hercules: 9 } };
    const t = deserialize(JSON.stringify(old));
    expect([t.arena.tiers.hercules, t.arena.steady, t.arena.vigor, t.version]).toEqual([0, 0, 0, 2]);
    expect(deserialize(serialize(s)).arena.tiers.hercules).toBe(5);
  });

  it("turns vigor into a bounded speed multiplier", () => {
    const s = fresh();
    s.arena.vigor = 12;
    expect(vigorMult(s)).toBeCloseTo(1.796, 2);
  });
});
