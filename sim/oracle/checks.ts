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
  return playTry(o, c, t.p, { ...t, farm: farm.slice() }, cap).sec;
}

/** Returns the best of the top finishing tries replayed on a machine. */
export function bestReplay(o: Oracle, c: number, tries: Try[], farm: readonly number[], cap = CAP): number {
  let best = Infinity;
  for (const t of tries.filter((x) => x.sec <= CAP).slice(0, TOP)) best = Math.min(best, replay(clone(o), c, t, farm, cap));
  return best;
}

const slim = (tries: Try[]): Try[] => tries.filter((x) => x.sec <= CAP).slice(0, TOP).map((x) => ({ ...x, o: undefined as unknown as Oracle }));

/** Returns a copy with Challenge x's completions lowered to level, the difference moved to Challenges whose rewards only add Halt States, so the tape cap stays. */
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

/** Lists the earlier rewards each completion needs: searched again with one level, then every level, of another Challenge moved to Halt-only rewards. */
export async function needs(steps: Step[], log: (s: string) => void): Promise<void> {
  log("\nDependencies (each completion searched again with one level, then all levels, of another Challenge's rewards swapped for Halt-only rewards at the same tape cap; listed when nothing finishes within 7 days):");
  const rows = await Promise.all(
    steps
      .filter((s) => s.kind === "challenge")
      .map(async (step) => {
        const o = step.before;
        const out: string[] = [];
        for (let x = 1; x <= ORACLE_CHALLENGES.length; x++) {
          if (x === step.c || o.completions[x - 1] === 0) continue;
          for (const level of [o.completions[x - 1] - 1, 0]) {
            const y = substitute(o, x, level, step.c);
            if (!y) continue;
            const tries = await pool.attempt(y, step.c, step.farm);
            if (tries[0].sec > CAP) {
              out.push(`${name(x)} ${level + 1}`);
              break;
            }
            if (level === 0) break;
          }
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
