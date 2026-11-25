import { describe, expect, it } from "vitest";
import { ASPECTS, BROOD, CLASSES, type ClassId, GIFT, LAWS, OPPONENTS, REFUND_REST_MS, REGROWTH, REST_CAP_MS, REST_MS, SAVE_VERSION, STEADY, type Style } from "../../src/config";
import {
  activeGiftMode,
  applesEarned,
  arenaOpen,
  buyBrood,
  buyGift,
  buyLaw,
  buySteady,
  canDuel,
  classLimit,
  duelStart,
  earnedPerk,
  fight,
  gateMet,
  goalStrength,
  hasPerk,
  hydraNumber,
  laurels,
  loadout,
  nextTier,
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
  tierOpen,
  tierRules,
  togglePerk,
  useAspect,
  wornAspects,
  weighIn,
  wornMask,
} from "../../src/game/arena";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { apples, lemmas } from "../../src/game/tree";
import { play } from "../../src/game/tick";
import { cmpStrength, strengthText } from "../../src/math/battle";
import { toText } from "../../src/math/ordinal";
import { BHO } from "../../src/math/psi";

const BIG = 3 ** 27 + 5;

/** A state at an opponent's tier that owns every ability its progress allows. */
function armed(style: Style, tier: number, ord: number, shifts: number): ReturnType<typeof fresh> {
  const s = fresh();
  s.ord = ord;
  s.shifts = s.best.shifts = shifts;
  s.best.markups = 1;
  for (const o of OPPONENTS) s.arena.tiers[o.id] = o.id === style ? tier - 1 : 0;
  s.arena.steady = STEADY.length - 1;
  s.arena.laws = LAWS.map((l) => gateMet(s, l.gate));
  s.arena.aspects = ASPECTS.map((a) => gateMet(s, a.gate));
  s.arena.brood = gateMet(s, BROOD.gate);
  while (s.arena.gift + 1 < GIFT.length && gateMet(s, GIFT[s.arena.gift + 1].gate)) s.arena.gift++;
  s.arena.giftPick = s.arena.gift;
  return s;
}

/** Lists the build families that win an opponent's next tier, each at the largest owned Gift. */
function winners(s: ReturnType<typeof fresh>, style: Style): string {
  const charms = [0, ...ASPECTS.map((a, i) => (!a.form && s.arena.aspects[i] ? 1 << i : 0)).filter(Boolean)];
  const form = ASPECTS.findIndex((a) => a.form);
  const worn = s.arena.aspects[form] ? [...charms, ...charms.map((m) => m | (1 << form))] : charms;
  const goal = goalStrength(nextTier(s, style)!.goal);
  const out: string[] = [];
  for (let pick = 0; pick < REGROWTH.length; pick++) {
    if (!ownsRung(s, pick)) continue;
    for (const w of worn) {
      for (const mode of s.arena.brood ? (["rage", "brood"] as const) : (["rage"] as const)) {
        Object.assign(s.arena, { pick, worn: w, giftMode: mode });
        if (cmpStrength(strengthVs(s, style), goal) >= 0) out.push(`${REGROWTH[pick].label}${w ? "+" : ""}${ASPECTS.map((a, i) => (w & (1 << i) ? a.name[0] : "")).join("")}${mode === "brood" ? "+B" : ""}`);
      }
    }
  }
  return out.join(" ");
}

