import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { BHO, PSI_START, psiTree, realLog, storedOf } from "../../src/math/psi";
import { TreeBuf, buildNumber, buildPsi } from "../../src/view/tree";

type Build = [label: string, build: (buf: TreeBuf) => void];

function heads(buf: TreeBuf): number {
  const total = new Float64Array(buf.count);
  let sum = 0;
  total[0] = 1;
  for (let i = 1; i < buf.count; i++) {
    total[i] = total[buf.parent[i]] * buf.times[i];
    if (buf.kids[i] === 0) sum += total[i];
  }
  return sum;
}

function cases(): Build[] {
  const out: Build[] = [];
  for (const base of [3, 10]) {
    for (const lump of [-1, 0, 2]) {
      for (let t = 0; t <= 300; t += 4) {
        const ord = Math.floor(10 ** (t / 10));
        out.push([`${ord} in base ${base}, lump ${lump}`, (buf) => buildNumber(buf, ord, 0, base, lump)]);
      }
    }
  }
  const lo = realLog(PSI_START);
  const hi = realLog(BHO) * 1.02;
  for (let t = 0; t <= 100; t++) {
    const ord = storedOf(lo + (t / 100) * (hi - lo));
    out.push([`ψ ${ord}`, (buf) => buildPsi(buf, psiTree(ord))]);
  }
  for (let k = 0; k <= 200; k += 5) out.push([`BHO·${1 + k}`, (buf) => buildPsi(buf, psiTree(BHO * (1 + k)))]);
  return out;
}

function sizes(buf: TreeBuf): Int32Array {
  const size = new Int32Array(buf.count).fill(1);
  for (let i = buf.count - 1; i > 0; i--) size[buf.parent[i]] += size[i];
  return size;
}

/** Returns the node each node repeats in the first drawn copy of its run. */
function canon(buf: TreeBuf): Int32Array {
  const out = new Int32Array(buf.count);
  const copyRoot = new Int32Array(buf.count).fill(-1);
  for (let i = 1; i < buf.count; i++) copyRoot[i] = buf.twin[i] >= 0 ? i : copyRoot[buf.parent[i]];
  for (let i = 0; i < buf.count; i++) out[i] = copyRoot[i] < 0 ? i : out[buf.twin[copyRoot[i]] + i - copyRoot[i]];
  return out;
}

/** Returns the side a fan node's queue turns to: its half among its siblings, a middle one its parent's. */
function sideOf(buf: TreeBuf, i: number): number {
  if (i === 0) return 1;
  let at = 0;
  let count = 0;
  for (let j = 1; j < buf.count; j++) {
    if (buf.parent[j] !== buf.parent[i] || buf.mirror[j] >= 0) continue;
    if (j < i) at++;
    count++;
  }
  const place = 2 * at + 1 - count;
  return place < 0 ? -1 : place > 0 ? 1 : sideOf(buf, buf.parent[i]);
}

function grow(buf: TreeBuf, copies: number, mult: number, byPlace: boolean, cap: number): void {
  buf.reset();
  for (let c = 0; c < copies; c++) {
    const k = buf.child(0, 1, mult);
    buf.child(k, 0);
    buf.child(k, 0);
  }
  buf.rekey(byPlace);
  buf.fold(cap, false, 0, byPlace);
  buf.layout();
}

