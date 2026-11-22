import { describe, expect, it } from "vitest";
import Decimal from "break_eternity.js";
import { VIEW } from "../../src/config";
import { type Battle, type TermBattle, strike, strikeTerm } from "../../src/math/battle";
import { fromInt } from "../../src/math/ordinal";
import { PSI_START, cappedTree, psiTerm } from "../../src/math/psi";
import { DYING, SLOTS, Slots } from "../../src/view/slots";
import { TreeBuf, buildNumber, buildOrd, buildPsi } from "../../src/view/tree";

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

  it("shows one root run as a counted head on request and enlarges a head with its count", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 107, 5, 10, 0);
    expect(ends(buf)).toEqual({ ends: 3, heads: 14 });
    const small = buf.radius[buf.count - 1];
    buildNumber(buf, 107, 5e8, 10, 0);
    expect(buf.radius[buf.count - 1]).toBeGreaterThan(small * 1.2);
    buildNumber(buf, 107, 5, 10);
    expect(ends(buf)).toEqual({ ends: 14, heads: 14 });
    buildNumber(buf, 2700, 0, 10, 2);
    expect(ends(buf)).toEqual({ ends: 8, heads: 20 });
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

  it("keeps the cut head itself visible in a hydra far past the cap", () => {
    let b: TermBattle = { term: psiTerm(PSI_START), n: 3, regrew: 0, gain: 0, mark: null };
    for (let i = 0; i < 120; i++) b = strikeTerm(b, {}, { kind: "lin" }, 3, 1);
    const buf = new TreeBuf();
    buildPsi(buf, cappedTree(b.term, VIEW.maxNodes - 1, false), false);
    expect(buf.kids[buf.focus]).toBe(0);
    expect(buf.depth[buf.focus]).toBeGreaterThan(1);
    expect(buf.times[buf.focus]).toBeLessThanOrEqual(3);
  });
});

function rootKeys(buf: TreeBuf): number[] {
  const keys: number[] = [];
  for (let i = 1; i < buf.count; i++) if (buf.parent[i] === 0) keys.push(buf.key[i]);
  return keys;
}

describe("head placement", () => {
  it("keeps older heads and grows each new one at a varying spot in its run", () => {
    const buf = new TreeBuf();
    let last: number[] = [];
    const spots = new Set<number>();
    for (let n = 1; n <= 16; n++) {
      buildNumber(buf, n, 0, 100);
      const keys = rootKeys(buf);
      for (const k of last) expect(keys).toContain(k);
      spots.add(keys.findIndex((k) => !last.includes(k)));
      last = keys;
    }
    expect(spots.size).toBeGreaterThan(4);
  });

  it("fuses the heads a carry removes into the new head only when asked", () => {
    for (const fuse of [true, false]) {
      const buf = new TreeBuf();
      const slots = new Slots();
      buildNumber(buf, 8, 0, 3);
      slots.match(buf, fuse);
      buildNumber(buf, 9, 0, 3);
      slots.match(buf, fuse);
      let dying = 0;
      let fused = 0;
      for (let s = 0; s < SLOTS; s++) {
        if (slots.state[s] !== DYING) continue;
        dying++;
        if (slots.into[s] >= 0) fused++;
      }
      expect(dying).toBeGreaterThan(2);
      expect(fused).toBe(fuse ? dying : 0);
    }
  });

  it("cuts the head that the next frame drops", () => {
    for (const volley of [false, true]) {
      const buf = new TreeBuf();
      let b: Battle = { ord: fromInt(59, 4), n: new Decimal(2), regrew: 0, gain: new Decimal(0), mark: null };
      for (let blow = 0; blow < 6; blow++) {
        buildOrd(buf, b.ord, 12, volley);
        const cut = buf.key[buf.focus];
        b = strike(b, volley ? { volley } : {}, { kind: "lin" }, 2, 1);
        buildOrd(buf, b.ord, 12, volley);
        expect(Array.from(buf.key.subarray(0, buf.count))).not.toContain(cut);
      }
    }
  });
});
