import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { buyUpgrade, canComplete, canEnter, collapse, enterChallenge, restartCollapse } from "../../src/game/actions";
import { tick } from "../../src/game/tick";
import { alephVisible, assign, buyAleph, buyOmega, distribute, maxAutoprestigers, stepCollapse } from "../../src/game/collapse";
import { boosters, canMarkup, cardExponent, cardinalGain, markupNumber, sluggish, tier1Mult } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { BHO } from "../../src/math/psi";

function ready(boosts: number): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.boosts = boosts;
  s.upgrades = [4, 8, 12];
  s.completions = [3, 3, 3, 3, 3, 3, 3, 1];
  return s;
}

function collapsed(least: number): State {
  const s = fresh();
  s.boostUnlocked = true;
  s.collapse.unlocked = true;
  s.collapse.least = least;
  s.upgrades = [4, 8, 12, 16];
  return s;
}

describe("collapse", () => {
  it("collapses for the first time through Booster upgrade 16", () => {
    const s = ready(30);
    s.upgrades.push(1, 2, 3);
    expect(buyUpgrade(s, 16)).toBe(true);
    expect([s.collapse.unlocked, s.collapse.cardinals.toNumber(), s.collapse.least, s.boosts]).toEqual([true, 2, 30, 0]);
    expect([s.upgrades, s.completions]).toEqual([[4, 8, 12, 16], [0, 0, 0, 0, 0, 0, 0, 0]]);
  });

  it("weights Cardinals by speed and keeps the peak", () => {
    expect([cardExponent(10), cardExponent(1e4), cardExponent(1e6)].map((x) => +x.toFixed(4))).toEqual([2.7627, 1.3, 0.5]);
    const s = collapsed(30);
    s.boosts = 26;
    s.op = BHO;
    stepCollapse(s, 50, false);
    stepCollapse(s, 50, false);
    expect(s.collapse.maxCard.toNumber()).toBe(Math.floor(2 ** cardExponent(0.1)));
    s.collapse.seconds = 1e6;
    stepCollapse(s, 50, false);
    expect(s.collapse.maxCard.toNumber()).toBe(6);
    expect(collapse(s)).toBe(true);
    expect([s.collapse.cardinals.toNumber(), s.collapse.mostOnce.toNumber(), s.collapse.least, s.collapse.peak]).toEqual([6, 6, 26, false]);
    expect(collapse(s)).toBe(false);
    expect(restartCollapse(s)).toBe(true);
  });

  it("pays what the run is worth at the moment of the Collapse", () => {
    const s = collapsed(30);
    s.boosts = 40;
    s.collapse.seconds = 10;
    s.collapse.peak = true;
    const gain = cardinalGain(s);
    expect([gain > 0, collapse(s), s.collapse.cardinals.toNumber() === gain]).toEqual([true, true, true]);
  });

  it("assigns Cardinals, grows ℵ power, and buys ℵω and Aleph upgrades", () => {
    const s = collapsed(30);
    s.collapse.cardinals = new Decimal(10);
    expect(assign(s, 0, true) && !assign(s, 1, true)).toBe(true);
    s.collapse.cardinals = new Decimal(9);
    expect(distribute(s)).toBe(false);
    s.collapse.least = 10;
    expect(distribute(s)).toBe(true);
    expect(s.collapse.points.map((p) => p.toNumber())).toEqual([13, 3, 3]);
    const before = tier1Mult(s);
    stepCollapse(s, 1000, false);
    expect(s.collapse.mult[0]).toBeGreaterThan(1);
    expect(tier1Mult(s)).toBeCloseTo(before * s.collapse.mult[0]);
    expect(buyOmega(s, true) && s.collapse.omega.toNumber()).toBe(1);
    expect(buyAleph(s, 1) && !buyAleph(s, 3)).toBe(true);
  });

  it("grants Sluggish Milestones by the fewest boosts at a Collapse", () => {
    const s = collapsed(12);
    expect([sluggish(s), boosters(s), markupNumber(s)]).toEqual([4, 4, 100]);
    s.collapse.least = 1;
    s.over = 1;
    expect([sluggish(s), markupNumber(s), canMarkup(s)]).toEqual([6, 10, true]);
  });

  it("runs Tier 3 Factor Shifts in 50 ms steps", () => {
    const s = collapsed(12);
    s.op = 1e6;
    s.collapse.shiftAuto = 100;
    stepCollapse(s, 30, false);
    expect(s.shifts).toBe(0);
    stepCollapse(s, 30, false);
    expect(s.shifts).toBe(1);
    expect(s.op).toBe(0);
  });

  it("saves Decimals and migrates numeric Incrementy", () => {
    const s = collapsed(5);
    s.collapse.cardinals = new Decimal("1e400");
    s.collapse.points[2] = new Decimal(7);
    const t = deserialize(serialize(s));
    expect(t.collapse.cardinals.eq(s.collapse.cardinals) && t.collapse.points[2].eq(7) && t.collapse.least === 5).toBe(true);
    expect(deserialize('{"incrementy": 5}').incrementy.toNumber()).toBe(5);
    expect(deserialize("{}").collapse.least).toBe(Infinity);
  });

  it("auto-completes Challenge 8 at the chosen count, divided by ℵ₀ with Function 63", () => {
    const s = collapsed(1);
    s.collapse.qol.autoBuy = false;
    s.collapse.qol.eightAt = 6;
    s.collapse.power[0] = new Decimal("1e50");
    s.completions[7] = 4;
    s.challenge = 8;
    s.op = 2e13;
    stepCollapse(s, 50, false);
    expect([s.collapse.mult[0], s.challenge]).toEqual([50, 8]);
    s.sing.bought = [63];
    stepCollapse(s, 50, false);
    expect([s.challenge, s.completions[7]]).toEqual([0, 6]);
  });

  it("never auto-completes Challenge 9", () => {
    const s = collapsed(1);
    s.collapse.aups = [10];
    s.collapse.qol.completeAt = 2;
    expect(enterChallenge(s, 9)).toBe(true);
    s.op = 1e300;
    stepCollapse(s, 50, false);
    expect(s.challenge).toBe(9);
  });

  it("auto-collapses after the chosen time, but not offline", () => {
    const s = collapsed(1);
    s.collapse.qol.autoBuy = false;
    s.collapse.qol.autoCollapse = true;
    s.collapse.qol.collapseAfter = 10;
    s.collapse.seconds = 20;
    s.boosts = 30;
    s.op = BHO;
    stepCollapse(s, 50, true);
    stepCollapse(s, 50, true);
    expect([s.collapse.peak, s.op]).toEqual([true, BHO]);
    stepCollapse(s, 50, false);
    expect([s.op, s.collapse.cardinals.toNumber() > 0]).toEqual([0, true]);
  });

  it("keeps a tenth of Factor Boosts with Aleph upgrade 9, shown from the 1.5 milestone", () => {
    const s = collapsed(2);
    expect(alephVisible(s, 9)).toBe(false);
    s.collapse.least = 1;
    s.collapse.aups = [9];
    s.collapse.peak = true;
    s.boosts = 57;
    expect([alephVisible(s, 9), collapse(s), s.boosts]).toEqual([true, true, 5]);
  });

  it("buys autoprestigers in bulk with ℵω", () => {
    const s = collapsed(10);
    s.collapse.omega = new Decimal(5000);
    expect(maxAutoprestigers(s)).toBe(true);
    expect([s.collapse.shiftAuto, s.collapse.boostAuto, s.collapse.omega.toNumber()]).toEqual([3, 3, 3000]);
  });

  it("slows time 1e15 times in Challenge 9, which has no goal", () => {
    const s = collapsed(1);
    expect(canEnter(s, 9)).toBe(false);
    s.collapse.aups = [10];
    expect(enterChallenge(s, 9)).toBe(true);
    tick(s, 1000);
    expect(s.playedMs).toBeCloseTo(1e-12);
    s.op = 1e300;
    expect(canComplete(s)).toBe(false);
  });
});
