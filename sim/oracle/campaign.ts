import { ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { RECURSION, canClose, canHalt, challengeGoal, close, frequencyOn, halt, haltNeed, retape, tapeFor as goalTape, writeRate } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import type { Try } from "./attempt";
import { replay } from "./checks";
import { pool } from "./pool";
import { CAP, FULL, build, builds, clone, climb, hours, mark, name, play, ring, spentOf, total, withProgram } from "./core";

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

/** Lists the Programs a budget buys that no further instruction fits into. */
function maximal(states: number): number[][] {
  return builds(states).filter((p) => [0, 1, 2].every((col) => p[col] >= 4 || spentOf(p.map((d, k) => (k === col ? d + 1 : d))) > states));
}

/** Picks the Halt with the most States per hour among every build and ceiling up to two past the need. */
export function bestFarm(o: Oracle): { p: number[]; depth: number; sec: number; gain: number; o: Oracle } {
  let best = { p: o.program, depth: 0, sec: Infinity, gain: 0, o };
  const need = ORACLE.marks.findIndex((m) => m === haltNeed(o)) + 1;
  for (const p of maximal(total(o)))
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
  const lacking = tries.filter((x) => x.p.some((d, col) => d < lo[col] || d > hi[col]) || (freq.length === 1 && x.freq !== freq[0]));
  const kinds = [...new Set(tries.map((x) => x.how.split(" ")[0]))].filter((k) => k);
  const byKind = kinds.map((k) => {
    const all = tries.filter((x) => x.how.startsWith(k));
    const ok = all.filter((x) => x.sec < CAP);
    return `${k} ${ok.length}/${all.length}${ok.length ? ` (best ${hours(ok[0].sec)})` : ""}`;
  });
  const fixed = c === RECURSION ? `; finishers with a partly written column: ${finish.filter((x) => x.p.some((d) => d > 0 && d < 4)).length}` : "";
  const plain = tries.find((x) => x.p.join() === farmBuild.join() && (x.freq || !frequencyOn({ ...o, challenge: c })) && (x.how === "" || x.how === "plain" || x.how === "held"));
  const goal = challengeGoal(o, c);
  return [
    `${name(c)} ${o.completions[c - 1] + 1} → ${goal ? ring(goal) : "?"}: best ${build(best.p)}${best.freq ? "" : " Frequency 0"}${best.how ? ` ${best.how}` : ""} ${hours(best.sec)}`,
    `    ${finish.length}/${tries.length} tries finish within ${hours(CAP)}; finishers have ${range}${freq.length === 1 ? (freq[0] ? ", Frequency on" : ", Frequency 0") : ""}; ${lacking.filter((x) => x.sec >= CAP).length}/${lacking.length} tries outside that never finish${byKind.length ? `; by approach: ${byKind.join(", ")}` : ""}${fixed}`,
    `    farming build ${build(farmBuild)} entered plainly: ${hours(plain?.sec ?? Infinity)}`,
  ].join("\n");
}

const signature = (o: Oracle): string => `${o.completions.join("")}:${total(o)}`;

/** Plays the campaign greedily: the fastest feasible completion, else the best Halt; returns its steps. */
export async function campaign(o0: Oracle, t0: number, log: (s: string) => void): Promise<{ o: Oracle; t: number; steps: Step[] }> {
  let o = o0;
  let t = t0;
  let farmBuild: number[] = [0, 0, 0];
  const steps: Step[] = [];
  const known = new Map<number, { sig: string; states: number; done: string; tries: Try[] }>();
  /** Returns Challenge c's tries now: a full search when its rewards or budget moved enough, else the last finishers replayed. */
  const estimate = async (c: number, full: boolean): Promise<Try[]> => {
    const k = known.get(c);
    if (k && k.sig === signature(o)) return k.tries;
    if (!full && k && k.done === o.completions.join("") && total(o) < k.states * 1.25 + 2) {
      const finish = k.tries.filter((x) => x.sec < CAP).slice(0, 6);
      if (finish.length === 0) return k.tries;
      return finish.map((x) => ({ ...x, sec: replay(o, c, x, CAP) })).sort((a, b) => a.sec - b.sec);
    }
    const tries = await pool.attempt(o, c);
    known.set(c, { sig: signature(o), states: total(o), done: o.completions.join(""), tries });
    return tries;
  };
  for (let n = 0; n < 200 && !done(o) && t < 60 * 3600; n++) {
    const open = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] < ORACLE_CHALLENGES[c - 1].goals.length);
    const f = bestFarm(o);
    const cap = Math.min(CAP, Math.max(7200, f.sec * 3));
    const ranked = (await Promise.all(open.map(async (c) => ({ c, tries: await estimate(c, false) })))).sort((a, b) => a.tries[0].sec - b.tries[0].sec);
    const low = Math.min(...o.completions);
    const pick = ranked.find((r) => o.completions[r.c - 1] === low && r.tries[0].sec <= cap) ?? ranked[0];
    if (pick && pick.tries[0].sec <= cap) {
      const tries = await estimate(pick.c, true);
      if (tries[0].sec <= cap) {
        const text = summary(pick.c, o, tries, farmBuild);
        log(`  ${hours(t)}  ${text}`);
        steps.push({ at: t, sec: tries[0].sec, kind: "challenge", c: pick.c, before: clone(o), tries, farm: farmBuild, text });
        t += tries[0].sec;
        o = tries[0].o;
        continue;
      }
    }
    if (f.sec === Infinity) {
      log(`  stuck at ${hours(t)}: no Halt; best ${ranked.map((a) => `${name(a.c)} ${hours(a.tries[0].sec)}`).join(", ")}`);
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
