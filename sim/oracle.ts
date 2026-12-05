import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE, ORACLE_CHALLENGES } from "../src/config";
import { atCeiling, buyFreqMax, canHalt, canLimit, challengeGoal, checkChallenge, enterChallenge, halt, haltNeed, limit, restartRun, retape, stepMachine, tapeFor, topIndex, topLabel } from "../src/game/oracle";
import { type Oracle, freshOracle } from "../src/game/state";
import { type X, bigText, cmp } from "../src/math/extended";

const DT = Number(process.env["ORACLE_DT"] ?? 2);
const CAP = Number(process.env["ORACLE_CAP"] ?? 12) * 3600;
const quiet = process.argv.includes("--quiet");
const clone = (o: Oracle): Oracle => structuredClone(o);
const hours = (sec: number): string => (sec === Infinity ? "never" : sec >= 3600 ? `${(sec / 3600).toFixed(1)} h` : `${(sec / 60).toFixed(1)} min`);
const ring = (l: X): string => bigText(l);
const mark = (k: number): X => ORACLE.marks[k - 1];
const reached = (o: Oracle, k: number): boolean => cmp(topLabel(o), mark(k)) >= 0;
const markOf = (l: X): number => ORACLE.marks.findIndex((m) => cmp(m, l) === 0) + 1;
const build = (p: readonly number[]): string => p.map((d, c) => (d ? "WMQ"[c] + d : "")).join("") || "none";
const END = ORACLE.marks.length;

type Policy = "all" | "inner" | "top" | "none";
const POLICIES: readonly Policy[] = ["all", "none"];
const allowed = (o: Oracle, p: Policy) => (i: number): boolean => p === "all" || (p === "inner" ? i === 0 : p === "top" ? i === topIndex(o) : false);

/** Plays a run on the shortest tape that reaches target with a Frequency policy until stop() or the cap; returns seconds. */
function run(o: Oracle, stop: (o: Oracle) => boolean, policy: Policy, target: X, cap = CAP): number {
  retape(o, tapeFor(target));
  for (let t = 0; t <= cap; t += DT) {
    if (stop(o)) return t;
    if (atCeiling(o)) return Infinity;
    stepMachine(o, DT);
    if (policy !== "none") buyFreqMax(o, allowed(o, policy));
  }
  return Infinity;
}

const spentOf = (p: readonly number[]): number => p.reduce((s, d) => s + INSTRUCTION_COSTS.slice(0, d).reduce((a, b) => a + b, 0), 0);

/** Lists every Program a State budget buys. */
function builds(states: number): number[][] {
  const out: number[][] = [];
  const max = INSTRUCTIONS[0].length;
  for (let w = 0; w <= max; w++) for (let m = 0; m <= max; m++) for (let q = 0; q <= max; q++) if (spentOf([w, m, q]) <= states) out.push([w, m, q]);
  return out;
}

function withProgram(o: Oracle, p: readonly number[]): Oracle {
  const c = clone(o);
  c.states += spentOf(c.program) - spentOf(p);
  c.program = p.slice();
  c.challenge = 0;
  restartRun(c);
  return c;
}

function tutorial(): { o: Oracle; sec: number } {
  const o = freshOracle(true);
  const marks: string[] = [];
  let t = 0;
  let rings = o.labels.length;
  for (; t < CAP && !o.limit; t += DT) {
    stepMachine(o, DT);
    buyFreqMax(o);
    if (o.labels.length > rings) {
      rings = o.labels.length;
      marks.push(`${ring(topLabel(o))} ${hours(t)}`);
    }
    if (canLimit(o)) limit(o);
  }
  if (!quiet) console.log(`tutorial: ${marks.join(", ")}, Limit ${hours(t)}`);
  return { o, sec: t };
}

interface Try {
  p: number[];
  policy: Policy;
  sec: number;
  o: Oracle;
}

/** Plays Challenge c's next completion with Program p and a Frequency policy; returns seconds and the machine after it. */
function challengeRun(o: Oracle, p: readonly number[], c: number, policy: Policy, cap = CAP): { sec: number; o: Oracle } {
  const x = withProgram(o, p);
  const goal = challengeGoal(x, c);
  if (goal === null || !enterChallenge(x, c)) return { sec: Infinity, o: x };
  const before = x.completions[c - 1];
  return { sec: run(x, (y) => (checkChallenge(y), y.completions[c - 1] > before), policy, goal, cap), o: x };
}

