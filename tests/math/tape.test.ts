import { describe, expect, it } from "vitest";
import { type X, type XP, ONE, ZERO, big, cmp, cmpP, nat, normal, omega, psi } from "../../src/math/extended";
import { ceiling, cells, nextEntry, onTape, prevEntry } from "../../src/math/tape";

const PRINCIPALS = new Map<number, XP[]>();
const SUMS = new Map<string, X[]>();

function principals(z: number): XP[] {
  let hit = PRINCIPALS.get(z);
  if (hit) return hit;
  hit = [];
  for (let ls = 0; ls < z; ls++) for (const l of sums(ls, true)) for (const a of sums(z - 1 - ls, false)) hit.push(psi(l, a));
  PRINCIPALS.set(z, hit);
  return hit;
}

function sums(z: number, countable: boolean): X[] {
  if (z === 0) return [ZERO];
  const key = `${z}${countable}`;
  let hit = SUMS.get(key);
  if (hit) return hit;
  const pool: { p: XP; size: number }[] = [];
  for (let k = 1; k <= z; k++) for (const p of principals(k)) if (!countable || p.l.length === 0) pool.push({ p, size: k });
  pool.sort((x, y) => cmpP(y.p, x.p));
  const out: X[] = [];
  const acc: XP[] = [];
  const fill = (left: number, from: number): void => {
    if (left === 0) out.push(acc.slice());
    else
      for (let j = from; j < pool.length; j++) {
        if (pool[j].size > left) continue;
        acc.push(pool[j].p);
        fill(left - pool[j].size, j);
        acc.pop();
      }
  };
  fill(z, 0);
  SUMS.set(key, (hit = out));
  return hit;
}

const TAPES = new Map<number, X[]>();

function reference(s: number): X[] {
  let hit = TAPES.get(s);
  if (!hit) {
    hit = [];
    for (let z = 1; z <= s; z++) for (const t of sums(z, true)) if (normal(t)) hit.push(t);
    hit.sort(cmp);
    TAPES.set(s, hit);
  }
  return hit;
}

function above(list: X[], t: X): X | null {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(list[mid], t) > 0) hi = mid;
    else lo = mid + 1;
  }
  return list[lo] ?? null;
}

function below(list: X[], t: X): X | null {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(list[mid], t) < 0) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 ? list[lo - 1] : null;
}

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function term(r: () => number, budget: number, labels: number): X {
  const out: XP[] = [];
  let left = budget;
  while (left > 0 && r() < 0.6) {
    left--;
    const ls = r() < labels ? Math.floor(r() * (left + 1) * 0.6) : 0;
    const l = term(r, ls, labels * 0.5);
    const a = term(r, left - cells(l), Math.min(1, labels + 0.2));
    left -= cells(l) + cells(a);
    out.push(psi(l, a));
  }
  return out;
}

function mutate(r: () => number, t: X): X {
  if (t.length === 0 || r() < 0.25) return term(r, 1 + Math.floor(r() * 4), 0.3);
  const i = Math.floor(r() * t.length);
  const p = t[i];
  const q = r() < 0.3 ? psi(mutate(r, p.l), p.a) : psi(p.l, mutate(r, p.a));
  return [...t.slice(0, i), q, ...t.slice(i + 1)];
}

const ABOVE: X = [psi(ONE, ZERO)];

describe("label tape", () => {
  it("walks every L(s) up with nextEntry and back down with prevEntry", () => {
    for (let s = 1; s <= 10; s++) {
      const list = reference(s);
      const up: X[] = [];
      for (let t = nextEntry(s, ZERO); t; t = nextEntry(s, t)) up.push(t);
      expect(up).toEqual(list);
      const down: X[] = [];
      for (let t = prevEntry(s, ABOVE); t; t = prevEntry(s, t)) down.push(t);
      expect(down.reverse()).toEqual(list);
      expect([prevEntry(s, list[0]), nextEntry(s, list[list.length - 1])]).toEqual([null, null]);
    }
  });

  it("matches the tape sizes and membership", () => {
    expect([4, 5, 6, 7, 8, 9, 10].map((s) => reference(s).length)).toEqual([22, 64, 198, 639, 2135, 7329, 25700]);
    const own = new Set(reference(9).map((t) => JSON.stringify(t)));
    for (const t of reference(10)) expect(onTape(9, t)).toBe(own.has(JSON.stringify(t)));
    const walked = [11, 12].map((s) => {
      let n = 0;
      for (let t = nextEntry(s, ZERO); t; t = nextEntry(s, t)) n++;
      return n;
    });
    expect(walked).toEqual([91680, 331819]);
  });

  it("gives the ceiling by its closed form", () => {
    for (let s = 1; s <= 10; s++) expect(ceiling(s)).toEqual(reference(s)[reference(s).length - 1]);
    for (let s = 2; s <= 24; s++) {
      const c = ceiling(s);
      expect([cells(c), onTape(s, c), nextEntry(s, c), prevEntry(s, ABOVE)]).toEqual([s, true, null, c]);
    }
  });

  it("agrees with binary search on terms off the tape, non-normal, oversized, or between entries", () => {
    const r = random(7);
    let checked = 0;
    for (let s = 3; s <= 10; s++) {
      const list = reference(s);
      const near = reference(Math.min(10, s + 2));
      const probes: X[] = [ZERO, ABOVE, omega, nat(s + 3), big(ONE), [psi(ZERO, big(nat(2))), ...nat(2)]];
      for (let i = 0; i < 300; i++) {
        const pick = list[Math.floor(r() * list.length)];
        const far = near[Math.floor(r() * near.length)];
        probes.push(term(r, Math.floor(r() * (s + 4)) + 1, 0.4), far, [...pick, ...ONE], pick.slice(0, -1));
        probes.push(mutate(r, pick), mutate(r, far), [...far].reverse());
      }
      for (const t of probes) {
        expect(nextEntry(s, t)).toEqual(above(list, t));
        expect(prevEntry(s, t)).toEqual(below(list, t));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10000);
  });

  it("steps through long tapes in order", () => {
    for (const s of [14, 20, 24]) {
      let t: X = omega;
      for (let i = 0; i < 2000; i++) {
        const next = nextEntry(s, t);
        expect(next !== null && onTape(s, next) && cmp(next, t) > 0).toBe(true);
        expect(prevEntry(s, next as X)).toEqual(t);
        t = next as X;
      }
    }
  });
});
