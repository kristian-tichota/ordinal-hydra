import { describe, expect, it } from "vitest";
import { LANDMARKS, ORACLE, ORACLE_RULES } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { BANNED, BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, RUNNING, TIMED, UNPAID, atCeiling, banned, buyFreq, buyFreqMax, buyInstruction, canBuyFreq, canClose, canEnterChallenge, canHalt, canRewrite, checkChallenge, clash, close, closeWrites, effects, enterChallenge, exitChallenge, halt, haltNeed, limit, liveProgram, maxTape, oracleTerm, programCode, restartRun, retape, rewrite, ringRanks, runOracle, stalled, stepBudget, stepMachine, tapeRank, topLabel, unpaid, writeBudget } from "../../src/game/oracle";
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
function play(o: Oracle, dt: number, cap = 7 * DAY, level = -1): number {
  const c = o.challenge;
  const before = c > 0 ? o.completions[c - 1] : 0;
  let t = 0;
  while (t < cap) {
    while (o.freq[0] < level && buyFreq(o, 0));
    const r = runOracle(o, Math.min(dt, cap - t));
    if (c > 0 && o.completions[c - 1] > before) return t + r.at;
    t += r.used;
    if (r.used < 0.999 * Math.min(dt, cap - t + r.used)) return c > 0 ? Infinity : t;
  }
  return Infinity;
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
    const cases: [number[], number, number[], number, number[]][] = [
      [[0, 2, 2], HALTING, NONE, 4, [0, 0, 0]],
      [[2, 1, 4], RECURSION, [1, 0, 3, 0, 0, 2], 4, [0, 0, 0]],
      [[0, 0, 2], BEAVER, NONE, 4, [0, 0, 0]],
      [[0, 1, 0], BEAVER, NONE, 4, [0, 0, 0]],
      [[0, 2, 2], JUMP, NONE, 5, [0, 3, 5]],
      [[0, 2, 2], KOLMOGOROV, [0, 0, 0, 0, 1, 0], 4, [0, 0, 0]],
      [[0, 2, 2], CHAITIN, [0, 0, 0, 0, 0, 2], 4, [0, 0, 0]],
    ];
    for (const [program, c, completions, s, seen] of cases) {
      const runs = [1 / 60, 2, 302.4].map((dt) => {
        const o = machine(program, completions);
        o.seen = seen.slice();
        enterChallenge(o, c);
        retape(o, s);
        const sec = play(o, dt, 3 * 3600, c === BEAVER ? 2 : -1);
        return { sec, state: [tapeRank(o), o.writes, o.runCount, o.freq[0], o.halted, o.completions[c - 1], o.pos.join()], cycles: o.cycles };
      });
      for (const r of runs.slice(1)) {
        if (runs[0].sec < Infinity) expect([Math.abs(r.sec - runs[0].sec) < 0.01 * runs[0].sec, r.state[5]]).toEqual([true, runs[0].state[5]]);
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
  it("halts the Halting Problem on a subscript with no accepted purchase since the last one", () => {
    const o = machine([0, 0, 0], NONE, false, 30);
    enterChallenge(o, HALTING);
    expect([unpaid(o), buyInstruction(o, 1), unpaid(o)]).toEqual([true, true, false]);
    runOracle(o, DAY, true);
    expect([o.runWrites, o.halted, unpaid(o)]).toEqual([1, RUNNING, true]);
    runOracle(o, DAY, true);
    expect([o.runWrites, o.halted]).toEqual([1, UNPAID]);
    o.cycles = 1e6;
    expect([canBuyFreq(o, 0), buyFreqMax(o), o.moves]).toEqual([false, 0, 0]);
    const only = machine([0, 2, 2], [1, 0, 0, 0, 0, 0], false, 30);
    enterChallenge(only, HALTING);
    only.cycles = 1e6;
    expect([buyFreq(only, 0), unpaid(only), buyInstruction(only, 0), unpaid(only)]).toEqual([true, true, true, false]);
    const freq = machine([0, 2, 2], [2, 0, 0, 0, 0, 0], false, 30);
    enterChallenge(freq, HALTING);
    expect([buyInstruction(freq, 0), unpaid(freq)]).toEqual([true, true]);
    freq.cycles = 1e6;
    expect([buyFreqMax(freq) > 1, freq.moves]).toEqual([true, 1]);
  });

  it("adds instructions per column at each Recursion Theorem subscript, past 4 starting over, and runs the changed build", () => {
    const o = machine([2, 1, 4], NONE, true, 9);
    enterChallenge(o, RECURSION);
    expect([buyInstruction(o, 0), canRewrite(o), liveProgram(o)]).toEqual([false, false, [2, 1, 4]]);
    runOracle(o, DAY, true);
    expect([o.runWrites, liveProgram(o), effects(o).freqCap, o.program]).toEqual([1, [3, 2, 0], ORACLE.freqCap, [2, 1, 4]]);
    const two = machine([4, 0, 3], [0, 1, 0, 0, 0, 0]);
    enterChallenge(two, RECURSION);
    runOracle(two, DAY, true);
    expect(liveProgram(two)).toEqual([1, 2, 0]);
  });

  it("halts a Recursion Theorem run out of Ω₁ steps: only the right starting build reaches the goal in budget", () => {
    const fast = machine([0, 2, 1]);
    enterChallenge(fast, RECURSION);
    expect(stepBudget(fast)).toBe(ORACLE_RULES.recursionSteps[0]);
    expect([play(fast, 600) < DAY, fast.completions[RECURSION - 1]]).toEqual([true, 1]);
    const farm = machine([0, 1, 2]);
    enterChallenge(farm, RECURSION);
    expect([play(farm, 600), farm.halted, farm.runCount]).toEqual([Infinity, TIMED, ORACLE_RULES.recursionSteps[0]]);
  });

  it("ends a Busy Beaver run when its clock runs out: past the goal completes, short of it halts, a fast build never ends", () => {
    const [start, add] = [ORACLE_RULES.beaverStart[0], ORACLE_RULES.beaverAdd[0]];
    const held = machine([0, 0, 2], NONE, false);
    enterChallenge(held, BEAVER);
    expect(held.clock).toBe(start);
    const sec = play(held, 60, 4 * 3600, 2);
    expect([sec > start, sec, held.completions[BEAVER - 1]]).toEqual([true, start + Math.round((sec - start) / add) * add, 1]);
    const fast = machine([0, 0, 2], NONE, true);
    enterChallenge(fast, BEAVER);
    expect([play(fast, 600, DAY), stalled(fast), fast.halted]).toEqual([Infinity, true, RUNNING]);
    const slow = machine([0, 1, 0], NONE, true);
    enterChallenge(slow, BEAVER);
    expect([play(slow, 600, DAY), slow.halted, slow.runWrites]).toEqual([Infinity, TIMED, 0]);
    expect(canEnterChallenge(machine([0, 1, 2]), BEAVER)).toBe(false);
    const capped = machine([0, 1, 0], NONE, true, 9);
    enterChallenge(capped, BEAVER);
    expect([buyInstruction(capped, 1), buyInstruction(capped, 2)]).toEqual([true, false]);
  });

  it("bans each Turing Jump ring from where it ended the reference run; a completing run is no halted run", () => {
    const setup = machine([0, 3, 2], [0, 1, 0, 0, 1, 1]);
    runOracle(setup, 1200);
    const places = ringRanks(setup);
    expect(places[1]).toBeGreaterThan(8);
    rewrite(setup);
    setup.states = 9;
    for (const col of [1, 1, 2, 2]) buyInstruction(setup, col);
    enterChallenge(setup, JUMP);
    expect([setup.seen, [0, 1, 2].map((i) => banned(setup, i)), retape(setup, 5), setup.seen]).toEqual([places, [-1, places[1], places[2]], true, places]);
    setup.haltSeen = [0, 7, 7];
    expect(play(setup, 600)).toBeLessThan(DAY);
    expect([setup.haltSeen, setup.jumpSeen]).toEqual([[0, 7, 7], setup.seen]);
    const blank = machine([0, 2, 2]);
    enterChallenge(blank, JUMP);
    play(blank, 600);
    expect([blank.halted, blank.runWrites, blank.seen]).toEqual([BANNED, 0, [0, 0, 0]]);
    const tj = machine([0, 2, 2], [0, 0, 0, 1, 0, 0]);
    tj.seen = [0, 5, 5];
    tj.jumpSeen = [0, 3, 3];
    enterChallenge(tj, JUMP);
    expect([banned(tj, 1), banned(tj, 2)]).toEqual([3, -1]);
    runOracle(tj, 1);
    const end = ringRanks(tj);
    exitChallenge(tj);
    expect([tj.jumpSeen, tj.seen]).toEqual([end, end]);
    const third = machine([2, 2, 2], [0, 0, 0, 2, 0, 0]);
    third.haltSeen = [0, 9, 9];
    for (let t = 0; t < 7200 && !canHalt(third); t++) runOracle(third, 1);
    const at = ringRanks(third);
    halt(third);
    enterChallenge(third, JUMP);
    expect([banned(third, 1), banned(third, 2), third.haltSeen]).toEqual([at[1], at[2], at]);
  });

  it("sets a Kolmogorov Complexity tape by instructions, lengthens it in place, and caps subscripts or Ω₁ steps", () => {
    const o = machine([0, 2, 2], NONE, true, 9);
    enterChallenge(o, KOLMOGOROV);
    expect([o.tape, writeBudget(o)]).toEqual([4, 16]);
    play(o, 600);
    expect([stalled(o), o.runWrites, tapeRank(o)]).toEqual([true, 16, tapeFloor(4, omega) + 16]);
    const alpha = topLabel(o);
    expect(buyInstruction(o, 0)).toBe(true);
    expect([o.tape, topLabel(o), writeBudget(o), stalled(o)]).toEqual([5, alpha, 32, false]);
    const steps = machine([0, 2, 2], [0, 0, 0, 0, 1, 0], true, 30);
    enterChallenge(steps, KOLMOGOROV);
    expect([writeBudget(steps), stepBudget(steps)]).toEqual([Infinity, 2 ** (ORACLE_RULES.kolmogorovSteps[1] - 4)]);
    steps.runCount = stepBudget(steps) / 2 + 1;
    expect([buyInstruction(steps, 0), steps.halted]).toEqual([true, TIMED]);
  });

  it("collects Chaitin's Ω Programs at their first subscript only when none is inside another, restarts on buys, and halts at the step cap", () => {
    const o = machine([0, 2, 2], NONE, true, 20);
    enterChallenge(o, CHAITIN);
    runOracle(o, 10);
    expect(o.runCount).toBeGreaterThan(0);
    const beforeBuy = ringRanks(o);
    expect(buyInstruction(o, 1)).toBe(true);
    expect([o.runCount, o.cycles, o.counted, o.seen]).toEqual([0, 0, [], beforeBuy]);
    rewrite(o);
    for (const col of [1, 1, 2, 2]) buyInstruction(o, col);
    runOracle(o, DAY, true);
    expect([o.counted, o.runWrites, clash(o)]).toEqual([[programCode([0, 2, 2])], 0, programCode([0, 2, 2])]);
    buyInstruction(o, 0);
    expect(clash(o)).toBe(programCode([0, 2, 2]));
    runOracle(o, DAY, true);
    expect(o.counted.length).toBe(1);
    rewrite(o);
    for (const col of [0, 0, 1, 1]) buyInstruction(o, col);
    runOracle(o, DAY, true);
    expect(o.counted.length).toBe(2);
    exitChallenge(o);
    enterChallenge(o, CHAITIN);
    expect(o.counted).toEqual([]);
    const capped = machine([0, 0, 0], [0, 0, 0, 0, 0, 2], true, 10);
    enterChallenge(capped, CHAITIN);
    runOracle(capped, 3600);
    expect([capped.counted.length, capped.halted, capped.runCount]).toEqual([0, TIMED, stepBudget(capped)]);
    expect([buyInstruction(capped, 1), capped.halted, capped.runCount]).toEqual([true, RUNNING, 0]);
  });

  it("applies plain-only rewards outside Challenges and Challenge-only Frequency caps inside Challenges", () => {
    const plain = machine([4, 4, 4], ALL);
    expect(effects(plain).freqCap).toBe(ORACLE.freqCap + ORACLE.capStep + 1);
    expect(effects(plain).firstMove).toBe(8);
    enterChallenge(plain, HALTING);
    expect(effects(plain).freqCap).toBe(ORACLE.freqCap + ORACLE.capStep + 3);
    expect(effects(plain).firstMove).toBe(2);
  });

  it("completes a Challenge once and records it; a completed one runs again and completes nothing", () => {
    const o = machine([0, 0, 2], NONE, false);
    enterChallenge(o, BEAVER);
    play(o, 60, 4 * 3600, 2);
    expect([o.completions[BEAVER - 1], o.challenge, canEnterChallenge(o, BEAVER)]).toEqual([1, 0, true]);
    expect(checkChallenge(o)).toBe(0);
    const done = machine([0, 1, 0], [0, 0, 3, 0, 0, 0], true);
    expect([canEnterChallenge(done, BEAVER), enterChallenge(done, BEAVER), play(done, 600, DAY), done.halted, done.completions[BEAVER - 1]]).toEqual([true, true, Infinity, TIMED, 3]);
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

  it("restores the player's tape length after a Kolmogorov Complexity run", () => {
    const o = machine([0, 0, 0], [1, 1, 1, 0, 0, 0]);
    expect(retape(o, ORACLE.tapeStart + 1)).toBe(true);
    enterChallenge(o, KOLMOGOROV);
    expect(o.tape).toBe(ORACLE.tapeStart);
    exitChallenge(o);
    expect([o.tape, o.ownTape]).toEqual([ORACLE.tapeStart + 1, ORACLE.tapeStart + 1]);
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
    o.seen = [1, 2, 3];
    o.jumpSeen = [0, 4, 5];
    o.haltSeen = [2, 0, 7];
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
    const inJump = JSON.parse(serialize(s));
    for (const key of ["rules", "ownTape", "longest"]) delete inJump.oracle[key];
    Object.assign(inJump.oracle, { challenge: JUMP, tape: 8, program: [2, 2, 2], completions: NONE });
    const tj = deserialize(JSON.stringify(inJump)).oracle;
    expect([tj.challenge, tj.tape, tj.ownTape, tj.longest, maxTape(tj)]).toEqual([0, 8, 8, 8, 8]);
    const closed = JSON.parse(serialize(s));
    Object.assign(closed.oracle, { rules: 3, closed: true, completions: ALL });
    expect(deserialize(JSON.stringify(closed)).oracle.completions).toEqual(ALL);
    const current = JSON.parse(serialize(s));
    current.oracle.alpha = ORACLE.marks[5];
    expect(deserialize(JSON.stringify(current)).oracle.alpha).toEqual(omega);
    const corrupt = JSON.parse(serialize(s));
    Object.assign(corrupt.oracle, { rules: ORACLE.rules, challenge: 99, tape: 2, ownTape: 2 });
    const clamped = deserialize(JSON.stringify(corrupt)).oracle;
    expect([clamped.challenge, clamped.tape, clamped.ownTape, topLabel(clamped)]).toEqual([0, ORACLE.tapeStart, ORACLE.tapeStart, omega]);
  });

  it("leaves a Challenge entered under rules 5 with its run restarted and every other field kept", () => {
    const s = fresh();
    startOracleDebug(s);
    const o = s.oracle;
    o.limit = true;
    o.ownTape = 6;
    restartRun(o);
    for (let c = 1; c <= 6; c++) {
      const old = JSON.parse(serialize(s));
      for (const key of ["jumpSeen", "haltSeen", "clock", "longest"]) delete old.oracle[key];
      Object.assign(old.oracle, { rules: 5, carries: 120, challenge: c, halted: 4, moves: 2, passes: 1, omega: 0.75, counted: [7, 31], fuel: 900, jumps: 2, haltedJump: true, trail: [3, 4, 5], seen: [1, 2, 3], states: 11, program: [2, 4, 1], halts: 6, completions: [2, 1, 3, 0, 2, 1], tape: c === 5 ? 7 : 6, ownTape: 6, runWrites: 40, runCount: 9000 });
      const loaded = deserialize(JSON.stringify(old)).oracle;
      expect([loaded.challenge, loaded.halted, loaded.runWrites, loaded.runCount, loaded.moves, loaded.clock]).toEqual([0, RUNNING, 0, 0, 0, 0]);
      expect([loaded.completions, loaded.states, loaded.program, loaded.halts, loaded.tape, loaded.ownTape, loaded.rules, loaded.seen, loaded.counted]).toEqual([[2, 1, 3, 0, 2, 1], 11, [2, 4, 1], 6, 6, 6, ORACLE.rules, [1, 2, 3], [7, 31]]);
      expect([topLabel(loaded), maxTape(loaded) >= 6, loaded.jumpSeen, loaded.haltSeen]).toEqual([omega, true, [0, 0, 0], [0, 0, 0]]);
    }
  });
});