function attempt(o: Oracle, c: number): Try[] {
  const out: Try[] = [];
  let best = CAP;
  for (const p of builds(o.states + spentOf(o.program)))
    for (const policy of POLICIES) {
      const r = challengeRun(o, p, c, policy, Math.min(CAP, best * 25));
      out.push({ p, policy, sec: r.sec, o: r.o });
      best = Math.min(best, r.sec);
    }
  return out.sort((a, b) => a.sec - b.sec || a.o.tape - b.o.tape);
}

/** Returns one farming run's seconds to a Halt at a tape ceiling past the need, and its State gain. */
function farm(o: Oracle, p: readonly number[], depth: number, policy: Policy): { sec: number; gain: number; o: Oracle } {
  const x = withProgram(o, p);
  const sec = run(x, (y) => reached(y, depth) && canHalt(y), policy, mark(depth), 6 * 3600);
  if (sec === Infinity) return { sec, gain: 0, o: x };
  const before = x.states;
  halt(x);
  return { sec, gain: x.states - before, o: x };
}

/** Picks the best States per hour; deeper farms than the need stay within the current tape. */
function bestFarm(o: Oracle): { p: number[]; depth: number; sec: number; gain: number; o: Oracle } {
  let best = { p: o.program, depth: 0, sec: Infinity, gain: 0, o };
  const need = markOf(haltNeed(o));
  for (const p of builds(o.states + spentOf(o.program)))
    for (let depth = need; depth <= Math.max(need, o.tape - 2); depth++) {
      const f = farm(o, p, depth, "all");
      if (f.sec !== Infinity && f.gain / (f.sec + 30) > best.gain / (best.sec + 30)) best = { p, depth, ...f };
    }
  return best;
}

function report(c: number, tries: Try[], at: number, o: Oracle): void {
  const best = tries[0];
  const finish = tries.filter((x) => x.sec < Infinity);
  const key = [0, 1, 2].map((col) => Math.min(...finish.map((x) => x.p[col])));
  const policies = [...new Set(finish.map((x) => x.policy))];
  const lacking = tries.filter((x) => x.p.some((d, col) => d < key[col]));
  const name = `${ORACLE_CHALLENGES[c - 1].name} ${o.completions[c - 1] + 1}`;
  const held = tries.find((x) => x.p.join() === o.program.join() && x.policy === "all");
  console.log(`  ${hours(at)}  ${name} → ${ring(challengeGoal(o, c) ?? mark(1))} (tape ${o.tape}): best ${build(best.p)} ${best.policy === "none" ? "without Frequency " : ""}${hours(best.sec)} ending at tape ${best.o.tape} · ${finish.length}/${tries.length} build-policy pairs finish within ${hours(CAP)}, all contain ${build(key)}${policies.length === 1 ? ` and ${policies[0] === "none" ? "no Frequency" : "Frequency"}` : ""} · ${lacking.length} lacking it: never · held ${build(o.program)} ${hours(held?.sec ?? Infinity)}`);
  if (!quiet) for (const x of tries.slice(0, 4)) console.log(`        ${build(x.p)}/${x.policy} ${hours(x.sec)}`);
}

if (process.argv.includes("--matrix")) {
  const base = tutorial().o;
  const budgets = (process.env["STATES"] ?? "6,9,13,18,24,31").split(",").map(Number);
  const states = (process.env["DONE"] ?? "000,100,010,001,110,101,011,111,211,121,112").split(",").map((d) => d.split("").map(Number));
  const tapeLen = Number(process.env["TAPE"] ?? ORACLE.tapeStart);
  for (const budget of budgets)
    for (const done of states) {
      const x = clone(base);
      x.states = budget;
      x.halts = 6;
      x.tape = tapeLen;
      x.completions = done.slice();
      const row = [1, 2, 3].filter((c) => done[c - 1] < 2).map((c) => {
        const tries = attempt(x, c);
        const ok = tries.filter((y) => y.sec < Infinity);
        const show = ok.slice(0, 3).map((y) => `${build(y.p)} ${hours(y.sec)}`).join(", ");
        return `${ORACLE_CHALLENGES[c - 1].name.split(" ")[0]}${done[c - 1] + 1}: ${ok.length}/${tries.length} [${show}]`;
      });
      console.log(`S${budget} ${done.join("")} | ${row.join(" | ")}`);
    }
  process.exit(0);
}

