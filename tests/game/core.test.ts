import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { CORE, KEY_UPGRADES } from "../../src/config";
import { applyPreset, buyIncrementy, buyUpgrade, canApplyPreset, canBoost, canEnter, canManifold, completeChallenge, enterChallenge, factorBoost, factorShift, manifold, markup, maxAll, maxAutos, maxFactors, maximize, presetCost, refund, successor, togglePresetUpgrade, upgradeAvailable, upgradeOpen } from "../../src/game/actions";
import { base, boostCost, boosters, canMarkup, challengeGoal, challengeMult, dynamicValue, factorCost, has, incrementyMult, markupMult, ordPoints, psiDriftRate, psiStepRate, smallNumber, tier2Speed } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { offline, tick } from "../../src/game/tick";
import { ceilOrd, evalAt, fromInt, toText } from "../../src/math/ordinal";
import { BHO, PSI_START, PSI_UNIT, markValue } from "../../src/math/psi";

function click(s: State, n: number): void {
  for (let i = 0; i < n; i++) if (!maximize(s)) successor(s, true);
}

function boosted(boosts: number, upgrades: number[] = []): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.boosts = boosts;
  s.upgrades = upgrades;
  return s;
}

describe("ordinal loop", () => {
  it("maximizes without changing the Hardy number", () => {
    const s = fresh();
    for (let i = 0; i < 100; i++) successor(s, true);
    expect([s.ord, s.over, smallNumber(s.ord, s.over, 10)]).toEqual([9, 91, 110]);
    maximize(s);
    expect([s.ord, s.over, smallNumber(s.ord, s.over, 10)]).toEqual([33, 0, 104]);
    s.ord = 99;
    s.over = 1;
    const before = smallNumber(s.ord, s.over, 10);
    expect(maximize(s)).toBe(true);
    expect([s.ord, s.over]).toEqual([100, 0]);
    expect(smallNumber(100, 0, 10)).toBe(before);
    expect(before).toBe(CORE.markupNumber);
  });

  it("reads Ordinal Points as the ordinal in base 10", () => {
    for (const [n, b] of [[100, 10], [1234, 10], [80, 9], [4 ** 16, 4], [5 ** 11 + 7, 5]]) expect(ordPoints(n, b, 0)).toBe(evalAt(fromInt(n, b), 10));
    expect(ordPoints(PSI_START, 3, 0) / 5e270).toBeCloseTo(1, 12);
  });

  it("gates Markup at 10240 and pays the ordinal value", () => {
    const s = fresh();
    click(s, 108);
    expect(canMarkup(s)).toBe(false);
    click(s, 1);
    expect(canMarkup(s)).toBe(true);
    markup(s);
    expect([s.op, s.ord, s.markupUnlocked]).toEqual([100, 0, true]);
  });

  it("buys autoclickers and factors at the original prices", () => {
    const s = fresh();
    s.op = 700;
    maxAll(s);
    expect([s.succAuto, s.limAuto, s.op]).toEqual([2, 2, 100]);
    expect([factorCost(0, 0), factorCost(0, 3), factorCost(3, 1), Math.round(Math.log10(factorCost(6, 1)))]).toEqual([10, 1e8, 1e12, 210]);
  });

  it("maxes autoclickers and Factors separately", () => {
    const s = fresh();
    s.shifts = 1;
    s.factors = [0];
    s.op = 700;
    maxFactors(s);
    expect([s.factors, s.succAuto, s.limAuto, s.op]).toEqual([[2], 0, 0, 590]);
    maxAutos(s);
    expect([s.factors, s.succAuto, s.limAuto, s.op]).toEqual([[2], 2, 1, 190]);
  });

  it("runs autoclickers in bulk", () => {
    const s = fresh();
    s.succAuto = 1e6;
    s.limAuto = 1e6;
    s.limAuto = 1e6;
    tick(s, 1000);
    expect(s.ord).toBeGreaterThan(9e5);
    expect(s.ord).toBeLessThanOrEqual(1e6);
  });

  it("shifts the base down and adds a factor", () => {
    const s = fresh();
    s.op = 200;
    expect(factorShift(s)).toBe(true);
    expect([base(s), s.factors.length, s.op]).toEqual([9, 1, 0]);
    expect(factorShift(s)).toBe(false);
  });

  it("jumps to the psi scale at base 3 and climbs one unit per cycle", () => {
    const s = fresh();
    s.shifts = 7;
    s.factors = [0, 0, 0, 0, 0, 0, 0];
    s.ord = 3 ** 27;
    tick(s, 50);
    expect(s.ord).toBe(PSI_START);
    s.ord = 3 ** 27 - 2;
    s.succAuto = 1e6;
    s.limAuto = 1e6;
    tick(s, 50);
    expect(s.ord).toBe(PSI_START);
    markup(s);
    expect(s.op / 5e270).toBeCloseTo(1, 12);
    maxAll(s);
    tick(s, 50);
    expect(s.ord).toBe(s.op);
  });

  it("advances on the psi scale with single-button Markup and passive Tier 1 drift", () => {
    const s = fresh();
    s.shifts = 7;
    s.factors = [...CORE.factorMax];
    s.ord = 3 ** 27;
    tick(s, 50);
    expect(s.ord).toBe(PSI_START);
    expect(successor(s, true)).toBe(false);
    expect(markup(s)).toBe(true);
    expect(s.op / 5e270).toBeCloseTo(1, 12);
    expect([s.ord, s.succAuto, s.limAuto]).toEqual([s.op, s.op, s.op]);
    expect(markup(s)).toBe(true);
    expect(s.op / 6e270).toBeCloseTo(1, 12);
    expect(s.ord).toBe(s.op);

    const before = s.op;
    const rate = psiDriftRate(s);
    expect(rate).toBeGreaterThan(0.9);
    expect(psiStepRate(s)).toBe(rate);
    tick(s, 5000);
    expect((s.op - before) / PSI_UNIT).toBeGreaterThanOrEqual(Math.floor(5 * rate));
    expect(s.ord).toBe(s.op);
    expect([s.succAuto, s.limAuto]).toEqual([s.op, s.op]);

    s.ord = BHO;
    s.op = BHO;
    tick(s, 5000);
    markup(s);
    expect([s.ord, s.op]).toEqual([BHO, BHO]);
  });

  it("keeps Challenge 1 capped and lets standalone Markup autobuyer advance on the psi scale", () => {
    const c1 = boosted(5, [4]);
    enterChallenge(c1, 1);
    c1.shifts = 7;
    c1.factors = [0, 0, 0, 0, 0, 0, 0];
    c1.succAuto = 1;
    c1.limAuto = 1;
    c1.ord = 3 ** 27;
    tick(c1, 5000);
    expect([c1.ord, c1.op, psiDriftRate(c1)]).toEqual([PSI_START, 0, 0]);
    markup(c1);
    expect(c1.op / 5e270).toBeCloseTo(1, 12);
    expect([c1.ord, c1.succAuto, c1.limAuto]).toEqual([0, 1, 1]);

    const autoOnly = boosted(1, [3]);
    autoOnly.shifts = 7;
    autoOnly.factors = [0, 0, 0, 0, 0, 0, 0];
    autoOnly.ord = PSI_START;
    tick(autoOnly, 1000);
    expect(autoOnly.op).toBeGreaterThanOrEqual(6e270);
    expect(autoOnly.ord).toBe(autoOnly.op);

    const both = boosted(2, [2, 3]);
    both.shifts = 7;
    both.factors = [...CORE.factorMax];
    both.ord = PSI_START;
    expect(psiDriftRate(both)).toBe(0);
    expect(psiStepRate(both)).toBe(tier2Speed(both));
    both.op = both.succAuto = both.limAuto = 1e272;
    for (let i = 0; i < 10; i++) {
      tick(both, 50);
      expect(both.ord).toBeGreaterThanOrEqual(Math.min(both.succAuto, both.limAuto));
    }
  });
});

