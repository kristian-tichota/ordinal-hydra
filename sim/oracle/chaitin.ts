import { CHAITIN, buyInstruction, chaitinGoal, enterChallenge, inside, programCode, rewrite } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { AUTO, CAP, OFF, build, drive, withProgram } from "./core";

const NODES = 400_000;

/** Returns Program p's seconds to collect in a fresh Chaitin's Ω run, or Infinity. */
export function collectTime(o: Oracle, p: readonly number[], freq: boolean): number {
  const x = withProgram(o, p, freq);
  if (!enterChallenge(x, CHAITIN)) return Infinity;
  return drive(x, (y) => y.counted.length > 0, undefined, freq ? AUTO : OFF, 4 * 3600);
}

/** A set of Programs none inside another, collected one after another, and the seconds it takes. */
export interface Antichain {
  set: number[][];
  sec: number;
}

/** Finds the fastest sets of goal Programs none inside another, by branch and bound; best first. */
export function antichains(items: { p: number[]; sec: number }[], goal: number, keep = 4): Antichain[] {
  const pool = items.filter((x) => x.sec < Infinity).sort((a, b) => a.sec - b.sec);
  const codes = pool.map((x) => programCode(x.p));
  const out: Antichain[] = [];
  const pick: number[] = [];
  let nodes = 0;
  let bound = Infinity;
  const walk = (from: number, sec: number): void => {
    if (++nodes > NODES) return;
    if (pick.length === goal) {
      out.push({ set: pick.map((k) => pool[k].p), sec });
      out.sort((a, b) => a.sec - b.sec);
      if (out.length > keep) out.pop();
      if (out.length === keep) bound = out[keep - 1].sec;
      return;
    }
    const need = goal - pick.length;
    for (let k = from; k <= pool.length - need; k++) {
      if (sec + need * pool[k].sec >= bound) return;
      if (pick.some((j) => inside(codes[j], codes[k]) || inside(codes[k], codes[j]))) continue;
      pick.push(k);
      walk(k + 1, sec + pool[k].sec);
      pick.pop();
    }
  };
  walk(0, 0);
  return out;
}

/** Plays a set in Chaitin's Ω: rewrite, buy each Program, run to its collection; returns seconds and the machine. */
export function chaitinRun(o: Oracle, set: number[][], freq: boolean, cap = CAP): { sec: number; o: Oracle } {
  const x = withProgram(o, [0, 0, 0], freq);
  const before = x.completions[CHAITIN - 1];
  if (!enterChallenge(x, CHAITIN)) return { sec: Infinity, o: x };
  const goal = chaitinGoal(x);
  const act = (y: Oracle): boolean => {
    const p = set[Math.min(y.counted.length, set.length - 1)];
    if (y.program.every((d, col) => d === p[col])) return false;
    rewrite(y);
    for (let col = 0; col < 3; col++) while (y.program[col] < p[col]) if (!buyInstruction(y, col)) return false;
    return true;
  };
  const sec = drive(x, (y) => y.completions[CHAITIN - 1] > before || (y.challenge === CHAITIN && y.counted.length >= goal), act, freq ? AUTO : OFF, cap);
  return { sec, o: x };
}

/** Names a set. */
export const setName = (a: Antichain): string => `collect {${a.set.map(build).join(", ")}}`;