if (process.argv.includes("--walls")) {
  const o = tutorial().o;
  const list = (process.env["BUILDS"] ?? "000,100,001,010,110,011,111,210,201,221,222,331,333,444").split(",").map((b) => b.split("").map(Number));
  const last = Number(process.env["MARKS"] ?? 6);
  for (const p of list) {
    const marks: string[] = [];
    for (let k = 1; k <= last; k++) {
      const x = withProgram(o, p);
      const sec = run(x, (y) => reached(y, k), (process.env["POLICY"] ?? "all") as Policy, mark(k), 8 * 3600);
      marks.push(`${ring(mark(k))} ${hours(sec)}`);
      if (sec === Infinity) break;
    }
    console.log(`${build(p).padEnd(10)} ${marks.join(", ")}`);
  }
  process.exit(0);
}

const start = tutorial();
let o = start.o;
let t = start.sec;
const done = (x: Oracle): boolean => x.completions.every((k, i) => k >= ORACLE_CHALLENGES[i].goals.length);
for (let step = 0; step < 80 && !done(o) && t < 80 * 3600; step++) {
  const open = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] < ORACLE_CHALLENGES[c - 1].goals.length);
  const tries = open.map((c) => ({ c, tries: attempt(o, c) })).sort((a, b) => a.tries[0].sec - b.tries[0].sec);
  const farmNext = bestFarm(o);
  const next = tries[0];
  if (next && next.tries[0].sec < Infinity && next.tries[0].sec <= Math.max(3600, farmNext.sec * 3)) {
    report(next.c, next.tries, t, o);
    o = next.tries[0].o;
    t += next.tries[0].sec;
    continue;
  }
  if (farmNext.sec === Infinity) {
    console.log(`  stuck at ${hours(t)}: no Halt within 6 h; best Challenges ${tries.map((a) => `${ORACLE_CHALLENGES[a.c - 1].name} ${hours(a.tries[0].sec)}`).join(", ")}`);
    break;
  }
  o = farmNext.o;
  t += farmNext.sec;
  if (!quiet) console.log(`  ${hours(t)}  halt ${o.halts}: ${build(farmNext.p)} to ${ring(mark(farmNext.depth))}, ${hours(farmNext.sec)}, +${farmNext.gain} States (${o.states + spentOf(o.program)} total), tape ${o.tape}`);
}
let finish = Infinity;
let endTape = o.tape;
for (let step = 0; step < 40 && finish === Infinity && t < 80 * 3600; step++) {
  let fastest = Infinity;
  for (const p of builds(o.states + spentOf(o.program))) {
    const x = withProgram(o, p);
    const sec = run(x, (y) => reached(y, END), "all", mark(END), Math.min(8 * 3600, fastest));
    if (sec < fastest) {
      fastest = sec;
      endTape = x.tape;
    }
  }
  const full = o.states + spentOf(o.program) >= spentOf(INSTRUCTIONS.map((col) => col.length));
  if (full && fastest < Infinity) {
    finish = fastest;
    break;
  }
  const farmNext = bestFarm(o);
  if (fastest <= Math.max(1800, farmNext.sec * 3)) finish = fastest;
  else if (farmNext.sec === Infinity) break;
  else {
    o = farmNext.o;
    t += farmNext.sec;
    if (!quiet) console.log(`  ${hours(t)}  halt ${o.halts}: ${build(farmNext.p)}, ${hours(farmNext.sec)}, +${farmNext.gain} States (${o.states + spentOf(o.program)} total), tape ${o.tape}`);
  }
}
console.log(`challenges done at ${hours(t)} (tape ${o.tape}); ${ring(mark(END))} reached ${hours(finish)} later at tape ${endTape}; whole part ${hours(t + finish)} (tutorial ${hours(start.sec)}); halts ${o.halts}, States ${o.states + spentOf(o.program)}`);
