import { describe, expect, it } from "vitest";
import { LANDMARKS, ORACLE } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { BEAVER, CHAITIN, CHANGED, DIAGONAL, EMPTY, HALTING, JUMP, KOLMOGOROV, PREDICTED, RECURSION, atCeiling, buyFreq, buyFreqMax, buyInstruction, canClose, canEnterChallenge, canHalt, canRewrite, checkChallenge, close, closeWrites, enterChallenge, exitChallenge, forbidden, fuelLeft, halt, haltNeed, jumpChain, jumpReady, limit, maxTape, omegaWeight, oracleTerm, restartRun, retape, rewrite, runOracle, stalled, stepMachine, tapeRank, topLabel, writeBudget } from "../../src/game/oracle";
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

/** Runs a machine in dt slices until its Challenge completes; returns seconds or Infinity. */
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

/** Enters Challenge c on tape s and plays it in dt slices. */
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
    const cases: [number[], number, number[], number][] = [
      [[0, 0, 0], HALTING, [0, 1, 1, 0, 0, 1], 5],
      [[2, 0, 0], RECURSION, [1, 0, 3, 0, 0, 2], 6],
      [[1, 1, 0], BEAVER, NONE, 4],
    ];
    for (const [program, c, completions, s] of cases) {
      const runs = [1 / 60, 2, 302.4].map((dt) => {
        const o = machine(program, completions);
        enterChallenge(o, c);
        retape(o, s);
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
  it("halts the Halting Problem on a predicted subscript; a change it cannot foresee or a bit of Ω passes one", () => {
    const o = machine([0, 0, 0], NONE, false, 4);
    enterChallenge(o, HALTING);
    expect([play(o, 600), o.halted, o.runWrites]).toEqual([Infinity, PREDICTED, 0]);
    restartRun(o);
    expect(buyInstruction(o, 1)).toBe(true);
    play(o, 600);
    expect([o.halted, o.runWrites]).toEqual([PREDICTED, 1]);
    const bit = machine([0, 0, 0], [0, 0, 0, 0, 0, 1], false);
    enterChallenge(bit, HALTING);
    play(bit, 600);
    expect([bit.halted, bit.runWrites]).toEqual([PREDICTED, 1]);
    const seen = machine([0, 0, 0], [1, 0, 0, 0, 0, 0], false);
    enterChallenge(seen, HALTING);
    seen.cycles = 1e9;
    expect([buyFreq(seen, 0), seen.moves]).toEqual([true, 0]);
    const auto = machine([0, 0, 0], NONE);
    enterChallenge(auto, HALTING);
    auto.cycles = 1e9;
    expect([buyFreqMax(auto) > 0, auto.moves]).toEqual([true, 1]);
    const start = machine([0, 0, 3], NONE, false, 8);
    enterChallenge(start, HALTING);
    expect([buyInstruction(start, 2), start.moves]).toEqual([true, 0]);
  });

  it("halts Recursion Theorem when a rewrite changes the Program's own motion, rewards aside, and survives fixed points", () => {
    const done = [1, 0, 2, 3, 0, 3];
    const live = challenge([2, 2, 0], RECURSION, done, 6);
    expect([live.sec, live.o.halted, live.o.runWrites]).toEqual([Infinity, CHANGED, 0]);
    const masked = challenge([0, 0, 0], RECURSION, done, 6);
    expect([masked.sec, masked.o.halted]).toEqual([Infinity, CHANGED]);
    const fixed = challenge([2, 3, 2], RECURSION, done, 6);
    expect(fixed.sec).toBeLessThan(DAY);
    expect(buyInstruction(machine([2, 3, 2], done, true, 9), 0)).toBe(true);
    const held = machine([0, 1, 0], done, true, 0);
    enterChallenge(held, RECURSION);
    expect([buyInstruction(held, 0), canRewrite(held), rewrite(held), held.program]).toEqual([false, false, false, [0, 1, 0]]);
    const running = challenge([0, 1, 0], RECURSION, done, 6);
    expect(running.o.halted).toBe(CHANGED);
    const still = challenge([0, 1, 0], RECURSION, done, 6, 600, false);
    expect(still.sec).toBeLessThan(2 * DAY);
    const empty = challenge([0, 1, 1], RECURSION, [1, 1, 2, 3, 0, 3], 6);
    expect([empty.o.halted, empty.o.runWrites]).toEqual([CHANGED, 0]);
  });

  it("completes Busy Beaver only when the fuel runs out between the goal and the ceiling", () => {
    const beaver = challenge([1, 1, 0], BEAVER, NONE, 4);
    expect(beaver.sec).toBeLessThan(DAY);
    expect(canEnterChallenge(machine([0, 1, 2]), BEAVER)).toBe(false);
    const drains = challenge([1, 0, 0], BEAVER, NONE, 4);
    expect([drains.sec, drains.o.halted, fuelLeft(drains.o)]).toEqual([Infinity, EMPTY, 0]);
  });

  it("halts Turing Jump on the place its oracle's ring last stood on, counts jumps short of completion, and asks the third for a halted jump", () => {
    const o = machine([0, 1, 2]);
    runOracle(o, 3600, true);
    const trail = o.trail.slice();
    expect(trail[1]).toBeGreaterThan(0);
    enterChallenge(o, JUMP);
    expect([o.seen, [0, 1, 2].map((i) => forbidden(o, i))]).toEqual([trail, [-1, trail[1], trail[2]]]);
    const blank = machine([0, 1, 2]);
    enterChallenge(blank, JUMP);
    play(blank, 600);
    expect([blank.halted, blank.runWrites]).toEqual([DIAGONAL, 0]);
    const chain = machine([0, 1, 2], [0, 0, 0, 1, 0, 0]);
    enterChallenge(chain, JUMP);
    chain.runWrites = 1;
    restartRun(chain);
    expect([chain.jumps, jumpChain(chain), chain.haltedJump]).toEqual([1, 1, false]);
    exitChallenge(chain);
    chain.runWrites = 1;
    restartRun(chain);
    expect(chain.jumps).toBe(0);
    const third = machine([0, 1, 2], [0, 0, 0, 2, 0, 0]);
    enterChallenge(third, JUMP);
    third.runWrites = 1;
    restartRun(third);
    expect([third.jumps, jumpReady(third)]).toEqual([1, false]);
    third.runWrites = 1;
    third.halted = DIAGONAL;
    restartRun(third);
    expect([third.jumps, third.haltedJump, jumpReady(third)]).toEqual([2, true, true]);
    const first = machine([0, 1, 2]);
    first.seen = [0, 99, 99];
    enterChallenge(first, JUMP);
    expect(play(first, 600)).toBeLessThan(DAY);
    expect([first.completions[JUMP - 1], first.jumps, first.seen[2] < 99]).toEqual([1, 0, true]);
  });

  it("fixes the first Kolmogorov Complexity Program, reaching the goal on 5 cells only from Q4's start", () => {
    const done = [0, 0, 1, 0, 0, 2];
    const given = machine([0, 1, 4], done, true, 8);
    enterChallenge(given, KOLMOGOROV);
    expect([given.tape, topLabel(given), buyInstruction(given, 0)]).toEqual([5, ORACLE.marks[0], false]);
    expect(play(given, 600)).toBeLessThan(DAY);
    const plain = machine([1, 1, 3], done);
    enterChallenge(plain, KOLMOGOROV);
    expect([play(plain, 600), stalled(plain), plain.runWrites]).toEqual([Infinity, true, writeBudget(plain)]);
  });

  it("lengthens a later Kolmogorov Complexity tape in place when an instruction is written", () => {
    const o = machine([0, 0, 2], [0, 0, 0, 0, 1, 0], true, 20);
    enterChallenge(o, KOLMOGOROV);
    expect([o.tape, writeBudget(o)]).toEqual([ORACLE.tapeStart, 2 ** ORACLE.tapeStart]);
    runOracle(o, 3600, true);
    const alpha = topLabel(o);
    for (let k = 0; k < 3; k++) expect(buyInstruction(o, 0)).toBe(true);
    expect([o.tape, topLabel(o), o.runWrites, writeBudget(o)]).toEqual([ORACLE.tapeStart + 1, alpha, 1, 2 ** (ORACLE.tapeStart + 1)]);
  });

  it("adds 2^−(n+1) to Chaitin's Ω per halting Program unless a counted one is its prefix or extension, or Ω would pass the goal", () => {
    const o = machine([0, 1, 0], NONE, true, 6);
    enterChallenge(o, CHAITIN);
    runOracle(o, 7200, true);
    expect([o.omega, o.counted.length, o.runWrites]).toEqual([1 / 4, 1, 0]);
    runOracle(o, 7200, true);
    expect(o.omega).toBe(1 / 4);
    rewrite(o);
    buyInstruction(o, 1);
    buyInstruction(o, 1);
    expect(omegaWeight(o)).toBe(0);
    rewrite(o);
    buyInstruction(o, 0);
    runOracle(o, 7200, true);
    expect(o.omega).toBe(1 / 2);
    rewrite(o);
    buyInstruction(o, 2);
    expect(play(o, 600)).toBeLessThan(DAY);
    expect([o.completions[CHAITIN - 1], o.challenge]).toEqual([1, 0]);
    enterChallenge(o, CHAITIN);
    for (const col of [0, 1, 2]) {
      rewrite(o);
      buyInstruction(o, col);
      runOracle(o, 7200, true);
    }
    expect([o.omega, o.counted.length]).toEqual([1 / 2, 2]);
    buyInstruction(o, 2);
    expect(play(o, 600)).toBeLessThan(DAY);
    expect(o.completions[CHAITIN - 1]).toBe(2);
  });

  it("completes a Challenge once and records it", () => {
    const o = machine([1, 1, 0], NONE);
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
    expect([o.tape, topLabel(o), o.cycles]).toEqual([ORACLE.tapeStart + 1, omega, 0]);
  });

  it("restores the player's tape length after Kolmogorov Complexity and Turing Jump runs", () => {
    const o = machine([0, 0, 0], [1, 1, 1, 0, 0, 0]);
    expect(retape(o, ORACLE.tapeStart + 1)).toBe(true);
    for (const c of [KOLMOGOROV, JUMP]) {
      enterChallenge(o, c);
      expect(o.tape).toBe(ORACLE.tapeStart);
      exitChallenge(o);
      expect([o.tape, o.ownTape]).toEqual([ORACLE.tapeStart + 1, ORACLE.tapeStart + 1]);
    }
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
    o.ownTape = 7;
    restartRun(o);
    o.alpha = tape(7)[300];
    o.jumps = 2;
    o.seen = [1, 2, 3];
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

  it("keeps a main-game save without Oracle state whole", () => {
    const s = fresh();
    Object.assign(s, { ord: 12345, op: 77, boosts: 9, shifts: 4, completions: [3, 2, 1, 0, 0, 0, 0, 0], upgrades: [1, 1, 0, 1] });
    s.verse.active = true;
    s.collapse.unlocked = true;
    const old = JSON.parse(serialize(s));
    delete old.oracle;
    const loaded = deserialize(JSON.stringify(old));
    expect({ ...loaded, oracle: null }).toEqual({ ...deserialize(serialize(s)), oracle: null });
    expect(loaded.oracle).toEqual(freshOracle());
  });

  it("migrates saves under any other rules without losing progress: completions, Halts, States, the Program, and reached tapes stay", () => {
    const s = fresh();
    s.ord = 999;
    s.verse.active = true;
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.tape = 6;
    restartRun(o);
    o.alpha = tape(6)[100];
    const dev = JSON.parse(serialize(s));
    for (const key of ["rules", "ownTape", "longest", "seen", "trail", "jumps", "moves", "passes", "omega", "counted", "fuel", "halted"]) delete dev.oracle[key];
    Object.assign(dev.oracle, { ink: 3, states: 17, program: [2, 3, 1], halts: 5, challenge: 2, completions: [3, 2, 1, 0, 2, 1], tape: 6 });
    const fromDev = deserialize(JSON.stringify(dev));
    expect([fromDev.ord, fromDev.verse.active, fromDev.oracle.active, fromDev.oracle.limit, fromDev.oracle.states, fromDev.oracle.program, fromDev.oracle.halts]).toEqual([999, true, true, true, 17, [2, 3, 1], 5]);
    expect([fromDev.oracle.completions, fromDev.oracle.challenge, fromDev.oracle.rules, fromDev.oracle.tape, topLabel(fromDev.oracle)]).toEqual([[3, 2, 1, 0, 2, 1], 0, ORACLE.rules, 6, omega]);
    for (const rules of [3, 99, "x"]) {
      const other = JSON.parse(serialize(s));
      delete other.oracle.ownTape;
      delete other.oracle.longest;
      Object.assign(other.oracle, { rules, states: 9, program: [4, 1, 2], halts: 3, completions: [3, 3, 3, 3, 3, 2], tape: 8 });
      const loaded = deserialize(JSON.stringify(other)).oracle;
      expect([loaded.completions, loaded.states, loaded.program, loaded.halts, loaded.limit, loaded.tape, loaded.ownTape, loaded.rules]).toEqual([[3, 3, 3, 3, 3, 2], 9, [4, 1, 2], 3, true, 8, 8, ORACLE.rules]);
    }
    const halted = JSON.parse(serialize(s));
    for (const key of ["rules", "ownTape", "longest"]) delete halted.oracle[key];
    Object.assign(halted.oracle, { halts: 10, completions: NONE, tape: 10 });
    const far = deserialize(JSON.stringify(halted)).oracle;
    expect([far.halts, far.tape, maxTape(far), cmp(haltNeed(far), ceiling(far.tape)) <= 0]).toEqual([10, 10, 10, true]);
    restartRun(far);
    expect(far.tape).toBe(10);
    const inside = JSON.parse(serialize(s));
    for (const key of ["ownTape", "longest"]) delete inside.oracle[key];
    Object.assign(inside.oracle, { rules: 3, challenge: 5, tape: 9, program: [3, 3, 3], completions: [1, 1, 1, 0, 0, 0] });
    const kc = deserialize(JSON.stringify(inside)).oracle;
    expect([kc.challenge, kc.tape, maxTape(kc), kc.runCount, kc.halted]).toEqual([0, 5, 5, 0, 0]);
    const closed = JSON.parse(serialize(s));
    Object.assign(closed.oracle, { rules: 3, closed: true, completions: ALL });
    expect(deserialize(JSON.stringify(closed)).oracle.completions).toEqual(ALL);
    const current = JSON.parse(serialize(s));
    current.oracle.alpha = ORACLE.marks[5];
    expect(deserialize(JSON.stringify(current)).oracle.alpha).toEqual(omega);
  });
});
