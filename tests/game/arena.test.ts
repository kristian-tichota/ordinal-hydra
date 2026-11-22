import { describe, expect, it } from "vitest";
import { BOON, BOONS, CHARMS, CORE, OPPONENTS, RAGE, REFUND_REST_MS, REST_MS, STEADY } from "../../src/config";
import { apples, buyGrowing, buySteady, canDuel, duelStart, earnedPerk, fight, goalStrength, hasPerk, togglePerk, hydraNumber, laurels, loadout, lowerBoon, payout, startCount, pickRegrowth, raiseBoon, refundAbility, resolve, restLeft, superOpen, useCharm } from "../../src/game/arena";
import { boosters, cardinalGain, challengeGoal, clockSpeed, vigorMult } from "../../src/game/rules";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { play, tick } from "../../src/game/tick";
import { cmpStrength, strengthText } from "../../src/math/battle";
import { BHO } from "../../src/math/psi";

describe("arena", () => {
  it("orders every tier ladder and pays fewer apples than all boons hold", () => {
    let paid = 0;
    for (const o of OPPONENTS)
      for (const ladder of [o.tiers, o.psiTiers]) {
        for (let i = 1; i < ladder.length; i++) expect(cmpStrength(goalStrength(ladder[i - 1].goal), goalStrength(ladder[i].goal))).toBeLessThan(0);
        for (const t of ladder) paid += t.apples;
      }
    expect(paid).toBeLessThan(BOONS.reduce((sum, b) => sum + b.costs.reduce((x, y) => x + y, 0), 0));
  });

  it("meets super-opponents with their own ladder on the ψ scale", () => {
    const s = fresh();
    s.best.shifts = s.shifts = 7;
    for (const o of OPPONENTS) s.arena.tiers[o.id] = o.tiers.length;
    expect([superOpen(s), useCharm(s, 3)]).toEqual([false, false]);
    s.ord = BHO * 3;
    s.arena.steady = STEADY.length - 1;
    s.arena.growing = 2;
    s.arena.pick = STEADY.length + 1;
    expect(superOpen(s)).toBe(true);
    const heracles = fight(s, "heracles")!;
    expect([heracles.after, heracles.psiBefore, heracles.psiAfter, heracles.laurels, heracles.apples]).toEqual([14, 0, 1, 1, 0]);
    expect([fight(s, "heracles")!.psiAfter, fight(s, "heracles")!.psiAfter]).toEqual([2, 2]);
    expect(fight(s, "medea")!.psiAfter).toBe(0);
    s.playedMs += REST_MS;
    expect(useCharm(s, 3)).toBe(true);
    expect([fight(s, "medea")!.psiAfter, fight(s, "medea")!.psiAfter]).toEqual([1, 2]);
    useCharm(s, 2);
    s.arena.charms[2] = s.arena.worn[2] = true;
    fight(s, "philoctetes");
    expect(fight(s, "philoctetes")!.psiAfter).toBe(2);
    expect(CHARMS[3].cancels).toBe("drain");
    expect(RAGE[RAGE.length - 1].gate.psi).toBe(true);
  });

  it("shows the Ordinal Markup number as the Heracles count at regrowth n", () => {
    const s = fresh();
    s.ord = 100;
    expect(strengthText(hydraNumber(s))).toBe("10,240");
  });

  it("pays laurels once per tier and unlocks the tier perk", () => {
    const s = fresh();
    s.ord = 49;
    const first = fight(s, "heracles")!;
    expect([first.before, first.after, first.laurels, first.apples, first.perks]).toEqual([0, 1, 1, 1, ["holdRepeat"]]);
    expect([laurels(s), apples(s)]).toEqual([1, 1]);
    expect(hasPerk(s, "holdRepeat")).toBe(true);
    expect(hasPerk(s, "smartMax")).toBe(false);
    expect([togglePerk(s, "holdRepeat"), hasPerk(s, "holdRepeat"), earnedPerk(s, "holdRepeat")]).toEqual([true, false, true]);
    expect(togglePerk(s, "smartMax")).toBe(false);
  });

  it("pays a duel only when it is paid out", () => {
    const s = fresh();
    s.ord = 49;
    const r = resolve(s, "heracles")!;
    expect([r.after, s.arena.tiers.heracles, laurels(s)]).toEqual([1, 0, 0]);
    payout(s, r);
    expect([s.arena.tiers.heracles, laurels(s)]).toEqual([1, 1]);
  });

  it("rests an opponent after a duel that wins nothing", () => {
    const s = fresh();
    s.ord = 49;
    fight(s, "heracles");
    expect(fight(s, "heracles")!.laurels).toBe(0);
    expect([canDuel(s, "heracles"), restLeft(s, "heracles")]).toEqual([false, REST_MS]);
    expect(fight(s, "heracles")).toBeNull();
    s.playedMs += REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
  });

  it("gates opponents and regrowth rungs by main progress", () => {
    const s = fresh();
    s.ord = 99;
    expect(fight(s, "orpheus")).toBeNull();
    fight(s, "heracles");
    expect(buySteady(s)).toBe(false);
    s.best.markups = 1;
    expect(buySteady(s)).toBe(true);
    expect([s.arena.steady, s.arena.pick, laurels(s)]).toEqual([1, 1, 0]);
    expect(pickRegrowth(s, 0)).toBe(true);
    expect(pickRegrowth(s, STEADY.length)).toBe(false);
    s.arena.tiers.heracles = 6;
    expect(buyGrowing(s)).toBe(false);
    s.best.shifts = 3;
    expect(buyGrowing(s)).toBe(true);
    expect(s.arena.pick).toBe(STEADY.length);
  });

  it("lets a worn charm cancel its rule for one rung", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.arena.tiers.heracles = 9;
    s.arena.steady = 3;
    s.arena.growing = 1;
    s.arena.pick = STEADY.length;
    expect(useCharm(s, 0)).toBe(true);
    const iolaus = loadout(s, "iolaus");
    expect([iolaus.rules, iolaus.fighter.regrowth]).toEqual([{}, { kind: "const", c: 10 }]);
    expect(loadout(s, "heracles").fighter.regrowth).toEqual({ kind: "lin" });
    useCharm(s, 0);
    expect(loadout(s, "iolaus").rules).toEqual({ torch: true });
  });

  it("reports the regrowth and counter each duel starts from", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.arena.tiers.heracles = 9;
    s.arena.steady = 3;
    s.arena.growing = 1;
    s.arena.pick = STEADY.length;
    s.arena.rage = 2;
    expect(duelStart(s, "medea")).toEqual({ regrowth: { kind: "const", c: 10 }, n0: startCount(s) });
    expect(duelStart(s, "orpheus")).toEqual({ regrowth: { kind: "lin" }, n0: 1 });
    s.arena.pick = 0;
    s.arena.charms[0] = s.arena.worn[0] = true;
    expect(duelStart(s, "iolaus").regrowth).toEqual({ kind: "const", c: 1 });
    for (const o of OPPONENTS) expect(duelStart(s, o.id).regrowth).toEqual(loadout(s, o.id).fighter.regrowth);
  });

  it("restarts the Arena of a save from before the rework", () => {
    const s = fresh();
    s.arena.tiers.heracles = 5;
    const old = JSON.parse(serialize(s));
    old.version = 1;
    old.arena = { steady: 3, pick: 4, rage: 2, vigor: 3, tiers: { heracles: 9 } };
    const t = deserialize(JSON.stringify(old));
    expect([t.arena.tiers.heracles, t.arena.steady, t.arena.boons[BOON.vigor], t.version]).toEqual([0, 0, 0, 3]);
    expect(deserialize(serialize(s)).arena.tiers.heracles).toBe(5);
  });

  it("moves records saved under former opponent ids", () => {
    const old = JSON.parse(serialize(fresh()));
    old.arena.tiers = { hercules: 4, geryon: 2, ladon: 1 };
    old.arena.psiTiers = { hercules: 3 };
    const t = deserialize(JSON.stringify(old)).arena;
    expect([t.tiers.heracles, t.tiers.hermes, t.tiers.philoctetes, t.psiTiers.heracles]).toEqual([4, 2, 1, 3]);
  });

  it("pays Laurels for abilities and Golden Apples for boons", () => {
    const s = fresh();
    s.arena.tiers.heracles = 9;
    expect([laurels(s), apples(s)]).toEqual([8, 10]);
    expect(raiseBoon(s, BOON.horae)).toBe(false);
    expect([raiseBoon(s, BOON.vigor), raiseBoon(s, BOON.vigor), raiseBoon(s, BOON.vigor)]).toEqual([true, true, true]);
    expect([apples(s), laurels(s), raiseBoon(s, BOON.vigor)]).toEqual([4, 8, true]);
    expect([lowerBoon(s, BOON.vigor), apples(s), restLeft(s, "heracles")]).toEqual([true, 4, REFUND_REST_MS]);
  });

  it("refunds abilities at once and rests every opponent", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.heracles = 9;
    expect([buySteady(s), buyGrowing(s), useCharm(s, 0)]).toEqual([true, true, true]);
    const left = laurels(s);
    expect([refundAbility(s, "growing"), s.arena.pick, laurels(s) - left]).toEqual([true, 1, 2]);
    expect([refundAbility(s, "charm", 0), s.arena.charms[0], s.arena.worn[0]]).toEqual([true, false, false]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "rage")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "heracles"), restLeft(s, "orpheus")]).toEqual([8, 0, false, REFUND_REST_MS]);
    s.playedMs += REFUND_REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
  });

  it("runs the game clock at a fifth of real time until the Sandals and Chariot boons raise it", () => {
    const s = fresh();
    play(s, 1000);
    expect([s.playedMs, s.gameMs]).toEqual([1000, 200]);
    s.arena.tiers.heracles = 1;
    const spent = laurels(s);
    expect([raiseBoon(s, BOON.sandals), clockSpeed(s), laurels(s)]).toEqual([true, 0.4, spent]);
    s.arena.boons[BOON.sandals] = 4;
    s.arena.boons[BOON.chariot] = 7;
    expect(clockSpeed(s)).toBeCloseTo(0.2 * 5 * 1.1 ** 7, 9);
  });

  it("keeps every boon a bounded main-game bonus", () => {
    const s = fresh();
    s.arena.boons[BOON.vigor] = 12;
    expect(vigorMult(s)).toBeCloseTo(1.796, 2);
    s.boosts = 10;
    s.arena.boons[BOON.vigor] = 0;
    s.arena.boons[BOON.horae] = 4;
    expect(boosters(s)).toBe(55);
    s.dynamicUnlocked = true;
    tick(s, 1000);
    expect(s.dynamic).toBeCloseTo(1 + 5 * CORE.dynamicPerMs * 1000, 9);
    tick(s, 1e7);
    expect(s.dynamic).toBe(CORE.dynamicCap);
    s.upgrades = [4];
    s.challenge = 1;
    const goal = challengeGoal(s);
    const clock = clockSpeed(s);
    s.arena.boons[BOON.thread] = 3;
    expect(challengeGoal(s)).toBe(goal);
    expect(clockSpeed(s)).toBeCloseTo(clock * 1.25 ** 3, 9);
    s.challenge = 0;
    expect(clockSpeed(s)).toBe(clock);
    s.challenge = 1;
    s.collapse.unlocked = true;
    expect(clockSpeed(s)).toBe(clock);
    s.collapse.unlocked = false;
    s.completions[0] = 2;
    expect(challengeGoal(s)).toBe(5e270);
    s.boosts = 125;
    s.arena.boons[BOON.crown] = 4;
    s.collapse.seconds = 1e5;
    expect(cardinalGain(s)).toBe(Math.floor(Math.sqrt(101) * 2));
  });
});
