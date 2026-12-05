import { describe, expect, it } from "vitest";
import { LANDMARKS, ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, atCeiling, buyFreqMax, buyInstruction, canClose, canEnterChallenge, closeWrites, canHalt, checkChallenge, close, enterChallenge, halt, haltPrice, limit, oracleTerm, restartRun, retape, ringSpeed, stepMachine, tapeFor, tapeRank, topLabel, writeRate } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { type Oracle, deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { add, big, cmp, nat, normal, omega, psi } from "../../src/math/extended";
import { dial, usable } from "../../src/math/dial";
import { ceiling, cells, onTape, relabel, tape, tapeFloor } from "../../src/math/tape";

const NONE = ORACLE_CHALLENGES.map(() => 0);

/** Returns a post-Limit machine with a Program and completions, restarted. */
function machine(program: number[], completions: readonly number[] = NONE, states = 0): Oracle {
  const o = freshOracle(true);
  o.limit = true;
  o.program = program;
  o.completions = completions.slice();
  o.states = states;
  restartRun(o);
  return o;
}

/** Runs Challenge c with a Program until the goal or the cap. */
function attempt(program: number[], c: number, frequency: boolean, completions: readonly number[] = NONE, hours = 3): boolean {
  const o = machine(program, completions);
  o.tape = tapeFor(ORACLE_CHALLENGES[c - 1].goals[completions[c - 1]]);
  enterChallenge(o, c);
  for (let t = 0; t < hours * 1800; t++) {
    stepMachine(o, 2);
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
});

describe("challenges", () => {
  it("solves the Halting Problem only with long inner tapes and Ω₁ left slow", () => {
    expect(attempt([0, 3, 2], HALTING, false)).toBe(true);
    expect(attempt([0, 3, 2], HALTING, true)).toBe(false);
    expect(attempt([2, 2, 2], HALTING, true)).toBe(false);
  });

  it("halts a Recursion Theorem run at its first subscript unless every column is empty or full", () => {
    const o = machine([2, 2, 2]);
    o.tape = tapeFor(ORACLE_CHALLENGES[RECURSION - 1].goals[0]);
    enterChallenge(o, RECURSION);
    let halted = false;
    for (let t = 0; t < 3600 && !halted; t++) halted = stepMachine(o, 2).halted;
    expect(halted).toBe(true);
    expect(topLabel(o)).toEqual(omega);
    const full = machine([4, 0, 0]);
    enterChallenge(full, RECURSION);
    for (let t = 0; t < 600 && full.runWrites < 3; t++) {
      expect(stepMachine(full, 2).halted).toBe(false);
      buyFreqMax(full);
    }
    expect(full.runWrites).toBe(3);
  });

  it("solves Busy Beaver only without the strongest Frequency build", () => {
    expect(attempt([0, 2, 2], BEAVER, true)).toBe(true);
    expect(attempt([4, 2, 2], BEAVER, true)).toBe(false);
    expect(attempt([0, 3, 2], BEAVER, true)).toBe(false);
  });

  it("turns only the top ring in Turing Jump, at the prior rank, without Frequency", () => {
    const o = machine([0, 0, 4], NONE, 20);
    tape(ORACLE.maxTape);
    retape(o, ORACLE.maxTape);
    expect(topLabel(o)).toEqual(ORACLE.marks[0]);
    for (let t = 0; t < 3600 && o.runWrites < 1; t++) stepMachine(o, 2);
    const rank = tapeRank(o);
    expect(rank).toBe(tapeFloor(ORACLE.maxTape, ORACLE.marks[0]) + 1);
    enterChallenge(o, JUMP);
    expect(o.prior).toBe(rank);
    retape(o, ORACLE.tapeStart);
    expect(o.prior).toBe(rank);
    expect([ringSpeed(o, 0), ringSpeed(o, 3)]).toEqual([0, rank * ORACLE.jumpScale]);
    o.cycles = 1e9;
    expect(buyFreqMax(o)).toBe(0);
  });

  it("lengthens the Kolmogorov Complexity tape in place with each instruction, without Frequency", () => {
    const o = machine([0, 2, 2], NONE, 40);
    enterChallenge(o, KOLMOGOROV);
    expect(o.tape).toBe(ORACLE.tapeStart);
    for (let t = 0; t < 3600 && !atCeiling(o); t++) stepMachine(o, 2);
    expect(topLabel(o)).toEqual(ceiling(ORACLE.tapeStart));
    const alpha = topLabel(o);
    expect(buyInstruction(o, 2)).toBe(true);
    expect([o.tape, topLabel(o), atCeiling(o)]).toEqual([ORACLE.tapeStart + 1, alpha, false]);
    o.cycles = 1e6;
    expect(buyFreqMax(o)).toBe(0);
  });

  it("charges a Chaitin's Ω halt 2^instructions States and writes the next subscript", () => {
    const o = machine([0, 0, 0], NONE, 3);
    enterChallenge(o, CHAITIN);
    expect(haltPrice(o)).toBe(1);
    o.cycles = 1e9;
    expect(buyFreqMax(o)).toBe(0);
    for (let t = 0; t < 3600 && o.runWrites < 3; t++) stepMachine(o, 2);
    expect([o.runWrites, o.states, tapeRank(o)]).toEqual([3, 0, tapeFloor(o.tape, omega) + 3]);
    const before = topLabel(o);
    for (let t = 0; t < 600; t++) stepMachine(o, 2);
    expect(topLabel(o)).toEqual(before);
    const priced = machine([1, 1, 1], NONE, 7);
    enterChallenge(priced, CHAITIN);
    expect(haltPrice(priced)).toBe(8);
  });

  it("raises the write rate ×3 for each completion every Challenge has", () => {
    const o = machine([0, 0, 0], [3, 3, 3, 3, 3, 2]);
    expect(writeRate(o)).toBeCloseTo(ORACLE.writeRate * ORACLE.roundRate ** 2);
    o.completions[5] = 3;
    expect(writeRate(o)).toBeCloseTo(ORACLE.writeRate * ORACLE.roundRate ** 3);
    expect(canEnterChallenge(o, 1)).toBe(false);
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
      for (const t of list) expect(normal(t) && cells(t) <= s && onTape(s, t)).toBe(true);
      expect(ceiling(s)).toEqual(ORACLE.marks[s - 3]);
    }
    expect(onTape(5, ceiling(6))).toBe(false);
    expect(onTape(9, [psi([], big(big(nat(1))))])).toBe(false);
  });

  it("puts every landmark on the longest tape at its cell count, ascending, ending at the ceiling", () => {
    let prev = -1;
    for (const l of LANDMARKS) {
      const at = tapeFloor(ORACLE.maxTape, l.term);
      expect(cmp(tape(ORACLE.maxTape)[at], l.term)).toBe(0);
      expect(cells(l.term)).toBe(l.cells);
      expect(onTape(l.cells - 1, l.term)).toBe(false);
      expect(at).toBeGreaterThan(prev);
      prev = at;
    }
    expect(LANDMARKS[LANDMARKS.length - 1].term).toEqual(ceiling(ORACLE.maxTape));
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
    const o = machine([2, 2, 2]);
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
    expect([o.tape, topLabel(o), o.cycles, o.prior]).toEqual([ORACLE.tapeStart + 1, omega, 0, tape(ORACLE.tapeStart).length - 1]);
  });

  it("halts once the needed ceiling stands and restarts at Ω_ω", () => {
    const o = machine([2, 2, 2]);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 7200 && !canHalt(o); t++) {
      stepMachine(o, 1);
      buyFreqMax(o);
    }
    expect(topLabel(o)).toEqual(ORACLE.marks[0]);
    expect(halt(o)).toBe(true);
    expect([o.labels, topLabel(o), o.tape]).toEqual([[...rings, four], omega, ORACLE.tapeStart]);
  });

  it("closes the longest tape into Ω_Ω only after a run wrote every entry from ω, and freezes the stage", () => {
    const o = machine([4, 4, 4], [3, 3, 3, 3, 3, 3]);
    o.tape = ORACLE.maxTape;
    o.alpha = ceiling(ORACLE.maxTape);
    for (let t = 0; t < 600; t++) stepMachine(o, 1);
    expect(atCeiling(o)).toBe(true);
    expect(canClose(o)).toBe(false);
    o.runWrites = closeWrites();
    expect(closeWrites()).toBe(tape(ORACLE.maxTape).length - 1 - tapeFloor(ORACLE.maxTape, omega));
    expect(canClose(o)).toBe(true);
    expect(close(o)).toBe(true);
    expect([o.closed, topLabel(o)]).toEqual([true, big(nat(1))]);
    const hydra = oracleTerm(o);
    expect(hydra).toEqual([psi([], big(big(nat(1))))]);
    expect(normal(hydra)).toBe(true);
    for (const l of LANDMARKS) expect(cmp(l.term, hydra)).toBeLessThan(0);
    const writes = o.writes;
    stepMachine(o, 60);
    expect([o.writes, canHalt(o), canEnterChallenge(o, 1), retape(o, 4), close(o)]).toEqual([writes, false, false, false, false]);
  });
});

