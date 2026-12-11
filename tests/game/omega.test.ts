import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { buyIncrementy, buyUpgrade, canBoost, canEnter, collapse, upgradeAvailable } from "../../src/game/actions";
import { boostTime } from "../../src/game/collapse";
import { buyMaxFunctions, enterOmega, exitOmega, maximizeSingularity, omegaReward, omegaUnlocked, respecFunctions, setManifoldLevel, singularityToOne, stepOmega } from "../../src/game/omega";
import { stepRecords } from "../../src/game/records";
import { baselessLevel, boosters, double, hasFunction, inChal, incrementyCost, omegaComp, shiftCost, singLevel, upgradeCost } from "../../src/game/rules";
import { type State, fresh } from "../../src/game/state";
import { tick } from "../../src/game/tick";
import { BHO } from "../../src/math/psi";

function omega(): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.collapse.unlocked = true;
  s.collapse.least = 1;
  s.upgrades = [4, 8, 12, 16, 20, 24];
  s.boosts = 30;
  return s;
}

describe("omega challenges", () => {
  it("unlocks through Booster upgrade 24, which costs nothing", () => {
    const s = omega();
    s.upgrades = [4, 8, 12, 16, 20];
    s.boosts = 5e10;
    s.completions = [3, 3, 3, 3, 3, 3, 3, 15];
    expect(buyUpgrade(s, 24)).toBe(false);
    s.completions[7] = 16;
    const left = boosters(s);
    expect([buyUpgrade(s, 24), omegaUnlocked(s), boosters(s)]).toEqual([true, true, left]);
  });

  it("enters with a reset, wipes Functions, and stashes Incrementy production", () => {
    const s = omega();
    s.iups[1] = 7;
    s.sing.bought = [11, 22];
    expect(enterOmega(s, 1, [3, 3])).toBe(false);
    expect(enterOmega(s, 4)).toBe(false);
    expect(enterOmega(s, 1, [1, 8])).toBe(true);
    expect([s.boosts, s.iups[1], s.sing.bought, inChal(s, 8), inChal(s, 2)]).toEqual([0, 0, [], true, false]);
    s.op = BHO;
    expect([canBoost(s), canEnter(s, 2), boosters(s)]).toEqual([false, false, 6]);
    expect(exitOmega(s) && s.iups[1]).toBe(7);
  });

  it("measures completions by the best Incrementy and grants rewards", () => {
    const s = omega();
    s.omega.best[0] = new Decimal(1e32);
    s.omega.best[1] = new Decimal(1e55);
    s.omega.best[2] = new Decimal(1e75);
    s.omega.best[3] = new Decimal(1e93);
    expect([omegaComp(s, 1), omegaComp(s, 2), double(s), upgradeCost(s, 5), shiftCost(s)]).toEqual([2, 1, 3, 2, 14]);
    s.shifts = 3;
    expect(shiftCost(s)).toBe(Math.round(Math.sqrt(3.5e5)));
    tick(s, 50);
    expect(s.completions).toEqual([3, 3, 3, 3, 3, 3, 3, 7]);
    s.omega.best[4] = new Decimal(1e100);
    s.omega.best[5] = new Decimal(1e170);
    expect([1, 2, 3, 4, 5, 6].map((n) => +omegaReward(s, n).toFixed(6))).toEqual([7, 3, 0.5, 0.5, 1.393469, 1.048809]);
    s.omega.best[0] = new Decimal(1e112);
    tick(s, 50);
    expect([omegaReward(s, 1), s.completions[7]]).toEqual([16, 16]);
    s.baseless.mostEight = 40;
    expect(omegaReward(s, 1)).toBe(40);
    s.baseless.mostEight = 50;
    expect(omegaReward(s, 1)).toBe(Math.floor(3 * 7 ** 1.4));
  });

  it("applies the doubling to Tier 3 Factor Boost timing", () => {
    const s = omega();
    s.upgrades.push(1, 6);
    s.collapse.shiftAuto = 1e9;
    s.collapse.boostAuto = 1e9;
    const plain = boostTime(s);
    s.omega.best[1] = new Decimal(1e110);
    const doubled = boostTime(s);
    s.omega.active = 2;
    expect([doubled < plain, boostTime(s) > doubled]).toEqual([true, true]);
  });

  it("pins the Singularity to level 1 in Omega Challenge 6", () => {
    const s = omega();
    s.collapse.bestFbps = 1e9;
    s.sing.nw = 3;
    expect(enterOmega(s, 6)).toBe(true);
    tick(s, 50);
    expect([singLevel(s), s.sing.m, canEnter(s, 1)]).toEqual([1, -3, false]);
  });
});

