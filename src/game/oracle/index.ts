import { VERSE_TOP } from "../../math/psi";
import { exitChallenge as leaveMainChallenge } from "../actions";
import { exitOmega } from "../omega";
import { type State, freshOracle } from "../state";
import { buyFreqMax, canHyperjump, hyperjump, stepMachine } from "./machine";
import { checkChallenge } from "./program";

export type { OracleTick } from "./machine";
export { atEnd, baseLabels, buyFreq, buyFreqMax, canBuyFreq, canHyperjump, canLimit, cyclesPerEntry, dialTurn, dialsOf, entryOf, freqCost, hyperjump, jumpCost, limit, nextLabel, oracleTerm, restartRun, ringSpeed, stepMachine, topIndex, topLabel, usableOf } from "./machine";
export type { Effects } from "./program";
export { buyInstruction, canBuyInstruction, canEnterChallenge, canHalt, canRewrite, challengeGoal, checkChallenge, effects, enterChallenge, exitChallenge, halt, haltGain, haltNeed, instructionCost, rewrite, running, spentStates } from "./program";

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

/** Runs the machine and its autobuyers; returns a completed Challenge or 0. */
export function stepOracle(s: State, ms: number): number {
  const o = s.oracle;
  if (!o.active || !(ms > 0)) return 0;
  stepMachine(o, ms / 1000);
  if (o.auto) buyFreqMax(o);
  if (o.jumpAuto) while (canHyperjump(o)) hyperjump(o);
  return checkChallenge(o);
}
