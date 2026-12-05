import { describe, expect, it } from "vitest";
import { LANDMARKS, ORACLE } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { BEAVER, CHAITIN, CHANGED, DIAGONAL, EMPTY, HALTING, JUMP, KOLMOGOROV, RECURSION, atCeiling, buyFreqMax, buyInstruction, canClose, canEnterChallenge, canHalt, checkChallenge, close, closeWrites, enterChallenge, exitChallenge, fuelLeft, halt, limit, maxTape, oracleTerm, restartRun, retape, runOracle, stalled, stepMachine, tapeRank, topLabel, writeBudget } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { type Oracle, deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { add, big, cmp, nat, normal, omega, psi } from "../../src/math/extended";
import { dial, usable } from "../../src/math/dial";
import { ceiling, cells, onTape, relabel, tape, tapeFloor } from "../../src/math/tape";

const NONE = [0, 0, 0, 0, 0, 0];
for (let s = 1; s <= ORACLE.maxTape; s++) tape(s);
const ALL = [3, 3, 3, 3, 3, 3];
const DAY = 24 * 3600;

/** Returns a post-Limit machine with a Program, completions, and Frequency autobuy, restarted. */
function machine(program: number[], completions: readonly number[] = NONE, auto = true, states = 0): Oracle {
  const o = freshOracle(true);
  o.limit = true;
  o.program = program.slice();
  o.completions = completions.slice();
  o.states = states;
  o.auto = auto;
  restartRun(o);
  return o;
}

/** Runs a machine in slices of dt seconds until the active Challenge completes, the run stops, or the cap; returns seconds or Infinity. */
function play(o: Oracle, dt: number, cap = 7 * DAY): number {
  const c = o.challenge;
  const before = c > 0 ? o.completions[c - 1] : 0;
  let t = 0;
  while (t < cap) {
    const r = runOracle(o, Math.min(dt, cap - t));
    if (c > 0 && o.completions[c - 1] > before) return t + r.at;
    t += r.used;
    if (r.used < 0.999 * Math.min(dt, cap - t + r.used)) return c > 0 ? Infinity : t;
  }
  return Infinity;
}

/** Enters Challenge c on tape s (unless the Challenge sets its own) and plays it at slices of dt seconds. */
function challenge(program: number[], c: number, completions: readonly number[], s: number, dt = 600, auto = true): { o: Oracle; sec: number } {
  const o = machine(program, completions, auto);
  expect(enterChallenge(o, c)).toBe(true);
  if (o.tape !== s && c !== KOLMOGOROV && c !== JUMP) expect(retape(o, s)).toBe(true);
  return { o, sec: play(o, dt) };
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
    expect(o.states).toBe(ORACLE.limitStates);
  });

  it("gives the same run for steps of 1/60 s, 2 s, and an offline step", () => {
    const cases: [number[], number, number[]][] = [
      [[0, 0, 0], HALTING, [0, 1, 1, 0, 0, 1]],
      [[0, 1, 2], HALTING, [0, 1, 1, 0, 0, 1]],
      [[0, 1, 0], BEAVER, NONE],
    ];
    for (const [program, c, completions] of cases) {
      const runs = [1 / 60, 2, 302.4].map((dt) => {
        const o = machine(program, completions);
        enterChallenge(o, c);
        if (c === HALTING) retape(o, 5);
        const sec = play(o, dt, c === BEAVER ? 2 * 3600 : 1800);
        return { sec, state: [tapeRank(o), o.writes, o.carries, o.runCount, o.freq[0], o.halted, o.completions[c - 1]], cycles: o.cycles };
      });
      for (const r of runs.slice(1)) {
        if (runs[0].sec < Infinity) expect([Math.abs(r.sec - runs[0].sec) < 0.01 * runs[0].sec, r.state[6]]).toEqual([true, runs[0].state[6]]);
        else {
          expect([r.sec, r.state]).toEqual([Infinity, runs[0].state]);
          expect(r.cycles).toBeCloseTo(runs[0].cycles, 2);
        }
      }
    }
  });

  it("raises the longest tape by a cell per three completions, so Close needs all eighteen", () => {
    expect(maxTape(machine([0, 0, 0], NONE))).toBe(ORACLE.tapeStart);
    expect(maxTape(machine([0, 0, 0], [3, 3, 3, 3, 3, 2]))).toBe(ORACLE.maxTape - 1);
    expect(maxTape(machine([0, 0, 0], ALL))).toBe(ORACLE.maxTape);
    const short = machine([4, 4, 4], [3, 3, 3, 3, 3, 2]);
    expect(retape(short, ORACLE.maxTape)).toBe(false);
  });
});

