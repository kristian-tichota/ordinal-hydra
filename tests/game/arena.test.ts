import { describe, expect, it } from "vitest";
import { ASPECTS, BROOD, GIFT, LAWS, OPPONENTS, REFUND_REST_MS, REGROWTH, REST_MS, SAVE_VERSION, STEADY } from "../../src/config";
import {
  activeAspect,
  activeGiftMode,
  applesEarned,
  arenaOpen,
  buyBrood,
  buyGift,
  buyLaw,
  buySteady,
  canDuel,
  duelStart,
  earnedPerk,
  fight,
  goalStrength,
  hasPerk,
  hydraNumber,
  laurels,
  loadout,
  payout,
  pickGift,
  pickGiftMode,
  pickRegrowth,
  refundAbility,
  resolve,
  restLeft,
  startCount,
  superOpen,
  togglePerk,
  useAspect,
  wornMask,
} from "../../src/game/arena";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { apples, lemmas } from "../../src/game/tree";
import { play } from "../../src/game/tick";
import { cmpStrength, strengthText } from "../../src/math/battle";
import { BHO } from "../../src/math/psi";

describe("arena", () => {
  it("orders every tier ladder and matches exact Laurel and Apple totals", () => {
    let totalLaurels = 0;
    let totalApples = 0;
    for (const o of OPPONENTS) {
      for (const ladder of [o.tiers, o.psiTiers]) {
        for (let i = 0; i < ladder.length; i++) {
          totalLaurels += ladder[i].laurels;
          totalApples += ladder[i].apples;
          if (i > 0) expect(cmpStrength(goalStrength(ladder[i - 1].goal), goalStrength(ladder[i].goal))).toBeLessThan(0);
        }
      }
    }
    const abilityCost =
      STEADY.reduce((a, x) => a + x.cost, 0) +
      LAWS.reduce((a, x) => a + x.cost, 0) +
      GIFT.reduce((a, x) => a + x.cost, 0) +
      BROOD.cost +
      ASPECTS.reduce((a, x) => a + x.cost, 0);
    expect(OPPONENTS.length).toBe(8);
    expect(totalLaurels).toBe(abilityCost);
    expect(totalApples).toBe(162);
  });

  it("meets super-opponents with their own ladder on the ψ scale", () => {
    const s = fresh();
    s.best.shifts = s.shifts = 7;
    for (const o of OPPONENTS) s.arena.tiers[o.id] = o.tiers.length;
    expect(superOpen(s)).toBe(false);
    s.ord = BHO * 3;
    s.arena.steady = STEADY.length - 1;
    s.arena.laws = [true, true];
    s.arena.pick = STEADY.length;
    s.arena.aspects = [true, true, true];
    s.arena.brood = true;
    s.arena.gift = 5;
    s.arena.giftPick = 5;
    expect(superOpen(s)).toBe(true);

    const heracles = fight(s, "heracles")!;
    expect([heracles.after, heracles.psiBefore, heracles.psiAfter, heracles.laurels, heracles.apples]).toEqual([14, 0, 1, 1, 0]);
    expect([fight(s, "heracles")!.psiAfter, fight(s, "heracles")!.psiAfter]).toEqual([2, 2]);

    s.arena.aspect = -1;
    expect(fight(s, "medea")!.psiAfter).toBe(0);
    s.playedMs += REST_MS;
    s.arena.aspect = 0;
    expect([fight(s, "medea")!.psiAfter, fight(s, "medea")!.psiAfter]).toEqual([1, 2]);

    s.arena.pick = STEADY.length;
    expect([fight(s, "philoctetes")!.psiAfter, fight(s, "philoctetes")!.psiAfter]).toEqual([1, 2]);
    expect(GIFT[GIFT.length - 1].gate.psi).toBe(true);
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
    expect([laurels(s), applesEarned(s)]).toEqual([1, 1]);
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

  it("gates abilities by main progress and allows free dialing without cooldown", () => {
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
    expect(buyLaw(s, 0)).toBe(false);
    s.best.shifts = 2;
    expect(buyLaw(s, 0)).toBe(true);
    expect(s.arena.pick).toBe(STEADY.length);

    expect([buyGift(s), buyGift(s), buyBrood(s)]).toEqual([true, true, true]);
    expect([s.arena.gift, s.arena.giftPick, activeGiftMode(s)]).toEqual([2, 2, "brood"]);
    expect([pickGift(s, 0), s.arena.giftPick, canDuel(s, "heracles")]).toEqual([true, 0, true]);
    expect([pickGiftMode(s, "rage"), activeGiftMode(s)]).toEqual([true, "rage"]);
  });

  it("keeps Aspects mutually exclusive and reports start parameters accurately", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.heracles = 6;
    s.arena.tiers.orpheus = 4;
    expect(useAspect(s, 0)).toBe(true);
    expect([activeAspect(s), wornMask(s)]).toEqual(["hydria", 1]);
    expect(useAspect(s, 1)).toBe(true);
    expect([activeAspect(s), wornMask(s)]).toEqual(["spire", 2]);
    expect(duelStart(s, "heracles").n0).toBe(1);
    expect(duelStart(s, "nemesis").divisor).toBe(1);
    expect(useAspect(s, 1)).toBe(true);
    expect([activeAspect(s), wornMask(s)]).toEqual(["none", 0]);
    expect(duelStart(s, "orpheus").n0).toBe(1);
    expect(duelStart(s, "heracles").n0).toBe(startCount(s));
    for (const o of OPPONENTS) expect(duelStart(s, o.id).n0).toBe(loadout(s, o.id).fighter.n0);
  });

  it("restarts the Arena of a save from before version 4", () => {
    const s = fresh();
    s.arena.tiers.heracles = 5;
    const old = JSON.parse(serialize(s));
    old.version = 3;
    old.arena = { steady: 3, growing: 2, pick: 4, rage: 2, charms: [true], worn: [true], tiers: { heracles: 9 } };
    const t = deserialize(JSON.stringify(old));
    expect([t.arena.tiers.heracles, t.arena.steady, t.version]).toEqual([0, 0, SAVE_VERSION]);
    expect(deserialize(serialize(s)).arena.tiers.heracles).toBe(5);
  });

  it("drops Steady rungs past 10 and the Moly from a version 4 save and keeps the picked law", () => {
    const v4 = JSON.parse(serialize(fresh()));
    v4.version = 4;
    v4.arena.steady = 5;
    v4.arena.pick = 7;
    const t = deserialize(JSON.stringify(v4));
    expect([t.arena.steady, REGROWTH[t.arena.pick].label]).toEqual([STEADY.length - 1, "W"]);
    v4.arena.pick = 4;
    v4.arena.aspects = [true, true, true, true];
    v4.arena.aspect = 3;
    const u = deserialize(JSON.stringify(v4));
    expect([u.arena.pick, u.arena.aspects.length, u.arena.aspect]).toEqual([STEADY.length - 1, ASPECTS.length, -1]);
  });

  it("frees the tree of a save from before version 4 so no currency goes negative", () => {
    const v3 = JSON.parse(serialize(fresh()));
    v3.version = 3;
    v3.arena = { steady: 5, tiers: { heracles: 12, orpheus: 7, medea: 6 }, psiTiers: { heracles: 3 } };
    v3.tree.root = 4;
    v3.tree.held = v3.tree.held.map(() => 0b111);
    const v2 = JSON.parse(serialize(fresh()));
    v2.version = 2;
    v2.arena = { boons: [0, 0, 0, 0, 0, 3, 0], tiers: { hercules: 9 } };
    delete v2.tree;
    for (const old of [v3, v2]) {
      const t = deserialize(JSON.stringify(old));
      expect([apples(t), laurels(t), lemmas(t) >= 0, t.tree.root, t.tree.held.every((h) => h === 0)]).toEqual([0, 0, true, 0, true]);
    }
  });

  it("moves records saved under former opponent ids", () => {
    const old = JSON.parse(serialize(fresh()));
    old.arena.tiers = { hercules: 4, geryon: 2, ladon: 1 };
    old.arena.psiTiers = { hercules: 3 };
    const t = deserialize(JSON.stringify(old)).arena;
    expect([t.tiers.heracles, t.tiers.hermes, t.tiers.philoctetes, t.psiTiers.heracles]).toEqual([4, 2, 1, 3]);
  });

  it("refunds abilities at once and rests every opponent", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.heracles = 6;
    expect([buySteady(s), buyLaw(s, 0), buyBrood(s), useAspect(s, 0)]).toEqual([true, true, true, true]);
    const left = laurels(s);
    expect([refundAbility(s, "law", 0), s.arena.pick, laurels(s) - left]).toEqual([true, 1, 2]);
    expect([refundAbility(s, "aspect", 0), s.arena.aspects[0], s.arena.aspect]).toEqual([true, false, -1]);
    expect([refundAbility(s, "brood"), s.arena.brood, s.arena.giftMode]).toEqual([true, false, "rage"]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "gift")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "heracles"), restLeft(s, "orpheus")]).toEqual([7, 0, false, REFUND_REST_MS]);
    s.playedMs += REFUND_REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
  });

  it("runs the game clock at a fifth of real time", () => {
    const s = fresh();
    play(s, 1000);
    expect([s.playedMs, s.gameMs]).toEqual([1000, 200]);
  });

  it("blocks Arena access during Challenges and Omega Challenges while keeping earned perks active", () => {
    const s = fresh();
    s.best.markups = 1;
    s.best.shifts = 3;
    s.ord = 49;
    fight(s, "heracles");
    s.arena.tiers.heracles = 6;
    s.challenge = 1;
    expect([
      arenaOpen(s),
      canDuel(s, "heracles"),
      fight(s, "heracles"),
      buySteady(s),
      buyLaw(s, 0),
      buyGift(s),
      buyBrood(s),
      useAspect(s, 0),
      pickRegrowth(s, 0),
      pickGift(s, 0),
      pickGiftMode(s, "rage"),
      refundAbility(s, "steady"),
      togglePerk(s, "holdRepeat"),
      hasPerk(s, "holdRepeat"),
    ]).toEqual([false, false, null, false, false, false, false, false, false, false, false, false, false, true]);
    s.challenge = 0;
    expect([arenaOpen(s), canDuel(s, "heracles")]).toEqual([true, true]);
    s.omega.active = 2;
    expect([arenaOpen(s), canDuel(s, "heracles")]).toEqual([false, false]);
  });
});
