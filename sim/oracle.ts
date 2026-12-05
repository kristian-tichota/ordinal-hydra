import { INSTRUCTION_COSTS, INSTRUCTIONS, ORACLE_CHALLENGES } from "../src/config";
import { atEnd, buyFreqMax, canHalt, haltNeed, canHyperjump, canLimit, checkChallenge, enterChallenge, halt, hyperjump, limit, restartRun, stepMachine, topLabel } from "../src/game/oracle";
import { type Oracle, freshOracle } from "../src/game/state";
import { OMEGA_LABEL, labelHtml } from "../src/math/buchholz";

const DT = Number(process.env["ORACLE_DT"] ?? 2);
const CAP = Number(process.env["ORACLE_CAP"] ?? 4) * 3600;
const quiet = process.argv.includes("--quiet");
const clone = (o: Oracle): Oracle => structuredClone(o);
const hours = (sec: number): string => (sec === Infinity ? "never" : sec >= 3600 ? `${(sec / 3600).toFixed(2)} h` : `${(sec / 60).toFixed(1)} min`);
const label = (l: number): string => `Ω${labelHtml(l)}`;
const build = (p: readonly number[]): string => p.map((d, c) => (d ? "WMQ"[c] + d : "")).join("") || "none";

/** Plays one run with Frequency max and hyperjumps up to a depth. */
function run(o: Oracle, stop: (o: Oracle) => boolean, depth = Infinity, cap = CAP): number {
  for (let t = 0; t <= cap; t += DT) {
    if (stop(o)) return t;
    stepMachine(o, DT);
    buyFreqMax(o);
    while (canHyperjump(o) && o.labels.filter((l) => l > OMEGA_LABEL).length < depth) hyperjump(o);
  }
  return Infinity;
}

function tutorial(): { o: Oracle; sec: number } {
  const o = freshOracle(true);
  let t = 0;
  const marks: string[] = [];
  for (; t < CAP && !o.limit; t += DT) {
    stepMachine(o, DT);
    buyFreqMax(o);
    while (canHyperjump(o)) {
      hyperjump(o);
      marks.push(`${label(topLabel(o))} ${hours(t)}`);
    }
    if (canLimit(o)) limit(o);
  }
  if (!quiet) console.log(`tutorial: ${marks.join(", ")}, Limit ${hours(t)}`);
  return { o, sec: t };
}

/** Lists every Program a State budget buys that leaves no instruction affordable. */
function builds(states: number): number[][] {
  const out: number[][] = [];
  const cost = (d: number): number => INSTRUCTION_COSTS.slice(0, d).reduce((a, b) => a + b, 0);
  const max = INSTRUCTIONS[0].length;
  for (let w = 0; w <= max; w++)
    for (let m = 0; m <= max; m++)
      for (let q = 0; q <= max; q++) {
        const spent = cost(w) + cost(m) + cost(q);
        if (spent > states) continue;
        const left = states - spent;
        const more = [w, m, q].some((d) => d < max && INSTRUCTION_COSTS[d] <= left);
        if (!more) out.push([w, m, q]);
      }
  return out;
}

function withProgram(o: Oracle, p: number[]): Oracle {
  const c = clone(o);
  c.states += spentOf(c.program) - spentOf(p);
  c.program = p.slice();
  c.challenge = 0;
  restartRun(c);
  return c;
}

/** Seconds to the next completion of Challenge c with Program p. */
function challengeTime(o: Oracle, p: number[], c: number, cap = CAP): number {
  const x = withProgram(o, p);
  if (!enterChallenge(x, c)) return Infinity;
  const before = x.completions[c - 1];
  return run(x, (y) => (checkChallenge(y), y.completions[c - 1] > before), Infinity, cap);
}

/** Returns one farming run's seconds to its Halt and the States it pays. */
function farm(o: Oracle, p: number[], depth: number): { sec: number; gain: number; o: Oracle } {
  const x = withProgram(o, p);
  const need = haltNeed(x) - OMEGA_LABEL;
  if (depth < need) return { sec: Infinity, gain: 0, o: x };
  const sec = run(x, (y) => atEnd(y) && topLabel(y) >= haltNeed(y) && (y.labels.filter((l) => l > OMEGA_LABEL).length >= depth || !canHyperjumpSoon(y)), depth);
  const before = x.states;
  if (!canHalt(x)) return { sec: Infinity, gain: 0, o: x };
  halt(x);
  return { sec, gain: x.states - before, o: x };
}

function canHyperjumpSoon(o: Oracle): boolean {
  const y = clone(o);
  for (let t = 0; t < 120; t += DT) {
    stepMachine(y, DT);
    buyFreqMax(y);
    if (canHyperjump(y)) return true;
  }
  return false;
}

/** Picks the Program and depth with the most States per hour for the next Halt. */
function bestFarm(o: Oracle): { p: number[]; depth: number; sec: number; gain: number; o: Oracle } {
  let best = { p: o.program, depth: 0, sec: Infinity, gain: 0, o };
  for (const p of builds(o.states + spentOf(o.program))) {
    for (let depth = 0; depth <= 4; depth++) {
      const f = farm(o, p, depth);
      if (f.sec === Infinity) continue;
      if (f.gain / (f.sec + 1) > best.gain / (best.sec + 1)) best = { p, depth, ...f };
    }
  }
  return best;
}

