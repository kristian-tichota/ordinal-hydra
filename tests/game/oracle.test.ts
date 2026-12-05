import { describe, expect, it } from "vitest";
import { ORACLE } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { buyFreqMax, canHalt, checkChallenge, enterChallenge, halt, limit, oracleTerm, restartRun, stepMachine, topLabel } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { add, cmp, nat, normal, omega, psi } from "../../src/math/extended";
import { dial } from "../../src/math/dial";



/** Runs a fresh post-Limit machine with a Program inside a Challenge until the goal or the cap. */
function attempt(program: number[], c: number, frequency: boolean, completions = [0, 0, 0]): boolean {
  const o = freshOracle(true);
  o.limit = true;
  o.program = program;
  o.completions = completions.slice();
  enterChallenge(o, c);
  for (let t = 0; t < 3 * 3600; t++) {
    stepMachine(o, 1);
    if (frequency) buyFreqMax(o);
    if (checkChallenge(o) === c) return true;
  }
  return false;
}

describe("oracle machine", () => {
  it("starts at Ω₃ through debug entry and isolates earlier layers", () => {
    const s = fresh();
    s.verse.active = true;
    startOracleDebug(s);
    expect(inOracle(s)).toBe(true);
    expect(inVerse(s)).toBe(false);
    expect(s.oracle.labels).toEqual(ORACLE.startLabels);
    expect(oracleTerm(s.oracle)).toEqual([psi([], [psi(nat(3), [])])]);
  });

  it("lists every dial in ascending normal form", () => {
    const d = dial(nat(1), [1, 2, 3].map(nat), 3);
    expect(d.entries.length).toBeGreaterThan(30);
    for (let i = 1; i < d.entries.length; i++) expect(cmp(d.entries[i - 1], d.entries[i])).toBeLessThan(0);
    for (const e of d.entries) expect(normal(e)).toBe(true);
  });

  it("counts new rings into existence without ever shrinking the hydra, up to the Limit", () => {
    const o = freshOracle(true);
    let prev = oracleTerm(o);
    for (let t = 0; t < 4000 && !o.limit; t++) {
      stepMachine(o, 1);
      o.cycles += 10 ** Math.min(9, t / 100);
      buyFreqMax(o);
      if (limit(o)) break;
      const next = oracleTerm(o);
      expect(normal(next)).toBe(true);
      expect(cmp(prev, next)).toBeLessThanOrEqual(0);
      prev = next;
    }
    expect(o.limit).toBe(true);
    expect(o.labels).toEqual([nat(1), nat(2), nat(3), omega]);
    expect(o.states).toBe(1);
  });

  it("halts once the needed ring stands and restarts from Ω_ω", () => {
    const o = freshOracle(true);
    o.limit = true;
    restartRun(o);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 7200 && !canHalt(o); t++) {
      stepMachine(o, 1);
      buyFreqMax(o);
    }
    expect(topLabel(o)).toEqual(add(omega, nat(1)));
    expect(halt(o)).toBe(true);
    expect(o.labels).toEqual([nat(1), nat(2), nat(3), omega]);
  });

  it("solves Busy Beaver only with the short Ω₁ and top tapes", () => {
    expect(attempt([0, 2, 2], 3, true)).toBe(true);
    expect(attempt([4, 1, 2], 3, true)).toBe(false);
    expect(attempt([0, 3, 2], 3, true)).toBe(false);
  });

  it("solves the Halting Problem only with long inner tapes and Ω₁ left slow", () => {
    expect(attempt([0, 3, 2], 1, false)).toBe(true);
    expect(attempt([0, 3, 2], 1, true)).toBe(false);
    expect(attempt([0, 2, 2], 1, false)).toBe(false);
  });

  it("round-trips through saves and restarts machines saved before ring dials", () => {
    const s = fresh();
    startOracleDebug(s);
    stepMachine(s.oracle, 30);
    expect(deserialize(serialize(s)).oracle).toEqual(s.oracle);
    const old = JSON.parse(serialize(s));
    old.oracle = { active: true, rings: 6, phases: [0, 0, 0], folded: false };
    const migrated = deserialize(JSON.stringify(old));
    expect(migrated.oracle.labels).toEqual(ORACLE.startLabels);
    expect(migrated.oracle.active).toBe(true);
  });
});
