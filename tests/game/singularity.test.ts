import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { FUNCTIONS } from "../../src/config";
import { factorBoost, markup } from "../../src/game/actions";
import { boostCost, boostMult, darkManifoldEffect, functionCount, manifoldEffect, ordCap, rawDynamicCap, shiftCostAt, singLevel } from "../../src/game/rules";
import { buyDark, buyFunction, canBuyFunction, canGetDarkManifolds, darkHeld, darkLevelCost, darkManifoldNeed, functionOpen, functionVisible, getDarkManifolds, lowerSingularity, omegaLevelCost, raiseSingularity, singularityCost } from "../../src/game/singularity";
import { type State, fresh } from "../../src/game/state";
import { tick } from "../../src/game/tick";
import { BHO, addStored, realLog, storedOf } from "../../src/math/psi";

function late(): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.collapse.unlocked = true;
  s.collapse.least = 1;
  s.upgrades = [4, 8, 12, 16, 20];
  s.collapse.aups = [3];
  return s;
}

describe("dark layer", () => {
  it("treats decrementy as a threshold for Dark Upgrades", () => {
    const s = late();
    s.decrementy = 5;
    expect(buyDark(s, 0) && !buyDark(s, 0)).toBe(true);
    expect([s.dark.ups[0], s.decrementy]).toEqual([1, 5]);
    s.collapse.aups = [];
    s.decrementy = 1e9;
    expect(buyDark(s, 2)).toBe(false);
  });

  it("grows Dark Manifolds from decrementy and boosts the Dynamic Factor cap", () => {
    const s = late();
    s.decrementy = 3;
    while (getDarkManifolds(s));
    expect(s.dark.manifolds).toBe(7);
    expect(darkManifoldEffect(s)).toBeCloseTo(8 ** 0.1);
    expect(rawDynamicCap(s)).toBeCloseTo(10 * 8 ** 0.1);
    const t = late();
    t.decrementy = 3;
    t.dark.max = true;
    expect(getDarkManifolds(t) && t.dark.manifolds).toBe(6);
    expect([canGetDarkManifolds(t), getDarkManifolds(t), darkManifoldNeed(t)]).toEqual([false, false, 7 * Math.log10(3)]);
    t.dark.max = false;
    expect([canGetDarkManifolds(t), darkManifoldNeed(t)]).toEqual([true, 6 * Math.log10(3)]);
  });
});

describe("singularity", () => {
  it("raises the BHO cap and multiplies Factor Boosts", () => {
    const s = late();
    s.collapse.omega = new Decimal(1e20);
    expect(raiseSingularity(s, "nw")).toBe(true);
    expect([singLevel(s), boostMult(s), ordCap(s) / BHO, s.collapse.omega.toNumber()]).toEqual([2, 3, 2, 0]);
    s.boosts = 24;
    expect(boostCost(s)).toBe(2 * BHO);
    s.op = 2 * BHO;
    expect(factorBoost(s) && s.boosts).toBe(27);
  });

  it("keeps OP past the BHO on Markup up to the raised cap", () => {
    const s = late();
    s.sing.nw = 2;
    s.op = 2.5 * BHO;
    s.ord = 2 * BHO;
    expect(markup(s) && s.op / BHO).toBe(2.5);
    s.op = 3.5 * BHO;
    s.ord = 4 * BHO;
    expect(markup(s) && s.op / BHO).toBe(3);
  });

  it("trades levels for Manifold power", () => {
    const s = late();
    s.manifolds = 3;
    while (raiseSingularity(s, "m"));
    expect([s.sing.m, singLevel(s), manifoldEffect(s)]).toEqual([3, 4, 1]);
    expect(lowerSingularity(s) && lowerSingularity(s)).toBe(true);
    expect(manifoldEffect(s)).toBeCloseTo(Math.sqrt(3));
  });

  it("frees Manifolds down to level one without refunding purchased levels or Functions", () => {
    const s = late();
    s.sing.dm = 1;
    s.sing.nw = 1;
    s.sing.bought = [11];
    const balance = functionCount(s);
    expect([lowerSingularity(s), lowerSingularity(s), lowerSingularity(s)]).toEqual([true, true, false]);
    expect([singLevel(s), s.manifolds - s.sing.m, functionCount(s)]).toEqual([1, 2, balance]);
    expect([s.sing.dm, s.sing.nw, s.sing.bought]).toEqual([1, 1, [11]]);
  });

  it("previews Function effects before purchase", () => {
    const s = late();
    s.sing.nw = 2;
    s.sing.dm = 1;
    s.manifolds = 2;
    const preview = [darkLevelCost(s, true), omegaLevelCost(s, true), manifoldEffect(s, true), boostMult(s, true), shiftCostAt(s, 3, true)];
    expect(s.sing.bought).toEqual([]);
    s.sing.bought = [21, 23, 62, 72, 73];
    expect(preview).toEqual([singularityCost(s, "dm"), singularityCost(s, "nw"), manifoldEffect(s), boostMult(s), shiftCostAt(s, 3)]);
  });

  it("unlocks Singularity Functions at level 20", () => {
    const s = late();
    expect(canBuyFunction(s, 11)).toBe(false);
    s.sing.nw = 19;
    tick(s, 50);
    expect(s.sing.most).toBe(20);
    expect(buyFunction(s, 11) && !canBuyFunction(s, 21) && canBuyFunction(s, 22)).toBe(true);
    s.manifolds = 4;
    expect([functionCount(s), canBuyFunction(s, 21)]).toEqual([24, true]);
  });

  it("closes revealed Functions when a prerequisite is refunded", () => {
    const s = late();
    const f = FUNCTIONS.find((f) => f.id === 21)!;
    s.sing.most = 20;
    expect(buyFunction(s, 11)).toBe(true);
    expect([functionOpen(s, f), canBuyFunction(s, 21)]).toEqual([true, false]);
    s.sing.bought = [];
    expect([functionVisible(s, 21), functionOpen(s, f)]).toEqual([true, false]);
  });

  it("cheapens levels with Functions 21 and 23 and counts held Dark Manifolds", () => {
    const s = late();
    s.sing.dm = 1;
    s.sing.nw = 1;
    s.dark.manifolds = 3e6;
    expect([singularityCost(s, "dm").toNumber(), singularityCost(s, "nw").toNumber(), darkHeld(s)]).toEqual([5e6, 1e22, 2e6]);
    s.sing.bought = [11, 21, 23];
    expect([singularityCost(s, "dm").toNumber(), +singularityCost(s, "nw").toNumber().toPrecision(6), darkHeld(s)]).toEqual([4e6, 3e21, 3e6]);
  });

  it("shows Functions by what was ever bought and gives four free at Baseless 3", () => {
    const s = late();
    s.sing.most = 20;
    expect([functionVisible(s, 11), functionVisible(s, 21)]).toEqual([true, false]);
    s.sing.ever = [11, 51];
    s.baseless.mostChal4 = 5 ** 116;
    expect(functionVisible(s, 21) && buyFunction(s, 21) && buyFunction(s, 11)).toBe(true);
    expect([s.sing.spent, functionVisible(s, 81)]).toEqual([0, false]);
  });

  it("stores ordinals past the BHO as powers of 3", () => {
    expect(storedOf(realLog(3.7 * BHO)) / BHO).toBeCloseTo(3.7, 9);
    expect(addStored(BHO, BHO) / BHO).toBeCloseTo(1 + Math.log(2) / Math.log(3), 9);
    expect(addStored(1e280, 2e280)).toBe(3e280);
  });
});
