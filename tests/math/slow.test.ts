import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { type Rules, type TermBattle, prepare } from "../../src/math/battle/core";
import { slow } from "../../src/math/battle/hardy";
import { strikeTerm } from "../../src/math/battle/term";
import * as Bu from "../../src/math/buchholz";
import { type Hy, cut, node, strip, termOf } from "../../src/math/cut";
import { bigText, setNotation } from "../../src/math/magnitude";
import { type Ord, evalAt, parseOrd } from "../../src/math/ordinal";
import { BHO, MARKS, PSI_START, psiTerm, verseTerm } from "../../src/math/psi";
import { OmegaNum } from "../../src/math/hyper";
import { cutLast, slowTerm } from "../../src/math/slow";
import { mkTerm } from "./battle/fighters";

const { big, psi, nat, add, mul, ZERO } = Bu;
const W = big(1);
const eps0 = psi(0, W);
const epsAt = (m: number): Bu.B => psi(0, mul(W, nat(m)));

/** Seeded generator for repeatable random hydras. */
function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), x | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Builds a random hydra with labels up to top below a plain root. */
function randomHydra(r: () => number, depth: number, top: number): Hy {
  const grow = (d: number): Hy[] => {
    const kids: Hy[] = [];
    const count = d >= depth ? 0 : Math.floor(r() * 3) + (d === 0 ? 1 : 0);
    for (let i = 0; i < count; i++) kids.push(node(d === 0 ? 0 : Math.floor(r() * (top + 1)), grow(d + 1)));
    return kids;
  };
  return node(0, grow(0));
}

/** Writes a term canonically. */
function text(b: Bu.B): string {
  return b.map((t) => `${t.v}(${text(t.a)})x${t.n}`).join(",");
}

/** Returns the chain from the root to its last head. */
function lastChain(root: Hy): Hy[] {
  const chain = [root];
  while (chain[chain.length - 1]!.kids.length > 0) {
    const at = chain[chain.length - 1]!;
    chain.push(at.kids[at.kids.length - 1]!);
  }
  return chain;
}

/** Counts root heads cut until death, each cut regrowing n copies; null past caps. */
function brute(root: Hy, n: number, steps = 20000, size = 4000): number | null {
  let count = 0;
  for (let i = 0; i < steps; i++) {
    const [rest, k] = strip(root);
    count += k;
    if (rest.kids.length === 0) return count;
    if (rest.size > size) return null;
    root = cut(lastChain(rest), n).stages.at(-1)!;
  }
  return null;
}

/** Converts a Cantor normal form to its Buchholz term. */
function cnfTerm(o: Ord): Bu.B {
  return o.map((t) => ({ v: 0, a: cnfTerm(t.exp), n: t.coef }));
}

const g = (b: Bu.B, n: number): number => {
  const x = slowTerm(b, n);
  expect(x).not.toBeNull();
  return x!.toNumber();
};

describe("last-head cut", () => {
  it("matches the hand-cut hydra on random labelled hydras", () => {
    const r = rng(7);
    let marked = 0;
    for (let i = 0; i < 400; i++) {
      const root = randomHydra(r, 5, 2);
      const last = root.kids[root.kids.length - 1];
      if (!last || last.kids.length === 0) continue;
      const lone = node(0, [last]);
      const chain = lastChain(lone);
      if (chain[chain.length - 1]!.label > 0) marked++;
      for (const n of [0, 1, 2, 3]) {
        const expected = termOf(cut(chain, n).stages.at(-1)!);
        expect(text(cutLast(termOf(lone)[0]!, n))).toBe(text(expected));
      }
    }
    expect(marked).toBeGreaterThan(80);
  });

  it("matches the Arena duel engine where its graft cap does not bind", () => {
    const r = rng(11);
    const rules: Rules = {};
    for (let i = 0; i < 300; i++) {
      const root = randomHydra(r, 4, 2);
      const last = root.kids[root.kids.length - 1];
      if (!last || last.kids.length === 0) continue;
      const term = termOf(node(0, [last]));
      for (const c of [1, 2, 3]) {
        const f = prepare(rules, mkTerm(term, 5, { kind: "const", c }));
        const b: TermBattle = { term, n: 5, regrew: 0, gain: 0, mark: null };
        expect(text(cutLast(term[0]!, c))).toBe(text(strikeTerm(b, rules, f, 1).term));
      }
    }
  });

  it("removes a bare root head", () => {
    expect(cutLast({ v: 0, a: ZERO, n: 1 }, 3)).toEqual(ZERO);
  });
});

