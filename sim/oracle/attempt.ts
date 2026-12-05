import { ORACLE } from "../../src/config";
import { BEAVER, JUMP, KOLMOGOROV, challengeGoal, retape } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { CAP, type Policy, build, builds, challengeRun, clone, lengthen, play, spentOf, tapeFor, total, withProgram } from "./core";

/** One way to play a Challenge completion: build, Frequency, preparation or in-run policy, and its time. */
export interface Try {
  p: number[];
  freq: boolean;
  how: string;
  sec: number;
  o: Oracle;
  prep?: (o: Oracle) => number;
}

const ORDERS: readonly (readonly number[])[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/** A preparation before entering Turing Jump: a run whose tape rank becomes the prior. */
interface Prep {
  how: string;
  run: (o: Oracle) => number;
}

/** Lists Turing Jump preparations: as held, or a run on each tape with the held Program or the Q column full, stopped after one subscript. */
function preps(o: Oracle): Prep[] {
  const out: Prep[] = [{ how: "held", run: () => 0 }];
  const programs = [o.program.slice()];
  if (o.program[2] < 4 && total(o) >= spentOf([o.program[0], o.program[1], 4])) programs.push([0, 0, 4]);
  for (const p of programs)
    for (let s = ORACLE.tapeStart; s <= ORACLE.maxTape; s++) {
      const tag = `${build(p)}@${s}`;
      const setup = (x: Oracle): void => {
        x.states += spentOf(x.program) - spentOf(p);
        x.program = p.slice();
        retape(x, s);
      };
      out.push({ how: `prep ${tag}·1`, run: (x) => (setup(x), play(x, (y) => y.runWrites >= 1, { freq: true }, 3 * 3600)) });
    }
  return out;
}

/** Plays one try: a copy with Program p, entered into Challenge c. */
function tryOne(o: Oracle, c: number, p: readonly number[], policy: Policy, cap: number): { sec: number; o: Oracle } {
  const x = withProgram(o, p);
  const goal = challengeGoal(x, c);
  if (goal === null) return { sec: Infinity, o: x };
  return { sec: challengeRun(x, c, tapeFor(goal), policy, cap), o: x };
}

/** Tries every affordable build for Challenge c's next completion; best first. */
export function attempt(o: Oracle, c: number, cap = CAP): Try[] {
  const out: Try[] = [];
  let best = cap;
  const limitOf = (): number => Math.min(cap, Math.max(1800, best * 25));
  const all = builds(total(o));
  const push = (t: Try): void => {
    out.push(t);
    best = Math.min(best, t.sec);
  };
  if (c === JUMP) {
    const jump = (prep: Prep, p: readonly number[], cut: number): Try | null => {
      const x = clone(o);
      const pre = prep.run(x);
      if (pre === Infinity) return null;
      x.states += spentOf(x.program) - spentOf(p);
      if (x.states < 0) return null;
      x.program = p.slice();
      const goal = challengeGoal(x, c);
      const sec = goal === null ? Infinity : challengeRun(x, c, tapeFor(goal), { freq: false }, cut);
      return { p: p.slice(), freq: false, how: prep.how, sec: pre + sec, o: x, prep: prep.run };
    };
    const reference = all.reduce((a, b) => (spentOf(b) > spentOf(a) && b[1] <= 2 ? b : a), [0, 0, 0]);
    const ranked = preps(o)
      .map((prep) => ({ prep, t: jump(prep, reference, cap) }))
      .filter((r) => r.t !== null)
      .sort((a, b) => (a.t?.sec ?? Infinity) - (b.t?.sec ?? Infinity));
    for (const r of ranked.slice(3)) if (r.t) push(r.t);
    for (const { prep } of ranked.slice(0, 3))
      for (const p of all) {
        const t = jump(prep, p, limitOf());
        if (t) push(t);
      }
  } else if (c === KOLMOGOROV) {
    for (const p of all)
      for (const freq of [true, false]) {
        const plain = tryOne(o, c, p, { freq }, limitOf());
        push({ p, freq, how: "plain", sec: plain.sec, o: plain.o });
        for (const order of ORDERS) {
          const r = tryOne(o, c, p, { freq, tick: lengthen(order) }, limitOf());
          push({ p, freq, how: `lengthen ${order.map((k) => "WMQ"[k]).join("")}`, sec: r.sec, o: r.o });
        }
      }
  } else {
    for (const p of all)
      for (const freq of [true, false]) {
        const r = tryOne(o, c, p, { freq }, c === BEAVER ? cap : limitOf());
        push({ p, freq, how: "", sec: r.sec, o: r.o });
      }
  }
  return out.sort((a, b) => a.sec - b.sec);
}