describe("boosts and challenges", () => {
  it("unlocks boosts with the eighth shift and uses the mark scale after it", () => {
    const s = fresh();
    s.shifts = 7;
    s.op = 1.095e272;
    expect(factorShift(s)).toBe(true);
    expect([s.boostUnlocked, s.boosts, s.shifts, base(s)]).toEqual([true, 1, 0, 10]);
    expect(boostCost(s)).toBe(markValue(4));
    s.op = markValue(5);
    expect(canBoost(s)).toBe(true);
    factorBoost(s);
    expect([s.boosts, boosters(s)]).toEqual([3, 6]);
  });

  it("keeps Challenge 8 open after its completions, with no goal before the Sluggish milestone", () => {
    const s = fresh();
    s.boostUnlocked = true;
    s.upgrades = [KEY_UPGRADES.challenges];
    s.completions = s.completions.map(() => CORE.completions);
    expect([canEnter(s, 1), canEnter(s, 8)]).toEqual([false, true]);
    expect(enterChallenge(s, 8)).toBe(true);
    expect(challengeGoal(s)).toBe(Infinity);
  });

  it("separates Booster unlock requirements from purchase prices", () => {
    const s = boosted(1);
    expect([upgradeOpen(s, 6), upgradeOpen(s, 4)]).toEqual([false, false]);
    expect(buyUpgrade(s, 2)).toBe(true);
    expect([upgradeOpen(s, 6), upgradeAvailable(s, 6)]).toEqual([true, false]);
    s.boosts = 5;
    expect(upgradeOpen(s, 4) && buyUpgrade(s, 4)).toBe(true);
    expect([upgradeOpen(s, 4), upgradeAvailable(s, 4)]).toEqual([true, false]);
    refund(s);
    expect(upgradeOpen(s, 6)).toBe(false);
  });

  it("spends and refunds boosters", () => {
    const s = boosted(5);
    expect(buyUpgrade(s, 5)).toBe(false);
    expect(buyUpgrade(s, 1) && buyUpgrade(s, 5)).toBe(true);
    expect(boosters(s)).toBe(9);
    expect(buyUpgrade(s, 4)).toBe(true);
    expect(boosters(s)).toBe(9);
    refund(s);
    expect([boosters(s), has(s, 4)]).toEqual([15, true]);
    expect(buyUpgrade(s, 8)).toBe(false);
    s.op = 1e10;
    expect(refund(s)).toBe(true);
    expect([s.op, boosters(s)]).toEqual([0, 15]);
  });

  it("orders presets with column prerequisites and skips upgrades it cannot buy", () => {
    const order = [6, 1, 9].reduce(togglePresetUpgrade, []);
    expect(order).toEqual([2, 6, 1, 5, 9]);
    expect(togglePresetUpgrade(order, 5)).toEqual([2, 6, 1]);
    const s = boosted(3);
    expect(presetCost(s, order)).toBe(83);
    expect(applyPreset(s, order)).toBe(3);
    expect([s.upgrades, boosters(s), canApplyPreset(s, order)]).toEqual([[2, 6, 1], 0, false]);
    const cheapLast = boosted(2, [2]);
    expect(applyPreset(cheapLast, [1, 5, 3])).toBe(2);
    expect(cheapLast.upgrades).toEqual([2, 1, 3]);
  });

  it("applies challenge rules and rewards", () => {
    const s = boosted(5, [4]);
    expect(enterChallenge(s, 3)).toBe(true);
    expect(base(s)).toBe(15);
    s.op = 1e200;
    expect(completeChallenge(s)).toBe(true);
    expect([s.challenge, s.completions[2]]).toEqual([0, 1]);
    s.shifts = 3;
    s.factors = [0, 0, 8];
    expect(challengeMult(s)).toBeCloseTo(3);
    expect(tier2Speed(s)).toBeCloseTo(7.2);
    enterChallenge(s, 4);
    s.shifts = 3;
    expect(base(s)).toBe(10);
    enterChallenge(s, 5);
    expect(s.challenge).toBe(4);
  });

  it("keeps bought Max All and Markup autobuyers in Challenge 8 without idle Markup resets", () => {
    const s = boosted(10, [1, 2, 3, 4, 5, 6, 7]);
    expect(enterChallenge(s, 8)).toBe(true);
    expect(s.upgrades).toEqual([2, 3, 4]);
    expect(buyUpgrade(s, 1)).toBe(false);
    expect(buyUpgrade(s, 6)).toBe(false);
    expect(buyUpgrade(s, 8)).toBe(true);

    s.op = 150;
    for (let i = 0; i < 20; i++) tick(s, 50);
    expect(s.succAuto).toBeGreaterThanOrEqual(1);
    s.op = 200;
    const succBefore = s.succAuto;
    for (let i = 0; i < 20; i++) tick(s, 50);
    expect([s.op, s.succAuto]).toEqual([200, succBefore]);

    s.collapse.least = 1;
    s.ord = 1000;
    s.decrementy = 100;
    for (let i = 0; i < 20; i++) tick(s, 50);
    expect(s.ord).toBeGreaterThanOrEqual(1000);
    expect(s.decrementy).toBeGreaterThan(100);

    const bare = boosted(10, [1, 4, 5]);
    expect(enterChallenge(bare, 8)).toBe(true);
    expect(bare.upgrades).toEqual([4]);

    const c6 = boosted(10, [3, 4]);
    c6.collapse.least = 1;
    c6.collapse.qol.autoBuy = false;
    expect(enterChallenge(c6, 6)).toBe(true);
    c6.ord = 1000;
    c6.dynamic = 1e-4;
    tick(c6, 1000);
    expect(c6.ord).toBe(0);
  });

  it("round-trips a save and applies offline time", () => {
    const s = boosted(2, [2, 3]);
    s.succAuto = 5;
    s.limAuto = 5;
    s.completions[7] = 3;
    const t = deserialize(serialize(s));
    expect(t).toEqual(s);
    expect(deserialize("{}").completions.length).toBe(8);
    const elapsed = offline(t, t.lastTick + 60000);
    expect(elapsed).toBe(60000);
    expect(t.ord).toBeGreaterThan(50);
  });
});

