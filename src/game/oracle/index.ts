import { VERSE_TOP } from "../../math/psi";
import { tapeReady } from "../../math/tape";
import { exitChallenge as leaveMainChallenge } from "../actions";
import { exitOmega } from "../omega";
import { type State, freshOracle } from "../state";
import { stepMachine } from "./machine";
import { checkChallenge } from "./program";
import { buyFreqMax } from "./run";

export type { OracleTick } from "./machine";
export { BEAVER, CHAITIN, HALTING, JUMP, KOLMOGOROV, RECURSION, atCeiling, atEnd, cyclesPerEntry, dialTurn, dialsOf, entryOf, growRing, nextLabel, oracleTerm, reach, ringLabel, ringSpeed, stalled, stepMachine, tapeRank, topIndex, topLabel, usableOf, writeRate } from "./machine";
export type { Effects } from "./program";
export { buyInstruction, canBuyInstruction, canEnterChallenge, canHalt, canRewrite, challengeGoal, checkChallenge, effects, enterChallenge, exitChallenge, halt, haltGain, haltNeed, instructionCost, instructionCount, rewrite, spentStates } from "./program";
export { baseLabels, buyFreq, buyFreqMax, canBuyFreq, canClose, canLimit, closeWrites, canRetape, close, freqCost, frequencyOn, haltPrice, limit, programTape, restartRun, retape, startLabel, tapeFor } from "./run";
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

/** Runs the machine and its autobuyers once its tape is built; returns a completed Challenge or 0. */
export function stepOracle(s: State, ms: number): number {
  const o = s.oracle;
  if (!o.active || !(ms > 0) || (o.limit && !tapeReady(o.tape))) return 0;
  stepMachine(o, ms / 1000);
  if (o.auto) buyFreqMax(o);
  return checkChallenge(o);
}
