import { ORACLE_CHALLENGES } from "../../src/config";
import type { Oracle } from "../../src/game/state";
import { type Try, playTry } from "./attempt";
import { type Step, closing } from "./campaign";
import { CAP, build, clone, hours, name } from "./core";
import { pool } from "./pool";

const TOP = 12;

/** Replays one try's build, Frequency, tape, preparation, and in-run policy on another machine. */
export function replay(o: Oracle, c: number, t: Try, farm: readonly number[], cap: number): number {
  return playTry(o, c, t.p, { ...t, farm: farm.slice() }, cap).sec;
}

/** Returns the best of the top finishing tries replayed on a machine. */
export function bestReplay(o: Oracle, c: number, tries: Try[], farm: readonly number[], cap = CAP): number {
  let best = Infinity;
  for (const t of tries.filter((x) => x.sec <= CAP).slice(0, TOP)) best = Math.min(best, replay(clone(o), c, t, farm, cap));
  return best;
}

const slim = (tries: Try[]): Try[] => tries.filter((x) => x.sec <= CAP).slice(0, TOP).map((x) => ({ ...x, o: undefined as unknown as Oracle }));

/** Lists, for each completion, the earlier rewards it needs: without one level of another Challenge, a full search finds no finisher. */
export async function needs(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nDependencies (each completion searched again with one reward level of another Challenge removed; listed when nothing finishes within 7 days):");
  const rows = await Promise.all(
    steps
      .filter((s) => s.kind === "challenge")
      .map(async (step) => {
        const o = step.before;
        const removed = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] > 0 && c !== step.c);
        const out: string[] = [];
        for (const c of removed) {
          const x = clone(o);
          x.completions[c - 1]--;
          const tries = await pool.attempt(x, step.c, step.farm);
          if (tries[0].sec > CAP) out.push(`${name(c)} ${o.completions[c - 1]}`);
        }
        return `  ${name(step.c)} ${o.completions[step.c - 1] + 1}: needs ${out.length ? out.join(", ") : "no other reward"}`;
      }),
  );
  for (const r of rows) log(r);
}

/** Searches each completion at the state of the steps before it: entered earlier, nothing finishes. */
export async function timing(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nTiming (each completion searched in full at the three steps before it; best time or never):");
  const rows = await Promise.all(
    steps.map(async (step, k) => {
      if (step.kind !== "challenge") return null;
      const early = await Promise.all(
        steps.slice(Math.max(0, k - 3), k).map(async (s) => {
          if (s.before.completions[step.c - 1] !== step.before.completions[step.c - 1]) return "—";
          const tries = await pool.attempt(s.before, step.c, s.farm);
          return hours(tries[0].sec);
        }),
      );
      return `  ${name(step.c)} ${step.before.completions[step.c - 1] + 1}: at steps −3…−1 ${early.join(", ")}; at its step ${hours(step.sec)}`;
    }),
  );
  for (const r of rows) if (r) log(r);
}

/** Closes the tape with every completion, then with each Challenge one completion short. */
export async function closure(o: Oracle, log: (s: string) => void): Promise<number> {
  const full = await pool.run({ kind: "closing", o, cap: CAP }, () => closing(o));
  log(`\nClosure: every completion, ${build(full.p)}, ${hours(full.sec)} from ω to the 10-cell ceiling and Close`);
  const short = ORACLE_CHALLENGES.map((_, i) => {
    const x = clone(o);
    x.completions[i]--;
    return x;
  });
  const results = await Promise.all(short.map((x) => pool.run({ kind: "closing", o: x, cap: CAP }, () => closing(x, CAP))));
  results.forEach((r, i) => log(`  without ${name(i + 1)} ${o.completions[i]}: ${hours(r.sec)}${r.sec === Infinity ? " (the 10-cell tape needs every completion)" : ""}`));
  return full.sec;
}

export { slim };
