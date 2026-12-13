import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { FUNCTIONS, VERSE } from "../../src/config";
import { canBoost, canEnter, canManifold, collapse, enterChallenge, factorBoost, factorShift, maxAll, refund } from "../../src/game/actions";
import { maximizeSingularity, respecFunctions, setManifoldLevel, singularityToOne } from "../../src/game/omega";
import { ordinalLevel, stepRecords } from "../../src/game/records";
import { buyFunction, canBuyFunction, canRaise, functionOpen, functionVisible, lowerSingularity, raiseSingularity } from "../../src/game/singularity";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { tick } from "../../src/game/tick";
import * as V from "../../src/game/verse";
import { stepEngine } from "../../src/game/verse/fractal";
import { VERSE_TOP } from "../../src/math/psi";
import { OmegaNum, arrowIncrease, hugeText } from "../../src/math/hyper";

const big = (x: number | string): OmegaNum => new OmegaNum(x);

function portal(): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.collapse.unlocked = true;
  s.collapse.least = 1;
  s.upgrades = [4, 8, 12, 16, 20, 24];
  s.sing.most = 20;
  s.sing.ever = [11, 22, 31, 41];
  s.sing.bought = [11, 22, 31, 41];
  s.records.achievements = Array.from({ length: 90 }, (_, i) => i + 1);
  s.bestIncrementy = new Decimal("1e540");
  s.sing.dm = VERSE.entryLevels;
  return s;
}

function inside(): State {
  const s = portal();
  expect(V.enterVerse(s)).toBe(true);
  return s;
}

describe("incrementyverse entry", () => {
  it("needs the Portal, 90 achievements, 1e540 best Incrementy, and the entry level", () => {
    const s = portal();
    expect(V.canEnterVerse(s)).toBe(true);
    s.sing.dm--;
    expect([V.portalOpen(s), V.canEnterVerse(s)]).toEqual([true, false]);
    s.sing.nw++;
    expect(V.canEnterVerse(s)).toBe(true);
    s.sing.ever = [11, 22, 31];
    s.sing.bought = [11, 22, 31];
    expect(V.canEnterVerse(s)).toBe(false);
    s.records.achievements.pop();
    expect(canBuyFunction(s, 41)).toBe(false);
    s.records.achievements.push(90);
    expect(canBuyFunction(s, 41) && buyFunction(s, 41)).toBe(true);
    s.bestIncrementy = new Decimal("1e539");
    expect(V.canEnterVerse(s)).toBe(false);
  });

  it("tracks the best main-game Incrementy", () => {
    const s = portal();
    s.bestIncrementy = new Decimal(0);
    s.ord = 2e270;
    tick(s, 1000);
    expect(s.bestIncrementy.gt(0) && s.bestIncrementy.eq(s.incrementy)).toBe(true);
  });

  it("leaves Challenges and Omega Challenges and starts every entry from the same state", () => {
    const s = portal();
    s.omega.active = 4;
    s.omega.stash = 7;
    s.challenge = 3;
    s.iups[0] = 5;
    s.sing.dm = 3000;
    s.sing.bought.push(81);
    expect(V.enterVerse(s)).toBe(true);
    const v = s.verse;
    expect([s.omega.active, s.challenge, s.sing.bought, v.iups.map((x) => x.toNumber())]).toEqual([0, 0, [], [108, 180, 60]]);
    expect(v.incrementy.eq("1e540") && V.verseLevel(s).eq(VERSE.startLevels + 1)).toBe(true);
    expect(V.enterVerse(s)).toBe(false);
  });
});

