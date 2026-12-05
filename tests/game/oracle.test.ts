import { describe, expect, it } from "vitest";
import { ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { atCeiling, buyFreqMax, canHalt, checkChallenge, enterChallenge, halt, limit, oracleTerm, restartRun, retape, stepMachine, tapeFor, tapeRank, topLabel } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { add, cmp, nat, normal, omega, psi } from "../../src/math/extended";
import { dial, usable } from "../../src/math/dial";
import { ceiling, cells, relabel, tape } from "../../src/math/tape";

/** Runs a fresh post-Limit machine with a Program inside a Challenge until the goal or the cap. */
function attempt(program: number[], c: number, frequency: boolean, completions = [0, 0, 0]): boolean {
  const o = freshOracle(true);
  o.limit = true;
  o.program = program;
  o.completions = completions.slice();
  o.tape = tapeFor(ORACLE_CHALLENGES[c - 1].goals[completions[c - 1]]);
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
    expect([o.labels, topLabel(o)]).toEqual([[nat(1), nat(2), nat(3), ORACLE.topPlaceholder], omega]);
    expect(o.states).toBe(1);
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

  it("solves Tied Tape only with the short top tape and Frequency", () => {
    expect(attempt([2, 1, 2], 2, true)).toBe(true);
    expect(attempt([2, 1, 2], 2, false)).toBe(false);
    expect(attempt([2, 4, 1], 2, true)).toBe(false);
  });

  it("restarts machines saved before ring dials", () => {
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

describe("label tape", () => {
  const four = ORACLE.topPlaceholder;
  const rings = [1, 2, 3].map(nat);

  it("lists L(s) in ascending normal form with the closed-form ceilings", () => {
    expect([4, 5, 6, 7].map((s) => tape(s).length)).toEqual([22, 64, 198, 639]);
    for (let s = 3; s <= 8; s++) {
      const list = tape(s);
      for (let i = 1; i < list.length; i++) expect(cmp(list[i - 1], list[i])).toBeLessThan(0);
      for (const t of list) expect(normal(t) && cells(t) <= s).toBe(true);
      expect(ceiling(s)).toEqual(ORACLE.marks[s - 3]);
    }
  });

  it("runs the top ring on the placeholder label: dials and usable entries match for any α above 3", () => {
    const list = tape(7);
    const alphas = list.filter((t, i) => cmp(t, nat(3)) > 0 && i % 80 === 0).concat([ceiling(7)]);
    const labels = [...rings, four];
    for (const alpha of alphas) {
      const real = [...rings, alpha];
      for (const [i, l] of labels.entries())
        for (const size of [1, 2, 3]) {
          const d = dial(l, labels, size);
          const mapped = d.entries.map((e) => relabel(e, four, alpha));
          expect(mapped).toEqual(dial(i === 3 ? alpha : l, real, size).entries);
        }
      const top = dial(four, labels, 3);
      for (const inner of [1, 2, 3].map((k) => dial(nat(k), labels, 2)))
        for (const t of [top.entries[0], top.entries[top.entries.length - 1]]) {
          const u = usable(inner, t);
          const ta = relabel(t, four, alpha);
          inner.entries.forEach((e, j) => expect(u.rank[j] >= 0).toBe(normal([psi([], add(ta, relabel(e, four, alpha)))])));
        }
    }
  });

  it("climbs α through the tape, stalls at the ceiling, and retapes with a restart", () => {
    const o = freshOracle(true);
    o.limit = true;
    o.program = [2, 2, 2];
    restartRun(o);
    expect(topLabel(o)).toEqual(omega);
    let prev = oracleTerm(o);
    let alpha = topLabel(o);
    for (let t = 0; t < 3600 && !atCeiling(o); t++) {
      stepMachine(o, 1);
      buyFreqMax(o);
      const next = oracleTerm(o);
      expect(normal(next)).toBe(true);
      expect(cmp(prev, next)).toBeLessThanOrEqual(0);
      expect(cmp(alpha, topLabel(o))).toBeLessThanOrEqual(0);
      prev = next;
      alpha = topLabel(o);
    }
    expect(topLabel(o)).toEqual(ceiling(ORACLE.tapeStart));
    expect(tapeRank(o)).toBe(tape(ORACLE.tapeStart).length - 1);
    const writes = o.writes;
    stepMachine(o, 60);
    expect(o.writes).toBe(writes);
    expect(retape(o, ORACLE.tapeStart - 1)).toBe(false);
    expect(retape(o, ORACLE.tapeStart + 1)).toBe(true);
    expect([o.tape, topLabel(o), o.cycles]).toEqual([ORACLE.tapeStart + 1, omega, 0]);
  });

  it("halts once the needed ceiling stands and restarts at Ω_ω", () => {
    const o = freshOracle(true);
    o.limit = true;
    o.program = [2, 2, 2];
    restartRun(o);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 3600 && !canHalt(o); t++) {
      stepMachine(o, 1);
      buyFreqMax(o);
    }
    expect(topLabel(o)).toEqual(ORACLE.marks[0]);
    expect(halt(o)).toBe(true);
    expect([o.labels, topLabel(o), o.tape]).toEqual([[...rings, four], omega, ORACLE.tapeStart]);
  });

  it("keeps α through saves and restarts post-Limit runs saved before the label tape", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.tape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    expect(deserialize(serialize(s)).oracle).toEqual(o);
    o.alpha = add(omega, nat(1));
    expect(deserialize(serialize(s)).oracle.alpha).toEqual(o.alpha);
    const old = JSON.parse(serialize(s));
    old.oracle.labels = [...rings, omega, add(omega, nat(1))];
    delete old.oracle.alpha;
    delete old.oracle.tape;
    const migrated = deserialize(JSON.stringify(old)).oracle;
    expect([migrated.labels, migrated.alpha, migrated.tape, migrated.limit]).toEqual([[...rings, four], omega, ORACLE.tapeStart, true]);
    old.oracle.alpha = ORACLE.marks[5];
    old.oracle.tape = 5;
    expect(deserialize(JSON.stringify(old)).oracle.alpha).toEqual(omega);
  });
});
