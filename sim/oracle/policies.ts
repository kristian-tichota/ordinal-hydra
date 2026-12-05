import { BEAVER, CHAITIN, HALTING, JUMP, jumpChain, buyFreq, buyInstruction, challengeGoal, enterChallenge, exitChallenge, omegaGoal, omegaWeight, retape, rewrite, runOracle, stalled, untilFreq } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { CAP, build, clone, spentOf, withProgram } from "./core";

const SAMPLE = 1;
const FRONTIERS = new Map<string, { o: Oracle; sec: number; how: string }[]>();

/** Applies a purchase plan: up to k instructions of one column, then a Frequency level by hand when manual. */
function apply(o: Oracle, col: number, k: number, manual: boolean): void {
  for (let n = 0; n < k; n++) if (!buyInstruction(o, col)) return;
  if (manual) buyFreq(o, 0);
}

/** Makes the fewest purchases the Halting Problem's Oracle cannot foresee: a Frequency level, else one to three instructions of the first column in order that count; false when none does. */
export function surprise(o: Oracle, order: readonly number[], manual: boolean): boolean {
  if (o.moves > 0) return true;
  const plans: [number, number][] = [[0, 0]];
  for (const col of order) for (let k = 1; k <= 3; k++) plans.push([col, k]);
  for (const [col, k] of plans) {
    if (k === 0 && !manual) continue;
    const y = clone(o);
    apply(y, col, k, manual && k === 0);
    if (y.moves > 0) {
      apply(o, col, k, manual && k === 0);
      return true;
    }
    if (manual) {
      apply(y, col, 0, true);
      if (y.moves > 0) {
        apply(o, col, k, true);
        return true;
      }
    }
  }
  return false;
}

/** Plays a Halting Problem run that makes a surprising move before every subscript, waiting for Frequency when manual; returns seconds or Infinity. */
export function predictRun(x: Oracle, order: readonly number[], manual: boolean, cap = CAP): number {
  const before = x.completions[HALTING - 1];
  let t = 0;
  for (let guard = 0; guard < 100_000 && t < cap; guard++) {
    if (x.moves === 0) surprise(x, order, manual);
    const wait = x.moves === 0 && manual ? Math.max(1e-6, untilFreq(x)) : cap - t;
    const writes = x.runWrites;
    const r = runOracle(x, Math.min(cap - t, wait), true);
    if (x.completions[HALTING - 1] > before) return t + r.at;
    t += r.used;
    if (x.challenge !== HALTING || x.halted !== 0 || stalled(x)) return Infinity;
    if (x.runWrites === writes && r.used < Math.min(cap - t, wait) * 0.99 && wait === cap - t) return Infinity;
  }
  return Infinity;
}

/** Returns the seconds Program p takes to halt and count in Chaitin's Ω from a fresh run, and its weight, on a machine with nothing counted. */
export function kraftTime(o: Oracle, p: readonly number[], freq: boolean): { sec: number; weight: number } {
  const x = withProgram(o, p, freq);
  if (!enterChallenge(x, CHAITIN)) return { sec: Infinity, weight: 0 };
  const r = runOracle(x, CAP, true);
  const weight = x.omega;
  return weight > 0 ? { sec: r.used, weight } : { sec: Infinity, weight: omegaWeight(x) };
}

const below = (a: readonly number[], b: readonly number[]): boolean => a.every((d, k) => d <= b[k]) || b.every((d, k) => d <= a[k]);

/** A set of Programs Chaitin's Ω counts one after another, its weight, and its time. */
export interface Kraft {
  set: number[][];
  weight: number;
  sec: number;
}

/** Finds the fastest antichains of halting Programs whose weights reach the goal; best first, at most keep. */
export function kraftSets(items: { p: number[]; sec: number; weight: number }[], goal: number, keep = 12): Kraft[] {
  const pool = items.filter((x) => x.sec < Infinity && x.weight > 0).sort((a, b) => b.weight - a.weight || a.sec - b.sec);
  const out: Kraft[] = [];
  const pick: number[] = [];
  const walk = (from: number, weight: number, sec: number): void => {
    if (weight >= goal) {
      out.push({ set: pick.map((k) => pool[k].p), weight, sec });
      return;
    }
    let rest = 0;
    for (let k = from; k < pool.length; k++) rest += pool[k].weight;
    if (weight + rest < goal || out.length > 2000) return;
    for (let k = from; k < pool.length; k++) {
      if (pick.some((j) => below(pool[j].p, pool[k].p))) continue;
      pick.push(k);
      walk(k + 1, weight + pool[k].weight, sec + pool[k].sec);
      pick.pop();
    }
  };
  walk(0, 0, 0);
  return out.sort((a, b) => a.sec - b.sec).slice(0, keep);
}

/** Plays an antichain in Chaitin's Ω: each Program written in turn halts once; returns seconds and the machine after the completion. */
export function kraftPlay(o: Oracle, set: number[][], freq: boolean): { sec: number; o: Oracle } {
  const x = withProgram(o, [0, 0, 0], freq);
  const before = x.completions[CHAITIN - 1];
  if (!enterChallenge(x, CHAITIN)) return { sec: Infinity, o: x };
  let t = 0;
  for (const p of set) {
    if (x.challenge !== CHAITIN) break;
    rewrite(x);
    for (let col = 0; col < 3; col++) while (x.program[col] < p[col]) if (!buyInstruction(x, col)) return { sec: Infinity, o: x };
    const counted = x.counted.length;
    for (let guard = 0; guard < 10_000 && x.counted.length === counted && x.completions[CHAITIN - 1] === before; guard++) {
      const r = runOracle(x, CAP, true);
      t += x.completions[CHAITIN - 1] > before ? r.at : r.used;
      if (x.halted !== 0 || stalled(x)) return { sec: Infinity, o: x };
    }
  }
  return x.completions[CHAITIN - 1] > before ? { sec: t, o: x } : { sec: Infinity, o: x };
}

