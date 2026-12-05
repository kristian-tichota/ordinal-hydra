import { ORACLE_CHALLENGES } from "../../src/config";
import { JUMP, KOLMOGOROV, challengeGoal, tapeFor } from "../../src/game/oracle";
import type { Oracle } from "../../src/game/state";
import type { Try } from "./attempt";
import { type Step, closing } from "./campaign";
import { CAP, build, challengeRun, clone, hours, lengthen, name, spentOf, withProgram } from "./core";

const TOP = 12;

/** Replays one try's build, Frequency, and in-run policy on another machine; Turing Jump keeps that machine's prior. */
function replay(o: Oracle, c: number, t: Try, cap: number): number {
  const goal = challengeGoal(o, c);
  if (goal === null) return Infinity;
  const x = c === JUMP ? clone(o) : withProgram(o, t.p);
  if (c === JUMP) {
    const pre = t.prep?.(x) ?? 0;
    if (pre === Infinity) return Infinity;
    x.states += spentOf(x.program) - spentOf(t.p);
    if (x.states < 0) return Infinity;
    x.program = t.p.slice();
  }
  const order = t.how.startsWith("lengthen") ? [...t.how.split(" ")[1]].map((k) => "WMQ".indexOf(k)) : null;
  return challengeRun(x, c, tapeFor(goal), c === KOLMOGOROV && order ? { freq: t.freq, tick: lengthen(order) } : { freq: t.freq }, cap);
}

/** Returns the best of the top finishing tries replayed on a machine. */
function bestReplay(o: Oracle, c: number, tries: Try[], cap = CAP): number {
  let best = Infinity;
  for (const t of tries.filter((x) => x.sec < CAP).slice(0, TOP)) best = Math.min(best, replay(o, c, t, Math.min(cap, best)));
  return best;
}

/** Lists, for each completion, the earlier completions whose rewards it needs: without one, its top builds never finish. */
export function needs(steps: Step[], log: (s: string) => void): void {
  log("\nDependencies (each completion replayed with one earlier reward level removed; Turing Jump replays rerun their preparation):");
  for (const step of steps.filter((s) => s.kind === "challenge")) {
    const o = step.before;
    const base = step.tries[0].sec;
    const out: string[] = [];
    for (let c = 1; c <= ORACLE_CHALLENGES.length; c++) {
      if (o.completions[c - 1] === 0 || c === step.c) continue;
      const x = clone(o);
      x.completions[c - 1]--;
      const sec = bestReplay(x, step.c, step.tries);
      if (sec >= CAP || sec > 3 * base) out.push(`${name(c)} ${o.completions[c - 1]} (${hours(sec)})`);
    }
    const fewer = clone(o);
    fewer.states = Math.max(0, fewer.states - 8);
    const poorer = bestReplay(fewer, step.c, step.tries);
    log(`  ${name(step.c)} ${o.completions[step.c - 1] + 1} (${hours(base)}): needs ${out.length ? out.join(", ") : "no other reward"}${poorer >= CAP ? "; 8 fewer States: never" : ""}`);
  }
}

/** Replays each completion at the state of the three steps before it: entered too early it never finishes. */
export function timing(steps: Step[], log: (s: string) => void): void {
  log("\nTiming (each completion's top builds replayed at the three steps before it):");
  steps.forEach((step, k) => {
    if (step.kind !== "challenge") return;
    const early = steps.slice(Math.max(0, k - 3), k).map((s) => {
      const x = clone(s.before);
      x.completions = x.completions.slice();
      if (x.completions[step.c - 1] !== step.before.completions[step.c - 1]) return "—";
      return hours(bestReplay(x, step.c, step.tries));
    });
    log(`  ${name(step.c)} ${step.before.completions[step.c - 1] + 1}: at steps −3…−1 ${early.join(", ")}; at its step ${hours(step.sec)}`);
  });
}

/** Closes the tape with every completion, then with each Challenge one completion short. */
export function closure(o: Oracle, log: (s: string) => void): number {
  const full = closing(o);
  log(`\nClosure: every completion, ${build(full.p)}, ${hours(full.sec)} from ω to the 10-cell ceiling and Close`);
  for (let c = 1; c <= ORACLE_CHALLENGES.length; c++) {
    const x = clone(o);
    x.completions[c - 1]--;
    const r = closing(x, Math.max(CAP, full.sec * 10));
    log(`  without ${name(c)} ${o.completions[c - 1]}: ${hours(r.sec)} (${r.sec === Infinity ? "never" : `${(r.sec / full.sec).toFixed(1)}×`})`);
  }
  return full.sec;
}
