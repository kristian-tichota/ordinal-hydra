import { describe, expect, it } from "vitest";
import { NAMED, ORACLE, REPLAYS, REPLAY_RULES } from "../../src/config";
import { factorShift, markup } from "../../src/game/actions";
import { startOracleDebug } from "../../src/game/debug";
import { atCeiling, buyFreqMax, climbOf, buyUpgrade, canClose, canEnterReplay, canHalt, close, effects, enterReplay, exitReplay, halt, haltNeed, limit, milestoneAt, milestones, oracleTerm, progressOf, restartRun, retape, runOracle, stalled, stepMachine, targetCount, topLabel } from "../../src/game/oracle";
import { base, inOracle, inReplay, inVerse, markupGain, ordPoints, replayBoost, subBase } from "../../src/game/rules";
import { type Oracle, type State, deserialize, fresh, freshOracle, serialize } from "../../src/game/state";
import { play } from "../../src/game/tick";
import { add, big, cmp, nat, normal, omega, psi } from "../../src/math/extended";
import { dial, usable } from "../../src/math/dial";
import { countIn, fromInt, parseOrd, toHtml } from "../../src/math/ordinal";
import { ceiling, nextEntry, onTape, relabel } from "../../src/math/tape";

/** Returns a post-Limit machine with replay completions and Frequency autobuy, restarted. */
function machine(replays = 0, auto = true): Oracle {
  const o = freshOracle(true);
  o.limit = true;
  o.replays = [replays];
  o.auto = auto;
  restartRun(o);
  return o;
}

/** Returns a state on the Oracle stage past the Limit, with main-game progress set aside behind it. */
function staged(): State {
  const s = fresh();
  Object.assign(s, { ord: 4242, op: 1e30, boosts: 9, shifts: 7, upgrades: [1, 2, 3], completions: [3, 2, 1, 0, 0, 0, 0, 0] });
  s.verse.active = true;
  s.collapse.unlocked = true;
  startOracleDebug(s);
  s.oracle.limit = true;
  s.oracle.states = 4;
  restartRun(s.oracle);
  return s;
}