describe("incrementy", () => {
  it("grows on the psi scale, multiplies Tier 2, and resets on Factor Boost", () => {
    const s = boosted(8, [4, 8]);
    s.ord = 1e270 * 10;
    tick(s, 1000);
    expect(s.incrementy.toNumber()).toBeCloseTo(10, 6);
    s.incrementy = new Decimal(990);
    expect(incrementyMult(s)).toBeCloseTo(3.6);
    expect(tier2Speed(s)).toBeCloseTo(2 * 3.6);
    s.op = markValue(11);
    factorBoost(s);
    expect(s.incrementy.toNumber()).toBe(0);
  });

  it("prices repeatable and one-time upgrades", () => {
    const s = boosted(8, [4, 8]);
    s.incrementy = new Decimal(1e6 + 1e3);
    expect(buyIncrementy(s, 1) && buyIncrementy(s, 1)).toBe(true);
    expect([s.iups[1], s.incrementy.toNumber()]).toEqual([2, 0]);
    s.incrementy = new Decimal(1e30);
    expect(buyIncrementy(s, 8)).toBe(false);
    s.upgrades.push(12);
    expect(buyIncrementy(s, 8) && !buyIncrementy(s, 8)).toBe(true);
    expect(markupMult(s)).toBe(2);
    expect(tier2Speed(s)).toBeGreaterThan(1e15);
  });

  it("trades Incrementy for Manifolds that boost the Dynamic Factor", () => {
    const s = boosted(8, [4, 8, 12]);
    s.incrementy = new Decimal(980);
    expect(canManifold(s)).toBe(false);
    s.incrementy = new Decimal(990);
    expect(manifold(s)).toBe(true);
    expect([s.incrementy.toNumber(), s.manifolds]).toEqual([0, 1]);
    expect(dynamicValue(s)).toBeCloseTo(Math.SQRT2);
  });
});

describe("target ordinals", () => {
  it("finds the smallest valid ordinal that pays a cost", () => {
    expect(toText(ceilOrd(1e12, 6))).toBe("ω^(ω+2)");
    expect(toText(ceilOrd(200, 10))).toBe("ω^2·2");
    expect(toText(ceilOrd(1e9, 6))).toBe("ω^ω");
    expect(toText(ceilOrd(3.5e5, 7))).toBe("ω^5·3+ω^4·5");
    expect(toText(ceilOrd(950, 9))).toBe("ω^3");
  });
});
