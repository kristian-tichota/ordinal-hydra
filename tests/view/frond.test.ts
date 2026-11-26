import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ASPECTS, CLASSES, OPPONENTS } from "../../src/config";
import { classLimit, goalStrength, tierRules } from "../../src/game/arena";
import { type AspectId, type Battle, type Regrowth, Unfold, cmpStrength, prepare, tally } from "../../src/math/battle";
import { OMEGA, type Ord, type Term, fund, nat, natSum } from "../../src/math/ordinal";
import { Stride } from "../../src/math/stride";
import { CLEAR, CUT, Fronds, MORPH, MOVE, type Pen, SWEEP, TORCH, UNFOLD } from "../../src/view/frond";

const neck = (heads: number, coef: number): Term => ({ exp: nat(heads), coef });

class Tally implements Pen {
  calls = 0;
  bad = 0;
  heads: number[][] = [];
  lines: number[][] = [];

  line(...v: number[]): void {
    this.lines.push(v);
    this.note(v);
  }

  disc(...v: number[]): void {
    this.note(v);
  }

  head(...v: number[]): void {
    this.heads.push(v);
    this.note(v);
  }

  stroke(...v: number[]): void {
    this.note(v);
  }

  private note(v: number[]): void {
    this.calls++;
    if (v.some((x) => !Number.isFinite(x))) this.bad++;
  }
}

function drawn(fronds: Fronds, t: number): Tally {
  const pen = new Tally();
  fronds.step(1 / 60, t);
  fronds.draw(pen, t);
  return pen;
}

/** Returns the hydra after one cut of its smallest neck with r copies regrown. */
function cutOnce(ord: Ord, r: number): Ord {
  const last = ord[ord.length - 1];
  const rest = last.coef > 1 ? [...ord.slice(0, -1), { exp: last.exp, coef: last.coef - 1 }] : ord.slice(0, -1);
  return last.exp.length === 0 ? rest : natSum(rest, fund([{ exp: last.exp, coef: 1 }], r));
}

