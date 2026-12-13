import { BASELESS, CORE, INCREMENTY_UPGRADES } from "../config";
import { canBoost, canManifold, incrementyAvailable } from "../game/actions";
import { slowCounterOpen } from "../game/playground";
import { base, boostBulk, boostCost, boostStageCost, canMarkup, challengeBulk, challengeGoal, clockSpeed, decrementyRate, hadFunction, hasFunction, inChal, inVerse, incrementyUnlocked, markupGain, markupMult, milestone, passiveOp, psiMode, psiStepRate, shiftAllowed, shiftCost } from "../game/rules";
import Decimal from "break_eternity.js";
import type { State } from "../game/state";
import { hardy, slow, strengthHtml } from "../math/battle";
import { termHtml } from "../math/buchholz";
import { bigText } from "../math/magnitude";
import { add, ceilOrd, fromInt, nat, toHtml } from "../math/ordinal";
import { PSI_START, PSI_UNIT, psiHtml, psiTerm, verseTerm } from "../math/psi";
import { slowTerm } from "../math/slow";
import { challengeName, duration, fmt, shortText } from "./format";

export const MET_HINT = "The check mark counts the OP goals that one Factor Boost can claim.";
export const CHALLENGE_MET_HINT = "The check mark counts the completions available in a single run.";

export function decrementyHint(s: State): string {
  const rate = inChal(s, 8) ? decrementyRate(s, base(s)) * 1000 : 0;
  const modifiers = [22, 32, 42].filter((id) => hasFunction(s, id)).map((id) => `Function ${id}`);
  if (s.dark.ups[1]) modifiers.unshift("Dark Upgrade 2");
  const factors = modifiers.length ? ` after applying ${modifiers.join(", ")}` : "";
  return `In Challenge 8, decrementy slows Tier 1. For $P$ pending OP before multipliers, $\\log_{10}(\\text{decrementy})$ grows by $${shortText(CORE.decrementyPerMs * 1000)} P^{0.2}$ per game second.\nThe current rate is ${shortText(rate)}/s${factors}.`;
}

export interface Goal {
  name: string;
  cost: number;
  start?: number;
  met?: number;
}

/** Whether the player has reached Markup, a Factor Shift, or Factor Boosts. */
export function begun(s: State): boolean {
  return s.markupUnlocked || s.boostUnlocked || s.shifts > 0;
}

/** Returns the finite Challenge goal, next Factor Shift, or next Factor Boost. */
export function nextGoal(s: State): Goal | null {
  if (inVerse(s)) return null;
  if (s.challenge > 0) {
    const name = challengeName(s.challenge);
    const met = milestone(s, 15) ? challengeBulk(s) : 0;
    const done = s.completions[s.challenge - 1];
    if (met > 0) return staged(name, met, (k) => challengeGoal(s, s.challenge, done + k));
    const cost = challengeGoal(s);
    return Number.isFinite(cost) ? { name, cost } : null;
  }
  if (shiftAllowed(s) && Number.isFinite(shiftCost(s))) return { name: "Factor Shift", cost: shiftCost(s) };
  if (!s.boostUnlocked) return null;
  const met = boostStages(s);
  if (met === 0) return { name: "Factor Boost", cost: boostCost(s) };
  return staged("Factor Boost", met, (k) => boostStageCost(s, k));
}

/** Returns the goal past met bulk stages: the next stage, or the last met one when none follows. */
function staged(name: string, met: number, stage: (k: number) => number): Goal {
  const start = stage(met - 1);
  const next = stage(met);
  return Number.isFinite(next) ? { name, cost: next, start, met } : { name, cost: start, met };
}

/** Returns the bulk stages a Factor Boost press meets, 0 when it cannot bulk. */
export function boostStages(s: State): number {
  return canBoost(s) && Number.isFinite(boostStageCost(s, 1)) ? boostBulk(s) : 0;
}

/** Returns the smallest ordinal whose Markup reaches cost, as html. */
export function targetHtml(s: State, cost: number): string {
  if (s.op >= cost) return "✓";
  if (cost >= CORE.overflowOp) return psiHtml(cost);
  const needed = Math.max(1, (cost - s.op) / markupMult(s));
  return toHtml(ceilOrd(needed, base(s)), 1, 3);
}

/** Whether the header counts with the slow-growing G instead of the Hardy H. */
export function slowCounter(s: State): boolean {
  return s.settings.slowCounter && slowCounterOpen(s);
}

/** Terms of the header ordinal below the ψ scale, Ordinal Markup's default. */
const HEADER_TERMS = 5;
const eqHtml = (count: string): string => ` <span class="eq">= ${count}</span>`;
const slowEq = (g: Decimal | null): string => (g && g.isFinite() ? eqHtml(bigText(g, true)) : "");

/** The picture the hydra shows: an ordinal with its overflow, base, and scale. */
export interface Shown {
  readonly ord: number;
  readonly over: number;
  readonly base: number;
  readonly psi: boolean;
}

