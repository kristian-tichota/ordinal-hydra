import { describe, expect, it } from "vitest";
import { classLimit } from "../../src/game/arena";
import { OMEGA, type Ord, type Term, nat, natSum } from "../../src/math/ordinal";
import { CLEAR, CUT, Fronds, MORPH, MOVE, SOW, SWEEP, TORCH, UNFOLD, WILT } from "../../src/view/frond";
import { sweepEase } from "../../src/view/frond/runs";
import { type Tally, cutOnce, drawn, neck } from "./tally";

class Packed extends Fronds {
  at(t: number, k: number): number {
    const share = this.pack(t, 1);
    return this.order[k] < 0 ? this.vb[k] + (this.va[k] - this.vb[k]) * share : this.packed[k];
  }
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

  it("advances a single-copy sweep of a large stack by one copy rather than reeling six", () => {
    const fronds = new Fronds();
    fronds.sweep([{ exp: OMEGA, coef: 62 }], [{ exp: OMEGA, coef: 61 }]);
    const frontLen = (t: number): number => {
      const roots = drawn(fronds, t).lines.filter((l) => l[0] === 0 && l[1] === 0);
      return Math.hypot(roots[roots.length - 1]![2], roots[roots.length - 1]![3]);
    };
    const samples = Array.from({ length: 25 }, (_, i) => frontLen(0.1 + (i / 24) * 0.72));
    let drops = 0;
    for (let i = 1; i < samples.length; i++) if (samples[i]! > samples[i - 1]! + 15) drops++;
    expect(drops).toBe(0);
    expect(samples[samples.length - 1]!).toBeLessThan(samples[0]!);
  });

  it("slides rush rows smoothly without vast start flash, midpoint snap, or non-chain overlap", () => {
    const fronds = new Fronds();
    const row = (k: number, coef: number): Term => ({ exp: nat(k), coef });
    fronds.rush([{ exp: OMEGA, coef: 63 }, row(63, 63), row(62, 64)], [{ exp: OMEGA, coef: 63 }, row(63, 63), ...Array.from({ length: 59 }, (_, i) => row(61 - i, 63)), row(3, 64)], 62, 3);
    const angles = (t: number): number[] =>
      drawn(fronds, t)
        .lines.filter((l) => l[0] === 0 && l[1] === 0)
        .map((l) => Math.atan2(-l[3], l[2]));
    const a = angles(0.25);
    const b = angles(0.29);
    const maxDiff = Math.max(...a.slice(0, Math.min(a.length, b.length)).map((v, i) => Math.abs(v - b[i]!)));
    expect(maxDiff).toBeGreaterThan(0.01);

    fronds.rush([{ exp: OMEGA, coef: 62 }, row(64, 1)], [{ exp: OMEGA, coef: 62 }, ...Array.from({ length: 9 }, (_, i) => row(12 - i, Infinity)), row(3, Infinity)], 64, 3, true);
    const roots = (t: number): number => drawn(fronds, t).lines.filter((l) => l[0] === 0 && l[1] === 0).length;
    expect(roots(0)).toBeLessThan(25);
    expect(roots(0.06)).toBeGreaterThanOrEqual(roots(0));
    expect(drawn(fronds, 0.06).bad + drawn(fronds, 0.25).bad).toBe(0);

    fronds.rush([row(21, 4), row(20, 2)], [row(21, 4), ...Array.from({ length: 17 }, (_, i) => row(19 - i, 4)), row(3, 8)], 20, 3);
    const rootWeight = (t: number): number =>
      drawn(fronds, t)
        .lines.filter((l) => l[0] === 0 && l[1] === 0)
        .reduce((s, l) => s + l[7], 0);
    expect(Math.abs(rootWeight(0.491) - rootWeight(0.489))).toBeLessThan(1.5);
  });

  it("packs the rows of a staggered sweep forward and keeps the runs behind them in line", () => {
    const fronds = new Packed();
    const row = (k: number): Term => ({ exp: nat(k), coef: Infinity });
    fronds.sweep([{ exp: OMEGA, coef: 62 }, ...Array.from({ length: 10 }, (_, i) => row(12 - i))], [{ exp: OMEGA, coef: 62 }]);
    let was = fronds.at(0, 0);
    for (let t = 0; t <= 1; t += 0.05) {
      const tall = fronds.at(t, 0);
      expect(tall).toBeLessThanOrEqual(was + 1e-9);
      if (t <= 0.75) expect(tall).toBeGreaterThan(fronds.at(t, 1));
      for (let k = 1; k < 10; k++) expect(fronds.at(t, k)).toBeGreaterThanOrEqual(fronds.at(t, k + 1) - 1e-9);
      was = tall;
    }
    expect(fronds.at(1, 0)).toBeCloseTo(1);
  });

  it("drains a large bare-head arch in lockstep from infinity and fans a full vanishing phantom on limit sweeps", () => {
    const fronds = new Fronds();
    const still = new Fronds();
    fronds.sweep([neck(0, 64)], []);
    still.rest([neck(0, 64)]);
    expect(drawn(fronds, 0).heads.length).toBe(drawn(still, 0).heads.length);
    const mid = drawn(fronds, 0.55);
    const frontSize = Math.max(...mid.heads.map((h) => h[3]));
    expect(frontSize).toBeGreaterThan(22);
    expect(drawn(fronds, 1).heads.length).toBe(0);
    expect(sweepEase(0)).toBe(0);
    expect(sweepEase(1)).toBe(1);
    expect(sweepEase(0.25) - sweepEase(0)).toBeLessThan(sweepEase(0.75) - sweepEase(0.5));
    expect(Math.abs(sweepEase(0.501) - sweepEase(0.499))).toBeLessThan(0.004);

    fronds.sweep([{ exp: OMEGA, coef: 62 }], [{ exp: OMEGA, coef: 61 }], 64);
    const peak = drawn(fronds, 0.42);
    const rootAngles = peak.lines.filter((l) => l[0] === 0 && l[1] === 0).map((l) => Math.atan2(-l[3], l[2]));
    expect(rootAngles.some((a) => a > 2.4)).toBe(true);
    expect(rootAngles.some((a) => a < 0.35)).toBe(true);
    expect(peak.bad).toBe(0);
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
