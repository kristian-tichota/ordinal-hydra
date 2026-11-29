import { describe, expect, it } from "vitest";
import { CLASSES, OPPONENTS } from "../../../src/config";
import { classLimit, goalStrength, tierRules } from "../../../src/game/arena";
import { type AspectId, type Battle, type DuelLevel, type Fighter, type Regrowth, type Rules, prepare } from "../../../src/math/battle/core";
import { battle, evaluate } from "../../../src/math/battle/evaluate";
import { cmpStrength, strengthText } from "../../../src/math/battle/strength";
import { shown, strike, tally, windingDown } from "../../../src/math/battle/strike";
import { Unfold } from "../../../src/math/battle/unfold";
import { ONE, OMEGA, type Ord, add, fromInt, nat, toText } from "../../../src/math/ordinal";
import { Stride } from "../../../src/math/stride";
import { initBattle, lin, mkFighter, w } from "./fighters";

describe("unfold", () => {
  const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 3 }, { kind: "lin" }, { kind: "chorus" }];
  const play = (rules: Rules, raw: Fighter, level: DuelLevel): Battle => {
    const f = prepare(rules, raw);
    const u = new Unfold();
    let b = initBattle(f);
    for (let i = 0; i < 400 && b.ord.length > 0 && !b.collapsed; i++) b = u.step(b, rules, f, level);
    return b;
  };

  it("plays huge Drain, Chorus, and Hydria counters at every level without deep recursion", () => {
    const cases: [Rules, Fighter][] = [
      [{ blood: true }, mkFighter(add(w(nat(3)), w(nat(2))), 5, lin)],
      [{ blood: true }, mkFighter(fromInt(5 ** 4 + 300, 5), 5, lin, "hydria")],
      [{ volley: true }, mkFighter(w(nat(3)), 3, { kind: "chorus" }, "none", 60)],
      [{}, mkFighter(w(nat(4)), 60, lin, "hydria")],
    ];
    for (const [rules, raw] of cases) {
      for (const level of [2, 3, 4, 5] as const) {
        const b = play(rules, raw, level);
        expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
      }
    }
  });

  it("visits only exact ordinals from the literal step-by-step expansion across every rule, regrowth, and level", () => {
    const unfold = new Unfold();
    const fullSets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { hubris: true }, { blood: true }, { lull: true, hubris: true }, { blood: true, volley: true }];
    for (const rules of fullSets) {
      for (const regrowth of regrowths) {
        for (const aspect of ["none", "hydria", "spire", "aegis"] as const) {
          const raw = mkFighter(fromInt(121, 10), 4, regrowth, aspect, 1);
          const ev = battle(rules, raw);
          if (ev.kind !== "num" || ev.mag.gt(12000)) continue;
          const f = prepare(rules, raw);
          const visited = new Set<string>();
          let lit = initBattle(f);
          visited.add(toText(lit.ord));
          for (let i = 0; i < 20000 && lit.ord.length > 0 && !lit.collapsed; i++) {
            lit = strike(lit, rules, f, 1);
            visited.add(toText(lit.ord));
          }
          expect(lit.ord.length === 0 || Boolean(lit.collapsed)).toBe(true);
          for (const mode of [1, 2, 3, 4, 5, "escalate"] as const) {
            let b = initBattle(f);
            let last = tally(rules, f, b)!;
            unfold.reset();
            const cap = mode === 1 ? 20000 : 400;
            for (let i = 0; i < cap && b.ord.length > 0 && !b.collapsed; i++) {
              const level = mode === "escalate" ? (Math.min(5, 1 + Math.floor(i / 8)) as DuelLevel) : mode;
              const prevOrd = b.ord;
              b = unfold.step(b, rules, f, level);
              expect(visited.has(toText(b.ord))).toBe(true);
              if (!b.collapsed) expect(cmpStrength(last, tally(rules, f, b)!)).toBeLessThanOrEqual(0);
              if (b.ord.length > 0) expect(toText(b.ord)).not.toBe(toText(prevOrd));
              last = tally(rules, f, b)!;
            }
            if (mode === 1 || mode === 5 || mode === "escalate") {
              expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
              expect(shown(b, rules, f.n0).toNumber()).toBe(shown(lit, rules, f.n0).toNumber());
            }
          }
        }
      }
    }
  });

  it("keeps an exact strictly rising count past doubles across Levels 1 to 5 and ends at the evaluated count", () => {
    const unfold = new Unfold();
    const growing: Regrowth[] = [{ kind: "const", c: 10 }, { kind: "lin" }, { kind: "chorus" }];
    for (const rules of [{}, { lull: true }, { torch: true }, { volley: true }] as Rules[]) {
      for (const regrowth of growing) {
        const f = prepare(rules, mkFighter(fromInt(159632, 5), 7, regrowth));
        let b = initBattle(f);
        let last = tally(rules, f, b)!;
        let beats = 0;
        unfold.reset();
        for (; beats < 200 && b.ord.length > 0 && !b.collapsed; beats++) {
          const level = Math.min(5, 1 + Math.floor(beats / 12)) as DuelLevel;
          const prev = b.ord;
          b = unfold.step(b, rules, f, level);
          expect(toText(b.ord)).not.toBe(toText(prev));
          const now = tally(rules, f, b);
          expect(now).not.toBeNull();
          expect(cmpStrength(last, now!)).toBeLessThanOrEqual(0);
          last = now!;
        }
        expect(b.ord.length).toBe(0);
        expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
      }
    }
  });

  it("escalates cleanly on Spire and double-exponential hydras without collapsing in one beat", () => {
    const cases: [Rules, Fighter][] = [
      [{}, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "lin" })],
      [{}, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "const", c: 5 }, "spire", 4)],
      [{ volley: true }, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "chorus" }, "none", 8)],
      [{ blood: true }, mkFighter(w(OMEGA), 10, { kind: "lin" }, "hydria")],
      [{ blood: true }, mkFighter(w(OMEGA), 10, { kind: "lin" })],
    ];
    for (const [rules, raw] of cases) {
      const f = prepare(rules, raw);
      const u = new Unfold();
      let b = initBattle(f);
      let last = tally(rules, f, b)!;
      const shapes = new Set<string>([toText(b.ord)]);
      let beats = 0;
      for (; beats < 240 && b.ord.length > 0 && !b.collapsed; beats++) {
        const level = Math.min(5, 1 + Math.floor(beats / 15)) as DuelLevel;
        b = u.step(b, rules, f, level);
        shapes.add(toText(b.ord));
        const now = tally(rules, f, b)!;
        expect(now).not.toBeNull();
        expect(cmpStrength(last, now)).toBeLessThanOrEqual(0);
        last = now;
      }
      expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
      expect(shapes.size).toBeGreaterThanOrEqual(4);
      if (b.ord.length === 0) expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
    }
  });

  it("eases down on the final five bare heads", () => {
    const small = prepare({}, mkFighter(w(ONE), 20, { kind: "const", c: 20 }));
    let sb = initBattle(small);
    const u = new Unfold();
    sb = u.step(sb, {}, small, 1);
    expect(sb.ord).toEqual([{ exp: [], coef: 20 }]);
    expect(windingDown(sb)).toBe(false);
    sb = u.step(sb, {}, small, 2);
    expect(sb.ord).toEqual([{ exp: [], coef: 5 }]);
    expect(windingDown(sb)).toBe(true);
    for (let left = 4; left >= 0; left--) {
      sb = u.step(sb, {}, small, 2);
      expect(sb.ord.length ? sb.ord[0].coef : 0).toBe(left);
    }
  });

  it("reaches every Arena tier goal by single cuts and whole runs without a drop in the count", () => {
    const probes: [Regrowth, AspectId[], number, number][] = [
      [{ kind: "const", c: 2 }, [], 0, 0],
      [{ kind: "const", c: 3 }, [], 0, 0],
      [{ kind: "const", c: 5 }, ["spire"], 0, 0],
      [{ kind: "const", c: 10 }, ["spire"], 0, 0],
      [{ kind: "lin" }, [], 0, 0],
      [{ kind: "lin" }, ["hydria"], 8, 0],
      [{ kind: "lin" }, ["spire"], 0, 4],
      [{ kind: "chorus" }, ["aegis"], 0, 8],
    ];
    let worst = 0;
    for (const o of OPPONENTS) {
      for (const t of o.tiers) {
        const rules = tierRules(o.id, t);
        const goal = goalStrength(t.goal);
        const ord = classLimit(t.cls);
        const base = CLASSES[t.cls].base;
        const winProbe = probes.find(([reg, asp, rage, brood]) => cmpStrength(battle(rules, mkFighter(ord, base + rage, reg, asp, brood)), goal) >= 0)!;
        const [reg, asp, rage, brood] = winProbe;
        const f = prepare(rules, mkFighter(ord, base + rage, reg, asp, brood));
        const u = new Unfold();
        const stride = new Stride();
        let b = initBattle(f);
        let last = tally(rules, f, b)!;
        let beats = 0;
        let reached = false;
        while (b.ord.length > 0 && !b.collapsed && beats < 400) {
          const top = f.canopy && b.canopy ? b.canopy[0] : b.ord[f.canopy ? 0 : b.ord.length - 1];
          const count = typeof top.coef === "number" ? top.coef : top.coef.toNumber();
          b = beats > 40 ? u.step(b, rules, f, 5, goal) : stride.whole(top.exp, count, f.canopy, false) ? u.sweep(b, rules, f, goal) : u.step(b, rules, f, 1, goal);
          beats++;
          const now = tally(rules, f, b)!;
          expect(cmpStrength(last, now)).toBeLessThanOrEqual(0);
          last = now;
          if (cmpStrength(now, goal) >= 0) {
            reached = true;
            break;
          }
        }
        worst = Math.max(worst, beats);
        expect(reached).toBe(true);
      }
    }
    expect(worst).toBeLessThan(160);
  });

  it("plays a run in full once, briefly once, then whole", () => {
    const stride = new Stride();
    const heads: Ord = [];
    const neck: Ord = [{ exp: [], coef: 1 }];
    expect(stride.whole(heads, 3, false, false)).toBe(false);
    expect(stride.whole(neck, 9, false, false)).toBe(false);
    expect(stride.whole(heads, 9, false, false)).toBe(true);
    expect(stride.whole(neck, 8, false, false)).toBe(false);
    expect(stride.whole(heads, 18, false, false)).toBe(true);
    expect(stride.whole(neck, 7, false, false)).toBe(true);
    expect(stride.chain).toBe(0);
    expect(new Stride().whole(neck, 9, false, true)).toBe(true);
  });

  it("drops a whole run to the count that single cuts reach", () => {
    for (const regrowth of [{ kind: "const", c: 3 }, { kind: "lin" }] as Regrowth[]) {
      for (const rules of [{}, { volley: true }, { torch: true }] as Rules[]) {
        const f = prepare(rules, mkFighter(fromInt(232, 10), 3, regrowth));
        let whole = initBattle(f);
        const u = new Unfold();
        for (let i = 0; i < 64 && whole.ord.length > 0; i++) whole = u.sweep(whole, rules, f);
        expect(whole.ord.length).toBe(0);
        expect(shown(whole, rules, f.n0).toNumber()).toBe((evaluate(rules, f) as { mag: { toNumber(): number } }).mag.toNumber());
      }
    }
  });
});