describe("frozen main game", () => {
  it("turns main-game actions into no-ops and only runs the Incrementyverse", () => {
    const s = inside();
    s.op = 1e300;
    s.collapse.peak = true;
    const before = serialize(s);
    expect([canBoost(s), factorBoost(s), factorShift(s), collapse(s), canEnter(s, 1), enterChallenge(s, 1), canManifold(s)]).toEqual([false, false, false, false, false, false, false]);
    refund(s);
    maxAll(s);
    expect(serialize(s)).toBe(before);
    s.manifolds = 5;
    s.dark.manifolds = 1e12;
    s.collapse.omega = new Decimal("1e40");
    s.baseless.mostChal4 = 5 ** 121;
    s.sing.ever.push(51);
    const levels = serialize(s);
    expect([canRaise(s, "dm"), canRaise(s, "m"), canRaise(s, "nw"), raiseSingularity(s, "nw"), lowerSingularity(s)]).toEqual([false, false, false, false, false]);
    expect([maximizeSingularity(s), setManifoldLevel(s, 3), singularityToOne(s)]).toEqual([false, false, false]);
    expect(serialize(s)).toBe(levels);
    tick(s, 1000);
    expect([s.op, s.ord, s.upgrades.length, s.incrementy.eq(0), s.gameMs, s.baseless.points]).toEqual([1e300, 0, 6, true, 1000, 1]);
    expect(s.verse.ord.gt(0)).toBe(true);
  });
});

describe("incrementyverse currencies", () => {
  it("buys the capped upgrades each tick and ratchets Multifolds", () => {
    const s = inside();
    for (let i = 0; i < 5; i++) tick(s, 1000);
    const v = s.verse;
    expect(v.iups.map((x) => x.toNumber())).toEqual([120, 200, 66]);
    const most = v.multifolds;
    expect(most.gt(1000) && V.verseLevel(s).eq(most.add(VERSE.startLevels + 1))).toBe(true);
    v.incrementy = big("1e540");
    tick(s, 1000);
    expect(v.multifolds.gte(most)).toBe(true);
  });

  it("runs the upgrade autobuyers above the caps until 10↑↑10", () => {
    const s = inside();
    const v = s.verse;
    v.multifolds = big(5000);
    expect(buyFunction(s, 81) && buyFunction(s, 91)).toBe(true);
    v.incrementy = big("1e800");
    v.iups = [big(120), big(200), big(66)];
    tick(s, 1000);
    expect(v.iups.map((x) => x.toNumber())).toEqual([120, 201, 66]);
    expect([V.canBuyVerseIncrementy(s, 0), V.buyVerseIncrementy(s, 1), v.iups[1].toNumber()]).toEqual([false, true, 202]);
    expect(V.toggleVerseAuto(s, 1) && v.auto[1]).toBe(false);
    v.auto[1] = true;
    v.incrementy = big("10^^10");
    tick(s, 1000);
    expect(v.acc[1].toNumber()).toBe(0);
  });

  it("applies Function bonuses to each Doubler and Multiplier level", () => {
    const s = inside();
    const v = s.verse;
    s.sing.bought = [81, 91, 92, 101, 102];
    v.incrementy = big("1e1024");
    v.multifolds = big(10049);
    v.ord = big(3);
    v.iups = [big(2), big(3), big(2)];
    expect(V.verseIupBase(s, 1).toNumber()).toBeCloseTo(200);
    expect(V.verseIupBase(s, 2).toNumber()).toBeCloseTo(2.4);
    expect(V.verseRate(s).toNumber()).toBeCloseTo(3 * 200 ** 3);
    expect(V.verseMult(s).toNumber()).toBeCloseTo(1.2 * 1024 ** (1.05 ** 2) * 2.4 ** 2);
  });

  it("buys Incrementyverse upgrades once each and multiplies Incrementy per upgrade", () => {
    const s = inside();
    const v = s.verse;
    v.incrementy = big("1e1200");
    v.ord = big(100);
    const rate = V.verseRate(s);
    expect([V.canBuyVerseUpgrade(s, 2), V.buyVerseUpgrade(s, 1), V.buyVerseUpgrade(s, 1)]).toEqual([false, true, false]);
    expect(V.verseRate(s).div(rate).eq(1e120)).toBe(true);
    v.incrementy = big("1e23500");
    expect(V.buyVerseUpgrade(s, 2) && V.verseRate(s).div(rate).eq(1e240)).toBe(true);
    v.incrementy = big("10^^^^^^^^^9");
    expect([V.canBuyVerseUpgrade(s, 8), V.canBuyVerseUpgrade(s, 9)]).toEqual([false, false]);
    v.incrementy = big("10^^^^^^^^^^10");
    expect(V.buyVerseUpgrade(s, 8) && V.verseRate(s).div(rate).eq("1e360")).toBe(true);
  });
});

