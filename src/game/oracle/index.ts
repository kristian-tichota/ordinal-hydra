import { VERSE_TOP } from "../../math/psi";
import { exitChallenge as leaveMainChallenge } from "../actions";
import { exitOmega } from "../omega";
import { type Oracle, type State, freshOracle } from "../state";
import { ringSpeed, stalled, stepMachine } from "./machine";
import { buyFreqMax, untilFreq } from "./run";

export type { OracleTick } from "./machine";
export { atCeiling, atEnd, climbOf, cyclesPerEntry, dialTurn, dialsOf, entryOf, growRing, nextLabel, oracleTerm, reach, ringLabel, ringRanks, ringSize, ringSpeed, stalled, stepMachine, topIndex, topLabel, usableOf, writeShare } from "./machine";
export type { Effects } from "./upgrades";
export { buyUpgrade, canBuyUpgrade, canHalt, canRefund, effects, halt, haltGain, haltNeed, refund, replaySpeed, spentStates } from "./upgrades";
export { baseLabels, buyFreq, buyFreqMax, canBuyFreq, canClose, canLimit, canRetape, close, freqCost, haltTape, limit, restartRun, retape, untilFreq } from "./run";
export { canEnterReplay, checkReplay, enterReplay, exitReplay, replayGoal, targetCount } from "./replay";
export { type Milestone, milestoneAt, milestones, progressOf } from "./landmarks";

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

const RUN = { used: 0 };
const MAX_SLICES = 100_000;

/** Runs the machine sec seconds with exact autobuys; returns the time used. */
export function runOracle(o: Oracle, sec: number, toWrite = false): { used: number } {
  RUN.used = 0;
  let left = sec;
  for (let k = 0; k < MAX_SLICES && left > 0; k++) {
    const slice = o.auto && o.limit ? Math.min(left, untilFreq(o)) : left;
    const tick = stepMachine(o, slice, toWrite);
    const used = slice - tick.rest;
    left -= used;
    RUN.used += used;
    const bought = o.auto ? buyFreqMax(o) : 0;
    if (toWrite && tick.built > 0) break;
    if (bought === 0 && (used <= 0 || (tick.rest > 0 && (o.closed || stalled(o) || ringSpeed(o, 0) <= 0)))) break;
  }
  return RUN;
}

/** Runs the machine and its autobuyer for ms real milliseconds. */
export function stepOracle(s: State, ms: number): void {
  const o = s.oracle;
  if (o.active && ms > 0) runOracle(o, ms / 1000);
}
