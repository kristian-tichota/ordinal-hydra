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
  laurelsEarned,
  loadout,
  nextTier,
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

/** Laurel cost of owning exactly one build: a regrowth rung, a worn mask, a Gift rank, and Brood. */
function buildCost(rung: number, worn: number, rank: number, brood: boolean): number {
  let c = rung < STEADY.length ? STEADY.slice(1, rung + 1).reduce((a, x) => a + x.cost, 0) : LAWS[rung - STEADY.length].cost;
  ASPECTS.forEach((x, i) => worn & (1 << i) && (c += x.cost));
  return c + GIFT.slice(1, rank + 1).reduce((a, x) => a + x.cost, 0) + (brood ? BROOD.cost : 0);
}

/** Returns the Laurel cost of the cheapest build the progress allows that wins an opponent's next tier, up to a cap. */
function cheapestWin(s: ReturnType<typeof fresh>, style: Style, cap = 99): number {
  const ok = (g: { shifts?: number; markups?: number }): boolean => gateMet(s, g);
  const rungs = REGROWTH.map((_, i) => i).filter((i) => (i < STEADY.length ? STEADY.slice(0, i + 1).every((x) => ok(x.gate)) : ok(LAWS[i - STEADY.length].gate)));
  const charms = [0, ...ASPECTS.map((a, i) => (!a.form && ok(a.gate) ? 1 << i : 0)).filter(Boolean)];
  const form = ASPECTS.findIndex((a) => a.form);
  const worn = ok(ASPECTS[form].gate) ? [...charms, ...charms.map((m) => m | (1 << form))] : charms;
  const builds: [number, number, number, boolean, number][] = [];
  for (const rung of rungs) for (const w of worn) for (let rank = 0; rank < GIFT.length && ok(GIFT[rank].gate); rank++) {
    for (const brood of rank > 0 && ok(BROOD.gate) ? [false, true] : [false]) builds.push([rung, w, rank, brood, buildCost(rung, w, rank, brood)]);
  }
  builds.sort((x, y) => x[4] - y[4]);
  const goal = goalStrength(nextTier(s, style)!.goal);
  const a = s.arena;
  for (const [rung, w, rank, brood, c] of builds) {
    if (c > cap) break;
    Object.assign(a, { steady: rung < STEADY.length ? rung : 0, laws: LAWS.map((_, i) => rung === STEADY.length + i), aspects: ASPECTS.map((_, i) => (w & (1 << i)) !== 0), gift: rank, brood, pick: rung, worn: w, giftPick: rank, giftMode: brood ? "brood" : "rage" });
    if (cmpStrength(strengthVs(s, style), goal) >= 0) return c;
  }
  return Infinity;
}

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

describe("arena", () => {
  it("orders goals within a class and rule set, lets every ally add a rule, and pays fewer Laurels than the abilities cost", () => {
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
    const abilityCost = buildCost(STEADY.length - 1, 0, GIFT.length - 1, true) + LAWS.reduce((a, x) => a + x.cost, 0) + ASPECTS.reduce((a, x) => a + x.cost, 0);
    expect(OPPONENTS.length).toBe(8);
    expect([totalLaurels, totalApples, abilityCost > 2 * totalLaurels]).toEqual([13, 162, true]);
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

  it("replays a tight route: each tier costs exactly the Laurels earned, no open tier is cheaper, and the limit eases it slightly", () => {
    const ROUTE: readonly [Style, number, number, number][] = [
      ["heracles", 52, 0, 0],
      ["orpheus", 85, 1, 1],
      ["nemesis", 718, 2, 4],
      ["orpheus", 1984, 3, 6],
      ["apollo", 1984, 3, 6],
      ["medea", 1984, 3, 7],
      ["iolaus", 1984, 3, 7],
      ["iolaus", 1984, 3, 10],
      ["orpheus", 1984, 3, 11],
      ["hermes", 21747, 4, 11],
      ["philoctetes", 21747, 4, 12],
      ["orpheus", 122318, 5, 12],
      ["medea", 1176196, 6, 12],
      ["hermes", 1176196, 6, 12],
      ["iolaus", 1094729305, 7, 13],
    ];
    const won = Object.fromEntries(OPPONENTS.map((o) => [o.id, 0])) as Record<Style, number>;
    const at = (ord: number, shifts: number): ReturnType<typeof fresh> => {
      const s = fresh();
      s.ord = ord;
      s.shifts = s.best.shifts = shifts;
      s.best.markups = 1;
      Object.assign(s.arena.tiers, won);
      return s;
    };
    for (const [style, ord, shifts, cost] of ROUTE) {
      const s = at(ord, shifts);
      const earned = laurelsEarned(s);
      expect(`${style} ${s.arena.tiers[style] + 1}: ${cheapestWin(s, style)}`).toBe(`${style} ${s.arena.tiers[style] + 1}: ${cost}`);
      expect(earned - cost).toBeGreaterThanOrEqual(0);
      expect(earned - cost).toBeLessThanOrEqual(1);
      for (const o of OPPONENTS) if (o.id !== style && o.id !== "heracles" && tierOpen(s, o.id)) expect(`${o.id} below ${cost}: ${cheapestWin(s, o.id, cost - 1)}`).toBe(`${o.id} below ${cost}: Infinity`);
      const top = at(BIG, 7);
      top.arena.tiers[style] = s.arena.tiers[style];
      expect(cost - cheapestWin(top, style)).toBeLessThanOrEqual(3);
      won[style] = style === "heracles" ? 3 : won[style] + 1;
    }
  });

  it("opens a tier only once its own progress gate is met and marks tiers won before the trim", () => {
    const s = armed("orpheus", 4, 122318, 5);
    s.best.shifts = 4;
    expect([tierOpen(s, "orpheus"), canDuel(s, "orpheus"), fight(s, "orpheus")]).toEqual([false, false, null]);
    s.best.shifts = s.shifts = 5;
    Object.assign(s.arena, { pick: 2, worn: 3, giftMode: "rage", giftPick: 0 });
    const r = fight(s, "orpheus")!;
    expect([r.after, r.trimmed, s.arena.early.orpheus]).toEqual([4, false, 0b1000]);
    const t = armed("orpheus", 4, BIG, 7);
    Object.assign(t.arena, { pick: 2, worn: 3, giftMode: "rage", giftPick: 0 });
    const u = fight(t, "orpheus")!;
    expect([u.after, u.trimmed, t.arena.early.orpheus]).toEqual([4, true, 0]);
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

    Object.assign(s.arena.tiers, { orpheus: 2, iolaus: 2, nemesis: 1 });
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
    s.arena.aspects = [true, true, true];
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
    Object.assign(s.arena.tiers, { heracles: 4, orpheus: 2, iolaus: 2, nemesis: 1 });
    expect([buySteady(s), buyLaw(s, 0), buyBrood(s), useAspect(s, 0)]).toEqual([true, true, true, true]);
    const left = laurels(s);
    expect([refundAbility(s, "law", 0), s.arena.pick, laurels(s) - left]).toEqual([true, 1, LAWS[0].cost]);
    expect([refundAbility(s, "aspect", 0), s.arena.aspects[0], s.arena.worn]).toEqual([true, false, 0]);
    expect([refundAbility(s, "brood"), s.arena.brood, s.arena.giftMode]).toEqual([true, false, "rage"]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "gift")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "heracles"), restLeft(s, "orpheus")]).toEqual([11, 0, false, REFUND_REST_MS]);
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