describe("slow-growing count of a hydra", () => {
  it("equals the root heads cut in a played-out battle on random labelled hydras", () => {
    const r = rng(3);
    let played = 0;
    let labelled = 0;
    for (let i = 0; i < 900 && played < 260; i++) {
      const root = randomHydra(r, 4, 2);
      const term = termOf(root);
      for (const n of [1, 2, 3]) {
        const x = slowTerm(term, n);
        if (!x || x.gt(1500)) continue;
        const count = brute(root, n);
        if (count === null) continue;
        expect(x.toNumber()).toBe(count);
        played++;
        if (Bu.topLabel(term) > 0) labelled++;
      }
    }
    expect(played).toBeGreaterThanOrEqual(260);
    expect(labelled).toBeGreaterThan(100);
  });

  it("evaluates a plain hydra with ω replaced by n", () => {
    const r = rng(5);
    const forms = ["w^w^2*2+w^3+5", "w^(w+1)*2+w*3+1", "w^w^w", "w^(w^2*2+w+2)+w^w*4+7", "w^(w^(w+1))+w^2"];
    for (let i = 0; i < 40; i++) forms.push(`w^(w*${1 + Math.floor(r() * 3)}+${Math.floor(r() * 3)})*${1 + Math.floor(r() * 4)}+w^${Math.floor(r() * 4)}*${1 + Math.floor(r() * 5)}+${Math.floor(r() * 9)}`);
    for (const f of forms) {
      const o = parseOrd(f);
      for (const n of [1, 2, 3, 4, 7, 10]) {
        const x = slowTerm(cnfTerm(o), n)!;
        expect(x.eq(slow(o, n))).toBe(true);
        const v = evalAt(o, n);
        if (v < 2 ** 53) expect(x.toNumber()).toBe(v);
      }
    }
  });

  it("gives the tower n↑↑(n+1) at ψ(Ω)", () => {
    expect(g(eps0, 1)).toBe(1);
    expect(g(eps0, 2)).toBe(16);
    const x = slowTerm(eps0, 3)!;
    expect(x.log10().log10().toNumber()).toBeCloseTo(Math.log10(3 ** 27 * Math.log10(3)), 12);
    expect(bigText(x)).toBe("10^10^12.6");
  });

  it("is exact while the count fits a double", () => {
    const exact = (b: Bu.B, n: number, v: bigint): void => expect(BigInt(g(b, n))).toBe(v);
    exact(add(eps0, nat(5)), 2, 21n);
    exact(mul(eps0, nat(3)), 2, 48n);
    exact(psi(0, add(W, nat(1))), 2, 32n);
    exact(psi(0, add(W, nat(2))), 2, 64n);
    exact(psi(0, add(W, psi(0, nat(1)))), 2, 16n * 2n ** 2n);
    exact(psi(0, psi(0, psi(0, nat(1)))), 3, 3n ** 27n);
    exact(add(psi(0, psi(0, nat(3))), nat(4)), 3, 3n ** 27n + 4n);
    exact(psi(0, psi(1, ZERO).concat(nat(2))), 2, 64n);
  });

  it("follows the ε recursion for ψ(Ωm): each step stacks n+1 copies of the step before", () => {
    for (const n of [2, 3]) {
      let prev = slowTerm(eps0, n)!;
      for (let m = 2; m <= 12; m++) {
        let inner = new Decimal(1);
        for (let k = 0; k < n; k++) inner = prev.mul(Decimal.pow(n, inner));
        const step = prev.mul(Decimal.pow(n, inner));
        const x = slowTerm(epsAt(m), n)!;
        expect(x.slog(10).toNumber()).toBeCloseTo(step.slog(10).toNumber(), 9);
        prev = x;
      }
    }
    const two = slowTerm(epsAt(2), 2)!;
    expect(two.log10().toNumber() / (Math.log10(16) + 16 * 2 ** 32 * Math.log10(2))).toBeCloseTo(1, 12);
  });

  it("keeps G along the fundamental sequence: G(α) = G(α[n]) at limits, G(α+1) = G(α)+1", () => {
    for (const n of [2, 3]) {
      expect(slowTerm(psi(0, psi(1, nat(1))), n)!.eq(slowTerm(epsAt(n), n)!)).toBe(true);
      expect(slowTerm(psi(0, psi(1, psi(0, nat(1)))), n)!.eq(slowTerm(psi(0, psi(1, nat(n))), n)!)).toBe(true);
    }
    const r = rng(9);
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const term = termOf(randomHydra(r, 3, 2));
      const lead = term[0];
      if (!lead || lead.a.length === 0) continue;
      for (const n of [2, 3]) {
        const x = slowTerm([{ ...lead, n: 1 }], n);
        if (!x || !x.lt(2 ** 50)) continue;
        expect(slowTerm(cutLast(lead, n), n)!.eq(x)).toBe(true);
        expect(slowTerm(add([{ ...lead, n: 1 }], nat(1)), n)!.toNumber()).toBe(x.toNumber() + 1);
        expect(slowTerm([{ ...lead, n: 3 }], n)!.toNumber()).toBe(x.toNumber() * 3);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it("returns null past its reach or for a hydra without a countable ordinal, and fails fast", () => {
    const deep = [W, psi(0, psi(1, psi(1, W))), psiTerm(BHO), psiTerm(BHO * 3), verseTerm(new OmegaNum(1e12)), psi(0, psi(1, psi(0, psi(0, nat(2))))), psi(0, mul(psi(1, W), psi(0, W)))];
    for (const b of deep) {
      const start = performance.now();
      expect(slowTerm(b, 3)).toBeNull();
      expect(performance.now() - start).toBeLessThan(60);
      const again = performance.now();
      expect(slowTerm(b, 3)).toBeNull();
      expect(performance.now() - again).toBeLessThan(2);
    }
    expect(slowTerm(eps0, 0)).toBeNull();
    expect(slowTerm(eps0, 2.5)).toBeNull();
    expect(slowTerm(ZERO, 3)!.toNumber()).toBe(0);
  });

  it("stays finite, positive, and quick across every ψ mark of the main game", () => {
    const start = performance.now();
    let shown = 0;
    for (let k = 0; k < MARKS.length; k++) {
      for (const f of [1, 1.26, 1.6, 2.2, 2.9]) {
        const x = slowTerm(psiTerm(PSI_START * 3 ** k * f), 3);
        if (x === null) continue;
        expect(x.isFinite() && x.gt(0)).toBe(true);
        shown++;
      }
    }
    for (let k = 0; k < 120; k++) expect(slowTerm(psiTerm(BHO * (1 + k / 3)), 3)).toBeNull();
    expect(shown).toBeGreaterThanOrEqual(3);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("reads the Incrementyverse ordinal from ψ(0) on", () => {
    const at = (x: number): string => {
      const v = slowTerm(verseTerm(new OmegaNum(x)), 3);
      return v ? bigText(v) : "-";
    };
    expect([0, 3, 4, 8, 12].map(at)).toEqual(["1", "1", "3", "9", "10^10^12.6"]);
    expect(at(27)).toBe(bigText(slowTerm(epsAt(2), 3)!));
    expect(slowTerm(verseTerm(new OmegaNum(Infinity)), 3)).toBeNull();
  });

  it("formats by the chosen notation", () => {
    setNotation(1);
    expect(bigText(slowTerm(psi(0, psi(0, psi(0, nat(1)))), 3)!)).toBe("7.63×10^12");
    setNotation(0);
    expect(bigText(slowTerm(psi(0, psi(0, psi(0, nat(1)))), 3)!)).toBe("7,625,597,484,987");
  });
});
