import Decimal from "break_eternity.js";
import { ASPECTS, CORE, GIFT, LAWS, OMEGA, OPPONENTS, ORACLE, PUZZLES, STEADY } from "../config";
import type { OmegaNum } from "../math/hyper";
import { omegaUnlocked } from "./omega";
import { enterOracle, focusUnlocked, resetOracle } from "./oracle";
import { inOracle, inVerse, incrementyUnlocked } from "./rules";
import { darkUnlocked } from "./singularity";
import type { State } from "./state";

/** A resource the debug tools raise by one step. */
export interface Knob {
  readonly name: string;
  readonly step: string;
  shown(s: State): boolean;
  value(s: State): number | Decimal | OmegaNum;
  grow(s: State): void;
}

const timesDecimal = (x: Decimal, k: number): Decimal => Decimal.max(x, 1).mul(k);

export const KNOBS: readonly Knob[] = [
  { name: "Factor Boosts", step: "+1", shown: (s) => s.boostUnlocked && !inVerse(s) && !inOracle(s), value: (s) => s.boosts, grow: (s) => void s.boosts++ },
  { name: "Incrementy", step: "×10¹⁰", shown: (s) => incrementyUnlocked(s) && !inVerse(s) && !inOracle(s), value: (s) => s.incrementy, grow: (s) => void (s.incrementy = timesDecimal(s.incrementy, 1e10)) },
  { name: "Manifolds", step: "+10", shown: (s) => incrementyUnlocked(s) && !inVerse(s) && !inOracle(s), value: (s) => s.manifolds, grow: (s) => void (s.manifolds += 10) },
  { name: "Cardinals", step: "×10", shown: (s) => s.collapse.unlocked && !inOracle(s), value: (s) => s.collapse.cardinals, grow: (s) => void (s.collapse.cardinals = timesDecimal(s.collapse.cardinals, 10)) },
  { name: "ℵω", step: "×10", shown: (s) => s.collapse.unlocked && !inOracle(s), value: (s) => s.collapse.omega, grow: (s) => void (s.collapse.omega = timesDecimal(s.collapse.omega, 10)) },
  { name: "Dark Manifolds", step: "×10", shown: (s) => darkUnlocked(s) && !inOracle(s), value: (s) => s.dark.manifolds, grow: (s) => void (s.dark.manifolds = Math.max(s.dark.manifolds, 1) * 10) },
  { name: "Refund Points", step: "+10", shown: (s) => omegaUnlocked(s) && !inOracle(s), value: (s) => s.baseless.points, grow: (s) => void (s.baseless.points += 10) },
  { name: "Incrementy", step: "×10¹⁰", shown: inVerse, value: (s) => s.verse.incrementy, grow: (s) => void (s.verse.incrementy = s.verse.incrementy.max(1).mul(1e10)) },
  { name: "Cycles", step: "×10", shown: inOracle, value: (s) => s.oracle.cycles, grow: (s) => void (s.oracle.cycles = Math.max(s.oracle.cycles, 10) * 10) },
  { name: "Witnesses", step: "×10", shown: inOracle, value: (s) => s.oracle.witnesses, grow: (s) => { const next = Math.max(s.oracle.witnesses, 1) * 10; const diff = next - s.oracle.witnesses; s.oracle.witnesses = next; s.oracle.totalWitnesses += diff; s.oracle.ringWitnesses += diff; } },
  { name: "Rings", step: "+1", shown: inOracle, value: (s) => s.oracle.rings, grow: (s) => { if (s.oracle.rings < ORACLE.maxRings) { s.oracle.rings++; s.oracle.ringWitnesses = 0; s.oracle.phases.push(0); if (focusUnlocked(s.oracle) && s.oracle.focus === 0) s.oracle.focus = s.oracle.rings; } } },
];

/** Returns the most completions the debug tools set for Challenge c. */
export function completionCap(c: number): number {
  return c === 8 ? Infinity : CORE.completions;
}

export function setCompletions(s: State, c: number, n: number): void {
  s.completions[c - 1] = Math.max(0, Math.min(completionCap(c), Math.floor(n)));
}

/** Sets Omega Challenge n's completions through its best Incrementy. */
export function setOmegaCompletions(s: State, n: number, k: number): void {
  s.omega.best[n - 1] = k > 0 ? Decimal.pow10(Math.log10(OMEGA.goals[n - 1]) * k * (1 + 1e-12)) : new Decimal(0);
}

/** Wins every Arena tier, Heracles' up to a count, and owns every ability. */
export function winArena(s: State, heracles = Infinity): void {
  const a = s.arena;
  for (const o of OPPONENTS) a.tiers[o.id] = o.id === "heracles" ? Math.min(heracles, o.tiers.length) : o.tiers.length;
  a.steady = STEADY.length - 1;
  a.laws = LAWS.map(() => true);
  a.pick = STEADY.length;
  a.brood = true;
  a.aspects = ASPECTS.map(() => true);
  a.worn = 0;
  a.gift = GIFT.length - 1;
  a.giftPick = a.gift;
  a.giftMode = "rage";
}

export function solvePuzzles(s: State): void {
  for (const p of PUZZLES) if (!s.puzzles.includes(p.id)) s.puzzles.push(p.id);
}

/** Enters the Oracle meta-stage directly at Ω₃ for playtesting. */
export function startOracleDebug(s: State): void {
  if (s.oracle.active) resetOracle(s);
  else enterOracle(s, true);
  s.markupUnlocked = true;
}