describe("oracle saves", () => {
  it("keeps α, the prior, and the closed tape through saves", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.tape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    o.prior = 3047;
    o.completions = [3, 2, 1, 0, 1, 2];
    expect(deserialize(serialize(s)).oracle).toEqual(o);
    o.closed = true;
    o.alpha = ORACLE.closedLabel;
    o.tape = ORACLE.maxTape;
    expect(deserialize(serialize(s)).oracle).toEqual(o);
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

  it("restarts post-Limit runs saved before the closing tape and pads three-Challenge completions", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.tape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    const old = JSON.parse(serialize(s));
    delete old.oracle.closed;
    delete old.oracle.prior;
    old.oracle.completions = [2, 1, 2];
    old.oracle.states = 9;
    const migrated = deserialize(JSON.stringify(old)).oracle;
    expect([migrated.labels, migrated.alpha, migrated.tape, migrated.limit, migrated.closed, migrated.prior]).toEqual([[...rings(), ORACLE.topPlaceholder], omega, 7, true, false, 0]);
    expect([migrated.completions, migrated.states]).toEqual([[2, 1, 2, 0, 0, 0], 9]);
    old.oracle.labels = [...rings(), omega, add(omega, nat(1))];
    delete old.oracle.alpha;
    delete old.oracle.tape;
    expect(deserialize(JSON.stringify(old)).oracle.alpha).toEqual(omega);
    const current = JSON.parse(serialize(s));
    current.oracle.alpha = ORACLE.marks[5];
    current.oracle.tape = 5;
    expect(deserialize(JSON.stringify(current)).oracle.alpha).toEqual(omega);
  });
});

function rings() {
  return [1, 2, 3].map(nat);
}
