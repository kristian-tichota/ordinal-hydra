import { ORACLE, ORACLE_CHALLENGES, ORACLE_RULES, PAY_FREQUENCY, PAY_INSTRUCTION } from "../../src/config";
import { HALTING, LEVELS, buyInstruction, challengeGoal, effects, enterChallenge, retape, runOracle, startLabel } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { tapeFloor } from "../../src/math/tape";
import { AUTO, CAP, type FreqPlan, build, clone, drive, spentOf, tapeFor, total, withProgram } from "./core";

const FREQS = ORACLE.freqCap + ORACLE.capStep + ORACLE_CHALLENGES.flatMap((c) => c.rewards).reduce((s, r) => s + (r.kind === "freqCap" ? r.n : 0), 0) + 2;
const KEEP = 12;

/** One Halting Problem purchase plan: the entry build, then each subscript's build and Frequency level. */
export interface PayPlan {
  enter: number[];
  steps: { p: number[]; f: number }[];
  est: number;
}

const key = (p: readonly number[], f: number): number => ((p[0] * LEVELS + p[1]) * LEVELS + p[2]) * FREQS + f;

/** Measures one Halting Problem subscript's seconds per build and Frequency level. */
function subscriptTimes(o: Oracle): { times: Map<number, number>; caps: Map<number, number> } {
  const out = new Map<number, number>();
  const caps = new Map<number, number>();
  for (let w = 0; w < LEVELS; w++)
    for (let m = 0; m < LEVELS; m++)
      for (let q = 0; q < LEVELS; q++) {
        const x = withProgram({ ...clone(o), states: 99 }, [w, m, q], false);
        if (!enterChallenge(x, HALTING)) continue;
        const cap = effects(x).freqCap;
        caps.set(key([w, m, q], 0), cap);
        for (let f = 0; f <= cap; f++) {
          const y = clone(x);
          y.freq[0] = f;
          y.moves = 1;
          const r = runOracle(y, CAP, true);
          out.set(key([w, m, q], f), y.runWrites === 1 ? r.used : Infinity);
        }
      }
  return { times: out, caps };
}

/** Returns the subscripts from the start to the goal on the shortest tape holding it. */
export function haltingWrites(o: Oracle): { s: number; n: number } {
  const goal = challengeGoal(o, HALTING);
  if (goal === null) return { s: 0, n: Infinity };
  const s = tapeFor(goal);
  return { s, n: tapeFloor(s, goal) - tapeFloor(s, startLabel({ ...o, challenge: HALTING })) };
}

/** Finds the fastest purchase plans by dynamic programming over build and Frequency level per subscript. */
export function payPlans(o: Oracle, enter?: readonly number[]): PayPlan[] {
  const { n } = haltingWrites(o);
  if (!Number.isFinite(n)) return [];
  const pays = ORACLE_RULES.haltingPays[Math.min(2, o.completions[HALTING - 1])];
  const instr = pays.includes(PAY_INSTRUCTION);
  const freq = pays.includes(PAY_FREQUENCY);
  const budget = total(o);
  const { times, caps } = subscriptTimes(o);
  type Node = { t: number; path: { p: number[]; f: number }[]; enter: number[] };
  let layer = new Map<number, Node>();
  if (enter) {
    if (spentOf(enter) <= budget) layer.set(key(enter, 0), { t: 0, path: [], enter: enter.slice() });
  } else {
    for (let w = 0; w < LEVELS; w++) for (let m = 0; m < LEVELS; m++) for (let q = 0; q < LEVELS; q++) if (spentOf([w, m, q]) <= budget) layer.set(key([w, m, q], 0), { t: 0, path: [], enter: [w, m, q] });
  }
  for (let j = 0; j < n; j++) {
    const next = new Map<number, Node>();
    for (const [k, v] of layer) {
      const f0 = k % FREQS;
      const c = Math.floor(k / FREQS);
      const p0 = [Math.floor(c / LEVELS / LEVELS), Math.floor(c / LEVELS) % LEVELS, c % LEVELS];
      for (let w = p0[0]; w < LEVELS; w++)
        for (let m = p0[1]; m < LEVELS; m++)
          for (let q = p0[2]; q < LEVELS; q++) {
            if (spentOf([w, m, q]) > budget) continue;
            const bought = w + m + q > p0[0] + p0[1] + p0[2];
            const top = caps.get(key([w, m, q], 0)) ?? 0;
            const lo = freq ? f0 : top;
            for (let f = lo; f <= (freq ? top : lo); f++) {
              if (!((instr && bought) || (freq && f > f0))) continue;
              const dt = times.get(key([w, m, q], f)) ?? Infinity;
              if (!Number.isFinite(dt)) continue;
              const k2 = key([w, m, q], f);
              const cur = next.get(k2);
              if (!cur || cur.t > v.t + dt) next.set(k2, { t: v.t + dt, path: [...v.path, { p: [w, m, q], f }], enter: v.enter });
            }
          }
    }
    layer = next;
  }
  return [...layer.values()]
    .sort((a, b) => a.t - b.t)
    .slice(0, KEEP)
    .map((v) => ({ enter: v.enter, steps: v.path, est: v.t }));
}

/** Names a plan: the entry build and each subscript's purchases. */
export function planName(plan: PayPlan): string {
  let prev = { p: plan.enter, f: 0 };
  const bits = plan.steps.map((s) => {
    const buys = [0, 1, 2].flatMap((col) => Array.from({ length: s.p[col] - prev.p[col] }, (_, k) => `${"WMQ"[col]}${prev.p[col] + k + 1}`));
    if (s.f > prev.f) buys.push(`F${s.f}`);
    prev = s;
    return buys.join("+");
  });
  return `enter ${build(plan.enter)}, then ${bits.join(" ")}`;
}

/** Plays a purchase plan exactly: each subscript's purchases right after the previous subscript. */
export function payRun(o: Oracle, plan: PayPlan, cap = CAP): { sec: number; o: Oracle } {
  const pays = ORACLE_RULES.haltingPays[Math.min(2, o.completions[HALTING - 1])];
  const x = withProgram(o, plan.enter, false);
  const before = x.completions[HALTING - 1];
  const { s } = haltingWrites(o);
  if (!enterChallenge(x, HALTING) || (x.tape !== s && !retape(x, s))) return { sec: Infinity, o: x };
  const at = (j: number): { p: number[]; f: number } => plan.steps[Math.min(j, plan.steps.length - 1)];
  const act = (y: Oracle): boolean => {
    const step = at(y.runWrites);
    let changed = false;
    for (let col = 0; col < 3; col++) while (y.program[col] < step.p[col] && buyInstruction(y, col)) changed = true;
    return changed;
  };
  const freq: FreqPlan = pays.includes(PAY_FREQUENCY) ? (y) => at(y.runWrites).f : AUTO;
  const sec = drive(x, (y) => y.completions[HALTING - 1] > before, act, freq, cap);
  return { sec, o: x };
}
