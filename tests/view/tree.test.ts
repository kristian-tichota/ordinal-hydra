import { describe, expect, it } from "vitest";
import Decimal from "break_eternity.js";
import { VIEW } from "../../src/config";
import { type Battle, type TermBattle, strike, strikeTerm } from "../../src/math/battle";
import { fromInt } from "../../src/math/ordinal";
import { PSI_START, cappedTree, psiTerm, psiTree } from "../../src/math/psi";
import { Camera } from "../../src/view/camera";
import { Lineage } from "../../src/view/lineage";
import { Motion } from "../../src/view/motion";
import { DYING, FREE, LIVE, SLOTS, Slots } from "../../src/view/slots";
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

  it("caps visible ends, conserves the head count, and flags ends that hide a subtree", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 98765432, 0, 10);
    const { ends: shown, heads } = ends(buf);
    expect(shown).toBeLessThanOrEqual(VIEW.headCap);
    expect(heads).toBe(9 * 7 + 8 * 6 + 7 * 5 + 6 * 4 + 5 * 3 + 4 * 2 + 3 + 2);
    buildNumber(buf, 2 ** 40 - 1, 0, 2);
    let stubs = 0;
    for (let i = 0; i < buf.count; i++) if (buf.stub[i]) stubs += buf.kids[i] === 0 ? 1 : NaN;
    expect(stubs).toBeGreaterThan(0);
  });

  it("counts every root head past the cap", () => {
    const buf = new TreeBuf();
    buildNumber(buf, 9, 1000, 10);
    expect(ends(buf)).toEqual({ ends: 1, heads: 1009 });
    expect(buf.stub.subarray(0, buf.count).every((v) => v === 0)).toBe(true);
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
    const tf = { ord: [], term: b.term, label: "", n0: 3, rawN0: 3, regrowth: { kind: "lin" } as const, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
    for (let i = 0; i < 120; i++) b = strikeTerm(b, {}, tf, 1);
    const buf = new TreeBuf();
    buildPsi(buf, cappedTree(b.term, VIEW.maxNodes - 1, false), false);
    expect(buf.kids[buf.focus]).toBe(0);
    expect(buf.depth[buf.focus]).toBeGreaterThan(1);
    expect(buf.times[buf.focus]).toBeLessThanOrEqual(3);
  });

  it("keeps a ψ hydra's stalk and necks while its tail grows or is cut", () => {
    const nested = (ks: number[]) => ks.reduce((a, k) => a + PSI_START * 3 ** k, 0);
    const buf = new TreeBuf();
    const keys = () => Array.from(buf.key.subarray(1, buf.count));
    buildPsi(buf, psiTree(nested([20, 16, 12, 8, 5, 2])));
    const before = keys();
    buildPsi(buf, psiTree(nested([20, 16, 12, 8, 5, 3])));
    const after = keys();
    expect(after[0]).toBe(before[0]);
    expect(after.filter((k) => before.includes(k)).length).toBeGreaterThan(0.8 * after.length);

    let b: TermBattle = { term: psiTerm(nested([20, 16, 12])), n: 3, regrew: 0, gain: 0, mark: null };
    buildPsi(buf, cappedTree(b.term, VIEW.maxNodes - 1, false), false);
    const cut = buf.key[buf.focus];
    const parent = buf.key[buf.parent[buf.focus]];
    b = strikeTerm(b, {}, { ord: [], term: b.term, label: "", n0: 3, rawN0: 3, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false }, 1);
    buildPsi(buf, cappedTree(b.term, VIEW.maxNodes - 1, false), false);
    expect(keys()).not.toContain(cut);
    expect(keys()).toContain(parent);
  });

  it("expands huge duel multipliers within headCap while conserving head count", () => {
    const buf = new TreeBuf();
    const ord = [
      { exp: [{ exp: [{ exp: [], coef: 1 }], coef: 1 }], coef: 1000 },
      { exp: [{ exp: [], coef: 1 }], coef: 500 },
    ];
    buildOrd(buf, ord, 12, false);
    const stats = ends(buf);
    expect(stats.ends).toBeGreaterThan(8);
    expect(stats.ends).toBeLessThanOrEqual(VIEW.headCap);
    expect(stats.heads).toBe(1500);
    expect(buf.times[buf.focus]).toBe(1);
    for (let i = 0; i < buf.count; i++) {
      for (let j = i + 1; j < buf.count; j++) {
        expect(Math.hypot(buf.x[i] - buf.x[j], buf.y[i] - buf.y[j])).toBeGreaterThanOrEqual(buf.radius[i] + buf.radius[j] - 1e-4);
      }
    }
    const cutKey = buf.key[buf.focus];
    buildOrd(buf, [ord[0], { exp: ord[1].exp, coef: 499 }], 12, false);
    expect(Array.from(buf.key.subarray(0, buf.count))).not.toContain(cutKey);
  });

  it("distinguishes compact subtrees by descendant copy counts and keeps the duel focus leaf drawn", () => {
    const buf = new TreeBuf();
    buildOrd(buf, fromInt(3 ** 26 - 1, 3), 12, false);
    expect(buf.kids[buf.focus]).toBe(0);
    expect(buf.times[buf.focus]).toBe(1);

    const tall = [{ exp: [{ exp: [{ exp: [], coef: 1 }], coef: 1 }, { exp: [], coef: 1e10 }], coef: 1 }];
    buildOrd(buf, tall, 12, false);
    expect(buf.kids[buf.focus]).toBe(0);
    expect(buf.times[buf.focus]).toBe(1);
    const keyBefore = buf.key[buf.focus];
    const tallNext = [{ exp: [{ exp: [{ exp: [], coef: 1 }], coef: 1 }, { exp: [], coef: 1e10 - 1 }], coef: 1 }];
    buildOrd(buf, tallNext, 12, false);
    expect(buf.key[buf.focus]).not.toBe(keyBefore);

    const a = [{ exp: [{ exp: [], coef: 2 }], coef: 2 }];
    const b = [{ exp: [{ exp: [], coef: 2 }], coef: 1 }, { exp: [{ exp: [], coef: 1 }], coef: 1 }];
    buildOrd(buf, a, 1, false);
    const aHeads = ends(buf).heads;
    buildOrd(buf, b, 1, false);
    expect(ends(buf).heads).toBe(3);
    expect(aHeads).toBe(4);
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
        b = strike(b, volley ? { volley } : {}, { ord: b.ord, term: null, label: "", n0: 2, rawN0: 2, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: volley, pulse: false }, 1);
        buildOrd(buf, b.ord, 12, volley);
        expect(Array.from(buf.key.subarray(0, buf.count))).not.toContain(cut);
      }
    }
  });

  it("keeps every uncut node of a duel frame, drops the cut head, and splits copies off the shortened neck", () => {
    const buf = new TreeBuf();
    const line = new Lineage();
    const slots = new Slots();
    const ord = fromInt(32, 4);
    const fighter = { ord, term: null, label: "", n0: 3, rawN0: 3, regrowth: { kind: "const", c: 3 } as const, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
    buildOrd(buf, ord, 12, false);
    line.carry(buf, -1);
    slots.match(buf, false, line);
    const before = new Set(buf.key.subarray(0, buf.count));
    const cut = buf.focus;
    const cutKey = buf.key[cut];
    const next = strike({ ord, n: new Decimal(3), regrew: 0, gain: new Decimal(0), mark: null }, {}, fighter, 1);
    buildOrd(buf, next.ord, 12, false);
    line.carry(buf, cut);
    slots.match(buf, false, line);
    const keys = Array.from(buf.key.subarray(0, buf.count));
    expect(keys.filter((k) => before.has(k))).toHaveLength(before.size - 1);
    expect(keys).not.toContain(cutKey);
    const born = keys.map((k, i) => (before.has(k) ? -1 : i)).filter((i) => i > 0);
    expect(born).toHaveLength(4);
    for (const i of born) {
      const src = line.src[i];
      expect(before.has(buf.key[src])).toBe(true);
      expect(slots.x[slots.slotOf[i]]).toBe(slots.x[slots.slotOf[src]]);
      expect(slots.len[slots.slotOf[i]]).toBe(slots.len[slots.slotOf[src]]);
    }
    let falling = 0;
    for (let s = 0; s < SLOTS; s++) if (slots.state[s] === DYING && slots.falling[s] === 1) falling++;
    expect(falling).toBe(1);
  });

  it("preserves later sibling-run keys when an earlier run grows or is cut by Volley", () => {
    const buf = new TreeBuf();
    buildOrd(buf, fromInt(3 * 16 + 2 * 4 + 3, 4), 12, true);
    const leafKeys = (b: TreeBuf): number[] => {
      const out: number[] = [];
      for (let i = 1; i < b.count; i++) if (b.parent[i] === 0 && b.kids[i] === 0) out.push(b.key[i]);
      return out;
    };
    const before = leafKeys(buf);
    const ord = fromInt(3 * 16 + 2 * 4 + 3, 4);
    const next = strike({ ord, n: new Decimal(2), regrew: 0, gain: new Decimal(0), mark: null }, { volley: true }, { ord, term: null, label: "", n0: 2, rawN0: 2, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: true, pulse: false }, 1);
    buildOrd(buf, next.ord, 12, true);
    expect(leafKeys(buf)).toEqual(before);
  });

  it("keeps staggered head rows stable without overlap as siblings grow", () => {
    const buf = new TreeBuf();
    const radii = new Map<number, number>();
    for (let n = 6; n <= 14; n++) {
      buildNumber(buf, n, 0, 100);
      for (let i = 1; i < buf.count; i++) {
        for (let j = i + 1; j < buf.count; j++) {
          expect(Math.hypot(buf.x[i] - buf.x[j], buf.y[i] - buf.y[j])).toBeGreaterThanOrEqual(buf.radius[i] + buf.radius[j] - 1e-4);
        }
        const r = Math.hypot(buf.x[i], buf.y[i]);
        const prev = radii.get(buf.key[i]);
        if (prev !== undefined) expect(Math.abs(r - prev)).toBeLessThan(15);
        radii.set(buf.key[i], r);
      }
    }
  });

  it("retains dying parent knots until their dying child heads finish shrinking", () => {
    const buf = new TreeBuf();
    const slots = new Slots();
    const motion = new Motion();
    const lean = new Float64Array(SLOTS);
    const reach = new Float32Array(SLOTS);
    buildNumber(buf, 10, 0, 10);
    slots.match(buf, false);
    for (let f = 0; f < 60; f++) motion.step(slots, 1 / 60, f / 60, lean, reach);
    let knot = -1;
    let head = -1;
    for (let s = 0; s < SLOTS; s++) {
      if (slots.state[s] !== LIVE || slots.parent[s] < 0) continue;
      if (slots.leaf[s]) head = s;
      else knot = s;
    }
    buildNumber(buf, 0, 0, 10);
    slots.match(buf, false);
    for (let f = 0; f < 40; f++) {
      motion.step(slots, 1 / 60, 1 + f / 60, lean, reach);
      if (slots.state[head] === DYING) expect(slots.state[knot]).not.toBe(FREE);
    }
    expect(slots.state[head]).toBe(FREE);
    expect(slots.state[knot]).toBe(FREE);
  });

  it("fuses removed heads into the nearest new node rather than the leftmost", () => {
    const buf = new TreeBuf();
    const slots = new Slots();
    const motion = new Motion();
    const lean = new Float64Array(SLOTS);
    const reach = new Float32Array(SLOTS);
    buildNumber(buf, 109, 0, 10);
    slots.match(buf, true);
    for (let f = 0; f < 60; f++) motion.step(slots, 1 / 60, f / 60, lean, reach);
    const oldKeys = new Set(Array.from(buf.key.subarray(0, buf.count)));
    buildNumber(buf, 210, 0, 10);
    slots.match(buf, true);
    const candTips: number[] = [];
    for (let i = 1; i < buf.count; i++) {
      if (buf.parent[i] !== 0 || oldKeys.has(buf.key[i])) continue;
      let j = i;
      for (let k = i + 1; k < buf.count; k++) if (buf.parent[k] === j) { j = k; break; }
      candTips.push(slots.slotOf[j]);
    }
    expect(candTips.length).toBe(2);
    const rightTip = slots.restX[candTips[0]] > slots.restX[candTips[1]] ? candTips[0] : candTips[1];
    let toRight = 0;
    let dying = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (slots.state[s] !== DYING) continue;
      dying++;
      const chosen = slots.into[s];
      expect(candTips).toContain(chosen);
      if (chosen === rightTip) toRight++;
      const chosenD = Math.hypot(slots.restX[chosen] - slots.x[s], slots.restY[chosen] - slots.y[s]);
      for (const t of candTips) {
        const d = Math.hypot(slots.restX[t] - slots.x[s], slots.restY[t] - slots.y[s]);
        expect(chosenD).toBeLessThanOrEqual(d + 1e-3);
      }
    }
    expect(dying).toBeGreaterThan(0);
    expect(toRight).toBeGreaterThan(0);
  });

  it("never overshoots scale when camera target moves ahead of high zoom momentum", () => {
    const cam = new Camera();
    const dummy = { position: { set: () => undefined }, scale: { set: () => undefined } } as unknown as Parameters<Camera["step"]>[1];
    cam.setViewport(0, 0, 800, 600);
    cam.frame(-100, 100, -150);
    cam.frame(-600, 600, -700);
    for (let i = 0; i < 12; i++) cam.step(1 / 60, dummy);
    expect(cam.scale).toBeGreaterThan(0.95);
    cam.setViewport(0, 0, 1200, 900);
    const floor = cam.targetScale;
    expect(floor).toBeLessThan(cam.scale);
    for (let i = 0; i < 120; i++) {
      cam.step(1 / 60, dummy);
      expect(cam.scale).toBeGreaterThanOrEqual(floor - 1e-6);
    }
  });

  it("scales fan spread and neck reach for Challenge motion modifiers", () => {
    const sample = (mod: { fanScale: number; lenScale: number; droopBias: number; swayScale: number }): { spanX: number; topY: number } => {
      const buf = new TreeBuf();
      buildNumber(buf, 2543, 0, 10);
      const slots = new Slots();
      const motion = new Motion();
      const lean = new Float64Array(SLOTS);
      const reach = new Float32Array(SLOTS);
      slots.match(buf, false);
      for (let f = 0; f < 90; f++) motion.step(slots, 1 / 60, f / 60, lean, reach, undefined, mod);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      for (let s = 0; s < SLOTS; s++) {
        if (slots.state[s] !== LIVE) continue;
        minX = Math.min(minX, slots.x[s]);
        maxX = Math.max(maxX, slots.x[s]);
        minY = Math.min(minY, slots.y[s]);
      }
      return { spanX: maxX - minX, topY: -minY };
    };
    const plain = sample({ fanScale: 1, lenScale: 1, droopBias: 0, swayScale: 1 });
    const tight = sample({ fanScale: 0.95, lenScale: 0.92, droopBias: 0, swayScale: 0.35 });
    const capped = sample({ fanScale: 1, lenScale: 0.78, droopBias: 0, swayScale: 1 });
    expect(tight.spanX).toBeLessThan(plain.spanX);
    expect(capped.topY).toBeLessThan(plain.topY);
  });
});
