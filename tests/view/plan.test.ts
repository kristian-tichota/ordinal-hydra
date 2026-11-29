import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ASPECTS, CLASSES, OPPONENTS } from "../../src/config";
import { classLimit, goalStrength, tierRules } from "../../src/game/arena";
import { type AspectId, type Battle, type Regrowth, Unfold, cmpStrength, evaluate, prepare, tally } from "../../src/math/battle";
import { cmp } from "../../src/math/ordinal";
import { Fronds, MORPH, SWEEP } from "../../src/view/frond";
import { Plan, RATE_MAX, WHOLE, paceRate } from "../../src/view/duel/plan";
import { drawn } from "./tally";

describe("duel plan", () => {
  it("plays every tier, Aspect, and law to the end with finite numbers, within the sprite pool, and without a falling Spire count", () => {
    const worn: AspectId[][] = [[], ...ASPECTS.map((a) => [a.id])];
    const laws: Regrowth[] = [{ kind: "const", c: 10 }, { kind: "lin" }, { kind: "chorus" }];
    let most = 0;
    let beats = 0;
    let razed = 0;
    for (const o of OPPONENTS) {
      for (const tier of o.tiers) {
        for (let k = 0; k < worn.length * laws.length; k++) {
          const rules = tierRules(o.id, tier);
          const base = CLASSES[tier.cls].base;
          const aspects = worn[k % worn.length];
          const n0 = rules.lull || aspects.includes("spire") ? 1 : base;
          const f = prepare(rules, { ord: classLimit(tier.cls), term: null, label: "", n0, rawN0: base, regrowth: laws[k % laws.length], aspects, brood: k, divisor: 1, canopy: false, pulse: false });
          const plan = new Plan();
          const fronds = new Fronds();
          const goal = goalStrength(tier.goal);
          plan.start(f, rules, k % 2 && cmpStrength(evaluate(rules, f), goal) >= 0 ? goal : null, null);
          plan.pose(fronds);
          fronds.hydria = f.pulse;
          fronds.aegis = aspects.includes("aegis");
          fronds.armed = true;
          let count = tally(rules, f, plan.battle);
          for (let beat = 0; beat < 160; beat++) {
            if (beat === 16) plan.level = WHOLE;
            if (!plan.step(fronds, beat < 16 ? 1 : 1 + (beat >> 5))) break;
            const now = tally(rules, f, plan.battle);
            if (aspects.includes("spire") && !rules.blood) expect(count && now && cmpStrength(count, now) <= 0).toBe(true);
            count = now;
            for (const t of [0.25, 0.6, 1]) {
              const pen = drawn(fronds, t);
              expect(pen.bad).toBe(0);
              most = Math.max(most, pen.calls);
            }
            beats++;
          }
          if (!plan.over) plan.step(fronds, 256);
          if (plan.over) continue;
          razed++;
          plan.raze(fronds);
          expect(fronds.kind).toBe(SWEEP);
          expect(drawn(fronds, 0.5).bad).toBe(0);
        }
      }
    }
    expect(beats).toBeGreaterThan(1500);
    expect(most).toBeLessThan(5200);
    expect(razed).toBeLessThan(7);
  }, 20000);

  it("paces a long duel from rate 1 to its end on time", () => {
    for (const total of [20, 60, 150, 300]) {
      const span = 28;
      let rest = total;
      let peak = 0;
      const first = paceRate(rest, span, span);
      for (let left = span; left > 0.05 && rest > 0; left -= 1 / 60) {
        const rate = paceRate(rest, left, span);
        peak = Math.max(peak, rate);
        rest -= rate / 60;
      }
      expect(first).toBe(1);
      expect(rest).toBeLessThan(1);
      expect(peak).toBeLessThanOrEqual(RATE_MAX * 1.05);
    }
  });

  it("plays the hydra on a Spire stem as that hydra fights alone, then stands the true waiting stems as root runs", () => {
    for (const [cls, c, torch] of [["linear", 3, false], ["polynomial", 2, false], ["linear", 0, true]] as const) {
      const base = CLASSES[cls].base;
      const rules = torch ? { torch: true } : {};
      const f = prepare(rules, { ord: classLimit(cls), term: null, label: "", n0: 1, rawN0: base, regrowth: c ? { kind: "const", c } : { kind: "lin" }, aspects: ["spire"], brood: 0, divisor: 1, canopy: false, pulse: false });
      const stem = f.ord[0].exp;
      const alone = new Plan();
      const plan = new Plan();
      const fronds = new Fronds();
      const other = new Fronds();
      alone.start({ ...f, ord: stem, aspects: [] }, {}, null, null);
      plan.start(f, rules, null, null);
      plan.pose(fronds);
      expect(fronds.lift).toBe(true);
      let waiting = 0;
      while (plan.lifted && alone.step(other)) {
        plan.step(fronds);
        expect(fronds.kind).toBe(other.kind);
        expect(cmp(plan.runs(), alone.runs())).toBe(0);
        waiting = Math.max(waiting, drawn(fronds, 1).lines.filter((l) => l[0] === 0 && l[1] === 0).length);
      }
      expect(waiting > 3).toBe(!torch);
      plan.step(fronds);
      expect(plan.lifted).toBe(false);
      expect(fronds.kind).toBe(MORPH);
      const engine = new Unfold();
      let real: Battle = { ord: f.ord, n: new Decimal(1), regrew: 0, gain: new Decimal(0), mark: null };
      while (real.ord[real.ord.length - 1].exp.length > 0) real = engine.step(real, rules, f, 1);
      const low = plan.battle.ord;
      expect(real.n.eq(plan.battle.n)).toBe(true);
      expect(real.n.gt(1)).toBe(torch);
      expect(cmp(real.ord.slice(-low.length), low)).toBe(0);
      plan.step(fronds);
      expect(fronds.lift).toBe(false);
      expect(plan.battle.n.gt(real.n)).toBe(true);
    }
  });
});
