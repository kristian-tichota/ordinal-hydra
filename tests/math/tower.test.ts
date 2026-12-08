import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ONE, type Ord, ZERO, nat, omegaPow } from "../../src/math/ordinal";
import { towerShape } from "../../src/math/tower";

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
    expect(towerShape({ kind: "fgh", index: omegaPow(omegaPlusOne), arg: new Decimal(64), approx: false })).toEqual({ kind: "layers", layers: 64, arrows: 63 });
  });
});
