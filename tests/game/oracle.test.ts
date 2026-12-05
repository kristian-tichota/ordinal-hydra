import { describe, expect, it } from "vitest";
import { ORACLE } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { buyFreqMax, buyInstruction, canHalt, checkChallenge, enterChallenge, halt, hyperjump, limit, oracleTerm, restartRun, running, stepMachine, topLabel } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { OMEGA_LABEL, cmp, normal } from "../../src/math/buchholz";
import { dial } from "../../src/math/dial";

const W = OMEGA_LABEL;

describe("oracle machine", () => {
  it("starts at Ω₃ through debug entry and isolates earlier layers", () => {
    const s = fresh();
    s.verse.active = true;
    startOracleDebug(s);
    expect(inOracle(s)).toBe(true);
    expect(inVerse(s)).toBe(false);
    expect(s.oracle.labels).toEqual(ORACLE.startLabels);
    expect(oracleTerm(s.oracle)).toEqual([{ v: 0, a: [{ v: 3, a: [], n: 1 }], n: 1 }]);
  });

  it("lists every dial in ascending normal form", () => {
    const d = dial(1, [1, 2, 3], 3);
    expect(d.entries.length).toBeGreaterThan(30);
    for (let i = 1; i < d.entries.length; i++) expect(cmp(d.entries[i - 1], d.entries[i])).toBeLessThan(0);
    for (const e of d.entries) expect(normal(e)).toBe(true);
  });

  it("writes normal hydras that never shrink through ticks, carries, hyperjumps, and the Limit", () => {
    const o = freshOracle(true);
    let prev = oracleTerm(o);
    for (let t = 0; t < 3000 && !o.limit; t++) {
      stepMachine(o, 0.5);
      o.cycles += 10 ** Math.min(12, t / 40);
      buyFreqMax(o);
      o.witnesses += 50;
      while (hyperjump(o));
      if (limit(o)) {
        prev = oracleTerm(o);
        continue;
      }
      const next = oracleTerm(o);
      expect(normal(next)).toBe(true);
      expect(cmp(prev, next)).toBeLessThanOrEqual(0);
      prev = next;
    }
    expect(o.limit).toBe(true);
    expect(o.labels).toEqual([1, 2, 3, W]);
    expect(o.states).toBe(1);
  });

  it("halts only on the needed ring's last entry and grants States", () => {
    const o = freshOracle(true);
    o.limit = true;
    restartRun(o);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 4000 && !canHalt(o); t++) {
      o.cycles += 1e9;
      buyFreqMax(o);
      stepMachine(o, 1);
    }
    expect(canHalt(o)).toBe(true);
    expect(halt(o)).toBe(true);
    expect(o.states).toBe(1);
    expect(o.labels).toEqual([1, 2, 3, W]);
  });

  it("runs only a strictly deepest column under One State", () => {
    const o = freshOracle(true);
    o.limit = true;
    o.states = 30;
    buyInstruction(o, 0);
    buyInstruction(o, 1);
    o.challenge = 3;
    expect(running(o)).toEqual([0, 0, 0]);
    buyInstruction(o, 1);
    expect(running(o)).toEqual([0, 2, 0]);
  });

  it("completes a Challenge at its goal ring without the kept hyperjump", () => {
    const o = freshOracle(true);
    o.limit = true;
    o.states = 15;
    for (let k = 0; k < 4; k++) buyInstruction(o, 2);
    restartRun(o);
    expect(topLabel(o)).toBe(W + 1);
    expect(enterChallenge(o, 2)).toBe(true);
    expect(topLabel(o)).toBe(W);
    o.witnesses = 1e30;
    hyperjump(o);
    expect(checkChallenge(o)).toBe(2);
    expect(o.completions[1]).toBe(1);
    expect(o.challenge).toBe(0);
  });

  it("round-trips through saves and restarts machines saved before ring dials", () => {
    const s = fresh();
    startOracleDebug(s);
    stepMachine(s.oracle, 30);
    const back = deserialize(serialize(s));
    expect(back.oracle).toEqual(s.oracle);
    const old = JSON.parse(serialize(s));
    old.oracle = { active: true, rings: 6, phases: [0, 0, 0], folded: false };
    const migrated = deserialize(JSON.stringify(old));
    expect(migrated.oracle.labels).toEqual(ORACLE.startLabels);
    expect(migrated.oracle.active).toBe(true);
  });
});
