import { describe, expect, it } from "vitest";
import { ORACLE } from "../../src/config";
import { startOracleDebug } from "../../src/game/debug";
import { alignUnlocked, adaptiveSteps, buyOracleAlign, buyOracleCompress, buyOracleFreq, buyOracleRing, carryBase, compressUnlocked, cycleRate, cyclicSequence, denseLadder, enterOracle, focusUnlocked, focusZone, foldCost, foldOracle, maxCompress, nextRingCost, oracleBase, oracleOrdHtml, oracleProgress, oracleTerm, outerPeriod, setOracleFocus, stepOracle, transitionDuration, witnessPerCollapse, witnessRate } from "../../src/game/oracle";
import { inOracle, inVerse } from "../../src/game/rules";
import { deserialize, fresh, serialize } from "../../src/game/state";
import { away, play } from "../../src/game/tick";
import { big, cmp, normal, psi } from "../../src/math/buchholz";
import { termTree } from "../../src/math/psi";
import { TreeBuf, buildPsi } from "../../src/view/tree";

describe("oracle stage", () => {
  it("starts cleanly at Ω₃ through debug entry and isolates earlier layers", () => {
    const s = fresh();
    s.verse.active = true;
    startOracleDebug(s);
    expect(inOracle(s)).toBe(true);
    expect(inVerse(s)).toBe(false);
    expect(s.markupUnlocked).toBe(true);
    expect(s.oracle.rings).toBe(ORACLE.startRings);
    expect(oracleBase(s.oracle)).toBe(ORACLE.startBase);
    expect(compressUnlocked(s.oracle)).toBe(false);
    expect(focusUnlocked(s.oracle)).toBe(false);
    expect(alignUnlocked(s.oracle)).toBe(false);
  });

  it("emits the first Ω₃ collapse within twenty seconds and matches steady rates under skips", () => {
    const s = fresh();
    enterOracle(s, true);
    const period = outerPeriod(s.oracle);
    expect(period).toBeLessThan(20);
    const beforeCycles = cycleRate(s.oracle);
    const beforeWitnesses = witnessRate(s.oracle);
    away(s, 3600_000);
    expect(s.oracle.cycles).toBeGreaterThan(beforeCycles * 3500);
    expect(s.oracle.witnesses).toBeGreaterThan(beforeWitnesses * 3500);
    expect(s.oracle.collapses).toBeGreaterThan(200);
  });

  it("discloses Compression at Ω₄, Oracle Focus at Ω₅, and Alignment at Ω₆", () => {
    const s = fresh();
    enterOracle(s, true);
    s.oracle.cycles = 1e6;
    s.oracle.witnesses = 1e6;

    expect(buyOracleFreq(s)).toBe(true);
    expect(buyOracleCompress(s)).toBe(false);
    expect(buyOracleRing(s)).toBe(true);
    expect(s.oracle.rings).toBe(4);
    expect(compressUnlocked(s.oracle)).toBe(true);

    const periodBefore = outerPeriod(s.oracle);
    expect(buyOracleCompress(s)).toBe(true);
    expect(carryBase(s.oracle, 2)).toBe(3);
    expect(outerPeriod(s.oracle)).toBeLessThan(periodBefore);

    expect(buyOracleRing(s)).toBe(true);
    expect(s.oracle.rings).toBe(5);
    expect(focusUnlocked(s.oracle)).toBe(true);

    setOracleFocus(s, 1);
    expect(focusZone(s.oracle)).toBe("inner");
    const innerRate = cycleRate(s.oracle);
    const innerWitness = witnessPerCollapse(s.oracle);

    setOracleFocus(s, 5);
    expect(focusZone(s.oracle)).toBe("outer");
    expect(witnessPerCollapse(s.oracle)).toBeGreaterThan(innerWitness);
    expect(cycleRate(s.oracle)).toBeLessThan(innerRate);

    setOracleFocus(s, 3);
    expect(focusZone(s.oracle)).toBe("mid");

    expect(buyOracleRing(s)).toBe(true);
    expect(s.oracle.rings).toBe(6);
    expect(alignUnlocked(s.oracle)).toBe(true);
    expect(buyOracleAlign(s)).toBe(true);
  });

  it("caps Compression at carry base 2 across all outer rings", () => {
    const s = fresh();
    enterOracle(s, true);
    s.oracle.witnesses = 1e9;
    s.oracle.cycles = 1e15;
    buyOracleRing(s);
    const cap = maxCompress(s.oracle);
    for (let i = 0; i < cap; i++) expect(buyOracleCompress(s)).toBe(true);
    expect(buyOracleCompress(s)).toBe(false);
    expect(oracleBase(s.oracle)).toBe(Math.max(ORACLE.minBase, ORACLE.startBase - cap));
    for (let k = 2; k <= s.oracle.rings; k++) expect(carryBase(s.oracle, k)).toBe(ORACLE.minCarry);
  });

  it("produces normal, strictly increasing Buchholz terms from Ω₃ through Ω₈ and folds to Ω_ω", () => {
    const s = fresh();
    enterOracle(s, true);
    let prev = oracleTerm(s.oracle);
    expect(normal(prev)).toBe(true);

    for (let ring = ORACLE.startRings; ring <= ORACLE.maxRings; ring++) {
      s.oracle.rings = ring;
      const goal = ring < ORACLE.maxRings ? nextRingCost(s.oracle) : foldCost(s.oracle);
      const samples = [0, goal * 0.05, goal * 0.2, goal * 0.5, goal];
      for (const w of samples) {
        s.oracle.ringWitnesses = w;
        const term = oracleTerm(s.oracle);
        expect(normal(term)).toBe(true);
        expect(cmp(term, prev)).toBeGreaterThanOrEqual(0);
        prev = term;
      }
      expect(oracleProgress(s.oracle)).toBeCloseTo(1, 4);
    }

    s.oracle.witnesses = foldCost(s.oracle);
    expect(foldOracle(s)).toBe(true);
    expect(s.oracle.folded).toBe(true);
    expect(s.oracle.folds).toBe(1);
    expect(s.oracle.rings).toBe(ORACLE.startRings);
    expect(oracleOrdHtml(s.oracle)).toContain("Ω<sub>ω</sub>");
  });

  it("round-trips oracle state through save serialization and advances via play()", () => {
    const s = fresh();
    enterOracle(s, true);
    play(s, 30_000);
    const round = deserialize(serialize(s));
    expect(inOracle(round)).toBe(true);
    expect(round.oracle.cycles).toBeCloseTo(s.oracle.cycles, 6);
    expect(round.oracle.witnesses).toBeCloseTo(s.oracle.witnesses, 6);
    expect(round.oracle.phases.length).toBe(s.oracle.rings);
    const tickRes = stepOracle(round, 20_000);
    expect(tickRes.collapses).toBeGreaterThanOrEqual(1);
  });

  it("builds strictly denser, normal Buchholz ladders for Ω₃ through Ω₈ and adapts steps to speed", () => {
    const buf = new TreeBuf();
    for (let n = ORACLE.startRings; n <= ORACLE.maxRings; n++) {
      const ladder = denseLadder(n);
      const next = psi(0, big(n + 1));
      let prevNodes = 0;
      let prevHeads = 0;
      let prevDepth = 0;
      for (let i = 0; i < ladder.length; i++) {
        const t = ladder[i];
        expect(normal(t)).toBe(true);
        expect(cmp(t, next)).toBeLessThan(0);
        if (i > 0) expect(cmp(t, ladder[i - 1])).toBeGreaterThan(0);
        buildPsi(buf, termTree(t));
        let heads = 0;
        let depth = 0;
        for (let j = 1; j < buf.count; j++) {
          if (buf.kids[j] === 0) heads++;
          if (buf.depth[j] > depth) depth = buf.depth[j];
        }
        expect(buf.count).toBeGreaterThanOrEqual(prevNodes);
        expect(heads).toBeGreaterThanOrEqual(prevHeads);
        expect(depth).toBeGreaterThanOrEqual(prevDepth);
        prevNodes = buf.count;
        prevHeads = heads;
        prevDepth = depth;
      }
      expect(prevNodes).toBeGreaterThan(50);
      expect(prevHeads).toBe(28);
    }

    for (const mode of ["expand", "snapshots"] as const) {
      const slow = adaptiveSteps(8, mode);
      const med = adaptiveSteps(3, mode);
      const fast = adaptiveSteps(1.2, mode);
      const rapid = adaptiveSteps(0.4, mode);
      expect(slow.length).toBeGreaterThan(med.length);
      expect(med.length).toBeGreaterThan(fast.length);
      expect(fast.length).toBeGreaterThan(rapid.length);
      expect(transitionDuration(8, mode)).toBeGreaterThan(transitionDuration(3, mode));
      expect(transitionDuration(3, mode)).toBeGreaterThan(transitionDuration(0.4, mode));
    }

    for (let n = ORACLE.startRings; n <= ORACLE.maxRings; n++) {
      const target = psi(0, big(n + 1));
      const slow = cyclicSequence(n, 8);
      expect(slow.some((f) => f.fold)).toBe(true);
      for (let i = 0; i < slow.length; i++) {
        expect(normal(slow[i].term)).toBe(true);
        expect(cmp(slow[i].term, target)).toBeLessThan(0);
        if (i > 0) expect(cmp(slow[i].term, slow[i - 1].term)).toBeGreaterThan(0);
      }
      expect(slow.length).toBeGreaterThan(cyclicSequence(n, 3).length);
      expect(cyclicSequence(n, 3).length).toBeGreaterThan(cyclicSequence(n, 1.2).length);
      expect(cyclicSequence(n, 1.2).length).toBeGreaterThan(cyclicSequence(n, 0.4).length);
    }
  });
});