describe("incrementyverse functions", () => {
  it("shows Function 81 outside once 71, 72, or 73 was owned and sells it for 1000 Functions", () => {
    const s = portal();
    s.sing.dm = 1000;
    expect([canBuyFunction(s, 81), functionVisible(s, 81), functionVisible(s, 91)]).toEqual([true, false, false]);
    s.sing.ever.push(72);
    expect(functionVisible(s, 81) && buyFunction(s, 81) && s.sing.spent).toBe(1000);
    expect([functionVisible(s, 91), canBuyFunction(s, 91), functionVisible(s, 101)]).toEqual([true, false, false]);
    s.sing.dm = 2500;
    expect(buyFunction(s, 91) && [canBuyFunction(s, 101), canBuyFunction(s, 92)]).toEqual([true, false]);
    expect(V.enterVerse(s) && s.sing.bought).toEqual([]);
  });

  it("sells Functions 81 and up inside, from Multifolds", () => {
    const s = portal();
    s.sing.dm = 3000;
    V.enterVerse(s);
    s.verse.multifolds = big(3000);
    expect([canBuyFunction(s, 81), functionVisible(s, 11), functionVisible(s, 81), functionVisible(s, 91)]).toEqual([true, false, true, false]);
    expect(buyFunction(s, 81) && buyFunction(s, 91) && buyFunction(s, 101)).toBe(true);
    expect([V.verseFunctions(s).toNumber(), V.doublerFactor(s).toNumber(), canBuyFunction(s, 92), canBuyFunction(s, 41)]).toEqual([751, 250, false, false]);
    s.baseless.points = 1;
    expect(respecFunctions(s) && V.verseFunctions(s).eq(3000 + VERSE.startLevels + 1)).toBe(true);
  });

  it("locks rows after Function 121 and prices Functions as large numbers", () => {
    const s = inside();
    const v = s.verse;
    v.multifolds = big("ee9");
    v.ups = [4];
    for (const id of [81, 93, 103, 115, 121]) expect(buyFunction(s, id)).toBe(true);
    const engine = FUNCTIONS.find((f) => f.id === 131)!;
    const orb = FUNCTIONS.find((f) => f.id === 132)!;
    expect(functionOpen(s, engine)).toBe(true);
    expect([canBuyFunction(s, 91), canBuyFunction(s, 131), V.verseSpent(s).eq("ee8")]).toEqual([false, false, true]);
    v.multifolds = big("10^^^^200");
    expect([canBuyFunction(s, 131), canBuyFunction(s, 132)]).toEqual([true, true]);
    expect(buyFunction(s, 132)).toBe(true);
    expect([functionOpen(s, orb), functionOpen(s, engine), canBuyFunction(s, 131)]).toEqual([true, false, false]);
  });
});

