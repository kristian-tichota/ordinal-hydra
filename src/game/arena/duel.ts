import Decimal from "break_eternity.js";
import { type ClassId, type Gate, type Lesson, OPPONENTS, type OpponentSpec, PERKS, PSI_LEVEL, type PerkId, REST_CAP_MS, REST_MS, type Style, type TierGoal, type TierSpec } from "../../config";
import { type Fighter, type Regrowth, type Rules, type Strength, cmpStrength, evaluate, prepare } from "../../math/battle";
import { type Ord, omegaPow, parseOrd } from "../../math/ordinal";
import { psiMode } from "../rules";
import type { State } from "../state";
import { fighter, weighIn } from "./fighter";

const goals = new WeakMap<object, Strength>();

export function goalStrength(goal: TierGoal): Strength {
  if (typeof goal === "number") return { kind: "num", mag: new Decimal(goal) };
  if ("e" in goal) return { kind: "num", mag: Decimal.pow10(goal.e) };
  if ("ee" in goal) return { kind: "num", mag: Decimal.pow10(Decimal.pow10(goal.ee)) };
  if ("tower" in goal) return { kind: "num", mag: Decimal.tetrate(10, goal.tower) };
  let out = goals.get(goal);
  if (!out) goals.set(goal, (out = { kind: "fgh", index: omegaPow(parseOrd(goal.fgh)), arg: new Decimal(10), approx: false }));
  return out;
}

/** Whether the main game is on, or once reached, the ψ scale. */
function psiOpen(s: State): boolean {
  return s.collapse.unlocked || psiMode(s) || s.records.bestLevel >= PSI_LEVEL;
}

export function gateMet(s: State, gate: Gate): boolean {
  return s.best.shifts >= (gate.shifts ?? 0) && s.boosts >= (gate.boosts ?? 0) && s.best.markups >= (gate.markups ?? 0) && (!gate.psi || psiOpen(s)) && (!gate.bho || s.playground.milestones.includes("bho"));
}

export interface Loadout {
  rules: Rules;
  fighter: Fighter;
}

/** Returns the rules of an opponent joined by the allies of one of its tiers. */
export function tierRules(style: Style, tier?: TierSpec): Rules {
  const rules: Rules = { ...opponent(style).rules };
  for (const ally of tier?.allies ?? []) Object.assign(rules, opponent(ally).rules);
  return rules;
}

/** Returns the rules of the duel for an opponent's next tier. */
function duelRules(s: State, style: Style): Rules {
  return tierRules(style, nextTier(s, style) ?? undefined);
}

/** Returns the class of an opponent's next tier, or of its last once won. */
function duelClass(s: State, style: Style): ClassId {
  const spec = opponent(style);
  return (nextTier(s, style) ?? spec.tiers[spec.tiers.length - 1]).cls;
}

export function loadout(s: State, style: Style): Loadout {
  const rules = duelRules(s, style);
  return { rules, fighter: prepare(rules, fighter(s, duelClass(s, style))) };
}

export function strengthVs(s: State, style: Style): Strength {
  const l = loadout(s, style);
  return evaluate(l.rules, l.fighter);
}

export function opponent(style: Style): OpponentSpec {
  return OPPONENTS.find((o) => o.id === style)!;
}

export function restLeft(s: State, style: Style): number {
  return Math.max(0, s.arena.rest[style] - s.playedMs);
}

/** Whether the Arena is accessible outside Challenges and Omega Challenges. */
export function arenaOpen(s: State): boolean {
  return s.challenge === 0 && s.omega.active === 0;
}

/** Returns an opponent's lowest unwon tier, or null once its ladder is won. */
export function nextTier(s: State, style: Style): TierSpec | null {
  return opponent(style).tiers[s.arena.tiers[style]] ?? null;
}

/** Whether an opponent's next tier is open: both its and the opponent's gates are met. */
export function tierOpen(s: State, style: Style): boolean {
  const tier = nextTier(s, style);
  return !!tier && gateMet(s, opponent(style).gate) && gateMet(s, tier.gate ?? {});
}