describe("frond hydra", () => {
  it("stands the copy that is cut next in front at full size and queues the rest behind it", () => {
    const fronds = new Fronds();
    fronds.rest([neck(3, 1), neck(2, 2), neck(1, 1), neck(0, 30)]);
    const pen = drawn(fronds, 0);
    const bare = pen.heads.filter((h) => Math.abs(h[2]) < 0.75 && h[3] <= 27 && Math.hypot(h[0], h[1]) > 100);
    const sizes = bare.map((h) => h[3]).sort((a, b) => b - a);
    expect(sizes[0]).toBeCloseTo(27);
    expect(sizes[1] / sizes[0]).toBeCloseTo(0.76);
    expect(bare.length).toBeLessThan(21);
    const front = bare.find((h) => h[3] === sizes[0])!;
    expect(Math.hypot(front[0], front[1])).toBeCloseTo(176);
    expect(Math.atan2(-front[1], front[0])).toBeCloseTo((4 * Math.PI) / 180, 1);
    expect(Math.min(...bare.map((h) => h[5]))).toBeLessThan(0.5);
  });

  it("names each beat by what the cut does", () => {
    const fronds = new Fronds();
    const play = (ord: Ord, r: number, torch = false): number => {
      fronds.cut(ord, cutOnce(ord, r), torch);
      return fronds.kind;
    };
    expect(play([neck(1, 2), neck(0, 3)], 4)).toBe(CUT);
    expect(play([neck(2, 2), neck(1, 1)], 4)).toBe(UNFOLD);
    expect(play([neck(2, 2)], 0)).toBe(UNFOLD);
    expect(play([neck(2, 2)], 1, true)).toBe(TORCH);
    expect(play([{ exp: OMEGA, coef: 2 }], 5)).toBe(MOVE);
    expect(play([{ exp: [{ exp: OMEGA, coef: 1 }], coef: 1 }], 3)).toBe(MOVE);
    fronds.cut([neck(2, 2)], [neck(0, 7)]);
    expect(fronds.kind).toBe(MORPH);
    fronds.sweep([neck(2, 2), neck(1, 9)], [neck(2, 2)], 3);
    expect(fronds.kind).toBe(SWEEP);
    expect(fronds.dur).toBeCloseTo(1.15);
    fronds.sweep([neck(3, 2), neck(2, 2), neck(1, 9), neck(0, 30)], [neck(3, 2)]);
    expect(fronds.kind).toBe(SWEEP);
    expect(fronds.dur).toBeGreaterThan(1.5);
    fronds.clear([neck(2, 2)]);
    expect(fronds.kind).toBe(CLEAR);
  });

  it("ends a beat on the hydra that follows it", () => {
    const fronds = new Fronds();
    const still = new Fronds();
    for (const [ord, r] of [
      [[neck(3, 2), neck(1, 3)], 5],
      [[neck(2, 1), neck(0, 2)], 5],
      [[{ exp: natSum(OMEGA, nat(2)), coef: 2 }], 4],
      [[{ exp: OMEGA, coef: 1 }], 6],
    ] as [Ord, number][]) {
      const after = cutOnce(ord, r);
      fronds.cut(ord, after);
      still.rest(after);
      const a = drawn(fronds, 1);
      const b = drawn(still, 0);
      const heads = (p: Tally): number => p.heads.filter((h) => h[5] > 0.5).length;
      expect(heads(a)).toBe(heads(b));
      expect(a.bad).toBe(0);
    }
  });

  it("draws every beat of every tier and Aspect with finite numbers and within the sprite pool", () => {
    const worn: AspectId[][] = [[], ...ASPECTS.map((a) => [a.id])];
    const laws: Regrowth[] = [{ kind: "const", c: 10 }, { kind: "lin" }, { kind: "chorus" }];
    let most = 0;
    let beats = 0;
    for (const o of OPPONENTS) {
      for (const tier of o.tiers) {
        for (let k = 0; k < worn.length * laws.length; k++) {
          const rules = tierRules(o.id, tier);
          const base = CLASSES[tier.cls].base;
          const law = laws[k % laws.length];
          const f = prepare(rules, { ord: classLimit(tier.cls), term: null, label: "", n0: base, rawN0: base, regrowth: law, aspects: worn[k % worn.length], brood: k, divisor: 1, canopy: false, pulse: false });
          const goal = goalStrength(tier.goal);
          const unfold = new Unfold();
          const stride = new Stride();
          const fronds = new Fronds();
          fronds.lift = f.aspects.includes("spire") && law.kind !== "const";
          fronds.canopy = f.canopy && !fronds.lift;
          fronds.hydria = f.pulse;
          fronds.aegis = f.aspects.includes("aegis");
          const root = (b: Battle): Term[] => (f.canopy && b.canopy ? b.canopy.map((t) => ({ exp: t.exp, coef: t.coef.toNumber() })) : [...b.ord]);
          const terms = (b: Battle): readonly Term[] => (!fronds.lift ? root(b) : b.ord.length === 1 && b.ord[0].coef === 1 ? b.ord[0].exp : []);
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          for (let beat = 0; beat < 28 && b.ord.length > 0 && !b.collapsed; beat++) {
            const was = terms(b);
            const top = root(b)[f.canopy ? 0 : b.ord.length - 1];
            const razed = beat > 20;
            const whole = stride.whole(top.exp, top.coef, f.canopy, beat > 12);
            b = razed ? unfold.step(b, rules, f, 5, goal) : whole ? unfold.sweep(b, rules, f, goal) : unfold.step(b, rules, f, 1, goal);
            if (whole && beat > 12 && b.ord.length > 0 && !b.collapsed) b = unfold.sweep(b, rules, f, goal);
            const now = terms(b);
            fronds.trunkFrom = 1;
            fronds.trunkTo = b.ord.length > 0 ? 1 : 0;
            if (b.collapsed) fronds.clear(was);
            else if (razed || (whole && fronds.lift)) fronds.morph(was, now);
            else if (whole) fronds.sweep(was, now, 3);
            else fronds.cut(was, now, Boolean(rules.torch));
            for (const t of [0.3, 0.6, 1]) {
              const pen = drawn(fronds, t);
              expect(pen.bad).toBe(0);
              most = Math.max(most, pen.calls);
            }
            beats++;
            const s = tally(rules, f, b);
            if (s && cmpStrength(s, goal) >= 0) break;
          }
        }
      }
    }
    expect(beats).toBeGreaterThan(1500);
    expect(most).toBeLessThan(5500);
  });

  it("seats the smallest run and its kin by their heads, and taller kinds behind them", () => {
    const tall = (heads: number, coef: number): Term => ({ exp: natSum(OMEGA, nat(heads)), coef });
    const front = (terms: Term[]): number => {
      const fronds = new Fronds();
      fronds.rest(terms);
      const pen = drawn(fronds, 0);
      const necks = pen.lines.filter((l) => l[0] === 0 && l[1] === 0 && Math.hypot(l[2], l[3]) > 230);
      return Math.min(...necks.map((l) => Math.atan2(-l[3], l[2])));
    };
    expect(front([tall(1, 2), tall(0, 2), neck(0, 3)])).toBeGreaterThan(1.9);
    expect(front([tall(1, 2), tall(0, 2)])).toBeLessThan(0.2);
  });

  it("plays a chain of cuts as one motion that ends on the last crown", () => {
    const fronds = new Fronds();
    const stem = (heads: number, coef: number): Term => ({ exp: natSum(OMEGA, nat(heads)), coef });
    fronds.rush([stem(21, 4), stem(20, 5)], [stem(21, 4), ...Array.from({ length: 17 }, (_, i) => stem(19 - i, 4)), stem(3, 5)], 20, 3);
    expect(fronds.chainShare(0)).toBe(0);
    expect(fronds.chainShare(1)).toBe(1);
    const mid = drawn(fronds, 0.4);
    const end = drawn(fronds, 1);
    expect(mid.bad + end.bad).toBe(0);
    expect(end.calls).toBeGreaterThan(mid.calls / 4);
    fronds.rush([stem(64, 1)], [...Array.from({ length: 9 }, (_, i) => stem(12 - i, Infinity)), stem(3, Infinity)], 64, 3, true);
    const tower = drawn(fronds, 1);
    fronds.rest([...Array.from({ length: 9 }, (_, i) => stem(12 - i, Infinity)), stem(3, Infinity)]);
    expect(tower.bad).toBe(0);
    expect(Math.abs(tower.heads.length - drawn(fronds, 0).heads.length)).toBeLessThan(40);
  });
});
