import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { buyUpgrade, canComplete, canEnter, canRestartCollapse, collapse, enterChallenge, restartCollapse } from "../../src/game/actions";
import { tick } from "../../src/game/tick";
import { alephPowerLog, alephVisible, assign, buyAleph, buyOmega, canAssign, distribute, maxAutoprestigers, stepCollapse } from "../../src/game/collapse";
import { boosters, canMarkup, cardExponent, cardinalGain, has, markupNumber, milestoneBoosters, nextCardinalBoosts, sluggish, tier1Mult } from "../../src/game/rules";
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
    expect([assign(s, 1, false), assign(s, 0, true), assign(s, 1, true)]).toEqual([true, true, false]);
    s.collapse.cardinals = new Decimal(9);
    expect(distribute(s)).toBe(false);
    s.collapse.least = 10;
    expect(distribute(s)).toBe(true);
    expect(s.collapse.points.map((p) => p.toNumber())).toEqual([12, 4, 3]);
    expect([alephPowerLog(0), alephPowerLog(4), alephPowerLog(9)]).toEqual([0, 8, 27]);
    const before = tier1Mult(s);
    stepCollapse(s, 1000, false);
    expect(s.collapse.mult[0]).toBeGreaterThan(1);
    expect(tier1Mult(s)).toBeCloseTo(before * s.collapse.mult[0]);
    expect(buyOmega(s, true) && s.collapse.omega.toNumber()).toBe(1);
    expect(buyAleph(s, 1) && !buyAleph(s, 3)).toBe(true);
  });

  it("grants Sluggish Milestones by the fewest boosts at a Collapse", () => {
    const s = collapsed(12);
    expect([sluggish(s), boosters(s), milestoneBoosters(s), markupNumber(s)]).toEqual([4, 4, 4, 100]);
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

  it("sends the first Cardinal ever assigned to ℵ₁", () => {
    const s = collapsed(30);
    s.collapse.cardinals = new Decimal(5);
    expect([canAssign(s, 0), canAssign(s, 2), assign(s, 0, false), assign(s, 2, true)]).toEqual([false, false, false, false]);
    expect([assign(s, 1, false), s.collapse.assigned, assign(s, 2, false), assign(s, 0, true)]).toEqual([true, true, true, true]);
    expect(s.collapse.points.map((p) => p.toNumber())).toEqual([3, 1, 1]);
  });

  it("restarts a Collapse without Cardinals only before its peak", () => {
    const s = collapsed(30);
    s.collapse.peak = true;
    expect([canRestartCollapse(s), restartCollapse(s)]).toEqual([false, false]);
    s.collapse.peak = false;
    expect(restartCollapse(s)).toBe(true);
  });

  it("counts the Factor Boosts until the next Cardinal at the peak", () => {
    const s = collapsed(30);
    s.collapse.peak = true;
    s.collapse.seconds = 1e6;
    s.collapse.maxCard = new Decimal(6);
    s.boosts = 26;
    expect(nextCardinalBoosts(s)).toBe(47);
    s.boosts += 47;
    expect(cardinalGain(s)).toBe(7);
    s.boosts = 1000;
    expect(nextCardinalBoosts(s)).toBe(1);
  });

  it("lets the Booster autobuyer buy the Base 5 upgrade and buy in Challenge 8 when told", () => {
    const s = collapsed(1);
    s.boosts = 40;
    stepCollapse(s, 50, false);
    expect([has(s, 6), has(s, 10)]).toEqual([true, false]);
    s.collapse.qol.ignoreTen = false;
    stepCollapse(s, 50, false);
    expect(has(s, 10)).toBe(true);
    const t = collapsed(1);
    t.boosts = 20;
    t.omega.active = 1;
    t.omega.pair = [8, 2];
    stepCollapse(t, 50, false);
    expect(t.upgrades).toEqual([4, 8, 12, 16]);
    t.collapse.qol.ignoreEight = false;
    stepCollapse(t, 50, false);
    expect(has(t, 1)).toBe(true);
  });

  it("loads older saves with the new Collapse switches on and the first assignment kept", () => {
    const old = deserialize('{"collapse": {"unlocked": true, "qol": {"autoBuy": false}}}').collapse;
    expect([old.qol.autoBuy, old.qol.ignoreTen, old.qol.ignoreEight, old.assigned]).toEqual([false, true, true, false]);
    expect(deserialize('{"collapse": {"points": ["0", "5", "0"]}}').collapse.assigned).toBe(true);
    expect(deserialize('{"collapse": {"aups": [1]}}').collapse.assigned).toBe(true);
    expect([deserialize('{"collapse": {"boostAuto": 3}}').collapse.assigned, deserialize('{"collapse": {"shiftAuto": 1}}').collapse.assigned]).toEqual([true, false]);
    expect(deserialize('{"collapse": {}, "sing": {"nw": 2}}').collapse.assigned).toBe(true);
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