/** Names an antichain. */
export const kraftName = (k: Kraft): string => `Ω {${k.set.map(build).join(", ")}}`;

/** Ends a run at a chosen moment as the next run's oracle: samples its ring trail and returns the distinct trails with the seconds to each. */
export function trails(x: Oracle, span: number): { trail: number[]; sec: number; o: Oracle }[] {
  const seen = new Map<string, { trail: number[]; sec: number; o: Oracle }>();
  for (let t = 0; t < span; t += SAMPLE) {
    const r = runOracle(x, SAMPLE);
    if (x.halted !== 0 || stalled(x) || r.used < SAMPLE * 0.99) break;
    if (x.runWrites === 0) continue;
    const key = x.trail.join(",");
    if (!seen.has(key) && seen.size < 64) seen.set(key, { trail: x.trail.slice(), sec: t + SAMPLE, o: clone(x) });
  }
  const all = [...seen.values()];
  const pick = (score: (v: number[]) => number): typeof all => all.slice().sort((a, b) => score(b.trail) - score(a.trail)).slice(0, 3);
  const out = new Set([...pick((v) => Math.min(v[1], v[2])), ...pick((v) => v[0] * 64 + (v[1] % 2) * 32), ...pick((v) => (v[1] % 2) * 64 + v[1]), ...pick((v) => (v[1] % 2) * 64 + (v[2] % 2) * 32 + v[0])]);
  return [...out];
}

/** Lists oracle runs ended at chosen moments, cached per machine: outside, Busy Beaver, and Halting Problem runs, then Turing Jump runs as the chain needs. */
function oracles(o: Oracle, preps: readonly number[][]): { o: Oracle; sec: number; how: string }[] {
  const need = jumpChain(o);
  const key = `${o.completions.join("")}:${o.states + spentOf(o.program)}`;
  const hit = FRONTIERS.get(key);
  if (hit) return hit;
  let frontier: { o: Oracle; sec: number; how: string }[] = [];
  for (const b of preps)
    for (const source of [0, BEAVER, HALTING]) {
      const x = withProgram(o, b, true);
      if (source === 0 && x.tape !== 4) retape(x, 4);
      if (source > 0 && !enterChallenge(x, source)) continue;
      for (const t of trails(x, 2400)) {
        if (t.o.challenge > 0) exitChallenge(t.o);
        frontier.push({ o: t.o, sec: t.sec, how: `${source === BEAVER ? "Busy Beaver " : source === HALTING ? "Halting Problem " : ""}${build(b)}@${t.trail.join("")}` });
      }
    }
  const rank = (a: { o: Oracle; sec: number }, b: { o: Oracle; sec: number }): number => a.sec - b.sec;
  const distinct = (list: typeof frontier): typeof frontier => {
    const byTrail = new Map<string, (typeof frontier)[number]>();
    for (const f of list.sort(rank)) {
      const key = (f.o.runWrites > 0 ? f.o.trail : f.o.seen).join();
      if (!byTrail.has(key)) byTrail.set(key, f);
    }
    return [...byTrail.values()];
  };
  frontier = distinct(frontier);
  for (let level = 0; level < need; level++) {
    const next: { o: Oracle; sec: number; how: string }[] = [];
    for (const f of frontier)
      for (const b of preps.filter((q) => q[2] >= 2 && q[1] <= 2)) {
        const x = clone(f.o);
        x.states += spentOf(x.program) - spentOf(b);
        if (x.states < 0) continue;
        x.program = b.slice();
        if (!enterChallenge(x, JUMP)) continue;
        for (const t of trails(x, 2400)) {
          if (t.o.challenge > 0) exitChallenge(t.o);
          next.push({ o: t.o, sec: f.sec + t.sec, how: `${f.how} → ${build(b)}@${t.trail.join("")}` });
        }
      }
    frontier = distinct(next);
  }
  frontier = frontier.slice(0, 200);
  FRONTIERS.set(key, frontier);
  return frontier;
}

/** Plays a Turing Jump completion with build p after oracle runs ended at chosen moments: an outside run, then Turing Jump runs as the chain needs; returns seconds and the machine. */
export function jumpRun(o: Oracle, p: readonly number[], freq: boolean, preps: readonly number[][], cap = CAP): { sec: number; o: Oracle; how: string } {
  const fail = { sec: Infinity, o, how: "" };
  const frontier = oracles(o, preps);
  let best = fail;
  for (const f of frontier) {
    const x = clone(f.o);
    x.states += spentOf(x.program) - spentOf(p);
    if (x.states < 0) continue;
    x.program = p.slice();
    x.auto = freq;
    if (challengeGoal(x, JUMP) === null || !enterChallenge(x, JUMP)) continue;
    if (x.challenge === JUMP && x.halted === 0) {
      const before = x.completions[JUMP - 1];
      let t = 0;
      for (let guard = 0; guard < 1000 && t < Math.min(cap, best.sec - f.sec); guard++) {
        const r = runOracle(x, 6 * 3600);
        if (x.completions[JUMP - 1] > before) {
          t += r.at;
          break;
        }
        t += r.used;
        if (x.halted !== 0 || stalled(x) || r.used < 6 * 3600 * 0.99) {
          t = Infinity;
          break;
        }
      }
      if (x.completions[JUMP - 1] > before && f.sec + t < best.sec) best = { sec: f.sec + t, o: x, how: f.how };
    }
  }
  if (best.sec < Infinity && best.o.challenge === JUMP) exitChallenge(best.o);
  return best;
}

export { omegaGoal };
