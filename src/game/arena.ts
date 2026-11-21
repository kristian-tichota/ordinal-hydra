import { Gate, OPPONENTS, OpponentSpec, PERKS, PerkId, RAGE, REGROWTH, TierGoal, VIGOR } from "../config";
import { Fighter, Regrowth, Strength, Style, cmpStrength, duel, hardy } from "../math/battle";
import { mag, norm } from "../math/magnitude";
import { OMEGA, Ord, add, fromInt, nat, omegaPow } from "../math/ordinal";
import { PSI_START } from "../math/psi";
import { base, psiMode } from "./rules";
import type { State } from "./state";

const W = OMEGA;
const INDEX: Record<string, Ord> = {
  "3": nat(3),
  "4": nat(4),
  w: W,
  "w+1": add(W, nat(1)),
  w2: omegaPow(nat(1), 2),
  "w^2": omegaPow(nat(2)),
  "w^w": omegaPow(W),
};

const LADDER: readonly Regrowth[] = REGROWTH.map((r) => r.value);

export function goalStrength(goal: TierGoal): Strength {
  if (typeof goal === "number") return { kind: "num", mag: mag(goal) };
  if ("tower" in goal) return { kind: "num", mag: norm(goal.tower - 1, 10) };
  if ("fgh" in goal) return { kind: "fgh", index: omegaPow(INDEX[goal.fgh]), arg: mag(10), approx: false };
  return { kind: "psi", ord: PSI_START * 3 ** goal.mark };
}

export function gateMet(s: State, gate: Gate): boolean {
  return s.best.shifts >= (gate.shifts ?? 0) && s.boosts >= (gate.boosts ?? 0) && s.best.markups >= (gate.markups ?? 0);
}

export function gateText(gate: Gate): string {
  if (gate.boosts) return `${gate.boosts} Factor Boost${gate.boosts > 1 ? "s" : ""}`;
  if (gate.shifts) return `${gate.shifts} Factor Shift${gate.shifts > 1 ? "s" : ""}`;
  return gate.markups ? "the first Markup" : "";
}

export function hydraOrd(s: State): Ord {
  return add(fromInt(s.ord, base(s)), nat(s.over));
}

export function fighter(s: State): Fighter {
  const psi = psiMode(s);
  return {
    ord: psi ? [] : hydraOrd(s),
    psi: psi ? s.ord : 0,
    n0: base(s) + RAGE[s.arena.rage].value,
    regrowth: REGROWTH[Math.min(s.arena.pick, s.arena.regrowth)].value,
  };
}

export function strengthVs(s: State, style: Style): Strength {
  return duel(style, fighter(s), LADDER);
}

/** Returns the Hardy number of the current hydra at its base, the main counter of the game. */
export function hydraNumber(s: State): Strength {
  if (psiMode(s)) return { kind: "psi", ord: s.ord };
  return hardy(hydraOrd(s), mag(base(s)));
}

export function opponent(style: Style): OpponentSpec {
  return OPPONENTS.find((o) => o.id === style)!;
}

export function tiersBeaten(spec: OpponentSpec, strength: Strength): number {
  let n = 0;
  while (n < spec.tiers.length && cmpStrength(strength, goalStrength(spec.tiers[n].goal)) >= 0) n++;
  return n;
}

export interface DuelResult {
  style: Style;
  strength: Strength;
  before: number;
  after: number;
  laurels: number;
  perks: PerkId[];
}

export function fight(s: State, style: Style): DuelResult | null {
  const spec = opponent(style);
  if (!gateMet(s, spec.gate)) return null;
  const strength = strengthVs(s, style);
  const before = s.arena.tiers[style];
  const after = Math.max(before, tiersBeaten(spec, strength));
  const won = spec.tiers.slice(before, after);
  s.arena.tiers[style] = after;
  return {
    style,
    strength,
    before,
    after,
    laurels: won.reduce((sum, t) => sum + t.laurels, 0),
    perks: won.flatMap((t) => (t.perk ? [t.perk] : [])),
  };
}

function sumCost(steps: readonly { cost: number }[], level: number): number {
  let sum = 0;
  for (let i = 1; i <= level; i++) sum += steps[i].cost;
  return sum;
}

export function vigorCost(level: number): number {
  return level + 1;
}

export function laurelsEarned(s: State): number {
  let sum = 0;
  for (const o of OPPONENTS) for (let i = 0; i < s.arena.tiers[o.id]; i++) sum += o.tiers[i].laurels;
  return sum;
}

export function laurels(s: State): number {
  const vigor = (s.arena.vigor * (s.arena.vigor + 1)) / 2;
  return laurelsEarned(s) - sumCost(REGROWTH, s.arena.regrowth) - sumCost(RAGE, s.arena.rage) - vigor;
}

function buyStep(s: State, key: "regrowth" | "rage", steps: readonly { cost: number; gate: Gate }[]): boolean {
  const next = steps[s.arena[key] + 1];
  if (!next || laurels(s) < next.cost || !gateMet(s, next.gate)) return false;
  s.arena[key]++;
  return true;
}

export function buyRegrowth(s: State): boolean {
  if (!buyStep(s, "regrowth", REGROWTH)) return false;
  s.arena.pick = s.arena.regrowth;
  return true;
}

export function pickRegrowth(s: State, rank: number): boolean {
  if (rank < 0 || rank > s.arena.regrowth) return false;
  s.arena.pick = rank;
  return true;
}

export const buyRage = (s: State): boolean => buyStep(s, "rage", RAGE);

export function buyVigor(s: State): boolean {
  if (s.arena.vigor >= VIGOR.max || laurels(s) < vigorCost(s.arena.vigor)) return false;
  s.arena.vigor++;
  return true;
}

export function hasPerk(s: State, id: PerkId): boolean {
  for (const o of OPPONENTS) {
    const n = s.arena.tiers[o.id];
    for (let i = 0; i < n; i++) if (o.tiers[i].perk === id) return true;
  }
  return false;
}

export function perkSource(id: PerkId): string {
  for (const o of OPPONENTS) {
    const i = o.tiers.findIndex((t) => t.perk === id);
    if (i >= 0) return `${o.name} tier ${i + 1}`;
  }
  return "";
}

export const PERK_IDS = Object.keys(PERKS) as PerkId[];
