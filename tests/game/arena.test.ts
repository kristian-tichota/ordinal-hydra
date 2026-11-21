import { describe, expect, it } from "vitest";
import { BOON, OPPONENTS, REFUND_REST_MS, REST_MS, STEADY } from "../../src/config";
import { apples, buyGrowing, buySteady, canDuel, fight, goalStrength, hasPerk, hydraNumber, laurels, loadout, lowerBoon, pickRegrowth, raiseBoon, refundAbility, restLeft, useCharm } from "../../src/game/arena";
import { boosters, cardinalGain, challengeGoal, clockSpeed, vigorMult } from "../../src/game/rules";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { play } from "../../src/game/tick";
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
    expect([first.before, first.after, first.laurels, first.apples, first.perks]).toEqual([0, 1, 1, 1, ["holdRepeat"]]);
    expect([laurels(s), apples(s)]).toEqual([1, 1]);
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
    old.arena = { steady: 3, pick: 4, rage: 2, vigor: 3, tiers: { hercules: 9 } };
    const t = deserialize(JSON.stringify(old));
    expect([t.arena.tiers.hercules, t.arena.steady, t.arena.boons[BOON.vigor], t.version]).toEqual([0, 0, 0, 3]);
    expect(deserialize(serialize(s)).arena.tiers.hercules).toBe(5);
  });

  it("pays Laurels for abilities and Golden Apples for boons", () => {
    const s = fresh();
    s.arena.tiers.hercules = 9;
    expect([laurels(s), apples(s)]).toEqual([8, 10]);
    expect(raiseBoon(s, BOON.fleece)).toBe(false);
    expect([raiseBoon(s, BOON.vigor), raiseBoon(s, BOON.vigor), raiseBoon(s, BOON.vigor)]).toEqual([true, true, true]);
    expect([apples(s), laurels(s), raiseBoon(s, BOON.vigor)]).toEqual([4, 8, true]);
    expect([lowerBoon(s, BOON.vigor), apples(s), restLeft(s, "hercules")]).toEqual([true, 4, REFUND_REST_MS]);
  });

  it("refunds abilities at once and rests every opponent", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.hercules = 9;
    expect([buySteady(s), buyGrowing(s), useCharm(s, 0)]).toEqual([true, true, true]);
    const left = laurels(s);
    expect([refundAbility(s, "growing"), s.arena.pick, laurels(s) - left]).toEqual([true, 1, 2]);
    expect([refundAbility(s, "charm", 0), s.arena.charms[0], s.arena.worn[0]]).toEqual([true, false, false]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "rage")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "hercules"), restLeft(s, "orpheus")]).toEqual([8, 0, false, REFUND_REST_MS]);
    s.playedMs += REFUND_REST_MS;
    expect(canDuel(s, "hercules")).toBe(true);
  });

  it("runs the game clock at a fifth of real time until the Sandals and Chariot boons raise it", () => {
    const s = fresh();
    play(s, 1000);
    expect([s.playedMs, s.gameMs]).toEqual([1000, 200]);
    s.arena.tiers.hercules = 1;
    const spent = laurels(s);
    expect([raiseBoon(s, BOON.sandals), clockSpeed(s), laurels(s)]).toEqual([true, 0.4, spent]);
    s.arena.boons[BOON.sandals] = 4;
    s.arena.boons[BOON.chariot] = 5;
    expect(clockSpeed(s)).toBeCloseTo(0.2 * 5 * 1.1 ** 5, 9);
  });

  it("keeps every boon a bounded main-game bonus", () => {
    const s = fresh();
    s.arena.boons[BOON.vigor] = 12;
    expect(vigorMult(s)).toBeCloseTo(1.796, 2);
    s.boosts = 10;
    s.arena.boons[BOON.fleece] = 4;
    expect(boosters(s)).toBe(66);
    s.upgrades = [4];
    s.challenge = 1;
    s.arena.boons[BOON.thread] = 3;
    expect(challengeGoal(s)).toBeCloseTo(1e29, -20);
    s.completions[0] = 2;
    expect(challengeGoal(s)).toBe(5e270);
    s.boosts = 125;
    s.arena.boons[BOON.crown] = 4;
    s.collapse.seconds = 1e5;
    expect(cardinalGain(s)).toBe(Math.floor(Math.sqrt(101) * 2));
  });
});
