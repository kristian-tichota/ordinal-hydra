import { describe, expect, it } from "vitest";
import { CORE } from "../../src/config";
import { boostCost, challengeGoal } from "../../src/game/rules";
import { type State, fresh } from "../../src/game/state";
import { PSI_START, PSI_UNIT } from "../../src/math/psi";
import { diagHtml } from "../../src/ui/controls";
import { begun, eta, incrementyReady, nextGoal, progress, targetHtml } from "../../src/ui/status";

function state(patch: Partial<State>): State {
  return Object.assign(fresh(), patch);
}

describe("next goal", () => {
  it("prefers the Challenge goal, then Factor Shift, then Factor Boost", () => {
    const c = state({ challenge: 3, upgrades: [4] });
    expect(nextGoal(c)).toEqual({ name: "Challenge 3", cost: challengeGoal(c) });
    expect(nextGoal(fresh())).toEqual({ name: "Factor Shift", cost: 200 });
    const b = state({ boostUnlocked: true, shifts: 7 });
    expect(nextGoal(b)).toEqual({ name: "Factor Boost", cost: boostCost(b) });
  });

  it("is absent when no shift is left and boosts are locked, or in Challenge 9", () => {
    expect(nextGoal(state({ shifts: 8 }))).toBeNull();
    expect(nextGoal(state({ challenge: 9 }))).toBeNull();
  });
});

describe("goal metrics", () => {
  it("names the ordinal whose Markup reaches the goal", () => {
    expect(targetHtml(fresh(), 200)).toBe("ω<sup>2</sup>2");
    expect(targetHtml(state({ op: 300 }), 200)).toBe("✓");
  });

  it("measures progress on a logarithmic scale", () => {
    expect(progress(fresh(), 200)).toBe(0);
    expect(progress(state({ op: 1e4 }), 1e8)).toBeCloseTo(0.5, 4);
    expect(progress(state({ op: 300 }), 200)).toBe(1);
  });

  it("estimates real time from passive OP through the game clock", () => {
    expect(eta(fresh(), 200)).toBe(Infinity);
    expect(eta(state({ upgrades: [7] }), 2e4)).toBe(5000);
    expect(eta(state({ op: 300 }), 200)).toBe(0);
    const psi = state({ shifts: 7, factors: [...CORE.factorMax], ord: PSI_START });
    const idleEta = eta(psi, CORE.shiftCosts[7]);
    expect(idleEta).toBeGreaterThan(0);
    expect(Number.isFinite(idleEta)).toBe(true);
    expect(eta({ ...psi, upgrades: [2, 3] }, CORE.shiftCosts[7])).toBeLessThan(idleEta);
  });
});

describe("reveals", () => {
  it("starts after the first milestone", () => {
    expect(begun(fresh())).toBe(false);
    expect(begun(state({ shifts: 1 }))).toBe(true);
    expect(begun(state({ markupUnlocked: true }))).toBe(true);
  });

  it("flags Incrementy only once it can buy something", () => {
    expect(incrementyReady(fresh())).toBe(false);
    expect(incrementyReady(state({ upgrades: [8] }))).toBe(false);
  });
});

describe("Diagonalize text", () => {
  it("names the next ordinal only early in the ψ stage and only while Diagonalize is pressed by hand", () => {
    const hand = state({ shifts: 7, factors: [...CORE.factorMax], ord: PSI_START, op: PSI_START, upgrades: [2, 3], autoMax: false, autoMarkup: false });
    expect(diagHtml(hand, Infinity)).toMatch(/^→ /);
    expect(diagHtml({ ...hand, autoMarkup: true }, Infinity)).toBe("");
    for (const units of [36, 72, 1e4, 1e9]) expect(diagHtml({ ...hand, ord: units * PSI_UNIT, op: units * PSI_UNIT }, Infinity)).toBe("");
  });
});
