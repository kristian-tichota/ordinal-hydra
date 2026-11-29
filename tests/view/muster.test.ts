import { describe, expect, it } from "vitest";
import { OMEGA, type Term, nat, natSum } from "../../src/math/ordinal";
import { Fronds } from "../../src/view/frond";
import { ARROWHEAD, type Brush, Figure, Muster, Tracer } from "../../src/view/muster";
import { drawn, neck } from "./tally";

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