describe("oracle machine", () => {
  it("starts at Ω₃ through debug entry and isolates earlier layers", () => {
    const s = fresh();
    s.verse.active = true;
    startOracleDebug(s);
    expect([inOracle(s), inVerse(s), inReplay(s)]).toEqual([true, false, false]);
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

  it("gives the same run for steps of 1/60 s, 2.4 s, and an offline step", () => {
    for (const replays of [0, 1, 3]) {
      const runs = [1 / 60, 2.4, 302.4].map((dt) => {
        const o = machine(replays);
        retape(o, 6);
        for (let i = 0, n = Math.round(604.8 / dt); i < n; i++) runOracle(o, dt);
        return { state: [o.writes, o.runWrites, o.freq[0], o.pos.join()], alpha: o.alpha, cycles: o.cycles };
      });
      for (const r of runs.slice(1)) {
        expect([r.state, r.alpha]).toEqual([runs[0].state, runs[0].alpha]);
        expect(r.cycles / runs[0].cycles).toBeCloseTo(1, 6);
      }
    }
  });

  it("buys Frequency without a level cap", () => {
    const o = machine(0, false);
    o.cycles = 1e40;
    expect(buyFreqMax(o)).toBeGreaterThan(100);
  });
});

describe("label tape", () => {
  const four = ORACLE.topPlaceholder;
  const rings = [1, 2, 3].map(nat);

  it("walks entries in ascending normal form up to the ceiling", () => {
    let t: ReturnType<typeof nextEntry> = omega;
    let n = 0;
    while (t) {
      expect([normal(t), onTape(6, t)]).toEqual([true, true]);
      const next = nextEntry(6, t);
      if (next) expect(cmp(t, next)).toBeLessThan(0);
      else expect(t).toEqual(ceiling(6));
      t = next;
      n++;
    }
    expect(n).toBeGreaterThan(150);
  });

  it("runs the top ring on the placeholder label: dials and usable entries match for any α above 3", () => {
    const alphas = [];
    for (let t = nextEntry(7, nat(3)), i = 0; t; t = nextEntry(7, t), i++) if (i % 80 === 0) alphas.push(t);
    alphas.push(ceiling(7));
    const labels = [...rings, four];
    for (const alpha of alphas) {
      const real = [...rings, alpha];
      for (const [i, l] of labels.entries())
        for (const size of [1, 2, 3]) {
          const d = dial(l, labels, size);
          expect(d.entries.map((e) => relabel(e, four, alpha))).toEqual(dial(i === 3 ? alpha : l, real, size).entries);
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
    const o = machine(3);
    expect(topLabel(o)).toEqual(omega);
    let prev = oracleTerm(o);
    for (let t = 0; t < 3600 && !atCeiling(o); t++) {
      runOracle(o, 1);
      const next = oracleTerm(o);
      expect(normal(next)).toBe(true);
      expect(cmp(prev, next)).toBeLessThanOrEqual(0);
      prev = next;
    }
    expect([topLabel(o), stalled(o)]).toEqual([ceiling(ORACLE.tapeStart), true]);
    const writes = o.writes;
    runOracle(o, 60);
    expect(o.writes).toBe(writes);
    expect(retape(o, ORACLE.tapeStart - 1)).toBe(false);
    expect(retape(o, ORACLE.endTape + 1)).toBe(false);
    expect(retape(o, ORACLE.tapeStart + 1)).toBe(true);
    expect([o.tape, topLabel(o), o.cycles]).toEqual([ORACLE.tapeStart + 1, omega, 0]);
  });

  it("marks named ordinals and every ceiling as milestones, ascending", () => {
    const list = milestones(9);
    for (let i = 1; i < list.length; i++) expect(cmp(list[i - 1].term, list[i].term)).toBeLessThan(0);
    for (const n of NAMED.filter((x) => onTape(9, x.term))) expect(list.some((m) => cmp(m.term, n.term) === 0)).toBe(true);
    expect(list[list.length - 1].term).toEqual(ceiling(9));
    expect(milestoneAt(9, omega)).toBe(-1);
    expect(milestoneAt(9, ceiling(9))).toBe(list.length - 1);
  });

  it("measures the climb continuously: whole at each ceiling, rising with every entry between", () => {
    let prev = -1;
    for (let t: ReturnType<typeof nextEntry> = omega; t; t = nextEntry(7, t)) {
      const p = progressOf(t);
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
    expect([progressOf(ceiling(ORACLE.haltTape)), progressOf(ceiling(7)), progressOf(omega)]).toEqual([1, 5, 0]);
    expect(prev).toBe(5);
  });

  it("halts once the needed ceiling stands, each two Halts needing the next ceiling", () => {
    const o = machine(3);
    expect(canHalt(o)).toBe(false);
    for (let t = 0; t < 7200 && !canHalt(o); t++) runOracle(o, 1);
    expect(topLabel(o)).toEqual(ceiling(ORACLE.haltTape));
    expect(halt(o)).toBe(true);
    expect([topLabel(o), o.halts]).toEqual([omega, 1]);
    o.halts = 2;
    expect(haltNeed(o)).toEqual(ceiling(ORACLE.haltTape + 1));
  });

  it("closes the end tape into Ω_Ω at its ceiling, and freezes the stage", () => {
    const o = machine(3);
    o.tape = ORACLE.endTape;
    expect(canClose(o)).toBe(false);
    o.alpha = ceiling(ORACLE.endTape);
    runOracle(o, 600);
    expect([atCeiling(o), canClose(o)]).toEqual([true, true]);
    expect(close(o)).toBe(true);
    expect([o.closed, topLabel(o)]).toEqual([true, big(nat(1))]);
    const hydra = oracleTerm(o);
    expect(hydra).toEqual([psi([], big(big(nat(1))))]);
    for (const n of NAMED) expect(cmp(n.term, hydra)).toBeLessThan(0);
    const writes = o.writes;
    runOracle(o, 60);
    expect([o.writes, canHalt(o), retape(o, 4), close(o)]).toEqual([writes, false, false, false]);
  });
});

describe("replays", () => {
  it("sets the main game aside, plays a new one from base 3, and restores it on exit", () => {
    const s = staged();
    const before = serialize(s);
    expect(canEnterReplay(s, 1)).toBe(true);
    expect(enterReplay(s, 1)).toBe(true);
    expect([inReplay(s), inOracle(s), s.ord, s.op, s.shifts, s.upgrades, base(s)]).toEqual([true, false, 0, 0, 0, [], REPLAY_RULES.startBase]);
    expect(canEnterReplay(s, 1)).toBe(false);
    const steps = s.oracle.runCount;
    for (let i = 0; i < 600; i++) play(s, 50);
    expect(s.oracle.runCount).toBeGreaterThan(steps);
    expect(exitReplay(s)).toBe(true);
    const back = JSON.parse(serialize(s));
    const was = JSON.parse(serialize(deserialize(before)));
    const live = { oracle: null, records: null, playground: null, tree: null, playedMs: 0, gameMs: 0 };
    expect({ ...back, ...live }).toEqual({ ...was, ...live });
    expect([s.oracle.replay, s.oracle.stash]).toEqual([0, ""]);
  });

  it("doubles Tier 1 per ceiling the current run reached, and a new run starts it over", () => {
    const s = staged();
    const o = s.oracle;
    retape(o, 5);
    expect(replayBoost(s)).toBe(1);
    o.alpha = ceiling(5);
    expect(replayBoost(s)).toBe(8);
    retape(o, 6);
    expect(replayBoost(s)).toBe(1);
  });

  it("raises the climb smoothly: never down, also between writes, whole at the tape's ceiling", () => {
    const o = machine(3);
    retape(o, 6);
    let prev = climbOf(o);
    let between = 0;
    for (let t = 0; t < 3600 && !stalled(o); t++) {
      const alpha = o.alpha;
      runOracle(o, 0.5);
      const c = climbOf(o);
      expect(c).toBeGreaterThanOrEqual(prev);
      if (o.alpha === alpha && c > prev) between++;
      prev = c;
    }
    expect([prev, between > 0]).toEqual([4, true]);
  });

  it("counts a target only in bases that write it", () => {
    const t = parseOrd("w^5*7");
    expect([countIn(t, 7), countIn(t, 8), countIn(t, 8, 3), countIn(parseOrd("w^(w+2)*2"), 4, 3)]).toEqual([Infinity, 7 * 8 ** 5, Infinity, 2 * 4 ** 5]);
  });

  it("keeps a replay and the main game behind it through saves", () => {
    const s = staged();
    enterReplay(s, 1);
    s.op = 5e6;
    const loaded = deserialize(serialize(s));
    expect([loaded.oracle.replay, loaded.op, base(loaded)]).toEqual([1, 5e6, REPLAY_RULES.startBase]);
    exitReplay(loaded);
    expect([loaded.ord, loaded.boosts, loaded.shifts, loaded.verse.active]).toEqual([4242, 9, 7, true]);
  });

  it("raises the base with each Factor Shift; the upgrades keep exponents in base 3 and read ω as 10 + Factor Shifts", () => {
    const s = staged();
    enterReplay(s, 1);
    s.op = REPLAY_RULES.shiftCosts[0];
    expect(factorShift(s)).toBe(true);
    expect([s.shifts, base(s), subBase(s), s.factors.length]).toEqual([1, 4, 4, 1]);
    const n = 4 ** 3;
    expect(toHtml(fromInt(n, base(s), 64, subBase(s)))).toBe(toHtml(fromInt(n, 4)));
    exitReplay(s);
    expect(buyUpgrade(s.oracle, 0)).toBe(true);
    enterReplay(s, 1);
    s.op = REPLAY_RULES.shiftCosts[0];
    factorShift(s);
    expect([base(s), subBase(s)]).toEqual([4, 3]);
    expect(toHtml(fromInt(n, base(s), 64, subBase(s)))).toBe(toHtml(fromInt(27, 3)));
    expect(ordPoints(n, 4, 0, 3)).toBe(ordPoints(27, 3, 0));
    s.ord = n;
    expect(markupGain(s)).toBe(1e10);
    expect(markup(s)).toBe(true);
    exitReplay(s);
    expect(buyUpgrade(s.oracle, 1)).toBe(true);
    enterReplay(s, 1);
    s.op = REPLAY_RULES.shiftCosts[0];
    factorShift(s);
    s.ord = n;
    expect(markupGain(s)).toBe(11 ** 11);
  });

  it("completes once the hydra reaches the target in a base that writes it, returns to the stage, and speeds Ω₁", () => {
    const s = staged();
    const speed = effects(s.oracle).speed;
    buyUpgrade(s.oracle, 0);
    enterReplay(s, 1);
    const target = parseOrd(REPLAYS[0].goals[0]);
    const count = countIn(target, 8, REPLAY_RULES.startBase);
    s.ord = 10 ** 9;
    play(s, 50);
    expect([s.oracle.replay, targetCount(s, target)]).toEqual([1, Infinity]);
    for (let i = 0; i < 5; i++) {
      s.op = 1e30;
      factorShift(s);
    }
    expect(targetCount(s, target)).toBe(count);
    s.ord = count - 1;
    play(s, 1);
    expect(s.oracle.replay).toBe(1);
    s.ord = count;
    play(s, 1);
    expect([s.oracle.replay, s.oracle.replays[0], inOracle(s), s.ord]).toEqual([0, 1, true, 4242]);
    expect(effects(s.oracle).speed).toBeCloseTo(speed * REPLAYS[0].speed[0]);
  });
});

describe("oracle saves", () => {
  it("keeps α and the closed tape through saves", () => {
    const s = staged();
    const o = s.oracle;
    o.tape = 7;
    restartRun(o);
    for (let i = 0; i < 300; i++) o.alpha = nextEntry(7, o.alpha) ?? o.alpha;
    o.replays = [2];
    expect(deserialize(serialize(s)).oracle).toEqual(o);
    o.closed = true;
    o.alpha = ORACLE.closedLabel;
    o.tape = ORACLE.endTape;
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
    expect([migrated.oracle.labels, migrated.oracle.active]).toEqual([ORACLE.startLabels, true]);
  });

  it("keeps a main-game save without Oracle state whole", () => {
    const s = fresh();
    Object.assign(s, { ord: 12345, op: 77, boosts: 9, shifts: 4, completions: [3, 2, 1, 0, 0, 0, 0, 0], upgrades: [1, 1, 0, 1] });
    s.verse.active = true;
    const old = JSON.parse(serialize(s));
    delete old.oracle;
    const loaded = deserialize(JSON.stringify(old));
    expect({ ...loaded, oracle: null }).toEqual({ ...deserialize(serialize(s)), oracle: null });
    expect(loaded.oracle).toEqual(freshOracle());
  });

  it("restarts the ITTM stage of a save under other rules", () => {
    const s = staged();
    const old = JSON.parse(serialize(s));
    Object.assign(old.oracle, { rules: 7, states: 17, halts: 5, program: [2, 3, 1] });
    const loaded = deserialize(JSON.stringify(old));
    expect([loaded.oracle.active, loaded.oracle.limit, loaded.oracle.states, loaded.oracle.labels, loaded.ord]).toEqual([true, false, 0, ORACLE.startLabels, 4242]);
  });
});
