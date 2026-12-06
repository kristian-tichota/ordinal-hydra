import { LAST_HALTED, LAST_JUMP, ORACLE, ORACLE_RULES } from "../../src/config";
import { BEAVER, JUMP, KOLMOGOROV, canEnterChallenge, canHalt, challengeGoal, enterChallenge, exitChallenge, halt, maxTape, retape, ringRanks, runOracle, stalled } from "../../src/game/oracle";
import { record } from "../../src/game/oracle/run";
import type { Oracle } from "../../src/game/state";
import { AUTO, CAP, OFF, build, builds, clone, drive, spentOf, total, withProgram } from "./core";

const SAMPLE = 1;
const SPAN = 2400;
const BANDS = [1, 3, 9, 17, 45, 48];
const REFS = new Map<string, Ref[]>();

/** A reference run Turing Jump can read: the three recorded place lists, the seconds to make it, and how. */
export interface Ref {
  seen: number[];
  jumpSeen: number[];
  haltSeen: number[];
  sec: number;
  how: string;
}

const refOf = (o: Oracle, sec: number, how: string): Ref => ({ seen: o.seen.slice(), jumpSeen: o.jumpSeen.slice(), haltSeen: o.haltSeen.slice(), sec, how });
const field = (from: number): "seen" | "jumpSeen" | "haltSeen" => (from === LAST_JUMP ? "jumpSeen" : from === LAST_HALTED ? "haltSeen" : "seen");

/** Puts a run on tape s. */
function onTape(x: Oracle, s: number): Oracle {
  if (x.tape !== s) retape(x, s);
  return x;
}

/** Classes a banned place by the dial sizes it lies past and its parity. */
const band = (r: number): number => BANDS.filter((b) => r >= b).length * 2 + (r % 2);

/** Lists setup builds: each speed class, carry, and tape shape the budget buys. */
function setupBuilds(o: Oracle): number[][] {
  return builds(total(o)).filter((p) => (p[0] === 0 || p[0] === 2 || p[0] === 4) && (p[2] === 0 || p[2] === 2));
}

/** Samples a run, ending it at moments with new ring places; end() records the run as a reference. */
function sample(x: Oracle, from: number, how: string, end: (y: Oracle) => boolean, out: Map<string, Ref>): void {
  const c = x.challenge;
  for (let t = 0; t < SPAN; t += SAMPLE) {
    const r = runOracle(x, SAMPLE);
    if (x.halted !== 0 || stalled(x) || x.challenge !== c || r.used < SAMPLE * 0.99) return;
    const places = ringRanks(x);
    const k = `${places[1]},${places[2]}`;
    if (out.has(k)) continue;
    const y = clone(x);
    if (end(y)) out.set(k, refOf(y, from + t + SAMPLE, `${how}@${places[1]},${places[2]}`));
  }
}

/** Ends a run now as the last run, or the last Turing Jump run inside Turing Jump. */
const endRun = (y: Oracle): boolean => {
  record(y);
  return true;
};

/** Ends a run with a Halt once it may. */
const endHalt = (y: Oracle): boolean => canHalt(y) && halt(y);

/** Climbs a run to its Halt need, then samples Halts at moments with new ring places. */
function haltSetups(x: Oracle, how: string, out: Map<string, Ref>): void {
  const t = drive(x, canHalt, undefined, AUTO, SPAN * 6);
  if (Number.isFinite(t)) sample(x, t, how, endHalt, out);
}

/** Plays a run to its halt and records it as the last halted run. */
function haltedRef(x: Oracle, how: string, out: Map<string, Ref>): void {
  const t = drive(x, (y) => y.halted !== 0, undefined, AUTO, SPAN * 4);
  if (!Number.isFinite(t)) return;
  const places = ringRanks(x);
  record(x);
  out.set(`${places[1]},${places[2]}`, refOf(x, t, `${how} halted@${places[1]},${places[2]}`));
}

/** Lists the reference runs a Turing Jump attempt can follow, keyed by the campaign state. */
export function references(o: Oracle): Ref[] {
  const key = `${o.completions.join("")}:${total(o)}:${o.seen}:${o.jumpSeen}:${o.haltSeen}`;
  const hit = REFS.get(key);
  if (hit) return hit;
  const from = ORACLE_RULES.jumpFrom[Math.min(2, o.completions[JUMP - 1])];
  const out = new Map<string, Ref>();
  out.set("now", refOf(o, 0, "no setup"));
  for (const b of setupBuilds(o)) {
    if (from === LAST_HALTED) for (let s = maxTape(o); s >= ORACLE.tapeStart && s >= maxTape(o) - 1; s--) haltSetups(onTape(withProgram(o, b), s), `Halt on ${s} cells ${build(b)}`, out);
    else if (from !== LAST_JUMP) sample(withProgram(o, b), 0, `run ${build(b)}`, endRun, out);
    const j = withProgram(o, b);
    if (canEnterChallenge(j, JUMP) && enterChallenge(j, JUMP)) {
      if (from === LAST_JUMP) sample(j, 0, `Turing Jump ${build(b)} exited`, (y) => exitChallenge(y), out);
      else if (from === LAST_HALTED) haltedRef(j, `Turing Jump ${build(b)}`, out);
    }
    if (from === LAST_HALTED)
      for (const c of [BEAVER, KOLMOGOROV]) {
        const y = withProgram(o, b, c !== BEAVER);
        if (!canEnterChallenge(y, c) || !enterChallenge(y, c)) continue;
        haltedRef(y, `${c === BEAVER ? "Busy Beaver" : "Kolmogorov"} ${build(b)}`, out);
      }
  }
  const f = field(from);
  const classes = new Map<string, Ref>();
  for (const r of [...out.values()].sort((a, b) => a.sec - b.sec)) {
    const k = `${band(r[f][1])},${band(r[f][2])}`;
    if (!classes.has(k)) classes.set(k, r);
  }
  const picked = [...classes.values()];
  REFS.set(key, picked);
  return picked;
}

/** Plays a Turing Jump completion with build p after a reference run; returns seconds and the machine. */
export function jumpTry(o: Oracle, ref: Ref, p: readonly number[], freq: boolean, tape: number, cap = CAP): { sec: number; o: Oracle } {
  const y = clone(o);
  y.states = total(o) - spentOf(p);
  if (y.states < 0) return { sec: Infinity, o: y };
  y.challenge = 0;
  y.program = p.slice();
  y.runCount = 0;
  y.seen = ref.seen.slice();
  y.jumpSeen = ref.jumpSeen.slice();
  y.haltSeen = ref.haltSeen.slice();
  if (challengeGoal(y, JUMP) === null || !enterChallenge(y, JUMP)) return { sec: Infinity, o: y };
  if (tape > 0 && y.tape !== tape && !retape(y, tape)) return { sec: Infinity, o: y };
  const before = y.completions[JUMP - 1];
  const sec = drive(y, (z) => z.completions[JUMP - 1] > before, undefined, freq ? AUTO : OFF, cap - ref.sec);
  return { sec: ref.sec + sec, o: y };
}
