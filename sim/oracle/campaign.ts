import { ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { canClose, canHalt, challengeGoal, close, halt, haltNeed, retape, tapeFor as goalTape, writeRate } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { type Try, attempt } from "./attempt";
import { CAP, FULL, build, builds, clone, climb, hours, mark, name, play, ring, total, withProgram } from "./core";

/** One step of the campaign: a Halt or a Challenge completion. */
export interface Step {
  at: number;
  sec: number;
  kind: "halt" | "challenge";
  c: number;
  before: Oracle;
  tries: Try[];
  farm: number[];
  text: string;
}

/** Returns a farming run's seconds to a Halt at ceiling depth past the need, and its State gain. */
function farm(o: Oracle, p: readonly number[], depth: number, cap: number): { sec: number; gain: number; o: Oracle } {
  const x = withProgram(o, p);
  const sec = climb(x, goalTape(mark(depth)), mark(depth), { freq: true }, cap);
  if (sec === Infinity || !canHalt(x)) return { sec: Infinity, gain: 0, o: x };
  const before = x.states;
  halt(x);
  return { sec, gain: x.states - before, o: x };
}

/** Picks the Halt with the most States per hour among every build and ceiling up to two past the need. */
export function bestFarm(o: Oracle): { p: number[]; depth: number; sec: number; gain: number; o: Oracle } {
  let best = { p: o.program, depth: 0, sec: Infinity, gain: 0, o };
  const need = ORACLE.marks.findIndex((m) => m === haltNeed(o)) + 1;
  for (const p of builds(total(o)))
    for (let depth = need; depth <= Math.min(ORACLE.marks.length, need + 2); depth++) {
      const f = farm(o, p, depth, Math.min(6 * 3600, best.sec * 4 + 600));
      if (f.sec !== Infinity && f.gain / (f.sec + 30) > best.gain / (best.sec + 30)) best = { p: p.slice(), depth, ...f };
    }
  return best;
}

const done = (o: Oracle): boolean => o.completions.every((k, i) => k >= ORACLE_CHALLENGES[i].goals.length);

/** Summarizes the tries of one completion: best, finishers, the instructions and policies every finisher shares. */
export function summary(c: number, o: Oracle, tries: Try[], farmBuild: readonly number[]): string {
  const best = tries[0];
  const finish = tries.filter((x) => x.sec < CAP);
  const lo = [0, 1, 2].map((col) => Math.min(...finish.map((x) => x.p[col])));
  const hi = [0, 1, 2].map((col) => Math.max(...finish.map((x) => x.p[col])));
  const range = lo.map((l, col) => (l === hi[col] ? `${"WMQ"[col]}${l}` : `${"WMQ"[col]}${l}–${hi[col]}`)).join(" ");
  const freq = [...new Set(finish.map((x) => x.freq))];
  const hows = [...new Set(finish.map((x) => x.how.split(" ").slice(0, 2).join(" ")))];
  const lacking = tries.filter((x) => x.p.some((d, col) => d < lo[col] || d > hi[col]) || (freq.length === 1 && x.freq !== freq[0]));
  const plain = tries.find((x) => x.p.join() === farmBuild.join() && x.freq && (x.how === "" || x.how === "plain" || x.how === "held"));
  const goal = challengeGoal(o, c);
  return [
    `${name(c)} ${o.completions[c - 1] + 1} → ${goal ? ring(goal) : "?"}: best ${build(best.p)}${best.freq ? "" : " Frequency 0"}${best.how ? ` ${best.how}` : ""} ${hours(best.sec)}`,
    `    ${finish.length}/${tries.length} tries finish within ${hours(CAP)}; finishers have ${range}${freq.length === 1 ? (freq[0] ? ", Frequency on" : ", Frequency 0") : ""}${hows.length === 1 && hows[0] ? `, ${hows[0]}` : ""}; ${lacking.filter((x) => x.sec >= CAP).length}/${lacking.length} tries outside that never finish`,
    `    farming build ${build(farmBuild)} with Frequency, entered plainly: ${hours(plain?.sec ?? Infinity)}`,
  ].join("\n");
}

/** Plays the campaign greedily: the fastest feasible completion, else the best Halt; returns its steps. */
export function campaign(o0: Oracle, t0: number, log: (s: string) => void): { o: Oracle; t: number; steps: Step[] } {
  let o = o0;
  let t = t0;
  let farmBuild: number[] = [0, 0, 0];
  const steps: Step[] = [];
  for (let n = 0; n < 160 && !done(o) && t < 60 * 3600; n++) {
    const open = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] < ORACLE_CHALLENGES[c - 1].goals.length);
    const f = bestFarm(o);
    const cap = Math.min(CAP, Math.max(3600, f.sec * 3));
    const tries = open.map((c) => ({ c, tries: attempt(o, c) })).sort((a, b) => a.tries[0].sec - b.tries[0].sec);
    const next = tries[0];
    if (next && next.tries[0].sec <= cap) {
      const text = summary(next.c, o, next.tries, farmBuild);
      log(`  ${hours(t)}  ${text}`);
      steps.push({ at: t, sec: next.tries[0].sec, kind: "challenge", c: next.c, before: clone(o), tries: next.tries, farm: farmBuild, text });
      t += next.tries[0].sec;
      o = next.tries[0].o;
      continue;
    }
    if (f.sec === Infinity) {
      log(`  stuck at ${hours(t)}: no Halt; best ${tries.map((a) => `${name(a.c)} ${hours(a.tries[0].sec)}`).join(", ")}`);
      break;
    }
    farmBuild = f.p;
    steps.push({ at: t, sec: f.sec, kind: "halt", c: 0, before: clone(o), tries: [], farm: f.p, text: "" });
    t += f.sec;
    o = f.o;
    log(`  ${hours(t)}  halt ${o.halts}: ${build(f.p)} to ${ring(mark(f.depth))}, ${hours(f.sec)}, +${f.gain} States (${total(o)} total), head ${writeRate(o).toFixed(2)}/s`);
  }
  return { o, t, steps };
}

/** Plays the closing run: the best build on the longest tape to its ceiling, then Close; returns seconds. */
export function closing(o: Oracle, cap = 40 * 3600): { sec: number; p: number[] } {
  let best = { sec: Infinity, p: o.program };
  const all = builds(total(o)).filter((p) => total(o) < FULL || p.every((d) => d >= 2));
  for (const p of all) {
    const x = withProgram(o, p);
    retape(x, ORACLE.maxTape);
    const sec = play(x, canClose, { freq: true }, Math.min(cap, best.sec));
    if (sec < best.sec && close(x)) best = { sec, p: p.slice() };
  }
  return best;
}
