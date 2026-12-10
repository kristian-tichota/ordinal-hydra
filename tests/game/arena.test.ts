import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ASPECTS, BROOD, CLASSES, type ClassId, GIFT, LAWS, OPPONENTS, REFUND_REST_MS, REGROWTH, REST_CAP_MS, REST_MS, SAVE_VERSION, STEADY, type Style, opponentSigns } from "../../src/config";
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
  earnedPerk,
  fight,
  gateMet,
  goalStrength,
  hasPerk,
  laurels,
  laurelsEarned,
  laurelsSpent,
  lessonDuel,
  loadout,
  nextTier,
  payout,
  pickGift,
  pickGiftMode,
  pickRegrowth,
  refundAbility,
  refundAll,
  resolve,
  restFor,
  restLeft,
  settleLaurels,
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
import { clockSpeed } from "../../src/game/rules";
import { play } from "../../src/game/tick";
import { type Battle, cmpStrength, strike } from "../../src/math/battle";
import { toText } from "../../src/math/ordinal";
import { BHO } from "../../src/math/psi";

const BIG = 3 ** 27 + 5;

/** Laurel cost of owning exactly one build: rung, worn mask, Gift rank, and Brood. */
function buildCost(rung: number, worn: number, rank: number, brood: boolean): number {
  let c = rung < STEADY.length ? STEADY.slice(1, rung + 1).reduce((a, x) => a + x.cost, 0) : LAWS[rung - STEADY.length].cost;
  ASPECTS.forEach((x, i) => worn & (1 << i) && (c += x.cost));
  return c + GIFT.slice(1, rank + 1).reduce((a, x) => a + x.cost, 0) + (brood ? BROOD.cost : 0);
}

