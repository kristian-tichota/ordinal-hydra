import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { fromInt } from "../../src/math/ordinal";
import { TreeBuf, buildNumber, buildOrd } from "../../src/view/tree";

function ends(buf: TreeBuf): { ends: number; heads: number } {
  let ends = 0;
  let heads = 0;
  for (let i = 1; i < buf.count; i++) {
    if (buf.kids[i] > 0) continue;
    ends++;
    heads += Math.max(1, buf.heads[i]);
  }
  return { ends, heads };
}

describe("tree folding", () => {
  it("keeps small hydras exact", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 1234, 0, 10);
    expect(ends(buf)).toEqual({ ends: 14, heads: 14 });
    for (let i = 0; i < buf.count; i++) expect(buf.heads[i]).toBe(0);
  });

  it("caps visible ends and conserves the head count", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 98765432, 0, 10);
    const { ends: shown, heads } = ends(buf);
    expect(shown).toBeLessThanOrEqual(VIEW.headCap);
    expect(heads).toBe(9 * 7 + 8 * 6 + 7 * 5 + 6 * 4 + 5 * 3 + 4 * 2 + 3 + 2);
  });

  it("maps the duel focus onto a visible node", () => {
    const buf = new TreeBuf();
    buildOrd(buf, fromInt(98765432, 10), 9, false);
    expect(buf.focus).toBeGreaterThan(0);
    expect(buf.focus).toBeLessThan(buf.count);
  });
});
