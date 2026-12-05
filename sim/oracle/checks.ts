import { ORACLE_CHALLENGES } from "../../src/config";
import type { Oracle } from "../../src/game/state";
import { type Try, playTry } from "./attempt";
import { type Step, closing } from "./campaign";
import { CAP, build, clone, hours, name } from "./core";
import { pool } from "./pool";

const TOP = 12;

/** Replays one try's build, Frequency, preparation, and in-run policy on another machine. */
export function replay(o: Oracle, c: number, t: Try, cap: number): number {
  return playTry(o, c, t.p, t, cap).sec;
}

/** Returns the best of the top finishing tries replayed on a machine. */
export function bestReplay(o: Oracle, c: number, tries: Try[], cap = CAP): number {
  let best = Infinity;
  for (const t of tries.filter((x) => x.sec < CAP).slice(0, TOP)) best = Math.min(best, replay(o, c, t, Math.min(cap, best)));
  return best;
}

const slim = (tries: Try[]): Try[] => tries.filter((x) => x.sec < CAP).slice(0, TOP);
const replayed = (o: Oracle, c: number, tries: Try[]): Promise<number> => pool.run({ kind: "replay", o, c, tries: slim(tries), cap: CAP }, () => bestReplay(o, c, tries));

/** Lists, for each completion, the earlier completions whose rewards it needs: without one, its top tries never finish or take over 3× as long. */
export async function needs(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nDependencies (each completion's top tries replayed with one reward level of another Challenge removed, or all of them, or 8 fewer States; listed when that is over 3× slower or never):");
  const rows = await Promise.all(
    steps
      .filter((s) => s.kind === "challenge")
      .map(async (step) => {
        const o = step.before;
        const base = step.tries[0].sec;
        const removed = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] > 0 && c !== step.c);
        const without = (c: number, level: number): Promise<number> => {
          const x = clone(o);
          x.completions[c - 1] = level;
          return replayed(x, step.c, step.tries);
        };
        const secs = await Promise.all(removed.map((c) => without(c, o.completions[c - 1] - 1)));
        const none = await Promise.all(removed.map((c) => (o.completions[c - 1] > 1 ? without(c, 0) : Promise.resolve(secs[removed.indexOf(c)]))));
        const fewer = clone(o);
        fewer.states = Math.max(0, fewer.states - 8);
        const poorer = await replayed(fewer, step.c, step.tries);
        const out: string[] = [];
        removed.forEach((c, k) => {
          if (secs[k] >= CAP || secs[k] > 3 * base) out.push(`${name(c)} ${o.completions[c - 1]} (${hours(secs[k])} without it)`);
          else if (none[k] >= CAP || none[k] > 3 * base) out.push(`${name(c)} 1 (${hours(none[k])} without any)`);
        });
        return `  ${name(step.c)} ${o.completions[step.c - 1] + 1} (${hours(base)}): needs ${out.length ? out.join(", ") : "no other reward"}${poorer >= CAP ? "; 8 fewer States: never" : ""}`;
      }),
  );
  for (const r of rows) log(r);
}

/** Replays each completion at the state of the three steps before it: entered too early it never finishes. */
export async function timing(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nTiming (each completion's top tries replayed at the three steps before it):");
  const rows = await Promise.all(
    steps.map(async (step, k) => {
      if (step.kind !== "challenge") return null;
      const early = await Promise.all(
        steps.slice(Math.max(0, k - 3), k).map(async (s) => (s.before.completions[step.c - 1] !== step.before.completions[step.c - 1] ? "—" : hours(await replayed(s.before, step.c, step.tries)))),
      );
      return `  ${name(step.c)} ${step.before.completions[step.c - 1] + 1}: at steps −3…−1 ${early.join(", ")}; at its step ${hours(step.sec)}`;
    }),
  );
  for (const r of rows) if (r) log(r);
}

/** Closes the tape with every completion, then with each Challenge one completion short. */
export async function closure(o: Oracle, log: (s: string) => void): Promise<number> {
  const full = await pool.run({ kind: "closing", o, cap: 40 * 3600 }, () => closing(o));
  log(`\nClosure: every completion, ${build(full.p)}, ${hours(full.sec)} from ω to the 10-cell ceiling and Close`);
  const short = ORACLE_CHALLENGES.map((_, i) => {
    const x = clone(o);
    x.completions[i]--;
    return x;
  });
  const cap = Math.max(CAP, full.sec * 10);
  const results = await Promise.all(short.map((x) => pool.run({ kind: "closing", o: x, cap }, () => closing(x, cap))));
  results.forEach((r, i) => log(`  without ${name(i + 1)} ${o.completions[i]}: ${hours(r.sec)} (${r.sec === Infinity ? "never" : `${(r.sec / full.sec).toFixed(1)}×`})`));
  return full.sec;
}