export function canDuel(s: State, style: Style): boolean {
  return arenaOpen(s) && tierOpen(s, style) && restLeft(s, style) === 0;
}

export interface DuelResult extends Loadout {
  style: Style;
  raw: Fighter;
  strength: Strength;
  before: number;
  after: number;
  /** Whether Zeus trimmed the hydra to the class limit. */
  trimmed: boolean;
  restMs: number;
  laurels: number;
  apples: number;
  perks: PerkId[];
}

/** Resolves a duel against an opponent's next tier without mutating state. */
export function resolve(s: State, style: Style): DuelResult | null {
  if (!canDuel(s, style)) return null;
  const tier = nextTier(s, style)!;
  const raw = fighter(s, tier.cls);
  const rules = tierRules(style, tier);
  const prepared = prepare(rules, raw);
  const strength = evaluate(rules, prepared);
  const win = cmpStrength(strength, goalStrength(tier.goal)) >= 0;
  const before = s.arena.tiers[style];
  return {
    rules,
    fighter: prepared,
    style,
    raw,
    strength,
    before,
    after: before + (win ? 1 : 0),
    trimmed: weighIn(s, tier.cls).trimmed,
    restMs: win ? 0 : restFor(s.arena.losses[style] + 1),
    laurels: win ? tier.laurels : 0,
    apples: win ? tier.apples : 0,
    perks: win && tier.perk ? [tier.perk] : [],
  };
}

function unpaid(style: Style, rules: Rules, raw: Fighter): DuelResult {
  const prepared = prepare(rules, raw);
  return { rules, fighter: prepared, style, raw, strength: evaluate(rules, prepared), before: 0, after: 0, trimmed: false, restMs: 0, laurels: 0, apples: 0, perks: [] };
}

/** Resolves a lesson: a duel on its fixed hydra that pays nothing. */
export function lessonDuel(style: Style, rules: Rules, l: Lesson): DuelResult {
  return unpaid(style, rules, { ord: parseOrd(l.hydra), term: null, label: "", n0: l.start, rawN0: l.start, regrowth: l.regrowth, aspects: l.aspect ? [l.aspect] : [], brood: l.brood ?? 0, divisor: 1, canopy: false, pulse: false });
}

/** Resolves a duel of a plain hydra under no rules that pays nothing. */
export function soloDuel(ord: Ord, n0: number, regrowth: Regrowth): DuelResult {
  return unpaid(OPPONENTS[0].id, {}, { ord, term: null, label: "", n0, rawN0: n0, regrowth, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false });
}

/** Returns the rest after a given number of consecutive lost duels. */
export function restFor(losses: number): number {
  return Math.min(REST_CAP_MS, REST_MS * 2 ** Math.max(0, losses - 1));
}

/** Pays a resolved duel, or rests a losing opponent longer per consecutive loss. */
export function payout(s: State, r: DuelResult): void {
  if (r.after === r.before) {
    const losses = ++s.arena.losses[r.style];
    s.arena.rest[r.style] = s.playedMs + restFor(losses);
  } else {
    s.arena.losses[r.style] = 0;
  }
  s.arena.tiers[r.style] = r.after;
}

/** Resolves and pays a duel immediately. */
export function fight(s: State, style: Style): DuelResult | null {
  const r = resolve(s, style);
  if (r) payout(s, r);
  return r;
}

export function earnedPerk(s: State, id: PerkId): boolean {
  for (const o of OPPONENTS) {
    const n = Math.min(s.arena.tiers[o.id], o.tiers.length);
    for (let i = 0; i < n; i++) if (o.tiers[i].perk === id) return true;
  }
  return false;
}

export function hasPerk(s: State, id: PerkId): boolean {
  return s.settings.perks[id] && earnedPerk(s, id);
}

export function togglePerk(s: State, id: PerkId): boolean {
  if (!earnedPerk(s, id)) return false;
  s.settings.perks[id] = !s.settings.perks[id];
  return true;
}

export const PERK_IDS = Object.keys(PERKS) as PerkId[];