function spentOf(p: readonly number[]): number {
  return p.reduce((s, d) => s + INSTRUCTION_COSTS.slice(0, d).reduce((a, b) => a + b, 0), 0);
}

interface Attempt {
  c: number;
  best: number;
  p: number[];
  table: { p: number[]; sec: number }[];
}

function attempt(o: Oracle, c: number): Attempt {
  const table = builds(o.states + spentOf(o.program)).map((p) => ({ p, sec: challengeTime(o, p, c) }));
  table.sort((a, b) => a.sec - b.sec);
  return { c, best: table[0]?.sec ?? Infinity, p: table[0]?.p ?? [0, 0, 0], table };
}

function report(a: Attempt, at: number, o: Oracle): void {
  const n = a.table.length;
  const ok = a.table.filter((x) => x.sec <= 3600).length;
  const close = a.table.filter((x) => x.sec <= a.best * 1.5).length;
  const naive = [0, 1, 2].map((col) => {
    const p = [0, 0, 0];
    let left = o.states + spentOf(o.program);
    while (p[col] < 4 && INSTRUCTION_COSTS[p[col]] <= left) left -= INSTRUCTION_COSTS[p[col]++];
    const hit = a.table.find((x) => x.p.join() === p.join());
    return `${build(p)} ${hours(hit?.sec ?? challengeTime(o, p, a.c))}`;
  });
  const name = ORACLE_CHALLENGES[a.c - 1].name;
  const asIs = challengeTime(o, o.program, a.c);
  console.log(`  ${hours(at)}  ${name} ${o.completions[a.c - 1] + 1}: best ${build(a.p)} ${hours(a.best)} · farming build ${build(o.program)} ${hours(asIs)} · ${close}/${n} builds within 1.5× · ${ok}/${n} within 1 h · single-column ${naive.join(", ")}`);
}

if (process.argv.includes("--matrix")) {
  const base = tutorial().o;
  for (const states of [5, 9, 15, 23, 33, 45]) {
    for (const done of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1], [2, 1, 1], [2, 2, 1]]) {
      const o = clone(base);
      o.states = states;
      o.halts = 8;
      o.completions = done.slice();
      const row = [1, 2, 3].filter((c) => done[c - 1] < 2).map((c) => {
        const a = attempt(o, c);
        const singles = a.table.filter((x) => x.p.filter((d) => d > 0).length === 1).map((x) => hours(x.sec));
        return `${ORACLE_CHALLENGES[c - 1].name.split(" ")[0]}${done[c - 1] + 1} ${build(a.p)} ${hours(a.best)} (${a.table.filter((x) => x.sec <= 3600).length}/${a.table.length} ≤1h; singles ${singles.join("/")})`;
      });
      console.log(`S${states} done ${done.join("")}: ${row.join(" | ")}`);
    }
  }
  process.exit(0);
}

const start = tutorial();
let o = start.o;
let t = start.sec;
const goalAll = (x: Oracle): boolean => x.completions.every((k, i) => k >= ORACLE_CHALLENGES[i].goals.length);
let idle = 0;
for (let step = 0; step < 80 && !goalAll(o) && t < 60 * 3600 && idle < 6; step++) {
  const open = ORACLE_CHALLENGES.map((_, i) => i + 1).filter((c) => o.completions[c - 1] < ORACLE_CHALLENGES[c - 1].goals.length);
  const tries = open.map((c) => attempt(o, c)).sort((a, b) => a.best - b.best);
  const next = tries[0];
  const farmNext = bestFarm(o);
  if (next && next.best <= Math.max(2400, farmNext.sec * 2) && next.best < Infinity) {
    report(next, t, o);
    for (const other of tries.slice(1)) if (!quiet) console.log(`      (${ORACLE_CHALLENGES[other.c - 1].name} ${o.completions[other.c - 1] + 1} best ${build(other.p)} ${hours(other.best)})`);
    const x = withProgram(o, next.p);
    enterChallenge(x, next.c);
    const before = x.completions[next.c - 1];
    run(x, (y) => (checkChallenge(y), y.completions[next.c - 1] > before));
    o = x;
    t += next.best;
    continue;
  }
  if (farmNext.sec === Infinity) {
    console.log(`  stuck: no Halt and no Challenge within reach (${tries.map((a) => `${ORACLE_CHALLENGES[a.c - 1].name} ${build(a.p)} ${hours(a.best)}`).join(", ")})`);
    break;
  }
  idle = o.states + spentOf(o.program) >= 45 ? idle + 1 : 0;
  o = farmNext.o;
  t += farmNext.sec;
  if (!quiet) console.log(`  ${hours(t)}  halt ${o.halts}: ${build(farmNext.p)} depth ${farmNext.depth}, ${hours(farmNext.sec)}, +${farmNext.gain} States (${o.states + spentOf(o.program)} total)`);
}
const reach = clone(o);
const final = run(reach, (y) => topLabel(y) >= OMEGA_LABEL + 4);
console.log(`done ${hours(t)}: completions ${o.completions.join("/")}, halts ${o.halts}, States ${o.states + spentOf(o.program)}; Ω_(ω+4) in a fresh run: ${hours(final)}`);
