import { ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { canClose, canHalt, challengeGoal, close, halt, haltNeed, maxTape, retape } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import type { Try } from "./attempt";
import { CAP, FULL, build, builds, clone, climb, hours, mark, name, play, ring, spentOf, tapeFor, total, withProgram } from "./core";
import { pool } from "./pool";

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

/** Returns a farming run's seconds to a Halt at a ceiling depth, and its State gain. */
function farm(o: Oracle, p: readonly number[], depth: number, cap: number): { sec: number; gain: number; o: Oracle } {
  const x = withProgram(o, p);
  const s = tapeFor(mark(depth));
  if (s > maxTape(x)) return { sec: Infinity, gain: 0, o: x };
  const sec = climb(x, s, mark(depth), cap);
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
      const f = farm(o, p, depth, Math.min(CAP, best.sec * 4 + 600));
      if (f.sec !== Infinity && f.gain / (f.sec + 30) > best.gain / (best.sec + 30)) best = { p: p.slice(), depth, ...f };
    }
  return best;
}

const done = (o: Oracle): boolean => o.completions.every((k, i) => k >= ORACLE_CHALLENGES[i].goals.length);

/** Summarizes the tries of one completion: best, finishers, and what every finisher shares. */
export function summary(c: number, o: Oracle, tries: Try[], farmBuild: readonly number[]): string {
  const best = tries[0];
  const finish = tries.filter((x) => x.sec <= CAP);
  const lo = [0, 1, 2].map((col) => Math.min(...finish.map((x) => x.p[col])));
  const hi = [0, 1, 2].map((col) => Math.max(...finish.map((x) => x.p[col])));
  const range = finish.length ? lo.map((l, col) => (l === hi[col] ? `${"WMQ"[col]}${l}` : `${"WMQ"[col]}${l}–${hi[col]}`)).join(" ") : "—";
  const freq = [...new Set(finish.map((x) => x.freq))];
  const ways = [...new Set(finish.map((x) => x.how || "plain"))];
  const plain = tries.filter((x) => !x.prep && !x.order);
  const simple = plain.filter((x) => x.sec <= CAP);
  const farmed = tries.find((x) => x.p.join() === farmBuild.join() && x.freq && !x.prep && !x.order);
  const goal = challengeGoal(o, c);
  return [
    `${name(c)} ${o.completions[c - 1] + 1} → ${goal ? ring(goal) : "?"}: best ${build(best.p)}${best.freq ? "" : " Frequency 0"}${best.how ? ` ${best.how}` : ""} ${hours(best.sec)}`,
    `    ${finish.length}/${tries.length} tries finish within 7 days; finishers have ${range}${freq.length === 1 ? (freq[0] ? ", Frequency on" : ", Frequency 0") : ""}; ways: ${ways.slice(0, 6).join(", ")}${ways.length > 6 ? ", …" : ""}`,
    `    builds entered plainly (no preparation or in-run move): ${simple.length}/${plain.length} finish${simple.length ? ` (${[...new Set(simple.map((x) => build(x.p)))].slice(0, 8).join(", ")})` : ""}; farming build ${build(farmBuild)}: ${hours(farmed?.sec ?? Infinity)}`,
  ].join("\n");
}

const signature = (o: Oracle): string => `${o.completions.join("")}:${total(o)}:${o.jumps}`;

/** Plays the campaign greedily: the fastest feasible completion, else the best Halt; returns its steps. */
export async function campaign(o0: Oracle, t0: number, log: (s: string) => void): Promise<{ o: Oracle; t: number; steps: Step[] }> {
  let o = o0;
  let t = t0;
  let farmBuild: number[] = [0, 0, 0];
  const steps: Step[] = [];
  const known = new Map<number, { sig: string; tries: Try[] }>();
  const estimate = async (c: number): Promise<Try[]> => {
    const k = known.get(c);
    if (k && k.sig === signature(o)) return k.tries;
    const tries = await pool.attempt(o, c, farmBuild);
    known.set(c, { sig: signature(o), tries });
    return tries;
  };
  for (let n = 0; n < 200 && !done(o) && t < 200 * 3600; n++) {
    const open = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] < ORACLE_CHALLENGES[c - 1].goals.length);
    const f = bestFarm(o);
    if (f.sec !== Infinity) farmBuild = f.p;
    const rich = total(o) >= FULL;
    const cap = rich ? CAP : Math.max(2 * 3600, f.sec * 3);
    const ranked = (await Promise.all(open.map(async (c) => ({ c, tries: await estimate(c) })))).sort((a, b) => a.tries[0].sec - b.tries[0].sec);
    const pick = ranked[0];
    if (pick && pick.tries[0].sec <= cap) {
      const text = summary(pick.c, o, pick.tries, farmBuild);
      log(`  ${hours(t)}  ${text}`);
      steps.push({ at: t, sec: pick.tries[0].sec, kind: "challenge", c: pick.c, before: clone(o), tries: pick.tries, farm: farmBuild, text });
      t += pick.tries[0].sec;
      o = pick.tries[0].o;
      o.auto = true;
      continue;
    }
    if (f.sec === Infinity || (rich && o.halts >= ORACLE.haltNeeds.length)) {
      log(`  stuck at ${hours(t)}: ${f.sec === Infinity ? "no Halt" : "the Program is full"}; best ${ranked.map((a) => `${name(a.c)} ${hours(a.tries[0].sec)}`).join(", ")}`);
      break;
    }
    steps.push({ at: t, sec: f.sec, kind: "halt", c: 0, before: clone(o), tries: [], farm: f.p, text: "" });
    t += f.sec;
    o = f.o;
    log(`  ${hours(t)}  halt ${o.halts}: ${build(f.p)} to ${ring(mark(f.depth))}, ${hours(f.sec)}, +${f.gain} States (${total(o)} total), tape cap ${maxTape(o)}`);
  }
  return { o, t, steps };
}

/** Plays the closing run: the best build on the longest tape to its ceiling, then Close; returns seconds. */
export function closing(o: Oracle, cap = CAP): { sec: number; p: number[] } {
  let best = { sec: Infinity, p: o.program };
  const all = builds(total(o)).filter((p) => total(o) < FULL || p.every((d) => d >= 2));
  for (const p of all) {
    const x = withProgram(o, p);
    if (!retape(x, ORACLE.maxTape)) continue;
    const sec = play(x, canClose, undefined, Math.min(cap, best.sec));
    if (sec < best.sec && close(x)) best = { sec, p: p.slice() };
  }
  return best;
}
