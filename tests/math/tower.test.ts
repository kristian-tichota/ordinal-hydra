import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import type { Strength } from "../../src/math/battle";
import { OMEGA, ONE, type Ord, ZERO, nat, omegaPow } from "../../src/math/ordinal";
import { reaches, towerHtml, towerShape, towerStepHtml } from "../../src/math/tower";

const tall = Decimal.tetrate(10, 65.12);
const rows = (top: number): Ord => Array.from({ length: top - 2 }, (_, i) => ({ exp: nat(top - i), coef: 63 }));

describe("tower pictures", () => {
  it("draws exact counts as towers of tens", () => {
    expect(towerShape({ kind: "num", mag: new Decimal(256) })).toBeNull();
    expect(towerShape({ kind: "num", mag: tall })).toMatchObject({ kind: "tower", tens: 64 });
  });

  it("draws Hardy counts as chains, then arrows, then layers", () => {
    expect(towerShape({ kind: "fgh", index: omegaPow(nat(3), 63), arg: tall, approx: false })).toMatchObject({ kind: "chain", towers: 64, tens: 64 });
    expect(towerShape({ kind: "fgh", index: rows(20), arg: tall, approx: true })).toEqual({ kind: "arrows", arrows: 20, arg: 65 });
    const omegaPlusOne: Ord = [{ exp: ONE, coef: 1 }, { exp: ZERO, coef: 1 }];
    expect(towerShape({ kind: "fgh", index: omegaPow(omegaPlusOne), arg: new Decimal(64), approx: false })).toEqual({ kind: "layers", layers: 64, arrows: 63, arg: 65 });
    expect(towerShape({ kind: "fgh", index: omegaPow(OMEGA, 2), arg: new Decimal(64), approx: true })).toMatchObject({ kind: "layers", layers: 2 });
  });

  it("finds battle marks by counter value and picture size", () => {
    const chain: Strength = { kind: "fgh", index: omegaPow(nat(3), 63), arg: tall, approx: false };
    expect(reaches({ kind: "num", mag: new Decimal(128) }, "counter", 128)).toBe(true);
    expect(reaches({ kind: "num", mag: tall }, "chain", 0)).toBe(false);
    expect(reaches(chain, "tower", 0)).toBe(true);
    expect(reaches(chain, "chain", 65)).toBe(false);
  });

  it("interpolates solo sweep counts across linear, doubling, tower, chain, and arrow stages", () => {
    const n64: Strength = { kind: "num", mag: new Decimal(64) };
    const n128: Strength = { kind: "num", mag: new Decimal(128) };
    const p70: Strength = { kind: "num", mag: Decimal.pow(2, 70) };
    const t64: Strength = { kind: "num", mag: tall };
    const c64: Strength = { kind: "fgh", index: omegaPow(nat(3), 63), arg: tall, approx: false };
    const a4: Strength = { kind: "fgh", index: rows(4), arg: tall, approx: true };
    expect(towerStepHtml(n64, n128, 0.5)).toBe("96");
    expect(towerStepHtml(n128, p70, 0.5)).toBe("2<sup>39</sup>");
    expect(towerStepHtml(p70, t64, 0.5)).toContain("33 tens");
    expect(towerStepHtml(t64, c64, 0.5)).toContain("33 towers");
    expect(towerStepHtml(c64, a4, 0.5)).toContain("34");
    expect(towerStepHtml(n128, p70, 1)).toBe(towerHtml(p70));
  });

  it("never steps a solo count back and climbs arrows on the way to two layers", () => {
    const a63: Strength = { kind: "fgh", index: rows(63), arg: tall, approx: true };
    const l2: Strength = { kind: "fgh", index: omegaPow(OMEGA, 2), arg: new Decimal(64), approx: true };
    expect(towerStepHtml(a63, a63, 0.5)).toBeNull();
    const arrows = (u: number): number => Number(/([\d,]+) arrows/.exec(towerStepHtml(a63, l2, u) ?? "")![1].replace(/,/g, ""));
    expect(arrows(0.2)).toBeGreaterThan(63);
    expect(arrows(0.8)).toBeGreaterThan(arrows(0.2));
    expect(towerStepHtml(a63, l2, 0.99)).toBe(towerHtml(l2));
  });
});