describe("receding queues", () => {
  const all = cases();

  it("splits every run that fits the cap exactly as before and queues none", () => {
    const head = { label: 0, kids: [] };
    const small: Build[] = [
      ...[7, 98, 1234, 4321, 30500].map((ord): Build => [`${ord}`, (buf) => buildNumber(buf, ord, 0, 10)]),
      ["26 in base 3", (buf) => buildNumber(buf, 26, 0, 3)],
      ["ψ copies", (buf) => buildPsi(buf, { label: 0, kids: [{ label: 1, kids: [head, head], copies: 3 }] })],
    ];
    const spread = Object.assign(new TreeBuf(), { spread: true });
    const plain = new TreeBuf();
    for (const [label, build] of small) {
      build(spread);
      build(plain);
      const n = spread.count;
      expect(Array.from(spread.queue.subarray(0, n)).every((q) => q === 0), label).toBe(true);
      expect(Array.from(spread.mirror.subarray(0, n)).every((m) => m === -1), label).toBe(true);
      for (const field of ["parent", "key", "times", "x", "y", "radius"] as const) {
        expect(Array.from(spread[field].subarray(0, n)), `${label} ${field}`).toEqual(Array.from(plain[field].subarray(0, plain.count)));
      }
    }
  });

  it("draws no counted front without a queue unless the queue budget forbids one", () => {
    const spread = Object.assign(new TreeBuf(), { spread: true });
    const plain = new TreeBuf();
    const bad: string[] = [];
    let queued = 0;
    for (const [label, build] of all) {
      build(spread);
      build(plain);
      if (Math.abs(heads(spread) - heads(plain)) > 1e-9 * heads(plain)) bad.push(`${label}: heads`);
      const size = sizes(spread);
      const same = canon(spread);
      const fronts = new Uint8Array(spread.count);
      let receding = 0;
      for (let i = 1; i < spread.count; i++) {
        if (spread.queue[i] > 0) fronts[spread.twin[i]] = 1;
        if (spread.mirror[i] >= 0) receding++;
      }
      const budget = Math.min(VIEW.queueNodes, VIEW.maxNodes - spread.count + receding);
      for (let i = 1; i < spread.count; i++) {
        if (fronts[i]) queued++;
        if (spread.mirror[i] >= 0 || spread.stub[i] || spread.times[i] <= 1 || fronts[i]) continue;
        let copies = 0;
        for (let j = 1; j < spread.count; j++) if (spread.mirror[j] < 0 && same[j] === same[i]) copies++;
        if (receding + copies * size[i] <= budget) bad.push(`${label}: ×${spread.times[i]} at ${i}`);
      }
    }
    expect(bad).toEqual([]);
    expect(queued).toBeGreaterThan(100);
  });

  it("keeps visible ends within the cap and receding copies out of it", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    for (const [label, build] of all) {
      build(buf);
      let shown = 0;
      let rootRuns = 0;
      for (let i = 1; i < buf.count; i++) {
        if (buf.mirror[i] >= 0) continue;
        if (buf.kids[i] === 0) shown++;
        if (buf.parent[i] === 0) rootRuns++;
      }
      expect(shown, label).toBeLessThanOrEqual(Math.max(VIEW.headCap, rootRuns));
      let receding = 0;
      for (let i = 1; i < buf.count; i++) if (buf.mirror[i] >= 0) receding++;
      expect(receding, label).toBeLessThanOrEqual(VIEW.queueNodes);
      expect(buf.count, label).toBeLessThanOrEqual(VIEW.maxNodes);
    }
  });

  it("limits the ends a run's receding copies carry", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    let runs = 0;
    for (const [label, build] of all) {
      build(buf);
      const size = sizes(buf);
      const carried = new Map<number, number>();
      for (let i = 1; i < buf.count; i++) {
        if (buf.queue[i] === 0 || buf.mirror[buf.parent[i]] >= 0) continue;
        let ends = 0;
        for (let j = i; j < i + size[i]; j++) if (buf.kids[j] === 0) ends++;
        carried.set(buf.twin[i], (carried.get(buf.twin[i]) ?? 0) + ends);
      }
      for (const [front, ends] of carried) {
        runs++;
        let one = 0;
        for (let j = front; j < front + size[front]; j++) if (buf.kids[j] === 0) one++;
        expect(ends, label).toBeLessThanOrEqual(Math.max(VIEW.queueEnds, one));
      }
    }
    expect(runs).toBeGreaterThan(100);
  });

  it("points each extra or receding copy at a copy of the same shape", () => {
    for (const spread of [true, false]) {
      const buf = Object.assign(new TreeBuf(), { spread });
      const bad: string[] = [];
      let twins = 0;
      let later = 0;
      for (const [label, build] of all) {
        build(buf);
        const size = sizes(buf);
        if (buf.twin[0] !== -1) bad.push(`${label}: root`);
        for (let i = 1; i < buf.count; i++) {
          const t = buf.twin[i];
          if (t < 0) continue;
          twins++;
          if (t > i) later++;
          const same = buf.parent[t] === buf.parent[i] && buf.kind[t] === buf.kind[i] && size[t] === size[i];
          if (!same || buf.twin[t] !== -1 || buf.rank[t] > buf.rank[i]) bad.push(`${label}: ${i} -> ${t}`);
          const outer = buf.queue[i] > 0 && buf.mirror[buf.parent[i]] < 0;
          for (let j = 0; outer && j < size[i]; j++) if (buf.mirror[i + j] !== t + j) bad.push(`${label}: mirror ${i + j}`);
        }
      }
      expect(bad).toEqual([]);
      expect(twins).toBeGreaterThan(100);
      expect(later).toBeGreaterThan(0);
    }
  });

  it("keys queued copies as they are keyed once the run splits", () => {
    for (const [copies, mult, byPlace] of [[3, 1, false], [1, 3, true], [4, 1, true], [5, 1, false]] as const) {
      const buf = Object.assign(new TreeBuf(), { spread: true });
      grow(buf, copies, mult, byPlace, 1);
      const queued = new Map<number, number>();
      let receding = 0;
      for (let i = 1; i < buf.count; i++) {
        queued.set(buf.key[i], buf.parent[i] === 0 ? buf.rank[i] : -1);
        if (buf.queue[i] > 0 && buf.parent[i] === 0) receding++;
      }
      expect(receding).toBe(Math.min(VIEW.queueMax, Math.floor(VIEW.queueEnds / 2), copies * mult - 1));
      const front = Array.from(buf.queue.subarray(1, buf.count)).indexOf(0) + 1;
      expect(buf.times[front]).toBe(copies * mult - receding);
      grow(buf, copies, mult, byPlace, VIEW.headCap);
      const split = new Map<number, number>();
      for (let i = 1; i < buf.count; i++) {
        expect(buf.queue[i]).toBe(0);
        split.set(buf.key[i], buf.parent[i] === 0 ? buf.rank[i] : -1);
      }
      for (const [key, rank] of queued) expect(split.get(key)).toBe(rank);
    }
  });

  it("moves every queued copy back one place when the run grows by one", () => {
    const places = (buf: TreeBuf): number[] => {
      const keys: number[] = [];
      for (let i = 1; i < buf.count; i++) if (buf.parent[i] === 0 && buf.queue[i] > 0) keys[buf.queue[i]] = buf.key[i];
      return keys;
    };
    const runs: [string, (buf: TreeBuf, n: number) => void][] = [
      ["exact", (buf, n) => grow(buf, n, 1, false, 1)],
      ["salted", (buf, n) => grow(buf, 1, n, true, 1)],
      ["lump", (buf, n) => buildNumber(buf, n * 100, 0, 10, 2)],
    ];
    for (const [label, build] of runs) {
      const buf = Object.assign(new TreeBuf(), { spread: true });
      build(buf, 6);
      const before = places(buf);
      const all = new Set(Array.from(buf.key.subarray(0, buf.count)));
      build(buf, 7);
      const after = places(buf);
      expect(before.length, label).toBeGreaterThan(2);
      expect(after.length, label).toBe(before.length);
      for (let u = 1; u + 1 < after.length; u++) expect(after[u + 1], `${label} place ${u + 1}`).toBe(before[u]);
      expect(all.has(after[1]), label).toBe(false);
      expect(before.filter((k) => k !== undefined && !after.includes(k)).length, label).toBeLessThanOrEqual(1);
    }
  });

  it("places receding copies between the joint and the vanishing point, smaller each step and above the horizon", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    let roots = 0;
    for (const [label, build] of all) {
      build(buf);
      const prev = new Map<number, [ratio: number, radius: number]>();
      for (let i = 1; i < buf.count; i++) {
        const f = buf.mirror[i];
        if (f < 0) continue;
        expect(buf.radius[i], label).toBeLessThan(buf.radius[f]);
        if (buf.mirror[buf.parent[i]] >= 0) continue;
        roots++;
        const p = buf.parent[i];
        const fx = buf.x[f] - buf.x[p];
        const fy = buf.y[f] - buf.y[p];
        const rx = buf.x[i] - buf.x[p];
        const ry = buf.y[i] - buf.y[p];
        const ratio = Math.hypot(rx, ry) / Math.hypot(fx, fy);
        const turn = Math.atan2(fx * ry - fy * rx, fx * rx + fy * ry);
        expect(ratio, label).toBeGreaterThanOrEqual(VIEW.queueReach - 1e-4);
        expect(ratio, label).toBeLessThan(1);
        expect(Math.abs(turn), label).toBeLessThanOrEqual(VIEW.queueTurn + 1e-4);
        expect(turn * sideOf(buf, f), label).toBeGreaterThanOrEqual(-1e-6);
        expect(Math.abs(Math.atan2(rx, -ry)), label).toBeLessThanOrEqual(Math.max(Math.PI / 2, Math.abs(Math.atan2(fx, -fy))) + 1e-4);
        const before = prev.get(f);
        if (before) {
          expect(ratio, label).toBeLessThan(before[0]);
          expect(buf.radius[i], label).toBeLessThan(before[1]);
        }
        prev.set(f, [ratio, buf.radius[i]]);
      }
    }
    expect(roots).toBeGreaterThan(100);
  });

  it("keeps every queue place and every front node in place when another copy joins the run", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    const spot = (i: number): string => (buf.mirror[i] < 0 ? `key ${buf.key[i]}` : buf.parent[i] === 0 ? `place ${buf.queue[i]}` : "");
    for (const copies of [4, VIEW.queueMax + 1]) {
      grow(buf, copies, 1, false, 1);
      const at = new Map<string, [number, number]>();
      for (let i = 1; i < buf.count; i++) if (spot(i)) at.set(spot(i), [buf.x[i], buf.y[i]]);
      grow(buf, copies + 1, 1, false, 1);
      let kept = 0;
      for (let i = 1; i < buf.count; i++) {
        const was = at.get(spot(i));
        if (!spot(i) || !was) continue;
        kept++;
        expect(Math.hypot(buf.x[i] - was[0], buf.y[i] - was[1]), spot(i)).toBeLessThan(1);
      }
      expect(kept).toBeGreaterThan(at.size - 2);
    }
  });

  it("anchors a split run on the copy that keeps the folded node's key", () => {
    for (const [copies, mult, byPlace] of [[3, 1, false], [1, 3, true], [4, 1, true]] as const) {
      const buf = new TreeBuf();
      grow(buf, copies, mult, byPlace, 1);
      expect(buf.times[1]).toBe(copies * mult);
      const folded = buf.key[1];
      buf.spread = true;
      grow(buf, copies, mult, byPlace, VIEW.headCap);
      const roots = Array.from({ length: buf.count }, (_, i) => i).filter((i) => buf.parent[i] === 0);
      expect(roots.length).toBe(copies * mult);
      const anchor = roots.find((i) => buf.twin[i] < 0)!;
      expect(buf.key[anchor]).toBe(folded);
      for (const i of roots) if (i !== anchor) expect(buf.twin[i]).toBe(anchor);
    }
  });

  it("keeps siblings apart whose shapes only collide in the hash", () => {
    const leaf = (label: number) => ({ label, kids: [] });
    const tree = { label: 0, kids: [{ label: 0, kids: [{ label: 2, kids: [leaf(1)] }, { label: 1, kids: [leaf(0)] }] }] };
    for (const spread of [true, false]) {
      const buf = Object.assign(new TreeBuf(), { spread });
      buildPsi(buf, tree);
      expect(buf.count).toBe(6);
      expect(Array.from(buf.twin.subarray(0, buf.count))).toEqual([-1, -1, -1, -1, -1, -1]);
    }
  });
});
