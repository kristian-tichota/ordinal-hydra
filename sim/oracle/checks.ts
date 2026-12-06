import { ORACLE_CHALLENGES } from "../../src/config";
import { HALTING, JUMP, KOLMOGOROV, RECURSION } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import { type Try, playTry } from "./attempt";
import { type Step, closing } from "./campaign";
import { CAP, build, clone, hours, name } from "./core";
import { pool } from "./pool";

const TOP = 12;

/** Replays one try's build, Frequency, tape, preparation, and in-run policy on another machine. */
export function replay(o: Oracle, c: number, t: Try, farm: readonly number[], cap: number): number {
  return Math.min(Infinity, ...playTry(o, c, t.p, { ...t, farm: farm.slice() }, cap).map((x) => x.sec));
}

/** Returns the best of the top finishing tries replayed on a machine. */
export function bestReplay(o: Oracle, c: number, tries: Try[], farm: readonly number[], cap = CAP): number {
  let best = Infinity;
  for (const t of tries.filter((x) => x.sec <= CAP).slice(0, TOP)) best = Math.min(best, replay(clone(o), c, t, farm, cap));
  return best;
}

const slim = (tries: Try[]): Try[] => tries.filter((x) => x.sec <= CAP).slice(0, TOP).map((x) => ({ ...x, o: undefined as unknown as Oracle }));

/** Lowers Challenge x to level, moving the rest to Halt-only rewards at equal tape cap. */
function substitute(o: Oracle, x: number, level: number, keep: number): Oracle | null {
  const y = clone(o);
  let moved = y.completions[x - 1] - level;
  y.completions[x - 1] = level;
  for (const z of [JUMP, KOLMOGOROV, RECURSION, HALTING])
    while (moved > 0 && z !== x && z !== keep && y.completions[z - 1] < 3 && (z === JUMP || z === KOLMOGOROV || y.completions[z - 1] >= 1)) {
      y.completions[z - 1]++;
      moved--;
    }
  return moved > 0 ? null : y;
}

/** True when some try finishes on a machine: the step's best tries replayed first, then a full search. */
async function finishes(o: Oracle, c: number, step: Step): Promise<boolean> {
  if (bestReplay(clone(o), c, step.tries, step.farm) <= CAP) return true;
  const tries = await pool.attempt(o, c, step.farm);
  return tries[0].sec <= CAP;
}

/** Lists the earlier rewards each completion needs, by substituting Halt-only rewards for them. */
export async function needs(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nDependencies (each completion searched again with another Challenge's last reward level swapped for Halt-only rewards at the same tape cap; listed when nothing finishes within 7 days):");
  const rows = await Promise.all(
    steps
      .filter((s) => s.kind === "challenge")
      .map(async (step) => {
        const o = step.before;
        const out = await Promise.all(
          ORACLE_CHALLENGES.map(async (_, i) => {
            const x = i + 1;
            if (x === step.c || o.completions[i] === 0) return "";
            const y = substitute(o, x, o.completions[i] - 1, step.c);
            return y && !(await finishes(y, step.c, step)) ? `${name(x)} ${o.completions[i]}` : "";
          }),
        );
        const need = out.filter((n) => n);
        return `  ${name(step.c)} ${o.completions[step.c - 1] + 1}: needs ${need.length ? need.join(", ") : "no other reward"}`;
      }),
  );
  for (const r of rows) log(r);
}

/** Searches each completion at the step before it: entered earlier, nothing finishes. */
export async function timing(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nTiming (each completion searched in full at the step before it; best time or never):");
  const rows = await Promise.all(
    steps.map(async (step, k) => {
      if (step.kind !== "challenge" || k === 0) return null;
      const s = steps[k - 1];
      if (s.before.completions[step.c - 1] !== step.before.completions[step.c - 1]) return null;
      const tries = await pool.attempt(s.before, step.c, s.farm);
      return `  ${name(step.c)} ${step.before.completions[step.c - 1] + 1}: at the step before ${hours(tries[0].sec)}; at its step ${hours(step.sec)}`;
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