describe("challenges", () => {
  it("halts the Halting Problem on a diagonal entry and passes once every ring skips it", () => {
    const bare = challenge([0, 0, 0], HALTING, [0, 1, 1, 0, 0, 1], 5);
    expect([bare.sec, bare.o.halted]).toEqual([Infinity, DIAGONAL]);
    const skip = challenge([0, 1, 2], HALTING, [0, 1, 1, 0, 0, 1], 5);
    expect(skip.sec).toBeLessThan(DAY);
    const lands = challenge([0, 0, 2], HALTING, [0, 1, 1, 0, 0, 1], 5);
    expect(lands.o.halted).toBe(DIAGONAL);
  });

  it("halts Recursion Theorem when a rewrite changes the machine and survives a dead one", () => {
    const live = challenge([0, 1, 0], RECURSION, [0, 0, 0, 1, 1, 1], 5);
    expect([live.sec, live.o.halted]).toEqual([Infinity, CHANGED]);
    const dead = challenge([0, 1, 0], RECURSION, [0, 0, 1, 1, 1, 0], 5);
    expect(dead.sec).toBeLessThan(DAY);
    const empty = challenge([1, 2, 0], RECURSION, [1, 1, 2, 1, 1, 1], 6);
    expect(empty.o.halted).toBe(CHANGED);
    const freq = challenge([0, 0, 0], RECURSION, [3, 2, 3, 3, 3, 3], 9, 600, true);
    expect(freq.o.halted).toBe(CHANGED);
  });

  it("completes Busy Beaver only when the fuel runs out between the goal and the ceiling", () => {
    const beaver = challenge([0, 1, 0], BEAVER, NONE, 4);
    expect(beaver.sec).toBeLessThan(DAY);
    const forever = challenge([0, 2, 0], BEAVER, NONE, 4);
    expect([forever.sec, stalled(forever.o), atCeiling(forever.o)]).toEqual([Infinity, true, true]);
    const drains = challenge([0, 0, 0], BEAVER, NONE, 4);
    expect([drains.sec, drains.o.halted, fuelLeft(drains.o)]).toEqual([Infinity, EMPTY, 0]);
  });

  it("walks a Turing Jump tape two cells longer per jump of its oracle", () => {
    const o = machine([0, 1, 2], [0, 0, 1, 0, 0, 0]);
    expect(enterChallenge(o, JUMP)).toBe(true);
    expect(o.tape).toBe(ORACLE.tapeStart);
    expect(play(o, 600)).toBe(Infinity);
    expect(atCeiling(o)).toBe(true);
    exitChallenge(o);
    expect(o.jumps).toBe(1);
    enterChallenge(o, JUMP);
    expect(o.tape).toBe(ORACLE.tapeStart + 2);
    expect(play(o, 600)).toBeLessThan(DAY);
    expect(o.jumps).toBe(2);
  });

  it("stalls a Kolmogorov Complexity run at its write budget until an instruction lengthens the tape in place", () => {
    const o = machine([0, 0, 2], NONE, true, 20);
    enterChallenge(o, KOLMOGOROV);
    expect([o.tape, writeBudget(o)]).toEqual([ORACLE.tapeStart, 2 ** 2]);
    play(o, 600);
    expect([stalled(o), o.runWrites]).toEqual([true, writeBudget(o)]);
    const alpha = topLabel(o);
    for (let k = 0; k < 3; k++) expect(buyInstruction(o, 0)).toBe(true);
    expect([o.tape, topLabel(o), stalled(o)]).toEqual([ORACLE.tapeStart + 1, alpha, false]);
    expect(o.runWrites).toBeLessThan(writeBudget(o));
  });

  it("stops Ω₁ in Chaitin's Ω after 2^(K − n) entries", () => {
    const o = machine([4, 0, 0], NONE);
    enterChallenge(o, CHAITIN);
    expect(fuelLeft(o)).toBe(2 ** (15 - 4));
    expect(play(o, 600)).toBe(Infinity);
    expect([o.halted, o.runCount]).toEqual([EMPTY, 2 ** 11]);
  });

  it("completes a Challenge once and records it", () => {
    const o = machine([0, 1, 0], NONE);
    enterChallenge(o, BEAVER);
    play(o, 600);
    expect([o.completions[BEAVER - 1], o.challenge, canEnterChallenge(o, BEAVER)]).toEqual([1, 0, true]);
    expect(checkChallenge(o)).toBe(0);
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
    const o = machine([2, 2, 2], [1, 1, 1, 0, 0, 0]);
    expect(topLabel(o)).toEqual(omega);
    let prev = oracleTerm(o);
    let alpha = topLabel(o);
    for (let t = 0; t < 3600 && !atCeiling(o); t++) {
      runOracle(o, 1);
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
    runOracle(o, 60);
    expect(o.writes).toBe(writes);
    expect(retape(o, ORACLE.tapeStart - 1)).toBe(false);
    expect(retape(o, ORACLE.tapeStart + 1)).toBe(true);
    expect([o.tape, topLabel(o), o.cycles, o.prior]).toEqual([ORACLE.tapeStart + 1, omega, 0, tape(ORACLE.tapeStart).length - 1]);
  });

  it("halts once the needed ceiling stands and restarts at Ω_ω", () => {
    const o = machine([2, 2, 2]);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 7200 && !canHalt(o); t++) runOracle(o, 1);
    expect(topLabel(o)).toEqual(ORACLE.marks[0]);
    expect(halt(o)).toBe(true);
    expect([o.labels, topLabel(o), o.tape]).toEqual([[...rings, four], omega, ORACLE.tapeStart]);
  });

  it("closes the longest tape into Ω_Ω only after a run wrote every entry from ω with every completion, and freezes the stage", () => {
    const o = machine([4, 4, 4], ALL);
    o.tape = ORACLE.maxTape;
    o.alpha = ceiling(ORACLE.maxTape);
    runOracle(o, 600);
    expect(atCeiling(o)).toBe(true);
    expect(canClose(o)).toBe(false);
    o.runWrites = closeWrites();
    expect(closeWrites()).toBe(tape(ORACLE.maxTape).length - 1 - tapeFloor(ORACLE.maxTape, omega));
    expect(canClose(o)).toBe(true);
    o.completions[CHAITIN - 1] = 2;
    expect(canClose(o)).toBe(false);
    o.completions[CHAITIN - 1] = 3;
    expect(close(o)).toBe(true);
    expect([o.closed, topLabel(o)]).toEqual([true, big(nat(1))]);
    const hydra = oracleTerm(o);
    expect(hydra).toEqual([psi([], big(big(nat(1))))]);
    expect(normal(hydra)).toBe(true);
    for (const l of LANDMARKS) expect(cmp(l.term, hydra)).toBeLessThan(0);
    const writes = o.writes;
    runOracle(o, 60);
    expect([o.writes, canHalt(o), canEnterChallenge(o, 1), retape(o, 4), close(o)]).toEqual([writes, false, false, false, false]);
  });
});

