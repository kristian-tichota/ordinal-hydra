import { CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, canEnterChallenge, challengeGoal, enterChallenge, maxTape, omegaGoal, retape, rewriteSteps, runOracle } from "../../src/game/oracle";
import { ORACLE_RULES } from "../../src/config";
import type { Oracle } from "../../src/game/state";
import { CAP, type Hook, build, builds, clone, lengthen, play, tapeFor, total, withProgram } from "./core";
import { jumpRun, kraftName, kraftPlay, kraftSets, kraftTime, predictRun } from "./policies";

/** One way to play a completion and its time. */
export interface Try {
  p: number[];
  freq: boolean;
  tape: number;
  how: string;
  sec: number;
  o: Oracle;
  /** True for a build entered with no preparation or in-run move. */
  plain: boolean;
  order: number[] | null;
  manual: boolean;
}

/** A slice of one Challenge search, small enough for one worker. */
export interface Part {
  builds: number[][];
  freq: boolean;
  tape: number;
  order: number[] | null;
  manual: boolean;
  farm: number[];
  /** True for the full Program, granted the States it needs. */
  rich?: boolean;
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

/** Returns the allowed tapes whose ceiling reaches the goal; 0 for a Challenge's own. */
function tapesFor(o: Oracle, c: number): number[] {
  if (c === KOLMOGOROV || c === JUMP || c === CHAITIN) return [0];
  const goal = challengeGoal(o, c);
  if (goal === null) return [];
  const out: number[] = [];
  for (let s = tapeFor(goal); s <= maxTape(o); s++) out.push(s);
  return out;
}

/** Splits Challenge c's search into parts: plain entry and the moves its rule invites. */
export function parts(o: Oracle, c: number, farm: readonly number[]): Part[] {
  const all = builds(total(o));
  const out: Part[] = [];
  const lengthens = c === KOLMOGOROV && !ORACLE_RULES.kolmogorovFixed[Math.min(2, o.completions[KOLMOGOROV - 1])];
  const orders: (number[] | null)[] = lengthens || c === HALTING ? [null, ...ORDERS] : c === JUMP || c === RECURSION ? [null, []] : [null];
  const manuals = c === HALTING ? [false, true] : [false];
  for (const tape of tapesFor(o, c))
    for (const order of orders)
      for (const manual of manuals)
        for (const freq of [true, false])
          for (let k = 0; k < all.length; k += CHUNK) out.push({ builds: all.slice(k, k + CHUNK), freq, tape, order, manual, farm: farm.slice() });
  for (const freq of [true, false]) out.push({ builds: [[4, 4, 4]], freq, tape: tapesFor(o, c)[0] ?? 0, order: null, manual: false, farm: farm.slice(), rich: true });
  return out;
}

/** Names a try's tape and in-run policy. */
export function howOf(c: number, t: Pick<Part, "tape" | "order" | "manual">): string {
  const bits: string[] = [];
  if (t.tape > 0) bits.push(`tape ${t.tape}`);
  if (t.order && c === KOLMOGOROV) bits.push(`lengthen ${t.order.map((k) => "WMQ"[k]).join("")}`);
  if (t.order && c === HALTING) bits.push(`surprise ${t.order.map((k) => "WMQ"[k]).join("")}${t.manual ? " +Frequency by hand" : ""}`);
  if (t.order && c === JUMP) bits.push("oracle chain");
  if (t.order && c === RECURSION) bits.push("Frequency after the rewrite");
  return bits.join(" ");
}

/** Lists the Programs worth ending as Turing Jump oracles: Write-free builds the budget buys. */
function oracleBuilds(o: Oracle): number[][] {
  return builds(total(o)).filter((p) => p[0] === 0);
}

/** Plays one try of Challenge c's next completion with Program p. */
export function playTry(o0: Oracle, c: number, p: readonly number[], part: Omit<Part, "builds">, cap = CAP): Try {
  const o = part.rich ? { ...o0, states: o0.states + 45 } : o0;
  const base = { p: p.slice(), freq: part.freq, tape: part.tape, how: part.rich ? "full Program" : howOf(c, part), plain: part.order === null && !part.rich, order: part.order, manual: part.manual };
  if (c === CHAITIN) {
    const k = kraftTime(o, p, part.freq);
    return { ...base, how: `alone ${k.weight} ${k.sec}`, sec: k.weight >= omegaGoal(o) ? k.sec : Infinity, o };
  }
  if (c === JUMP && part.order) {
    const j = jumpRun(o, p, part.freq, oracleBuilds(o), cap);
    return { ...base, how: `oracle ${j.how}`, sec: j.sec, o: j.o };
  }
  const x = withProgram(o, p, part.freq);
  if (challengeGoal(x, c) === null || !canEnterChallenge(x, c) || !enterChallenge(x, c)) return { ...base, sec: Infinity, o: x };
  if (part.tape > 0 && x.tape !== part.tape && !retape(x, part.tape)) return { ...base, sec: Infinity, o: x };
  if (c === HALTING && part.order) return { ...base, sec: predictRun(x, part.order, part.manual, cap), o: x };
  const before = x.completions[c - 1];
  if (c === RECURSION && part.order) {
    const held = holdFrequency(x, cap);
    return { ...base, sec: held + play(x, (y) => y.completions[c - 1] > before, undefined, cap - held), o: x };
  }
  const hook: Hook | undefined = part.order ? lengthen(part.order) : undefined;
  const sec = play(x, (y) => y.completions[c - 1] > before, hook, cap);
  return { ...base, sec, o: x };
}

/** Runs Recursion Theorem with Frequency off until the rewrite ends; returns seconds. */
function holdFrequency(o: Oracle, cap: number): number {
  const auto = o.auto;
  o.auto = false;
  let t = 0;
  while (o.runWrites < rewriteSteps(o) && o.halted === 0 && t < cap) {
    const r = runOracle(o, cap - t, true);
    t += r.used;
    if (r.used <= 0) break;
  }
  o.auto = auto;
  return t;
}

/** Runs one part: every build in it. */
export function runPart(o: Oracle, c: number, part: Part, cap = CAP): Try[] {
  return part.builds.map((p) => playTry(o, c, p, part, cap));
}

/** Adds Chaitin's Ω antichain tries built from the single-Program halting times; best first. */
export function finish(o: Oracle, c: number, tries: Try[]): Try[] {
  if (c !== CHAITIN) return tries.sort((a, b) => a.sec - b.sec);
  const out = tries.slice();
  for (const freq of [true, false]) {
    const items = tries.filter((t) => t.freq === freq).map((t) => {
      const [, weight, sec] = t.how.split(" ");
      return { p: t.p, sec: Number(sec), weight: Number(weight) };
    });
    for (const k of kraftSets(items, omegaGoal(o), 6)) {
      const played = kraftPlay(o, k.set, freq);
      out.push({ p: k.set[0], freq, tape: 0, how: kraftName(k), sec: played.sec, o: played.o, plain: false, order: [], manual: false });
    }
  }
  return out.sort((a, b) => a.sec - b.sec);
}

/** Tries every affordable build for Challenge c's next completion in one thread; best first. */
export function attempt(o: Oracle, c: number, farm: readonly number[], cap = CAP): Try[] {
  return finish(
    o,
    c,
    parts(o, c, farm).flatMap((part) => runPart(clone(o), c, part, cap)),
  );
}

export { build };
