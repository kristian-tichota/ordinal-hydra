import { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, buyInstruction, canEnterChallenge, challengeGoal, chaitinGoal, enterChallenge, instructionCap, maxTape, retape, topLabel } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { cmp } from "../../src/math/extended";
import { antichains, chaitinRun, collectTime, setName } from "./chaitin";
import { AUTO, CAP, type FreqPlan, type Hook, builds, clone, drive, lengthen, tapeFor, total, withProgram } from "./core";
import { payPlans, payRun, planName } from "./halting";
import { jumpTry, references } from "./jump";

/** One way to play a completion and its time. */
export interface Try {
  p: number[];
  /** Frequency plan: −1 autobuy, 0–9 a held level, 1000 + 100a + 10b + j a raise. */
  freq: number;
  tape: number;
  plan: number;
  how: string;
  sec: number;
  o: Oracle;
  /** True for a build entered with autobuy on and no preparation or in-run move. */
  plain: boolean;
  /** True for the full Program, granted the States it needs. */
  full?: boolean;
}

/** A slice of one Challenge search, small enough for one worker. */
export interface Part {
  builds: number[][];
  freq: number;
  tape: number;
  /** Challenge move: Kolmogorov lengthening order, Busy Beaver slowing column, Halting plans, Turing Jump setups. */
  plan: number;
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
const MOVE = 1;

/** Decodes a Frequency plan code. */
export function freqPlan(code: number): FreqPlan {
  if (code < 0) return AUTO;
  if (code < 1000) return () => code;
  const a = Math.floor(code / 100) % 10;
  const b = Math.floor(code / 10) % 10;
  const j = code % 10;
  return (o) => (o.runWrites < j ? a : b);
}

const freqText = (code: number): string => (code < 0 ? "" : code < 1000 ? ` Frequency ${code}` : ` Frequency ${Math.floor(code / 100) % 10}→${Math.floor(code / 10) % 10} at subscript ${code % 10}`);

/** Returns the allowed tapes whose ceiling reaches the goal; 0 for a Challenge's own tape. */
function tapesFor(o: Oracle, c: number): number[] {
  if (c === KOLMOGOROV || c === CHAITIN || c === HALTING) return [0];
  const goal = challengeGoal(o, c);
  if (goal === null) return [];
  const out: number[] = [];
  for (let s = tapeFor(goal); s <= maxTape(o) && out.length < 3; s++) out.push(s);
  return out;
}

/** Lists Busy Beaver Frequency plans: autobuy, every held level, and one raise mid-run. */
function beaverFreqs(): number[] {
  const out = [-1];
  for (let a = 0; a <= 6; a++) out.push(a);
  for (let a = 0; a < 6; a++) for (let b = a + 1; b <= 6; b++) for (const j of [1, 2, 4]) out.push(1000 + 100 * a + 10 * b + j);
  return out;
}

/** Splits Challenge c's search into parts: plain entries and the moves its rule invites. */
export function parts(o: Oracle, c: number, farm: readonly number[]): Part[] {
  const all = builds(total(o)).filter((p) => p[0] + p[1] + p[2] <= instructionCap(o, c));
  const out: Part[] = [];
  const add = (bs: number[][], freq: number, tape: number, plan: number): void => {
    for (let k = 0; k < bs.length; k += CHUNK) out.push({ builds: bs.slice(k, k + CHUNK), freq, tape, plan, farm: farm.slice() });
  };
  for (const tape of tapesFor(o, c)) {
    for (const freq of [-1, 0]) add(all, freq, tape, 0);
    if (c === KOLMOGOROV) for (let k = 0; k < ORDERS.length; k++) for (const freq of [-1, 0]) add(all, freq, tape, MOVE + k);
    if (c === BEAVER) {
      for (const freq of beaverFreqs().slice(2)) add(all, freq, tape, 0);
      for (let col = 0; col < 3; col++) for (const freq of [-1, 0, 1, 2, 3]) add(all, freq, tape, MOVE + col);
    }
    if (c === JUMP) for (const freq of [-1, 0]) add(all, freq, tape, MOVE);
  }
  if (c === HALTING) {
    out.push({ builds: [[0, 0, 0]], freq: -1, tape: 0, plan: MOVE, farm: farm.slice() });
    out.push({ builds: [[4, 4, 4]], freq: -1, tape: 0, plan: MOVE, farm: farm.slice(), rich: true });
  } else if (c !== CHAITIN) {
    out.push({ builds: [[4, 4, 4]], freq: -1, tape: tapesFor(o, c)[0] ?? 0, plan: 0, farm: farm.slice(), rich: true });
  }
  return out;
}

/** Plays one try of Challenge c's next completion with Program p. */
export function playTry(o0: Oracle, c: number, p: readonly number[], part: Omit<Part, "builds">, cap = CAP): Try[] {
  const o = part.rich ? { ...o0, states: o0.states + 45 } : o0;
  const base = { p: p.slice(), freq: part.freq, tape: part.tape, plan: part.plan, plain: part.plan === 0 && part.freq < 0 && !part.rich, full: part.rich === true };
  const how = (h: string): string => `${part.rich ? "full Program " : ""}${part.tape > 0 ? `tape ${part.tape} ` : ""}${h}${freqText(part.freq)}`.trim();
  if (c === HALTING && part.plan === MOVE) return payPlans(o, part.rich ? p : undefined).map((plan) => ({ ...base, p: plan.enter, plain: false, how: how(planName(plan)), ...payRun(o, plan, cap) }));
  if (c === CHAITIN) return [{ ...base, how: how("alone"), sec: collectTime(o, p, part.freq < 0), o }];
  if (c === JUMP && part.plan === MOVE)
    return references(o).map((ref) => {
      const r = jumpTry(o, ref, p, part.freq < 0, part.tape, cap);
      return { ...base, plain: ref.how === "no setup", how: how(`after ${ref.how}`), ...r };
    });
  const x = withProgram(o, p, part.freq < 0);
  if (challengeGoal(x, c) === null || !canEnterChallenge(x, c) || !enterChallenge(x, c)) return [{ ...base, how: how("plain"), sec: Infinity, o: x }];
  if (part.tape > 0 && x.tape !== part.tape && !retape(x, part.tape)) return [{ ...base, how: how("plain"), sec: Infinity, o: x }];
  const before = x.completions[c - 1];
  let hook: Hook | undefined;
  let name = "plain";
  if (c === KOLMOGOROV && part.plan >= MOVE) {
    hook = lengthen(ORDERS[part.plan - MOVE]);
    name = `lengthen ${ORDERS[part.plan - MOVE].map((k) => "WMQ"[k]).join("")}`;
  }
  if (c === BEAVER && part.plan >= MOVE) {
    const col = part.plan - MOVE;
    const goal = challengeGoal(x, c);
    hook = (y) => goal !== null && cmp(topLabel(y), goal) >= 0 && y.halted === 0 && buyInstruction(y, col);
    name = `${"WMQ"[col]} past the goal`;
  }
  const sec = drive(x, (y) => y.completions[c - 1] > before, hook, freqPlan(part.freq), cap);
  return [{ ...base, how: how(name), sec, o: x }];
}

/** Runs one part: every build in it. */
export function runPart(o: Oracle, c: number, part: Part, cap = CAP): Try[] {
  return part.builds.flatMap((p) => playTry(o, c, p, part, cap));
}

/** Adds Chaitin's Ω sets built from the single-Program times; best first. */
export function finish(o: Oracle, c: number, tries: Try[]): Try[] {
  if (c !== CHAITIN) return tries.sort((a, b) => a.sec - b.sec);
  const out = tries.map((t) => ({ ...t, sec: Infinity, how: `${t.how} ${t.sec}` }));
  const x = clone(o);
  x.challenge = CHAITIN;
  const goal = chaitinGoal(x);
  for (const freq of [-1, 0]) {
    const items = tries.filter((t) => t.freq === freq).map((t) => ({ p: t.p, sec: t.sec }));
    for (const a of antichains(items, goal)) {
      const r = chaitinRun(o, a.set, freq < 0);
      out.push({ p: a.set[0], freq, tape: 0, plan: MOVE, how: `${setName(a)}${freqText(freq)}`, sec: r.sec, o: r.o, plain: false });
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
