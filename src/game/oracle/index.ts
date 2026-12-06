import { VERSE_TOP } from "../../math/psi";
import { tapeReady } from "../../math/tape";
import { exitChallenge as leaveMainChallenge } from "../actions";
import { exitOmega } from "../omega";
import { type Oracle, type State, freshOracle } from "../state";
import { ringSpeed, stalled, stepMachine } from "./machine";
import { checkChallenge } from "./program";
import { CHAITIN, RECURSION } from "./rules";
import { buyFreqMax, untilFreq } from "./run";

export type { OracleTick } from "./machine";
export { atCeiling, atEnd, cyclesPerEntry, dialTurn, dialsOf, entryOf, growRing, nextLabel, oracleTerm, reach, ringLabel, ringRanks, ringSize, ringSpeed, stalled, stepMachine, tapeRank, topIndex, topLabel, usableOf } from "./machine";
export type { Effects } from "./program";
export { buyInstruction, canBuyInstruction, canEnterChallenge, canHalt, canRewrite, challengeGoal, checkChallenge, effects, enterChallenge, exitChallenge, halt, haltGain, haltNeed, instructionCost, instructionCount, rewrite, spentStates } from "./program";
export { BANNED, BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, LEVELS, RECURSION, RUNNING, TIMED, UNPAID, banned, chaitinGoal, clash, fixedStepBudget, inside, instructionCap, liveProgram, programCode, programOf, reference, stepBudget, stepsLeft, unpaid, writeBudget } from "./rules";
export { baseLabels, buyFreq, buyFreqMax, canBuyFreq, canClose, canLimit, canRetape, close, closeWrites, freqCost, limit, maxTape, programTape, restartRun, retape, startLabel, tapeFor, untilFreq } from "./run";
export { landmarkAt, landmarkHtml } from "./landmarks";

export function canEnterOracle(s: State): boolean {
  return !s.oracle.active && s.verse.active && s.verse.ord.div(4).floor().gte(VERSE_TOP);
}

/** Enters the post-endgame Oracle stage at Ω₃, clearing active Challenges. */
export function enterOracle(s: State, force = false): boolean {
  if (!force && !canEnterOracle(s)) return false;
  exitOmega(s);
  leaveMainChallenge(s);
  s.oracle = freshOracle(true);
  return true;
}

export function resetOracle(s: State): void {
  s.oracle = freshOracle(true);
}

const RUN = { done: 0, used: 0, at: 0 };
const MAX_SLICES = 100_000;

/** Runs the machine sec seconds with exact autobuys; returns completion, time used, moment. */
export function runOracle(o: Oracle, sec: number, toWrite = false): { done: number; used: number; at: number } {
  RUN.done = 0;
  RUN.used = 0;
  RUN.at = 0;
  let left = sec;
  for (let k = 0; k < MAX_SLICES && left > 0; k++) {
    if (o.limit && !tapeReady(o.tape)) break;
    const slice = o.auto && o.limit ? Math.min(left, untilFreq(o)) : left;
    const tick = stepMachine(o, slice, toWrite || o.challenge === RECURSION || o.challenge === CHAITIN);
    const used = slice - tick.rest;
    left -= used;
    RUN.used += used;
    const bought = o.auto ? buyFreqMax(o) : 0;
    const done = checkChallenge(o);
    if (done > 0) {
      RUN.done = done;
      RUN.at = RUN.used;
    }
    if (toWrite && tick.built > 0) break;
    if (done === 0 && bought === 0 && (used <= 0 || (tick.rest > 0 && (o.halted !== 0 || o.closed || stalled(o) || ringSpeed(o, 0) <= 0)))) break;
  }
  return RUN;
}

/** Runs the machine and its autobuyers; returns a completed Challenge or 0. */
export function stepOracle(s: State, ms: number): number {
  const o = s.oracle;
  if (!o.active || !(ms > 0)) return 0;
  return runOracle(o, ms / 1000).done;
}
