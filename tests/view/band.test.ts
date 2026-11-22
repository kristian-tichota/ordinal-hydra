import { describe, expect, it } from "vitest";
import { Curve, Discs, hull, ray, stroke, strokeRows } from "../../src/view/band";

function fan(count: number, seed = 1): Discs {
  const d = new Discs(count + 2);
  d.add(0, 0, 26);
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    const a = -1.25 + (2.4 * i) / (count - 1);
    const ring = 120 + 180 * rand();
    d.add(Math.sin(a) * ring, -Math.cos(a) * ring, 20 + 15 * rand());
  }
  return d;
}

function supportGap(d: Discs, c: Curve): number {
  let worst = Infinity;
  for (let i = 0; i < c.count; i++) {
    const at = c.x[i] * c.nx[i] + c.y[i] * c.ny[i];
    for (let j = 0; j < d.count; j++) worst = Math.min(worst, at - (d.x[j] * c.nx[i] + d.y[j] * c.ny[i] + d.r[j]));
  }
  return worst;
}

function turns(c: Curve): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 1; i + 1 < c.count; i++) {
    const ax = c.x[i] - c.x[i - 1];
    const ay = c.y[i] - c.y[i - 1];
    const bx = c.x[i + 1] - c.x[i];
    const by = c.y[i + 1] - c.y[i];
    const t = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  return { min, max };
}

describe("band curves", () => {
  it("keeps every disc inside the exact and the soft hull", () => {
    for (let seed = 1; seed < 20; seed++) {
      const d = fan(24, seed);
      const c = new Curve(72);
      hull(d, -2, 2, 0, 72, c);
      expect(supportGap(d, c)).toBeGreaterThan(-1e-9);
      hull(d, -2, 2, 5, 72, c);
      const gap = supportGap(d, c);
      expect(gap).toBeGreaterThan(-1e-9);
      expect(gap).toBeLessThan(5 * Math.log(d.count) + 1e-9);
    }
  });

  it("turns the soft hull one way, at most two sample steps per vertex", () => {
    const d = fan(30, 7);
    const c = new Curve(72);
    hull(d, -2, 2, 5, 72, c);
    const { min, max } = turns(c);
    expect(min).toBeGreaterThan(0);
    expect(max).toBeLessThan((2 * 4) / 71);
  });

  it("barely moves when a vanishing head appears inside", () => {
    const d = fan(20, 3);
    const a = new Curve(72);
    const b = new Curve(72);
    hull(d, -2, 2, 5, 72, a);
    d.add(d.x[5] * 0.9, d.y[5] * 0.9, 0.5);
    hull(d, -2, 2, 5, 72, b);
    let moved = 0;
    for (let i = 0; i < 72; i++) moved = Math.max(moved, Math.hypot(a.x[i] - b.x[i], a.y[i] - b.y[i]));
    expect(moved).toBeLessThan(0.05);
  });

  it("finds the hull point on a ray from the root, even on a straight run", () => {
    const d = fan(16, 11);
    const hit = new Float64Array(3);
    for (const tau of [0, 5]) {
      let last = NaN;
      for (let theta = -1.2; theta <= 1.2; theta += 0.01) {
        ray(d, theta, tau, hit);
        expect(Math.atan2(hit[0], -hit[1])).toBeCloseTo(theta, 3);
        const reach = Math.hypot(hit[0], hit[1]);
        if (!Number.isNaN(last)) expect(Math.abs(reach - last)).toBeLessThan(10);
        last = reach;
      }
    }
  });

  it("draws the stroke outside the curve, within half a pixel", () => {
    const d = fan(12, 9);
    const c = new Curve(72);
    hull(d, -1.6, 1.4, 5, 72, c);
    const rows = strokeRows(72);
    const pos = new Float32Array(rows * 8);
    const uv = new Float32Array(rows * 8);
    const pixel = 0.7;
    stroke(c, 5, 0.6, pixel, pos, uv, new Float64Array(2));
    const cap = rows - 72;
    for (let i = 0; i < 72; i++) {
      for (let k = 0; k < 4; k++) {
        const p = (cap + i) * 8 + k * 2;
        expect((pos[p] - c.x[i]) * c.nx[i] + (pos[p + 1] - c.y[i]) * c.ny[i]).toBeGreaterThan(-pixel / 2 - 1e-4);
      }
      expect(uv[(cap + i) * 8 + 2]).toBeLessThanOrEqual(0.75 + 1e-6);
    }
  });
});
