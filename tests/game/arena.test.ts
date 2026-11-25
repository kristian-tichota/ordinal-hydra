import { describe, expect, it } from "vitest";
import { ASPECTS, BROOD, GIFT, LAWS, OPPONENTS, REFUND_REST_MS, REGROWTH, REST_CAP_MS, REST_MS, SAVE_VERSION, STEADY, type Style } from "../../src/config";
import {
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
  gateMet,
  goalStrength,
  hasPerk,
  hydraNumber,
  laurels,
  loadout,
  ownsRung,
  payout,
  pickGift,
  pickGiftMode,
  pickRegrowth,
  refundAbility,
  resolve,
  restFor,
  restLeft,
  startCount,
  strengthVs,
  superOpen,
  tierRules,
  togglePerk,
  useAspect,
  wornAspects,
  wornMask,
} from "../../src/game/arena";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { apples, lemmas } from "../../src/game/tree";
import { play } from "../../src/game/tick";
import { cmpStrength, strengthText } from "../../src/math/battle";
import { BHO } from "../../src/math/psi";

describe("arena", () => {
  it("orders goals under equal rules, lets every ally add a rule, and matches exact Laurel and Apple totals", () => {
    let totalLaurels = 0;
    let totalApples = 0;
    for (const o of OPPONENTS) {
      for (const ladder of [o.tiers, o.psiTiers]) {
        for (let i = 0; i < ladder.length; i++) {
          totalLaurels += ladder[i].laurels;
          totalApples += ladder[i].apples;
          for (const ally of ladder[i].allies ?? []) expect(Object.keys(tierRules(ally)).some((r) => !(r in o.rules))).toBe(true);
          const same = (ladder[i - 1]?.allies ?? []).join() === (ladder[i].allies ?? []).join();
          if (i > 0 && same) expect(cmpStrength(goalStrength(ladder[i - 1].goal), goalStrength(ladder[i].goal))).toBeLessThan(0);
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
    expect([heracles.after, heracles.psiBefore, heracles.psiAfter, heracles.laurels, heracles.apples]).toEqual([OPPONENTS[0].tiers.length, 0, 1, 1, 0]);
    expect([fight(s, "heracles")!.psiAfter, fight(s, "heracles")!.psiAfter]).toEqual([2, 2]);

    s.arena.worn = 0;
    expect(fight(s, "medea")!.psiAfter).toBe(0);
    s.playedMs += REST_MS;
    s.arena.worn = 1;
    expect([fight(s, "medea")!.psiAfter, fight(s, "medea")!.psiAfter]).toEqual([1, 2]);

    s.arena.pick = STEADY.length;
    expect([fight(s, "philoctetes")!.psiAfter, fight(s, "philoctetes")!.psiAfter]).toEqual([1, 2]);
    expect(GIFT[GIFT.length - 1].gate.psi).toBe(true);
  });

  it("pins the winning builds of every regular tier at the hydra where it first opens", () => {
    const PINS: readonly [Style, number, number, number, string][] = [
      ["heracles", 2, 48, 2, "n n+B"],
      ["heracles", 5, 54061, 4, "n n+B n+H n+H+B"],
      ["orpheus", 2, 71, 2, "10 10+B"],
      ["orpheus", 3, 16, 3, "10+S 10+S+B 10+SA 10+SA+B"],
      ["orpheus", 4, 13378, 4, "W+A+B"],
      ["orpheus", 5, 26737014, 6, "5+HS+B"],
      ["iolaus", 2, 76, 3, "n+S+B n+SA+B"],
      ["iolaus", 3, 26737014, 6, "n+HS+B"],
      ["medea", 2, 363, 2, "n+H n+H+B"],
      ["medea", 3, 54061, 4, "n+H+B"],
      ["apollo", 1, 2504, 2, "n+H n+H+B"],
      ["apollo", 2, 16, 3, "10+S 10+S+B 10+SA 10+SA+B"],
      ["apollo", 3, 13378, 4, "W+B W+A+B"],
      ["nemesis", 1, 363, 2, "n+B"],
      ["nemesis", 2, 14054, 3, "n+H+B"],
      ["hermes", 1, 184, 4, "10+S 10+S+B 10+SA 10+SA+B"],
      ["hermes", 2, 13378, 4, "5+HS 5+HS+B"],
      ["hermes", 3, 1062921, 4, "W+A+B"],
      ["philoctetes", 1, 184, 4, "5+HS+B"],
      ["philoctetes", 2, 6149965352, 7, "n+HS+B"],
    ];
    const tag = (s: ReturnType<typeof fresh>): string =>
      `${REGROWTH[s.arena.pick].label}${s.arena.worn ? "+" : ""}${ASPECTS.map((a, i) => (s.arena.worn & (1 << i) ? a.name[0] : "")).join("")}${s.arena.giftMode === "brood" ? "+B" : ""}`;
    for (const [style, tier, ord, shifts, expected] of PINS) {
      const s = fresh();
      s.ord = ord;
      s.shifts = s.best.shifts = shifts;
      s.best.markups = 1;
      for (const o of OPPONENTS) s.arena.tiers[o.id] = o.id === style ? tier - 1 : 0;
      s.arena.steady = STEADY.length - 1;
      s.arena.laws = LAWS.map((l) => gateMet(s, l.gate));
      s.arena.aspects = ASPECTS.map((a) => gateMet(s, a.gate));
      s.arena.brood = true;
      while (s.arena.gift + 1 < GIFT.length && gateMet(s, GIFT[s.arena.gift + 1].gate)) s.arena.gift++;
      s.arena.giftPick = s.arena.gift;
      const charms = [0, ...ASPECTS.map((a, i) => (!a.form && s.arena.aspects[i] ? 1 << i : 0)).filter(Boolean)];
      const form = ASPECTS.findIndex((a) => a.form);
      const worn = s.arena.aspects[form] ? [...charms, ...charms.map((m) => m | (1 << form))] : charms;
      const goal = goalStrength(OPPONENTS.find((o) => o.id === style)!.tiers[tier - 1].goal);
      const winners: string[] = [];
      for (let pick = 0; pick < REGROWTH.length; pick++) {
        if (!ownsRung(s, pick)) continue;
        for (const w of worn) {
          for (const mode of ["rage", "brood"] as const) {
            Object.assign(s.arena, { pick, worn: w, giftMode: mode });
            if (cmpStrength(strengthVs(s, style), goal) >= 0) winners.push(tag(s));
          }
        }
      }
      expect(`${style} ${tier}: ${winners.join(" ")}`).toBe(`${style} ${tier}: ${expected}`);
    }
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
    expect([first.before, first.after, first.laurels, first.apples, first.perks]).toEqual([0, 1, 2, 1, ["holdRepeat"]]);
    expect([laurels(s), applesEarned(s)]).toEqual([2, 1]);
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
    expect([s.arena.tiers.heracles, laurels(s)]).toEqual([1, 2]);
  });

  it("rests an opponent after a lost duel, twice as long after each further loss in a row, until a win", () => {
    const s = fresh();
    s.ord = 49;
    fight(s, "heracles");
    expect(fight(s, "heracles")!.laurels).toBe(0);
    expect([canDuel(s, "heracles"), restLeft(s, "heracles")]).toEqual([false, REST_MS]);
    expect(fight(s, "heracles")).toBeNull();
    s.playedMs += REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
    fight(s, "heracles");
    expect(restLeft(s, "heracles")).toBe(2 * REST_MS);
    expect([1, 2, 3, 5, 6, 9].map(restFor)).toEqual([REST_MS, 2 * REST_MS, 4 * REST_MS, REST_CAP_MS, REST_CAP_MS, REST_CAP_MS]);
    s.playedMs += 2 * REST_MS;
    s.ord = 10 ** 6;
    s.best.markups = s.best.shifts = 2;
    s.arena.laws = [true, false];
    s.arena.pick = STEADY.length;
    fight(s, "heracles");
    expect([s.arena.tiers.heracles, s.arena.losses.heracles]).toEqual([2, 0]);
  });

  it("gates abilities by main progress and allows free dialing without cooldown", () => {
    const s = fresh();
    s.ord = 99;
    expect(fight(s, "orpheus")).toBeNull();
    fight(s, "heracles");
    expect(buySteady(s)).toBe(false);
    s.best.markups = 1;
    expect(buySteady(s)).toBe(true);
    expect([s.arena.steady, s.arena.pick, laurels(s)]).toEqual([1, 1, 1]);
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

  it("wears the Spire beside one charm, swaps charms, and reports start parameters accurately", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.heracles = 6;
    s.arena.tiers.orpheus = 4;
    expect(useAspect(s, 0)).toBe(true);
    expect([wornAspects(s), wornMask(s)]).toEqual([["hydria"], 1]);
    expect(useAspect(s, 1)).toBe(true);
    expect([wornAspects(s), wornMask(s)]).toEqual([["hydria", "spire"], 3]);
    expect(duelStart(s, "heracles").n0).toBe(1);
    expect(duelStart(s, "nemesis").divisor).toBe(1);
    expect(useAspect(s, 2)).toBe(true);
    expect(wornAspects(s)).toEqual(["spire", "aegis"]);
    expect([useAspect(s, 1), useAspect(s, 2)]).toEqual([true, true]);
    expect([wornAspects(s), wornMask(s)]).toEqual([[], 0]);
    expect(duelStart(s, "orpheus").n0).toBe(1);
    expect(duelStart(s, "heracles").n0).toBe(startCount(s));
    for (const o of OPPONENTS) expect(duelStart(s, o.id).n0).toBe(loadout(s, o.id).fighter.n0);
  });

  it("restarts the Arena of a save from before the current ladders", () => {
    const s = fresh();
    s.arena.tiers.heracles = 5;
    s.arena.worn = 2;
    const old = JSON.parse(serialize(s));
    old.version = 5;
    old.arena.aspect = 1;
    old.arena.tiers.heracles = 9;
    const t = deserialize(JSON.stringify(old));
    expect([t.arena.tiers.heracles, t.arena.worn, t.version]).toEqual([0, 0, SAVE_VERSION]);
    expect(deserialize(serialize(s)).arena.tiers.heracles).toBe(5);
    expect(deserialize(serialize(s)).arena.worn).toBe(2);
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
    expect([refundAbility(s, "aspect", 0), s.arena.aspects[0], s.arena.worn]).toEqual([true, false, 0]);
    expect([refundAbility(s, "brood"), s.arena.brood, s.arena.giftMode]).toEqual([true, false, "rage"]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "gift")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "heracles"), restLeft(s, "orpheus")]).toEqual([8, 0, false, REFUND_REST_MS]);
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