describe("omega challenge rules", () => {
  it("blocks Booster upgrades in 3 and raises Factor Shift and doubler costs in 4", () => {
    const s = omega();
    s.collapse.bestFbps = 1e9;
    s.boosts = 100;
    expect(enterOmega(s, 3) && upgradeAvailable(s, 1)).toBe(false);
    exitOmega(s);
    expect(enterOmega(s, 4)).toBe(true);
    expect([shiftCost(s), incrementyCost(s, 1).toNumber()]).toEqual([5e106, 1e6]);
  });

  it("stalls ℵ multipliers in 5", () => {
    const s = omega();
    s.collapse.bestFbps = 1e9;
    s.collapse.power = [new Decimal(1e50), new Decimal(1e50), new Decimal(1e50)];
    expect(enterOmega(s, 5)).toBe(true);
    tick(s, 50);
    expect(s.collapse.mult).toEqual([1e-4, 1e-4, 1e-4]);
  });

  it("grants the paired achievements with 1e100 decrementy in 1", () => {
    const s = omega();
    expect(enterOmega(s, 1, [8, 1])).toBe(true);
    s.decrementy = 1e100;
    stepRecords(s, 250);
    expect([s.records.achievements.includes(86), s.records.achievements.includes(87)]).toEqual([true, false]);
  });
});

describe("baseless milestones and refund points", () => {
  it("counts Challenge 4 records once Function 51 was bought", () => {
    const s = omega();
    s.baseless.mostChal4 = 5 ** 116;
    expect(baselessLevel(s)).toBe(0);
    s.sing.ever = [11, 51];
    expect(baselessLevel(s)).toBe(3);
    tick(s, 1000);
    expect([s.baseless.points, s.sing.bought]).toEqual([1, [11, 21, 22, 23]]);
    expect(respecFunctions(s) && s.sing.bought).toEqual([11, 21, 22, 23]);
  });

  it("buys Incrementy upgrades without spending at level 4", () => {
    const s = omega();
    s.sing.ever = [51];
    s.baseless.mostChal4 = 5 ** 121;
    s.incrementy = new Decimal(1e6);
    expect(buyIncrementy(s, 1) && s.incrementy.toNumber()).toBe(1e6);
  });

  it("moves the Singularity with the slider, maximize, and level 1 at level 2", () => {
    const s = omega();
    s.sing.ever = [51];
    s.manifolds = 4;
    s.collapse.omega = new Decimal(1e22);
    expect(maximizeSingularity(s)).toBe(false);
    s.baseless.mostChal4 = 5 ** 91;
    expect(maximizeSingularity(s)).toBe(true);
    expect([s.sing.nw, s.sing.m, singLevel(s), +s.collapse.omega.toNumber().toPrecision(6)]).toEqual([1, 4, 6, 9.9e21]);
    expect(setManifoldLevel(s, -5) && s.sing.m).toBe(-1);
    expect(setManifoldLevel(s, 2.6) && s.sing.m).toBe(3);
    expect(singularityToOne(s) && singLevel(s)).toBe(1);
  });

  it("buys every affordable Function for 100 Refund Points", () => {
    const s = omega();
    s.sing.most = 20;
    s.baseless.points = 99;
    expect(buyMaxFunctions(s)).toBe(false);
    s.baseless.points = 100;
    expect([buyMaxFunctions(s), s.baseless.points, hasFunction(s, 11)]).toEqual([true, 0, true]);
  });

  it("automates Dark upgrades, Dark Manifolds, and Manifolds at level 4", () => {
    const s = omega();
    s.sing.ever = [51];
    s.baseless.mostChal4 = 5 ** 121;
    s.collapse.aups = [3];
    s.decrementy = 10;
    s.incrementy = new Decimal("1e300");
    stepOmega(s, 50);
    expect([s.dark.ups, s.dark.manifolds, s.manifolds > 0, s.incrementy.eq("1e300")]).toEqual([[1, 0, 1], 20, true, true]);
  });

  it("pays one Refund Point per Collapse after Function 11", () => {
    const s = omega();
    s.sing.ever = [11];
    s.collapse.peak = true;
    expect(collapse(s) && s.baseless.points).toBe(1);
  });
});