describe("oracle saves", () => {
  it("keeps α, the oracle, and the closed tape through saves", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.completions = [3, 2, 1, 0, 1, 2];
    o.tape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    o.prior = 3047;
    o.jumps = 2;
    o.last = tape(7)[310];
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

  it("clears completions saved under older Challenge rules and restarts the run on the first tape", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.completions = [3, 3, 3, 3, 3, 3];
    o.tape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    const old = JSON.parse(serialize(s));
    delete old.oracle.rules;
    delete old.oracle.jumps;
    old.oracle.completions = [2, 1, 2];
    old.oracle.challenge = 2;
    old.oracle.states = 9;
    const migrated = deserialize(JSON.stringify(old)).oracle;
    expect([migrated.completions, migrated.challenge, migrated.rules, migrated.states]).toEqual([NONE, 0, ORACLE.rules, 9]);
    expect([migrated.labels, migrated.alpha, migrated.tape, migrated.limit, migrated.closed]).toEqual([[...rings(), ORACLE.topPlaceholder], omega, ORACLE.tapeStart, true, false]);
    const current = JSON.parse(serialize(s));
    current.oracle.alpha = ORACLE.marks[5];
    current.oracle.tape = 5;
    expect(deserialize(JSON.stringify(current)).oracle.alpha).toEqual(omega);
  });
});

function rings() {
  return [1, 2, 3].map(nat);
}
