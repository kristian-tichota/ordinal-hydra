import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { ASPECTS, CLASSES, OPPONENTS } from "../../src/config";
import { classLimit, goalStrength, tierRules } from "../../src/game/arena";
import { type AspectId, type Battle, type Regrowth, Unfold, cmpStrength, evaluate, prepare, tally } from "../../src/math/battle";
import { OMEGA, type Ord, type Term, cmp, fund, nat, natSum } from "../../src/math/ordinal";
import { CLEAR, CUT, Fronds, MORPH, MOVE, type Pen, SOW, SWEEP, TORCH, UNFOLD, WILT } from "../../src/view/frond";
import { ARROWHEAD, type Brush, Figure, Muster, Tracer } from "../../src/view/muster";
import { Plan, RATE_MAX, WHOLE, paceRate } from "../../src/view/plan";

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
    fronds.hold = 1;
    for (const t of [0, 0.5, 1]) expect(drawn(fronds, t).strokes.length).toBeGreaterThan(2);
  });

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
  });

  it("draws one swipe in a sweep of one run", () => {
    const fronds = new Fronds();
    fronds.armed = true;
    for (const count of [30, Infinity]) {
      fronds.sweep([neck(2, 2), neck(0, count)], [neck(2, 2)]);
      let swipes = 0;
      let on = false;
      for (let i = 0; i <= 100; i++) {
        const now = drawn(fronds, i / 100).strokes.length > 0;
        if (now && !on) swipes++;
        on = now;
      }
      expect(swipes).toBe(1);
    }
  });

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

  it("plays a chain of cuts as one motion that ends on the last crown, with the arc in the cut throughout", () => {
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
    fronds.armed = true;
    let swipes = 0;
    let on = false;
    for (let i = 0; i <= 100; i++) {
      const now = drawn(fronds, i / 100).strokes.length > 0;
      if (now && !on) swipes++;
      if (i >= 30 && i <= 90) expect(now).toBe(true);
      on = now;
    }
    expect(swipes).toBe(1);
    fronds.rest([...Array.from({ length: 9 }, (_, i) => stem(12 - i, Infinity)), stem(3, Infinity)]);
    expect(tower.bad).toBe(0);
    expect(Math.abs(tower.heads.length - drawn(fronds, 0).heads.length)).toBeLessThan(12);
  });
});

/** Records what a change draws. */
class Sketch implements Brush {
  segs: number[][] = [];
  heads: number[][] = [];

  seg(...v: number[]): void {
    if (v[6] > 0.01) this.segs.push(v);
  }

  bar(): void {}

  dot(): void {}

  eyes(): void {}

  arrow(...v: number[]): void {
    if (v[5] > 0.01 && v[3] >= 0.6) this.heads.push(v);
  }

  bust(...v: number[]): void {
    this.arrow(...v);
  }
}

function figure(terms: readonly Term[]): Figure {
  const fronds = new Fronds();
  const fig = new Figure();
  const tracer = new Tracer(() => 0);
  fronds.rest(terms);
  fronds.step(0, 0);
  tracer.begin(fig, fronds.x, fronds.y);
  fronds.draw(tracer, 0);
  fig.link();
  return fig;
}

function headsOf(fig: Figure): string[] {
  const out: string[] = [];
  for (let i = 1; i < fig.count; i++) if (fig.cap[i] === ARROWHEAD) out.push(`${fig.x[i].toFixed(3)},${fig.y[i].toFixed(3)}`);
  return out.sort();
}

function sketched(muster: Muster, t: number): Sketch {
  const sketch = new Sketch();
  muster.draw(sketch, t);
  return sketch;
}

const spots = (sketch: Sketch): string[] => [...new Set(sketch.heads.map((h) => `${h[0].toFixed(3)},${h[1].toFixed(3)}`))].sort();

