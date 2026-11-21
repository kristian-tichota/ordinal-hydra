import { describe, expect, it } from "vitest";
import { maximize, successor } from "../../src/game/actions";
import { nextLevelOrd, ordinalLevel, stepRecords } from "../../src/game/records";
import { fresh } from "../../src/game/state";
import { BHO, PSI_START } from "../../src/math/psi";

describe("records", () => {
  it("unlocks achievements in open rows only", () => {
    const s = fresh();
    for (let i = 0; i < 12; i++) if (!maximize(s)) successor(s, true);
    stepRecords(s, 250);
    expect(s.records.achievements).toEqual([1, 2]);
    s.boosts = 30;
    stepRecords(s, 250);
    expect(s.records.achievements).toEqual([1, 2]);
    s.boostUnlocked = true;
    stepRecords(s, 250);
    expect([s.records.rows, s.records.achievements]).toEqual([[1, 3], [1, 2, 21, 22, 23, 24]]);
  });

  it("reads Ordinal Levels from the ordinal and the base", () => {
    const s = fresh();
    s.ord = 100;
    expect([ordinalLevel(s), nextLevelOrd(s)]).toEqual([6, 200]);
    s.ord = PSI_START;
    s.shifts = 7;
    expect(ordinalLevel(s)).toBe(51);
    s.ord = 3 ** 39 * PSI_START;
    expect(ordinalLevel(s)).toBe(125);
    s.ord = 2 * BHO;
    stepRecords(s, 250);
    expect([ordinalLevel(s), s.records.bestLevel]).toEqual([151, 151]);
  });
});
