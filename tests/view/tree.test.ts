import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { fromInt } from "../../src/math/ordinal";
import { TreeBuf, buildNumber, buildOrd } from "../../src/view/tree";

function ends(buf: TreeBuf): { ends: number; heads: number } {
  const total = new Float64Array(buf.count);
  let ends = 0;
  let heads = 0;
  total[0] = 1;
  for (let i = 1; i < buf.count; i++) {
    total[i] = total[buf.parent[i]] * buf.times[i];
    if (buf.kids[i] > 0) continue;
    ends++;
    heads += total[i];
  }
  return { ends, heads };
}

describe("tree folding", () => {
  it("keeps small hydras exact", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 1234, 0, 10);
    expect(ends(buf)).toEqual({ ends: 14, heads: 14 });
    for (let i = 0; i < buf.count; i++) expect(buf.times[i]).toBe(1);
  });

  it("caps visible ends and conserves the head count", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 98765432, 0, 10);
    const { ends: shown, heads } = ends(buf);
    expect(shown).toBeLessThanOrEqual(VIEW.headCap);
    expect(heads).toBe(9 * 7 + 8 * 6 + 7 * 5 + 6 * 4 + 5 * 3 + 4 * 2 + 3 + 2);
  });

  it("counts every root head past the cap", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 9, 1000, 10);
    expect(ends(buf)).toEqual({ ends: 1, heads: 1009 });
    buildNumber(buf, 359, 40, 10);
    expect(ends(buf).heads).toBe(3 * 2 + 5 + 49);
  });

  it("shows the shape of one copy before repeating it", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 98765432, 0, 10);
    const first = buf.parent.indexOf(0, 1);
    expect(buf.times[first]).toBe(9);
    expect(buf.kids[first]).toBe(7);
  });

  it("keeps resting nodes apart", () => {
    const buf = new TreeBuf();
    for (const ord of [5, 1234, 98765432, 1e15]) {
      buildNumber(buf, ord, 0, 10);
      for (let i = 0; i < buf.count; i++) {
        for (let j = i + 1; j < buf.count; j++) {
          expect(Math.hypot(buf.x[i] - buf.x[j], buf.y[i] - buf.y[j])).toBeGreaterThanOrEqual(buf.radius[i] + buf.radius[j]);
        }
      }
    }
  });

  it("maps the duel focus onto a visible node", () => {
    const buf = new TreeBuf();
    buildOrd(buf, fromInt(98765432, 10), 9, false);
    expect(buf.focus).toBeGreaterThan(0);
    expect(buf.focus).toBeLessThan(buf.count);
  });
});