describe("arena", () => {
  it("orders goals within a class and rule set, lets every ally add a rule, and matches exact Laurel and Apple totals", () => {
    let totalLaurels = 0;
    let totalApples = 0;
    for (const o of OPPONENTS) {
      for (let i = 0; i < o.tiers.length; i++) {
        const t = o.tiers[i];
        totalLaurels += t.laurels;
        totalApples += t.apples;
        for (const ally of t.allies ?? []) expect(Object.keys(tierRules(ally)).some((r) => !(r in o.rules))).toBe(true);
        const prev = o.tiers[i - 1];
        if (prev && prev.cls === t.cls && (prev.allies ?? []).join() === (t.allies ?? []).join()) expect(cmpStrength(goalStrength(prev.goal), goalStrength(t.goal))).toBeLessThan(0);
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

  it("trims a hydra above the class limit to the largest hydra in the class base, and every ψ hydra", () => {
    expect(toText(classLimit("linear"))).toBe("ω·9+9");
    expect(toText(classLimit("polynomial"))).toBe("ω^5·5+ω^4·5+ω^3·5+ω^2·5+ω·5+5");
    expect([classLimit("exponential").length, classLimit("doubleExponential").length]).toEqual([16, 27]);
    const s = fresh();
    s.ord = 99;
    expect([weighIn(s, "linear").trimmed, weighIn(s, "polynomial").trimmed]).toEqual([false, false]);
    s.ord = 100;
    const w = weighIn(s, "linear");
    expect([toText(w.ord), w.base, w.trimmed]).toEqual(["ω·9+9", 10, true]);
    s.ord = BHO * 3;
    s.collapse.unlocked = true;
    s.shifts = s.best.shifts = 7;
    for (const id of Object.keys(CLASSES) as ClassId[]) expect([weighIn(s, id).trimmed, weighIn(s, id).base]).toEqual([true, CLASSES[id].base]);
  });

  it("pins the winning build families of each tier where the tuned route first wins it and at its class limit", () => {
    const PINS: readonly [Style, number, number, number, string, string][] = [
      ["medea", 1, 546, 2, "n+H n+H+B", "n+H n+H+B"],
      ["apollo", 1, 1119, 2, "n+H", "2+S 2+S+B 2+SA 2+SA+B 3+S 3+S+B 3+SA 3+SA+B 5 5+B 5+A 5+A+B 5+S 5+S+B 5+HS 5+HS+B 5+SA 5+SA+B 10 10+B 10+H 10+H+B 10+A 10+A+B 10+S 10+S+B 10+HS 10+HS+B 10+SA 10+SA+B n n+B n+H n+H+B n+A n+A+B W W+B W+H W+H+B W+A W+A+B"],
      ["nemesis", 1, 1119, 2, "n+B", "n n+B n+H+B"],
      ["orpheus", 3, 1984, 3, "W+A W+A+B", "10+S 10+S+B 10+SA 10+SA+B W+A W+A+B"],
      ["iolaus", 2, 1984, 3, "n+S n+S+B n+HS n+HS+B n+SA n+SA+B", "10+S 10+S+B 10+SA 10+SA+B n+S n+S+B n+HS n+HS+B n+SA n+SA+B"],
      ["hermes", 1, 15575, 4, "W+A+B", "10+S 10+S+B 10+SA 10+SA+B W+A W+A+B"],
      ["philoctetes", 1, 15575, 4, "5+HS 5+HS+B", "5+HS 5+HS+B n+H"],
      ["medea", 2, 865874, 4, "n+H+B", "n+H+B"],
      ["orpheus", 4, 122318, 5, "5+HS 5+HS+B", "5+H 5+H+B 5+HS 5+HS+B"],
      ["apollo", 2, 122318, 5, "W W+B W+H W+H+B W+A W+A+B", "W W+B W+H W+H+B W+A W+A+B"],
      ["nemesis", 2, 122318, 5, "W+B W+H+B W+A+B", "n+H+B W W+B W+H+B W+A W+A+B"],
      ["medea", 3, 1176196, 6, "5+HS 5+HS+B", "5+HS 5+HS+B 10+H+B W+H"],
      ["apollo", 3, 1176196, 6, "W W+B W+H W+H+B W+A W+A+B", "10+S 10+S+B 10+SA 10+SA+B W W+B W+H W+H+B W+A W+A+B"],
      ["hermes", 2, 1176196, 6, "5+HS 5+HS+B", "5+HS 5+HS+B"],
      ["iolaus", 3, 1094729305, 7, "n+HS n+HS+B", "n+HS n+HS+B"],
      ["philoctetes", 2, 1094729305, 7, "n+HS+B", "n+H+B n+HS+B"],
    ];
    for (const [style, tier, ord, shifts, open, limit] of PINS) {
      expect(`${style} ${tier}: ${winners(armed(style, tier, ord, shifts), style)}`).toBe(`${style} ${tier}: ${open}`);
      const s = armed(style, tier, BIG, 7);
      expect(weighIn(s, nextTier(s, style)!.cls).trimmed).toBe(true);
      expect(`${style} ${tier} limit: ${winners(s, style)}`).toBe(`${style} ${tier} limit: ${limit}`);
    }
  });

  it("opens a tier only once its own progress gate is met and marks tiers won before the trim", () => {
    const s = armed("orpheus", 3, 1984, 3);
    s.best.shifts = 2;
    expect([tierOpen(s, "orpheus"), canDuel(s, "orpheus"), fight(s, "orpheus")]).toEqual([false, false, null]);
    s.best.shifts = s.shifts = 3;
    Object.assign(s.arena, { pick: STEADY.length + 1, worn: 4, giftMode: "rage" });
    const r = fight(s, "orpheus")!;
    expect([r.after, r.trimmed, s.arena.early.orpheus]).toEqual([3, false, 0b100]);
    const t = armed("orpheus", 3, BIG, 7);
    Object.assign(t.arena, { pick: STEADY.length + 1, worn: 4, giftMode: "rage" });
    const u = fight(t, "orpheus")!;
    expect([u.after, u.trimmed, t.arena.early.orpheus]).toEqual([3, true, 0]);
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
    expect([s.arena.steady, s.arena.pick, laurels(s)]).toEqual([1, 1, 0]);
    expect(pickRegrowth(s, 0)).toBe(true);
    expect(pickRegrowth(s, STEADY.length)).toBe(false);

    s.arena.tiers.heracles = 4;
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
    s.arena.tiers.heracles = 4;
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
    old.version = 6;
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
    const t = deserialize(JSON.stringify(old)).arena;
    expect([t.tiers.heracles, t.tiers.hermes, t.tiers.philoctetes]).toEqual([4, 2, 1]);
  });

  it("refunds abilities at once and rests every opponent", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    s.arena.tiers.heracles = 4;
    expect([buySteady(s), buyLaw(s, 0), buyBrood(s), useAspect(s, 0)]).toEqual([true, true, true, true]);
    const left = laurels(s);
    expect([refundAbility(s, "law", 0), s.arena.pick, laurels(s) - left]).toEqual([true, 1, 2]);
    expect([refundAbility(s, "aspect", 0), s.arena.aspects[0], s.arena.worn]).toEqual([true, false, 0]);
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
    s.arena.tiers.heracles = 4;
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
