import { ORACLE, ORACLE_CHALLENGES } from "../../src/config";
import { HALTING, canClose, canHalt, challengeGoal, close, halt, haltNeed, maxTape, retape } from "../../src/game/oracle";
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

/** Returns a farming run's seconds to a Halt and its State gain. */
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

/** Picks the Halt with the most States per hour. */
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

const HOUR = 3600;

const done = (o: Oracle): boolean => o.completions.every((k, i) => k >= ORACLE_CHALLENGES[i].goals.length);

/** Returns the instructions every finisher of a set shares, column by column: the essential build. */
function essential(finish: Try[]): string {
  const lo = [0, 1, 2].map((col) => Math.min(...finish.map((x) => x.p[col])));
  const hi = [0, 1, 2].map((col) => Math.max(...finish.map((x) => x.p[col])));
  return finish.length ? lo.map((l, col) => (l === hi[col] ? `${"WMQ"[col]}${l}` : `${"WMQ"[col]}${l}–${hi[col]}`)).join(" ") : "—";
}

/** Summarizes one completion's tries: best, finishers, shared build, plain, farming, and full builds. */
export function summary(c: number, o: Oracle, tries: Try[], farmBuild: readonly number[]): string {
  const best = tries[0];
  const finish = tries.filter((x) => x.sec <= CAP);
  const ways = [...new Set(finish.map((x) => x.how.replace(/^tape \d+ /, "") || "plain"))];
  const plain = tries.filter((x) => x.plain);
  const simple = plain.filter((x) => x.sec <= CAP);
  const timeOf = (p: readonly number[]): number => Math.min(Infinity, ...plain.filter((x) => x.p.join() === p.join()).map((x) => x.sec));
  const farmed = timeOf(farmBuild);
  const full = hours(Math.min(Infinity, ...tries.filter((x) => x.full).map((x) => x.sec)));
  const goal = challengeGoal(o, c);
  return [
    `${name(c)} ${o.completions[c - 1] + 1} → ${goal ? ring(goal) : "?"} at ${total(o)} States: best ${build(best.p)} ${best.how} ${hours(best.sec)}`,
    `    ${finish.length}/${tries.length} tries finish within 7 days; essential build ${essential(finish)}; ways: ${ways.slice(0, 4).join("; ")}${ways.length > 4 ? "; …" : ""}`,
    `    plain entries: ${simple.length}/${plain.length} finish${simple.length ? ` (${[...new Set(simple.map((x) => build(x.p)))].slice(0, 8).join(", ")})` : ""}; farming build ${build(farmBuild)}: ${hours(farmed)}; full Program: ${full}`,
  ].join("\n");
}

/** Lists the completions the farming build, entered plainly, or the full Program finishes. */
export function guards(steps: Step[]): string {
  const noted: string[] = [];
  const bad = steps
    .filter((s) => s.kind === "challenge")
    .flatMap((s) => {
      const hits = s.tries.filter((x) => x.sec <= CAP && (x.full || (x.plain && x.p.join() === s.farm.join())));
      if (!hits.length) return [];
      const manualHp3 = s.c === HALTING && s.before.completions[HALTING - 1] === 2 && hits.every((x) => x.full && !x.plain);
      if (manualHp3) {
        noted.push(`${name(s.c)} 3 (${hours(Math.min(...hits.map((x) => x.sec)))} with manual Frequency buys)`);
        return [];
      }
      return [`${name(s.c)} ${s.before.completions[s.c - 1] + 1} (${[...new Set(hits.map((x) => (x.full ? "full Program" : `farming ${build(x.p)}`)))].join(", ")})`];
    });
  const tail = noted.length ? `; accepted by rule: ${noted.join("; ")}` : "";
  return `Farming build and full Program: ${bad.length ? `finish ${bad.join("; ")}` : "both fail every completion within 7 days"}${tail}`;
}

const signature = (o: Oracle): string => `${o.completions.join("")}:${total(o)}:${o.seen}:${o.jumpSeen}:${o.haltSeen}`;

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
    const cap = rich ? CAP : 1.1 * HOUR;
    const fair = (tries: Try[]): Try => tries.find((x) => !x.full || rich) ?? tries[0];
    const ranked = (await Promise.all(open.map(async (c) => ({ c, tries: await estimate(c) })))).map((a) => ({ ...a, best: fair(a.tries) })).sort((a, b) => a.best.sec - b.best.sec);
    const pick = ranked[0];
    if (pick && pick.best.sec <= cap) {
      const text = summary(pick.c, o, pick.tries, farmBuild);
      log(`  ${hours(t)}  ${text}`);
      steps.push({ at: t, sec: pick.best.sec, kind: "challenge", c: pick.c, before: clone(o), tries: pick.tries, farm: farmBuild, text });
      t += pick.best.sec;
      o = pick.best.o;
      o.auto = true;
      continue;
    }
    if (f.sec === Infinity || (rich && o.halts >= ORACLE.haltNeeds.length)) {
      log(`  stuck at ${hours(t)}: ${f.sec === Infinity ? "no Halt" : "the Program is full"}; best ${ranked.map((a) => `${name(a.c)} ${hours(a.best.sec)}`).join(", ")}`);
      break;
    }
    steps.push({ at: t, sec: f.sec, kind: "halt", c: 0, before: clone(o), tries: [], farm: f.p, text: "" });
    t += f.sec;
    o = f.o;
    log(`  ${hours(t)}  halt ${o.halts}: ${build(f.p)} to ${ring(mark(f.depth))}, ${hours(f.sec)}, +${f.gain} States (${total(o)} total), tape cap ${maxTape(o)}`);
  }
  return { o, t, steps };
}

/** Plays the best closing run on the longest tape; returns seconds. */
export function closing(o: Oracle, cap = CAP): { sec: number; p: number[] } {
  let best = { sec: Infinity, p: o.program };
  const all = builds(total(o)).filter((p) => total(o) < FULL || p.every((d) => d >= 2));
  for (const p of all) {
    const x = withProgram(o, p);
    if (x.tape !== ORACLE.maxTape && !retape(x, ORACLE.maxTape)) continue;
    const sec = play(x, canClose, undefined, Math.min(cap, best.sec));
    if (sec < best.sec && close(x)) best = { sec, p: p.slice() };
  }
  return best;
}
