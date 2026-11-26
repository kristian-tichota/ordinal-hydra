import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ASPECTS, CLASSES, OPPONENTS } from "../../src/config";
import { classLimit, goalStrength, tierRules } from "../../src/game/arena";
import { type AspectId, type Battle, type Regrowth, Unfold, cmpStrength, prepare, tally } from "../../src/math/battle";
import { OMEGA, type Ord, type Term, fund, nat, natSum, omegaPow } from "../../src/math/ordinal";
import { Stride } from "../../src/math/stride";
import { CLEAR, CUT, Fronds, MORPH, MOVE, type Pen, SWAP, SWEEP, TORCH, UNFOLD } from "../../src/view/frond";

const neck = (heads: number, coef: number): Term => ({ exp: nat(heads), coef });

class Tally implements Pen {
  calls = 0;
  bad = 0;
  heads: number[][] = [];
  lines: number[][] = [];
  strokes: number[][] = [];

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
    this.strokes.push(v);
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
    fronds.swapTrunk([neck(2, 1)], [neck(3, 1)]);
    expect(fronds.kind).toBe(SWAP);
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

  it("keeps every root neck strictly above the horizontal in standard and canopy modes", () => {
    const terms = classLimit("doubleExponential");
    for (const canopy of [false, true]) {
      const fronds = new Fronds();
      fronds.canopy = canopy;
      fronds.rest(terms);
      const pen = drawn(fronds, 0);
      const roots = pen.lines.filter((l) => l[0] === 0 && l[1] === 0);
      expect(roots.length).toBeGreaterThan(6);
      for (const l of roots) {
        const ang = Math.atan2(-l[3], l[2]);
        expect(ang).toBeGreaterThan(0);
        expect(ang).toBeLessThan(Math.PI);
      }
    }
  });

  it("keeps the attack arc silent at rest and active only across the strike window", () => {
    const fronds = new Fronds();
    fronds.armed = true;
    const before = [neck(2, 2), neck(0, 3)];
    const after = cutOnce(before, 4);
    fronds.rest(before);
    expect(drawn(fronds, 0).strokes.length).toBe(0);
    fronds.cut(before, after);
    expect(drawn(fronds, 0).strokes.length).toBe(0);
    expect(drawn(fronds, fronds.hit).strokes.length).toBeGreaterThan(2);
    expect(drawn(fronds, 1).strokes.length).toBe(0);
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
          const spire = f.aspects.includes("spire");
          fronds.lift = spire;
          fronds.canopy = f.canopy && !fronds.lift;
          fronds.hydria = f.pulse;
          fronds.aegis = f.aspects.includes("aegis");
          fronds.armed = true;
          const root = (b: Battle): Term[] => (f.canopy && b.canopy ? b.canopy.map((t) => ({ exp: t.exp, coef: t.coef.toNumber() })) : [...b.ord]);
          const promoted = (r: Term[]): { exp: readonly Term[]; outer: Term[]; loose: number } => {
            if (!fronds.lift) return { exp: r, outer: [], loose: 0 };
            let loose = 0;
            const sp: Term[] = [];
            for (const t of r) {
              if (t.exp.length === 0) loose += t.coef;
              else sp.push(t);
            }
            if (sp.length === 0) return { exp: [], outer: [], loose };
            const idx = f.canopy ? 0 : sp.length - 1;
            const outer = sp.flatMap((t, i) => (i !== idx ? [t] : t.coef > 1 ? [{ exp: t.exp, coef: t.coef - 1 }] : []));
            return { exp: sp[idx].exp, outer, loose };
          };
          let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
          for (let beat = 0; beat < 28 && b.ord.length > 0 && !b.collapsed; beat++) {
            const rBefore = root(b);
            const pBefore = promoted(rBefore);
            const top = rBefore[f.canopy ? 0 : rBefore.length - 1];
            const razed = beat > 20;
            const whole = stride.whole(top.exp, top.coef, f.canopy, beat > 12);
            b = razed ? unfold.step(b, rules, f, 5, goal) : whole ? unfold.sweep(b, rules, f, goal) : unfold.step(b, rules, f, 1, goal);
            if (whole && beat > 12 && b.ord.length > 0 && !b.collapsed) b = unfold.sweep(b, rules, f, goal);
            const pAfter = promoted(root(b));
            fronds.trunkFrom = pBefore.exp.length > 0 ? 1 : 0;
            fronds.trunkTo = pAfter.exp.length > 0 ? 1 : 0;
            if (fronds.lift) fronds.setBase(pBefore.outer, pAfter.outer, pBefore.loose, pAfter.loose, false, !whole && pAfter.outer.length > pBefore.outer.length);
            if (b.collapsed) fronds.clear(pBefore.exp);
            else if (fronds.lift && whole) fronds.swapTrunk(pBefore.exp, pAfter.exp);
            else if (razed) fronds.morph(pBefore.exp, pAfter.exp);
            else if (whole) fronds.sweep(pBefore.exp, pAfter.exp, 3);
            else fronds.cut(pBefore.exp, pAfter.exp, Boolean(rules.torch) && !fronds.lift);
            for (const t of [0.25, 0.6, 1]) {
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
    expect(most).toBeLessThan(4000);
  });

  it("seats limit necks upright and steps them forward when bare heads clear", () => {
    const tall = (heads: number, coef: number): Term => ({ exp: natSum(OMEGA, nat(heads)), coef });
    const front = (terms: Term[]): number => {
      const fronds = new Fronds();
      fronds.rest(terms);
      const pen = drawn(fronds, 0);
      const necks = pen.lines.filter((l) => l[0] === 0 && l[1] === 0 && Math.hypot(l[2], l[3]) > 210);
      return Math.min(...necks.map((l) => Math.atan2(-l[3], l[2])));
    };
    const withBare = front([tall(1, 2), tall(0, 2), neck(0, 3)]);
    const withoutBare = front([tall(1, 2), tall(0, 2)]);
    expect(withBare).toBeGreaterThan(withoutBare);
    expect(withoutBare).toBeGreaterThan(0.45);
    expect(withoutBare).toBeLessThan(0.8);
  });

  it("keeps lifted Spire active exponent open with compact sibling spires under constant regrowth", () => {
    const exp = classLimit("polynomial");
    const spire = omegaPow(exp);
    const after = cutOnce(spire, 2);
    const fronds = new Fronds();
    fronds.lift = true;
    fronds.trunkFrom = fronds.trunkTo = 1;
    fronds.setBase([], [{ exp: after[0].exp, coef: 1 }], 0, 0, false, true);
    fronds.cut(exp, after[0].exp);
    const mid = drawn(fronds, 0.7);
    const end = drawn(fronds, 1);
    expect(mid.bad + end.bad).toBe(0);
    expect(end.heads.length).toBeGreaterThan(50);
    expect(fronds.boxMaxX - fronds.boxMinX).toBeGreaterThan(240);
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
    expect(Math.abs(tower.heads.length - drawn(fronds, 0).heads.length)).toBeLessThan(12);
  });
});