/** Returns the live ordinal as a shown picture. */
export function liveShown(s: State): Shown {
  return { ord: s.ord, over: s.over, base: base(s), psi: psiMode(s) };
}

/** Returns the header count expression, full and abbreviated: H_α(b) or G_α(b) with its value. */
export function counterHtml(s: State, shown: Shown): [string, string] {
  const g = slowCounter(s);
  const f = g ? "G" : "H";
  if (inVerse(s)) {
    const t = verseTerm(s.verse.ord);
    const eq = g ? slowEq(slowTerm(t, 3)) : "";
    return [`${f}<sub>${termHtml(t)}</sub>(3)${eq}`, `${f}<sub>${termHtml(t, 3)}</sub>(3)${eq}`];
  }
  const b = shown.base;
  if (shown.psi) {
    const eq = g ? slowEq(slowTerm(psiTerm(shown.ord), b)) : "";
    return [`${f}<sub>${psiHtml(shown.ord, 1)}</sub>(${b})${eq}`, `${f}<sub>${psiHtml(shown.ord, 0)}</sub>(${b})${eq}`];
  }
  const ordinal = add(fromInt(shown.ord, b), nat(shown.over));
  let eq = "";
  if (g) eq = slowEq(slow(ordinal, b));
  else {
    const count = strengthHtml(hardy(ordinal, new Decimal(b)));
    if (count !== `H<sub>${toHtml(ordinal, 2)}</sub>(${b})`) eq = eqHtml(count);
  }
  return [`${f}<sub>${toHtml(ordinal, HEADER_TERMS)}</sub>(${b})${eq}`, `${f}<sub>${toHtml(ordinal, 2, 2)}</sub>(${b})${eq}`];
}

/** Returns log-scale progress toward cost in [0, 1] from start, counting pending Markup OP. */
export function progress(s: State, cost: number, start = 0): number {
  const have = s.op + (canMarkup(s) && s.op < CORE.overflowOp ? markupGain(s) : 0);
  if (have >= cost) return 1;
  if (start > 0 && have >= start) return Math.log(have / start) / Math.log(cost / start);
  const floor = PSI_START - PSI_UNIT;
  if (cost >= CORE.overflowOp && have >= PSI_START) return Math.log(have / floor) / Math.log(cost / floor);
  return Math.max(0, Math.log10(have + 1) / Math.log10(cost + 1));
}

/** Estimates real seconds until OP reaches cost at the current rate. */
export function eta(s: State, cost: number): number {
  if (s.op >= cost) return 0;
  if ((psiMode(s) || s.op >= CORE.overflowOp) && !inChal(s, 1)) {
    const rate = psiStepRate(s) * PSI_UNIT * clockSpeed(s);
    return rate > 0 ? Math.max(0, cost - Math.max(s.op, s.ord)) / rate : Infinity;
  }
  const rate = Math.max(passiveOp(s), s.run.ms > 500 ? markupGain(s) / (s.run.ms / 1000) : 0) * clockSpeed(s);
  return rate > 0 ? (cost - s.op) / rate : Infinity;
}

/** Whether Incrementy can buy an upgrade or a Manifold. */
export function incrementyReady(s: State): boolean {
  if (s.incrementy.lte(0) || !incrementyUnlocked(s)) return false;
  for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) if (incrementyAvailable(s, i)) return true;
  return canManifold(s);
}

/** Whether Refund Points exist: Function 11 was ever owned. */
export function refundUnlocked(s: State): boolean {
  return hadFunction(s, BASELESS.refundFunction);
}

/** Whether Baseless Milestones and Challenge re-entry exist: Function 51 was ever owned. */
export function baselessUnlocked(s: State): boolean {
  return hadFunction(s, BASELESS.unlockFunction);
}

/** What the main game holds before time away, to report the gains after it. */
export interface Holdings {
  op: number;
  boosts: number;
  cardinals: Decimal;
  incrementy: Decimal;
}

export function holdings(s: State): Holdings {
  return { op: s.op, boosts: s.boosts, cardinals: new Decimal(s.collapse.cardinals), incrementy: new Decimal(s.incrementy) };
}

/** Describes time away and what grew during it. */
export function awayText(ms: number, before: Holdings, s: State, head = "Offline"): string {
  const parts = [`${head} · ${duration(ms / 1000)}`];
  if (s.boosts > before.boosts) parts.push(`+${fmt(s.boosts - before.boosts)} Factor Boosts`);
  if (s.collapse.cardinals.gt(before.cardinals)) parts.push(`+${fmt(s.collapse.cardinals.sub(before.cardinals))} Cardinals`);
  if (s.op > before.op) parts.push(`OP ${fmt(s.op)}`);
  if (s.incrementy.gt(before.incrementy)) parts.push(`Incrementy ${fmt(s.incrementy)}`);
  return parts.join(" · ").replace(/<[^>]+>/g, (tag) => (tag === "<sup>" ? "^" : ""));
}