describe("change between hydras", () => {
  const small: Term[] = [neck(2, 1), neck(1, 2), neck(0, 3)];
  const large: Term[] = [{ exp: natSum(OMEGA, nat(2)), coef: 2 }, neck(3, 4), neck(0, 1)];

  it("records every head of a duel hydra", () => {
    const fronds = new Fronds();
    fronds.rest(large);
    expect(headsOf(figure(large)).length).toBe(drawn(fronds, 0).heads.length);
  });

  it("starts as the first hydra, ends as the second, and keeps every neck attached between", () => {
    for (const [a, b] of [
      [small, large],
      [large, small],
      [small, []],
      [[], large],
    ] as [Term[], Term[]][]) {
      const from = figure(a);
      const to = figure(b);
      const muster = new Muster();
      muster.set(from, to);
      expect(spots(sketched(muster, 0))).toEqual([...new Set(headsOf(from))]);
      expect(spots(sketched(muster, 1))).toEqual([...new Set(headsOf(to))]);
      const mid = sketched(muster, 0.5);
      const ends = new Set(mid.segs.map((s) => `${s[2]},${s[3]}`));
      ends.add("0,0");
      for (const s of mid.segs) expect(ends.has(`${s[0]},${s[1]}`)).toBe(true);
      for (const v of [...mid.segs, ...mid.heads]) expect(v.every(Number.isFinite)).toBe(true);
    }
  });

  it("sets a whole hydra onto one root neck", () => {
    const from = figure([neck(0, 2)]);
    const to = figure([neck(2, 1)]);
    const muster = new Muster();
    muster.set(from, to, true);
    expect(spots(sketched(muster, 0))).toEqual(headsOf(from));
    expect(spots(sketched(muster, 1))).toEqual(headsOf(to));
    const mid = sketched(muster, 0.5);
    const roots = mid.segs.filter((s) => s[0] === 0 && s[1] === 0);
    expect(roots.length).toBe(1);
    expect(mid.segs.filter((s) => s[0] === roots[0][2] && s[1] === roots[0][3]).length).toBe(2);
    expect(mid.heads.length).toBe(2);
  });

  it("records a change in flight as a figure that the next change starts from", () => {
    const muster = new Muster();
    const baked = new Figure();
    muster.set(figure(small), figure(large));
    muster.bake(baked, 0.5);
    expect(spots(sketched(muster, 0.5))).toEqual([...new Set(headsOf(baked))]);
  });
});

describe("lesson openings and the collapse", () => {
  it("sinks every neck to the ground and lets it fade when the counter reaches 0", () => {
    const fronds = new Fronds();
    fronds.wilt([neck(2, 2), neck(1, 1), neck(0, 3)]);
    expect(fronds.kind).toBe(WILT);
    const roots = (t: number): number[][] => drawn(fronds, t).lines.filter((l) => l[0] === 0 && l[1] === 0);
    expect(roots(0).length).toBe(6);
    for (const l of roots(0)) expect(l[3]).toBeLessThan(0);
    expect(roots(0.7).length).toBe(6);
    for (const l of roots(0.7)) expect(Math.abs(l[3])).toBeLessThan(1);
    expect(drawn(fronds, 1).lines.length).toBe(0);
  });

  it("sends each unit of the Gift from the counter into the body and grows it out as a root head", () => {
    const fronds = new Fronds();
    const still = new Fronds();
    const after = [neck(1, 1), neck(0, 2)];
    fronds.sow([neck(1, 1)], after, 40, -300);
    still.rest(after);
    expect(fronds.kind).toBe(SOW);
    expect(fronds.sown(0)).toBe(0);
    expect(fronds.sown(0.3)).toBe(1);
    expect(fronds.sown(1)).toBe(2);
    expect(drawn(fronds, 0).heads.length).toBe(1);
    expect(drawn(fronds, 1).heads.length).toBe(drawn(still, 0).heads.length);
  });
});

describe("lone Spire neck", () => {
  it("keeps one place while its crown changes and shows as a short stem", () => {
    const stemmed = new Fronds();
    const plain = new Fronds();
    stemmed.stemmed = true;
    const tip = (fronds: Fronds, exp: Ord): number[] => {
      fronds.rest([{ exp, coef: 1 }]);
      fronds.poise();
      return drawn(fronds, 0).lines.filter((l) => l[0] === 0 && l[1] === 0)[0];
    };
    const a = tip(stemmed, natSum(OMEGA, nat(1)));
    const b = tip(stemmed, [{ exp: nat(2), coef: 3 }]);
    expect(Math.atan2(-a[3], a[2])).toBeCloseTo(Math.atan2(-b[3], b[2]), 1);
    expect(Math.hypot(a[2], a[3])).toBeLessThan(0.6 * Math.hypot(...tip(plain, natSum(OMEGA, nat(1))).slice(2, 4)));
    stemmed.rest([neck(2, 2)]);
    stemmed.poise();
    plain.rest([neck(2, 2)]);
    const queued = drawn(stemmed, 0).lines[0];
    const usual = drawn(plain, 0).lines[0];
    expect(Math.hypot(queued[2], queued[3])).toBeCloseTo(Math.hypot(usual[2], usual[3]), 3);
  });
});