/** Returns the Laurels of the cheapest allowed build that wins the next tier, capped. */
function cheapestWin(s: ReturnType<typeof fresh>, style: Style, cap = 99): number {
  const ok = (g: { shifts?: number; markups?: number }): boolean => gateMet(s, g);
  const rungs = REGROWTH.map((_, i) => i).filter((i) => (i < STEADY.length ? STEADY.slice(0, i + 1).every((x) => ok(x.gate)) : ok(LAWS[i - STEADY.length].gate)));
  const worn = [0, ...ASPECTS.map((a, i) => (ok(a.gate) ? 1 << i : 0)).filter(Boolean)];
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
  it("keeps the save order of laws and Aspects", () => {
    expect(LAWS.map((l) => l.value.kind)).toEqual(["lin", "chorus"]);
    expect(ASPECTS.map((a) => a.id)).toEqual(["hydria", "spire", "aegis"]);
  });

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
    expect([totalLaurels, totalApples, abilityCost]).toEqual([19, 162, 35]);
  });

  it("gives every opponent a hint, or hinted single-rule opponents that cover its rules and lend their signs", () => {
    const owners = new Map(OPPONENTS.filter((o) => o.text && Object.keys(o.rules).length === 1).map((o) => [Object.keys(o.rules)[0], o]));
    for (const o of OPPONENTS) {
      const rules = Object.keys(o.rules);
      if (o.text || rules.length === 0) {
        expect(opponentSigns(o)).toEqual([o.glyph]);
        continue;
      }
      expect(rules.length).toBeGreaterThan(1);
      for (const r of rules) expect(owners.has(r)).toBe(true);
      expect(o.glyph).toBeUndefined();
      expect([...opponentSigns(o)].sort()).toEqual(rules.map((r) => owners.get(r)!.glyph).sort());
    }
  });

  it("ends every lesson within a few cuts on the real engine and pays nothing", () => {
    const lessons = [...OPPONENTS.flatMap((o) => (o.lesson ? [{ rules: o.rules, lesson: o.lesson }] : [])), ...ASPECTS.map((a) => ({ rules: {}, lesson: a.lesson })), { rules: {}, lesson: BROOD.lesson }, ...LAWS.map((l) => ({ rules: {}, lesson: l.lesson! }))];
    expect(OPPONENTS.filter((o) => !o.lesson).every((o) => Object.keys(o.rules).length > 1)).toBe(true);
    expect(lessons.length).toBe(12);
    for (const { rules, lesson } of lessons) {
      const r = lessonDuel("heracles", rules, lesson);
      let b: Battle = { ord: r.fighter.ord, n: new Decimal(r.fighter.n0), regrew: 0, gain: new Decimal(0), mark: null };
      let cuts = 0;
      for (; b.ord.length > 0 && !b.collapsed && cuts < 20; cuts++) b = strike(b, rules, r.fighter, 1);
      expect(cuts).toBeGreaterThanOrEqual(4);
      expect(cuts).toBeLessThanOrEqual(12);
      expect(lesson.regrowth.kind === "const" ? lesson.regrowth.c : 2).toBe(2);
      expect([r.after - r.before, r.laurels, r.apples, r.restMs]).toEqual([0, 0, 0, 0]);
    }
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

  it("replays a maximized route whose Laurel costs enforce an unknown tier order", () => {
    const ROUTE: readonly [Style, number, number, number][] = [
      ["heracles", 50, 0, 0],
      ["orpheus", 100, 0, 1],
      ["apollo", 4 * 8 ** 3, 2, 5],
      ["orpheus", 4 * 8 ** 3, 2, 6],
      ["iolaus", 4 * 8 ** 3, 2, 9],
      ["nemesis", 2 * 7 ** 4, 3, 11],
      ["medea", 2 * 6 ** 7, 4, 7],
      ["iolaus", 2 * 6 ** 7, 4, 9],
      ["hermes", 2 * 5 ** 11, 5, 9],
      ["orpheus", 2 * 5 ** 11, 5, 10],
      ["philoctetes", 5 ** 10, 5, 14],
      ["apollo", 5 ** 10, 5, 14],
      ["philoctetes", 4 ** 16, 6, 12],
      ["medea", 4 ** 16, 6, 16],
      ["iolaus", 4 ** 16, 6, 16],
      ["hermes", 4 ** 16, 6, 19],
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
      expect(earned).toBeGreaterThanOrEqual(cost);
      won[style] = style === "heracles" ? 3 : won[style] + 1;
    }
    const checkBlocked = (ord: number, shifts: number, tiers: Partial<Record<Style, number>>, style: Style): void => {
      const s = fresh();
      s.ord = ord;
      s.shifts = s.best.shifts = shifts;
      s.best.markups = 1;
      Object.assign(s.arena.tiers, tiers);
      expect(cheapestWin(s, style, laurelsEarned(s))).toBe(Infinity);
    };
    checkBlocked(4 * 8 ** 3, 2, { heracles: 1, orpheus: 1 }, "orpheus");
    checkBlocked(4 * 8 ** 3, 2, { heracles: 1, orpheus: 1, apollo: 1 }, "iolaus");
    checkBlocked(5 ** 10, 5, { heracles: 3, orpheus: 2, apollo: 1, iolaus: 2, nemesis: 1, medea: 1 }, "philoctetes");
    checkBlocked(5 ** 10, 5, { heracles: 3, orpheus: 2, apollo: 1, iolaus: 2, nemesis: 1, medea: 1 }, "apollo");
    checkBlocked(4 ** 16, 6, { heracles: 4, orpheus: 3, apollo: 2, iolaus: 2, nemesis: 1, medea: 1, hermes: 1, philoctetes: 1 }, "hermes");
  });

  it("keeps every non-Heracles tier distinct at the class limits without a dominant build", () => {
    const s = fresh();
    s.ord = BIG;
    s.shifts = s.best.shifts = 7;
    s.best.markups = 1;
    const total = laurelsEarned(Object.assign(fresh(), { arena: { ...fresh().arena, tiers: Object.fromEntries(OPPONENTS.map((o) => [o.id, o.tiers.length])) } }));
    const worn = [0, ...ASPECTS.map((_, i) => 1 << i)];
    let widest = 0;
    for (let rung = 0; rung < REGROWTH.length; rung++) {
      for (const w of worn) {
        for (let rank = 0; rank < GIFT.length; rank++) {
          for (const brood of rank > 0 ? [false, true] : [false]) {
            if (buildCost(rung, w, rank, brood) > total) continue;
            let wins = 0;
            Object.assign(s.arena, { steady: rung < STEADY.length ? rung : 0, laws: LAWS.map((_, i) => rung === STEADY.length + i), aspects: ASPECTS.map((_, i) => (w & (1 << i)) !== 0), gift: rank, brood, pick: rung, worn: w, giftPick: rank, giftMode: brood ? "brood" : "rage" });
            for (const o of OPPONENTS) {
              if (o.id === "heracles") continue;
              for (let t = 0; t < o.tiers.length; t++) {
                s.arena.tiers[o.id] = t;
                if (cmpStrength(strengthVs(s, o.id), goalStrength(o.tiers[t].goal)) >= 0) wins++;
              }
            }
            if (wins > widest) widest = wins;
          }
        }
      }
    }
    expect(widest).toBeLessThanOrEqual(8);
  });

  it("opens a tier only once its own progress gate is met and reports the trim", () => {
    const s = armed("iolaus", 3, 4 ** 16, 6);
    s.best.shifts = 5;
    expect([tierOpen(s, "iolaus"), canDuel(s, "iolaus"), fight(s, "iolaus")]).toEqual([false, false, null]);
    s.best.shifts = s.shifts = 6;
    Object.assign(s.arena, { pick: 4, worn: 2, giftMode: "brood", giftPick: 4 });
    const r = fight(s, "iolaus")!;
    expect([r.after, r.trimmed]).toEqual([3, false]);
    const t = armed("iolaus", 3, BIG, 7);
    Object.assign(t.arena, { pick: 4, worn: 2, giftMode: "brood", giftPick: 4 });
    const u = fight(t, "iolaus")!;
    expect([u.after, u.trimmed]).toEqual([3, true]);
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

  it("lets a setting stop Tidy garden inside Challenges", () => {
    const markups = (off: boolean): number => {
      const s = fresh();
      s.arena.tiers.heracles = 4;
      Object.assign(s, { ord: 1000, challenge: 1 });
      s.settings.tidyOffInChallenges = off;
      play(s, 6000 / clockSpeed(s));
      return s.best.markups;
    };
    expect(markups(false)).toBeGreaterThan(0);
    expect(markups(true)).toBe(0);
  });

  it("pays a duel only when it is paid out", () => {
    const s = fresh();
    s.ord = 49;
    const r = resolve(s, "heracles")!;
    expect([r.after, s.arena.tiers.heracles, laurels(s)]).toEqual([1, 0, 0]);
    payout(s, r);
    expect([s.arena.tiers.heracles, laurels(s)]).toEqual([1, 2]);
  });

  it("rests an opponent after a lost duel, capped at 30 s, until a win", () => {
    const s = fresh();
    s.ord = 49;
    fight(s, "heracles");
    const miss = fight(s, "heracles")!;
    expect([miss.laurels, miss.restMs]).toEqual([0, REST_MS]);
    expect([canDuel(s, "heracles"), restLeft(s, "heracles")]).toEqual([false, REST_MS]);
    expect(fight(s, "heracles")).toBeNull();
    s.playedMs += REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
    fight(s, "heracles");
    expect(restLeft(s, "heracles")).toBe(REST_CAP_MS);
    expect([1, 2, 3, 5].map(restFor)).toEqual([REST_MS, REST_CAP_MS, REST_CAP_MS, REST_CAP_MS]);
    s.playedMs += REST_CAP_MS;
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

  it("wears one Aspect at a time and lets Hubris read the entering counter before Spire", () => {
    const s = fresh();
    s.best.shifts = 4;
    s.best.markups = 1;
    s.arena.tiers.heracles = 4;
    s.arena.tiers.orpheus = 3;
    s.arena.aspects = [true, true, true];
    expect(useAspect(s, 0)).toBe(true);
    expect([wornAspects(s), wornMask(s)]).toEqual([["hydria"], 1]);
    expect(useAspect(s, 1)).toBe(true);
    expect([wornAspects(s), wornMask(s)]).toEqual([["spire"], 2]);
    expect(loadout(s, "heracles").fighter.n0).toBe(1);
    expect(loadout(s, "nemesis").fighter.divisor).toBe(startCount(s));
    expect(useAspect(s, 2)).toBe(true);
    expect(wornAspects(s)).toEqual(["aegis"]);
    expect(useAspect(s, 2)).toBe(true);
    expect([wornAspects(s), wornMask(s)]).toEqual([[], 0]);
    expect(loadout(s, "orpheus").fighter.n0).toBe(1);
    expect(loadout(s, "heracles").fighter.n0).toBe(startCount(s));
  });

  it("restarts the Arena of a save from before the current ladders", () => {
    const s = fresh();
    s.arena.tiers.heracles = 5;
    s.arena.worn = 2;
    const old = JSON.parse(serialize(s));
    old.version = 7;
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
    expect(laurelsSpent(s)).toBe(laurelsEarned(s) - left);
    expect([refundAbility(s, "law", 0), s.arena.pick, laurels(s) - left]).toEqual([true, 1, LAWS[0].cost]);
    expect([refundAbility(s, "aspect", 0), s.arena.aspects[0], s.arena.worn]).toEqual([true, false, 0]);
    expect([refundAbility(s, "brood"), s.arena.brood, s.arena.giftMode]).toEqual([true, false, "rage"]);
    expect([refundAbility(s, "steady"), refundAbility(s, "steady"), refundAbility(s, "gift")]).toEqual([true, false, false]);
    expect([laurels(s), s.arena.pick, canDuel(s, "heracles"), restLeft(s, "orpheus")]).toEqual([10, 0, false, REFUND_REST_MS]);
    s.playedMs += REFUND_REST_MS;
    expect(canDuel(s, "heracles")).toBe(true);
    expect([buySteady(s), buyGift(s), buyBrood(s), useAspect(s, 0)]).toEqual([true, true, true, true]);
    expect([refundAll(s), refundAll(s), laurelsSpent(s), laurels(s), s.arena.pick, restLeft(s, "heracles")]).toEqual([true, false, 0, 10, 0, REFUND_REST_MS]);
  });

  it("refunds an overspent loaded save without rest", () => {
    const s = fresh();
    s.best.shifts = 3;
    s.best.markups = 1;
    Object.assign(s.arena.tiers, { heracles: 4, orpheus: 2, iolaus: 2, nemesis: 1 });
    expect([buySteady(s), buyLaw(s, 0)]).toEqual([true, true]);
    settleLaurels(s);
    expect(laurelsSpent(s)).toBeGreaterThan(0);
    Object.assign(s.arena.tiers, { heracles: 0, orpheus: 0, iolaus: 0, nemesis: 0 });
    settleLaurels(s);
    expect([laurelsSpent(s), restLeft(s, "heracles")]).toEqual([0, 0]);
  });

  it("runs the game clock at a fifth of real time", () => {
    const s = fresh();
    play(s, 1000);
    expect([s.playedMs, s.gameMs]).toEqual([1000, 200]);
  });

  it("blocks duels and build changes during Challenges and Omega Challenges while perks stay switchable", () => {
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
      hasPerk(s, "holdRepeat"),
      togglePerk(s, "holdRepeat"),
      hasPerk(s, "holdRepeat"),
    ]).toEqual([false, false, null, false, false, false, false, false, false, false, false, false, true, true, false]);
    s.challenge = 0;
    expect([arenaOpen(s), canDuel(s, "heracles")]).toEqual([true, true]);
    s.omega.active = 2;
    expect([arenaOpen(s), canDuel(s, "heracles")]).toEqual([false, false]);
  });
});
