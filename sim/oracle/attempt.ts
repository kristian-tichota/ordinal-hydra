import { ORACLE } from "../../src/config";
import { JUMP, KOLMOGOROV, canEnterChallenge, challengeGoal, enterChallenge, exitChallenge, maxTape, retape } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { cmp } from "../../src/math/extended";
import { ceiling } from "../../src/math/tape";
import { CAP, type Hook, build, builds, climb, clone, lengthen, play, spentOf, tapeFor, total, withProgram } from "./core";

/** A preparation before the Challenge: an outside run to a tape's ceiling (the next run's prior), or a chain of Turing Jump runs. */
export interface Prep {
  kind: "ceiling" | "chain";
  tape: number;
}

/** One way to play a Challenge completion: build, Frequency, tape, preparation, in-run policy, and its time. */
export interface Try {
  p: number[];
  freq: boolean;
  tape: number;
  how: string;
  sec: number;
  o: Oracle;
  prep: Prep | null;
  order: number[] | null;
}

/** A slice of one Challenge search, small enough for one worker. */
export interface Part {
  builds: number[][];
  freq: boolean;
  tape: number;
  prep: Prep | null;
  order: number[] | null;
  farm: number[];
}

const ORDERS: readonly number[][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const CHUNK = 8;

/** Returns the tapes a Challenge run may use for its goal: every allowed length whose ceiling reaches it; Kolmogorov Complexity and Turing Jump set their own. */
function tapesFor(o: Oracle, c: number): number[] {
  if (c === KOLMOGOROV || c === JUMP) return [0];
  const goal = challengeGoal(o, c);
  if (goal === null) return [];
  const out: number[] = [];
  for (let s = tapeFor(goal); s <= maxTape(o); s++) out.push(s);
  return out;
}

/** Lists the preparations worth trying: none, outside runs to each allowed ceiling (Kolmogorov Complexity), or a Turing Jump chain. */
function prepsFor(o: Oracle, c: number): (Prep | null)[] {
  const out: (Prep | null)[] = [null];
  if (c === KOLMOGOROV && o.completions[c - 1] >= 1) for (let s = ORACLE.tapeStart; s <= maxTape(o); s++) out.push({ kind: "ceiling", tape: s });
  if (c === JUMP) out.push({ kind: "chain", tape: 0 });
  return out;
}

/** Splits Challenge c's search on a machine into parts. */
export function parts(o: Oracle, c: number, farm: readonly number[]): Part[] {
  const all = builds(total(o));
  const out: Part[] = [];
  const orders: (number[] | null)[] = c === KOLMOGOROV ? [null, ...ORDERS] : [null];
  for (const tape of tapesFor(o, c))
    for (const prep of prepsFor(o, c))
      for (const order of orders)
        for (const freq of [true, false])
          for (let k = 0; k < all.length; k += CHUNK) out.push({ builds: all.slice(k, k + CHUNK), freq, tape, prep, order, farm: farm.slice() });
  return out;
}

/** Names a try's tape, preparation, and in-run policy. */
export function howOf(t: Pick<Try, "tape" | "prep" | "order">): string {
  const bits: string[] = [];
  if (t.tape > 0) bits.push(`tape ${t.tape}`);
  if (t.prep?.kind === "ceiling") bits.push(`prior c(${t.prep.tape})`);
  if (t.prep?.kind === "chain") bits.push("chain");
  if (t.order) bits.push(`lengthen ${t.order.map((k) => "WMQ"[k]).join("")}`);
  return bits.join(" ");
}

/** Plays a Turing Jump chain: Turing Jump runs on their jump tapes until the oracle has the jumps the goal needs; returns seconds. */
function chain(x: Oracle, need: number): number {
  let sec = 0;
  while (x.jumps < need) {
    if (!enterChallenge(x, JUMP)) return Infinity;
    const top = ceiling(x.tape);
    const t = play(x, (y) => y.challenge !== JUMP || cmp(y.alpha, top) === 0);
    if (t === Infinity) return Infinity;
    sec += t;
    if (x.challenge === JUMP) exitChallenge(x);
    if (x.jumps < 1) return Infinity;
  }
  return sec;
}

/** Plays one try: Program p with Frequency on or off, the part's preparation, tape, and policy, then Challenge c's next completion. */
export function playTry(o: Oracle, c: number, p: readonly number[], part: Omit<Part, "builds">, cap = CAP): Try {
  const base: Omit<Try, "sec" | "o"> = { p: p.slice(), freq: part.freq, tape: part.tape, how: howOf(part), prep: part.prep, order: part.order };
  const x = withProgram(o, part.prep?.kind === "ceiling" ? part.farm : p, part.freq);
  let pre = 0;
  if (part.prep?.kind === "ceiling") {
    pre = climb(x, part.prep.tape, ceiling(part.prep.tape), cap);
    if (pre === Infinity) return { ...base, sec: Infinity, o: x };
    x.states += spentOf(x.program) - spentOf(p);
    x.program = p.slice();
    if (x.states < 0) return { ...base, sec: Infinity, o: x };
  }
  const goal = challengeGoal(x, c);
  if (goal === null) return { ...base, sec: Infinity, o: x };
  if (part.prep?.kind === "chain") {
    pre = chain(x, x.completions[c - 1] + 1);
    if (pre === Infinity) return { ...base, sec: Infinity, o: x };
  }
  if (!canEnterChallenge(x, c) || !enterChallenge(x, c)) return { ...base, sec: Infinity, o: x };
  if (part.tape > 0 && x.tape !== part.tape && !retape(x, part.tape)) return { ...base, sec: Infinity, o: x };
  const before = x.completions[c - 1];
  const hook: Hook | undefined = part.order ? lengthen(part.order) : undefined;
  const sec = play(x, (y) => y.completions[c - 1] > before, hook, Math.max(0, cap - pre));
  return { ...base, sec: sec === Infinity ? Infinity : pre + sec, o: x };
}

/** Runs one part: every build in it. */
export function runPart(o: Oracle, c: number, part: Part, cap = CAP): Try[] {
  return part.builds.map((p) => playTry(o, c, p, part, cap));
}

/** Tries every affordable build for Challenge c's next completion in one thread; best first. */
export function attempt(o: Oracle, c: number, farm: readonly number[], cap = CAP): Try[] {
  return parts(o, c, farm)
    .flatMap((part) => runPart(clone(o), c, part, cap))
    .sort((a, b) => a.sec - b.sec);
}

export { build };