describe("fractal engine", () => {
  it("fires deterministically and stacks arrows on Incrementy", () => {
    const s = inside();
    const v = s.verse;
    v.ups = [4];
    v.incrementy = big("eee10");
    expect(V.buyMachine(s, 0) && v.engine[0].own.eq(1)).toBe(true);
    stepEngine(s, 10000);
    expect([v.engine[0].charge.toNumber(), v.incrementy.eq("eee10"), v.iups[1].eq(v.incrementy.logBase(1000).floor())]).toEqual([0, true, true]);
    stepEngine(s, 20000);
    expect(v.incrementy.eq("eeee10")).toBe(true);
    v.engine[0].own = big("1e100");
    const twin = deserialize(serialize(s));
    tick(s, 1000);
    tick(twin, 1000);
    expect(serialize(twin)).toBe(serialize(s));
    expect(v.engine[0].charge.toNumber()).toBe(5);
  });

  it("adds levels with Fractal Shifts, resets on a Fractal Shift, and grants Energy Orbs", () => {
    const s = inside();
    const v = s.verse;
    v.ups = [4, 5, 6];
    v.incrementy = big("10^^2000");
    v.feups = [2, 1, 1, 1];
    s.sing.bought = [81];
    expect(V.fractalShift(s)).toBe(true);
    expect([v.shifts, v.incrementy.eq(0), v.feups, s.sing.bought, V.orbCount(v.shifts), V.fractalShiftCost(s).eq("10^^^1000")]).toEqual([1, true, [0, 0, 0, 1], [], 1, true]);
    v.incrementy = big("10^^2000");
    expect(V.buyMachine(s, 0) && v.engine.map((m) => m.level)).toEqual([1, 2]);
    tick(s, 1000);
    expect(V.orbEffect(s)).toBeGreaterThan(0);
    expect(V.toggleOrb(s, 1) && v.orbExp === 0 && V.orbSpeed(s) === 1 / 1000).toBe(true);
  });

  it("prices Fractal Upgrades in arrows and discounts the first three", () => {
    const s = inside();
    const v = s.verse;
    v.ups = [6];
    v.incrementy = big("10^^^10");
    expect([V.fractalUpgradeCost(s, 0), V.buyFractalUpgrade(s, 0), V.canBuyFractalUpgrade(s, 0)]).toEqual([2, true, false]);
    v.feups[3] = 1;
    expect(V.canBuyFractalUpgrade(s, 0)).toBe(true);
  });

  it("uses nine repeats of the next lower operator for Fractal Upgrades", () => {
    const s = inside();
    const v = s.verse;
    v.ups = [6];
    const eligible = (amount: OmegaNum) => {
      v.incrementy = amount;
      return V.canBuyFractalUpgrade(s, 0);
    };
    v.feups[3] = 2;
    expect(eligible(big(0))).toBe(true);
    v.feups[3] = 1;
    expect([eligible(big(8)), eligible(big(9))]).toEqual([false, true]);
    v.feups[3] = 0;
    const below = OmegaNum.fromArray([Number.MAX_SAFE_INTEGER, 8]);
    const threshold = OmegaNum.fromArray([Math.log10(Number.MAX_SAFE_INTEGER), 9]);
    expect([eligible(below), eligible(threshold), hugeText(threshold)]).toEqual([false, true, "10↑↑10.08"]);
    for (const k of [2, 3, 4, 5, 10]) {
      v.feups[0] = k - 2;
      expect([eligible(OmegaNum.arrow(10, k, 10)), eligible(OmegaNum.arrow(10, k, 11))]).toEqual([false, true]);
    }
  });

  it("applies (10{k})^n on the operator array", () => {
    expect(arrowIncrease(big(1e5), 1, big(2)).eq("ee100000")).toBe(true);
    expect(arrowIncrease(big("1e600"), 2, big(1)).eq(OmegaNum.arrow(10, 2, "1e600"))).toBe(true);
    expect(arrowIncrease(big("10^^^10"), 1, big(5)).eq("10^^^10")).toBe(true);
    expect([hugeText(big("1e540")), hugeText(big("10^^^1000")), hugeText(big("10{10}10"))]).toEqual(["1.00×10^540", "10↑↑↑1,000", "10{10}10"]);
  });
});

describe("incrementyverse records", () => {
  it("grants rows 1 to 9, unlocks row 10, and reports Ordinal Levels 154 to 156", () => {
    const s = inside();
    s.records.rows = [1];
    s.records.achievements = [];
    s.verse.incrementy = big("ee10");
    stepRecords(s, 250);
    expect(s.records.achievements.length).toBe(93);
    s.verse.incrementy = big("10^^10");
    stepRecords(s, 250);
    expect([s.records.achievements.length, s.records.rows.length, ordinalLevel(s), s.records.bestLevel]).toEqual([95, 10, 154, 154]);
    s.verse.ord = VERSE_TOP;
    expect(ordinalLevel(s)).toBe(155);
    s.verse.ord = big(Infinity);
    expect(ordinalLevel(s)).toBe(156);
  });

  it("saves and loads large numbers and old saves", () => {
    const s = inside();
    s.verse.engine.push({ level: 2, own: big("10^^5"), charge: big(7) });
    s.verse.incrementy = big("10^^^20");
    const back = deserialize(serialize(s));
    expect(back.verse.incrementy instanceof OmegaNum && back.verse.incrementy.eq("10^^^20")).toBe(true);
    expect(back.verse.engine[1].own.eq("10^^5") && back.verse.iups[0] instanceof OmegaNum).toBe(true);
    const old = JSON.parse(serialize(fresh()));
    delete old.verse;
    delete old.bestIncrementy;
    expect(deserialize(JSON.stringify(old)).verse.engine[0].level).toBe(1);
  });
});
