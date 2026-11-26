import { describe, expect, it } from "vitest";
import { type Ord, type Term, fromInt, fund, natSum } from "../../src/math/ordinal";
import { CUT, DRAIN, Fronds, KEEP } from "../../src/view/frond";
import { TreeBuf } from "../../src/view/tree";

const neck = (heads: number, coef: number): Term => ({ exp: heads ? [{ exp: [], coef: heads }] : [], coef });

function kids(buf: TreeBuf, p: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < buf.count; i++) if (buf.parent[i] === p) out.push(i);
  return out;
}

describe("frond hydra", () => {
  it("queues a run behind the copy that is cut next, each copy smaller than the one before", () => {
    const buf = new TreeBuf();
    new Fronds().build(buf, [neck(2, 1), neck(1, 40), neck(0, 3)], false);
    const root = kids(buf, 0);
    const run = root.filter((i) => buf.kids[i] === 1 || (buf.kids[i] === 0 && buf.radius[i] < 6));
    expect(root.length).toBeLessThan(40);
    expect(run.length).toBeGreaterThan(6);
    for (let k = 1; k < run.length; k++) expect(Math.hypot(buf.x[run[k]], buf.y[run[k]])).toBeLessThan(Math.hypot(buf.x[run[k - 1]], buf.y[run[k - 1]]));
    expect(buf.kids[buf.focus]).toBe(0);
    expect(buf.parent[buf.focus]).toBe(0);
  });

  it("keeps the cut neck as a copy of the run it regrows into, and starts the other copies on it", () => {
    const buf = new TreeBuf();
    const fronds = new Fronds();
    const before: Ord = fromInt(200, 10);
    fronds.build(buf, before, false);
    const cut = buf.parent[buf.focus];
    const cutKey = buf.key[cut];
    const kept = kids(buf, 0).filter((i) => i !== cut).map((i) => buf.key[i]);
    const after = natSum(before.slice(0, -1), [...(before[before.length - 1].coef > 1 ? [{ exp: before[before.length - 1].exp, coef: before[before.length - 1].coef - 1 }] : []), ...fund([{ exp: before[before.length - 1].exp, coef: 1 }], 5)]);
    fronds.build(buf, after, false, CUT, 1);
    const root = kids(buf, 0);
    const carrier = root.find((i) => buf.key[i] === cutKey)!;
    expect(carrier).toBeGreaterThan(0);
    expect(kids(buf, carrier).length).toBe(1);
    for (const k of kept) expect(root.some((i) => buf.key[i] === k)).toBe(true);
    const fresh = root.filter((i) => fronds.src[i] === carrier);
    expect(fresh.length).toBe(4);
  });

  it("moves a draining run forward and holds root runs in place while a chain steps down", () => {
    const buf = new TreeBuf();
    const fronds = new Fronds();
    fronds.build(buf, [neck(0, 9)], false);
    const keys = kids(buf, 0).map((i) => buf.key[i]);
    fronds.build(buf, [neck(0, 7)], false, DRAIN, 2);
    const left = kids(buf, 0).map((i) => buf.key[i]);
    expect(left.length).toBe(7);
    expect(left.slice(0, keys.length - 2)).toEqual(keys.slice(2));
    fronds.build(buf, [neck(9, 3), neck(8, 4)], false);
    const front = kids(buf, 0).map((i) => buf.key[i]);
    fronds.build(buf, [neck(9, 3), neck(8, 3), neck(7, 4)], false, KEEP);
    const now = kids(buf, 0).map((i) => buf.key[i]);
    expect(now.slice(-4)).toEqual(front.slice(-4));
  });
});
