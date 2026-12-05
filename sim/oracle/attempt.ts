import { ORACLE } from "../../src/config";
import { BEAVER, JUMP, KOLMOGOROV, challengeGoal, retape } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { CAP, type Policy, build, builds, challengeRun, clone, lengthen, play, spentOf, tapeFor, total, withProgram } from "./core";

/** A Turing Jump preparation: a run with this Program on this tape until one subscript. */
export interface Prep {
  p: number[];
  tape: number;
}

/** One way to play a Challenge completion: build, Frequency, preparation or in-run policy, and its time. */
export interface Try {
  p: number[];
  freq: boolean;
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
  prep: Prep | null;
  order: number[] | null;
}

const ORDERS: readonly number[][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const CHUNK = 16;
const count = (p: readonly number[]): number => p.reduce((a, b) => a + b, 0);

/** Plays a preparation on a machine; returns seconds, 0 for none. */
export function prepare(o: Oracle, prep: Prep | null): number {
  if (!prep) return 0;
  o.states += spentOf(o.program) - spentOf(prep.p);
  o.program = prep.p.slice();
  retape(o, prep.tape);
  return play(o, (y) => y.runWrites >= 1, { freq: true }, 3 * 3600);
}

/** Lists Turing Jump preparations: none, or one subscript on each tape with the held Program or the Q column full. */
function preps(o: Oracle): (Prep | null)[] {
  const out: (Prep | null)[] = [null];
  const programs = [o.program.slice()];
  if (o.program[2] < 4 && total(o) >= spentOf([o.program[0], o.program[1], 4])) programs.push([o.program[0], o.program[1], 4]);
  for (const p of programs) for (let s = ORACLE.tapeStart; s <= ORACLE.maxTape; s++) out.push({ p, tape: s });
  return out;
}

/** Splits Challenge c's search on a machine into parts. */
export function parts(o: Oracle, c: number): Part[] {
  const all = builds(total(o));
  const out: Part[] = [];
  if (c === JUMP) for (const prep of preps(o)) out.push({ builds: all, freq: false, prep, order: null });
  else if (c === KOLMOGOROV) {
    out.push({ builds: all, freq: false, prep: null, order: null });
    const short = all.filter((p) => count(p) < ORACLE.maxTape);
    for (const order of ORDERS) for (let k = 0; k < short.length; k += CHUNK) out.push({ builds: short.slice(k, k + CHUNK), freq: false, prep: null, order });
  } else
    for (const freq of [true, false])
      for (let k = 0; k < all.length; k += CHUNK) out.push({ builds: all.slice(k, k + CHUNK), freq, prep: null, order: null });
  return out;
}

/** Names a try's preparation or in-run policy. */
export function howOf(prep: Prep | null, order: number[] | null, c: number): string {
  if (prep) return `prep ${build(prep.p)}@${prep.tape}`;
  if (order) return `lengthen ${order.map((k) => "WMQ"[k]).join("")}`;
  return c === JUMP ? "held" : c === KOLMOGOROV ? "plain" : "";
}

/** Plays one try: Program p, the part's preparation and policy, then Challenge c's next completion. */
export function playTry(o: Oracle, c: number, p: readonly number[], part: Omit<Part, "builds">, cap: number): Try {
  const x = c === JUMP ? clone(o) : withProgram(o, p);
  const how = howOf(part.prep, part.order, c);
  const pre = prepare(x, part.prep);
  const base: Omit<Try, "sec"> = { p: p.slice(), freq: part.freq, how, o: x, prep: part.prep, order: part.order };
  if (pre === Infinity) return { ...base, sec: Infinity };
  if (c === JUMP) {
    x.states += spentOf(x.program) - spentOf(p);
    if (x.states < 0) return { ...base, sec: Infinity };
    x.program = p.slice();
  }
  const goal = challengeGoal(x, c);
  if (goal === null) return { ...base, sec: Infinity };
  const policy: Policy = part.order ? { freq: part.freq, tick: lengthen(part.order) } : { freq: part.freq };
  return { ...base, sec: pre + challengeRun(x, c, tapeFor(goal), policy, cap) };
}

/** Runs one part: every build in it, each cut at 25× the part's best so far. */
export function runPart(o: Oracle, c: number, part: Part, cap = CAP): Try[] {
  const out: Try[] = [];
  let best = cap;
  for (const p of part.builds) {
    const t = playTry(o, c, p, part, c === BEAVER ? cap : Math.min(cap, Math.max(1800, best * 25)));
    out.push(t);
    best = Math.min(best, t.sec);
  }
  return out;
}

/** Tries every affordable build for Challenge c's next completion in one thread; best first. */
export function attempt(o: Oracle, c: number, cap = CAP): Try[] {
  return parts(o, c)
    .flatMap((part) => runPart(o, c, part, cap))
    .sort((a, b) => a.sec - b.sec);
}
