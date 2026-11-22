import Decimal from "break_eternity.js";
import { type Ability, BOONS, type BoonGate, CHARMS, type Gate, GROWING, OPPONENTS, type OpponentSpec, PERKS, type PerkId, RAGE, REFUND_REST_MS, REGROWTH, REST_MS, STEADY, type Style, type TierGoal, type TierSpec } from "../config";
import { type Fighter, type Regrowth, type Rules, type Strength, cmpStrength, evaluate, hardy, prepare, slowKey, weaken } from "../math/battle";
import type { B } from "../math/buchholz";
import { OMEGA, type Ord, add, fromInt, nat, omegaPow } from "../math/ordinal";
import { BHO, PSI_START, psiHtml, psiTerm } from "../math/psi";
import { base, challengesUnlocked, psiMode } from "./rules";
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

const memo = { ord: -1, term: [] as B, label: "" };

/** Returns the term and label of a stored ψ-scale ordinal, memoized. */
function termAt(ord: number): typeof memo {
  if (ord !== memo.ord) {
    memo.ord = ord;
    memo.term = psiTerm(ord);
    memo.label = psiHtml(ord);
  }
  return memo;
}

const GOAL_ARG = new Decimal(3);
const goals = new WeakMap<object, Strength>();

/** Returns H, or G when slow, at a ψ mark from the base 3. */
function psiGoal(ord: number, slow: boolean): Strength {
  const term = psiTerm(ord);
  return { kind: "term", term, key: slow ? slowKey(term) : term, label: psiHtml(ord), arg: GOAL_ARG, slow, approx: false, add: 0 };
}

export function goalStrength(goal: TierGoal): Strength {
  if (typeof goal === "number") return { kind: "num", mag: new Decimal(goal) };
  if ("e" in goal) return { kind: "num", mag: Decimal.pow10(goal.e) };
  if ("tower" in goal) return { kind: "num", mag: Decimal.fromComponents(1, goal.tower - 1, 10) };
  if ("fgh" in goal) return { kind: "fgh", index: omegaPow(INDEX[goal.fgh]), arg: new Decimal(10), approx: false };
  let out = goals.get(goal);
  if (!out) goals.set(goal, (out = psiGoal("mark" in goal ? PSI_START * 3 ** goal.mark : BHO * goal.bho, !!goal.slow)));
  return out;
}

/** Whether the super-opponents are open: the hydra has reached the ψ scale. */
export function superOpen(s: State): boolean {
  return s.collapse.unlocked || psiMode(s) || OPPONENTS.some((o) => s.arena.psiTiers[o.id] > 0);
}

export function gateMet(s: State, gate: Gate): boolean {
  return s.best.shifts >= (gate.shifts ?? 0) && s.boosts >= (gate.boosts ?? 0) && s.best.markups >= (gate.markups ?? 0) && (!gate.psi || superOpen(s));
}

export function hydraOrd(s: State): Ord {
  return add(fromInt(s.ord, base(s)), nat(s.over));
}

/** Whether regrowth rung i is owned: steady rungs up to the steady level, growing rungs below the growing count. */
export function ownsRung(s: State, i: number): boolean {
  return i < STEADY.length ? i <= s.arena.steady : i - STEADY.length < s.arena.growing;
}

/** Returns the owned regrowth rungs, weakest first. */
export function ownedLadder(s: State): Regrowth[] {
  const out: Regrowth[] = [];
  for (let i = 0; i < REGROWTH.length; i++) if (ownsRung(s, i)) out.push(REGROWTH[i].value);
  return out;
}

/** Returns a regrowth's ladder label; a rung weakened below the ladder regrows one copy. */
export function regrowthLabel(r: Regrowth): string {
  return REGROWTH.find((x) => x.value.kind === r.kind && (r.kind !== "const" || (x.value as { c: number }).c === r.c))?.label ?? "1";
}

function pickedRegrowth(s: State): Regrowth {
  return REGROWTH[pickedRung(s)].value;
}

/** Returns the worn charms as a bit mask over CHARMS. */
export function wornMask(s: State): number {
  let mask = 0;
  for (let i = 0; i < CHARMS.length; i++) if (s.arena.worn[i] && s.arena.charms[i]) mask |= 1 << i;
  return mask;
}

/** Returns the current hydra with its starting counter and picked regrowth. */
export function fighter(s: State): Fighter {
  const psi = psiMode(s);
  const t = psi ? termAt(s.ord) : null;
  return { ord: t ? [] : hydraOrd(s), term: t ? t.term : null, label: t ? t.label : "", n0: startCount(s), regrowth: pickedRegrowth(s) };
}

/** Returns the starting counter before opponent rules: the base plus Rage. */
export function startCount(s: State): number {
  return base(s) + RAGE[s.arena.rage].value;
}

/** Returns the picked regrowth rung, or the first rung when the pick is not owned. */
export function pickedRung(s: State): number {
  return ownsRung(s, s.arena.pick) ? s.arena.pick : 0;
}

export interface Loadout {
  rules: Rules;
  fighter: Fighter;
}

/** Applies worn charms to an opponent's rules: each cancelled rule moves regrowth one owned rung down. */
function charmed(s: State, style: Style, ladder: readonly Regrowth[]): { rules: Rules; regrowth: Regrowth } {
  const rules: Rules = { ...opponent(style).rules };
  let regrowth = pickedRegrowth(s);
  CHARMS.forEach((charm, i) => {
    if (!s.arena.worn[i] || !s.arena.charms[i] || !rules[charm.cancels]) return;
    delete rules[charm.cancels];
    regrowth = weaken(regrowth, ladder);
  });
  return { rules, regrowth };
}

export function loadout(s: State, style: Style): Loadout {
  const ladder = ownedLadder(s);
  const { rules, regrowth } = charmed(s, style, ladder);
  return { rules, fighter: prepare(rules, { ...fighter(s), regrowth }, ladder) };
}

/** Returns the regrowth and starting counter a duel against style uses, after charms, Drain and Lull. */
export function duelStart(s: State, style: Style): { regrowth: Regrowth; n0: number } {
  const ladder = ownedLadder(s);
  const { rules, regrowth } = charmed(s, style, ladder);
  const f = prepare(rules, { ord: [], term: null, label: "", n0: startCount(s), regrowth }, ladder);
  return { regrowth: f.regrowth, n0: f.n0 };
}

export function strengthVs(s: State, style: Style): Strength {
  const l = loadout(s, style);
  return evaluate(l.rules, l.fighter);
}

/** Returns the Hardy number of the current hydra at its base, the main counter of the game. */
export function hydraNumber(s: State): Strength {
  if (psiMode(s)) {
    const { term, label } = termAt(s.ord);
    return { kind: "term", term, key: term, label, arg: new Decimal(base(s)), slow: false, approx: false, add: 0 };
  }
  return hardy(hydraOrd(s), new Decimal(base(s)));
}

export function opponent(style: Style): OpponentSpec {
  return OPPONENTS.find((o) => o.id === style)!;
}

/** Returns the milliseconds an opponent still rests after a duel that won nothing. */
export function restLeft(s: State, style: Style): number {
  return Math.max(0, s.arena.rest[style] - s.playedMs);
}

export function canDuel(s: State, style: Style): boolean {
  return gateMet(s, opponent(style).gate) && restLeft(s, style) === 0;
}

/** Returns the next unwon goal of an opponent, on the ladder whose next goal is lower. */
export function nextGoal(s: State, style: Style): { psi: boolean; tier: TierSpec } | null {
  const spec = opponent(style);
  const tier = spec.tiers[s.arena.tiers[style]];
  const psiTier = spec.psiTiers[s.arena.psiTiers[style]];
  if (psiTier && (!tier || cmpStrength(goalStrength(psiTier.goal), goalStrength(tier.goal)) < 0)) return { psi: true, tier: psiTier };
  return tier ? { psi: false, tier } : null;
}

export interface DuelResult extends Loadout {
  style: Style;
  /** The hydra before charms and opponent rules act on it. */
  raw: Fighter;
  /** The owned regrowth rungs, weakest first. */
  ladder: Regrowth[];
  strength: Strength;
  before: number;
  after: number;
  psiBefore: number;
  psiAfter: number;
  laurels: number;
  apples: number;
  perks: PerkId[];
}

/** Resolves a duel against an opponent's next goal on either ladder without changing the state; a duel wins at most one tier. */
export function resolve(s: State, style: Style): DuelResult | null {
  if (!canDuel(s, style)) return null;
  const l = loadout(s, style);
  const strength = evaluate(l.rules, l.fighter);
  const next = nextGoal(s, style);
  const win = next !== null && cmpStrength(strength, goalStrength(next.tier.goal)) >= 0;
  const before = s.arena.tiers[style];
  const after = before + (win && !next.psi ? 1 : 0);
  const psiBefore = s.arena.psiTiers[style];
  const psiAfter = psiBefore + (win && next.psi ? 1 : 0);
  const won = win ? [next.tier] : [];
  return {
    ...l,
    style,
    raw: fighter(s),
    ladder: ownedLadder(s),
    strength,
    before,
    after,
    psiBefore,
    psiAfter,
    laurels: won.reduce((sum, t) => sum + t.laurels, 0),
    apples: won.reduce((sum, t) => sum + t.apples, 0),
    perks: won.flatMap((t) => (t.perk ? [t.perk] : [])),
  };
}

/** Pays a resolved duel: its tier, or a rest for an opponent that won no tier. */
export function payout(s: State, r: DuelResult): void {
  if (r.after === r.before && r.psiAfter === r.psiBefore) s.arena.rest[r.style] = s.playedMs + REST_MS;
  s.arena.tiers[r.style] = r.after;
  s.arena.psiTiers[r.style] = r.psiAfter;
}

/** Resolves and pays a duel at once. */
export function fight(s: State, style: Style): DuelResult | null {
  const r = resolve(s, style);
  if (r) payout(s, r);
  return r;
}

/** Returns the tiers won of an opponent on both ladders. */
function wonTiers(s: State, o: OpponentSpec): TierSpec[] {
  return o.tiers.slice(0, s.arena.tiers[o.id]).concat(o.psiTiers.slice(0, s.arena.psiTiers[o.id]));
}

function sumCost(steps: readonly { cost: number }[], level: number): number {
  let sum = 0;
  for (let i = 1; i <= level; i++) sum += steps[i].cost;
  return sum;
}

function earned(s: State, key: "laurels" | "apples"): number {
  let sum = 0;
  for (const o of OPPONENTS) for (const t of wonTiers(s, o)) sum += t[key];
  return sum;
}

export function laurelsEarned(s: State): number {
  return earned(s, "laurels");
}

export function applesEarned(s: State): number {
  return earned(s, "apples");
}

/** Returns the Laurels not spent on rungs, charms, and Rage. */
export function laurels(s: State): number {
  const a = s.arena;
  let spent = sumCost(STEADY, a.steady) + sumCost(RAGE, a.rage);
  for (let i = 0; i < a.growing; i++) spent += GROWING[i].cost;
  CHARMS.forEach((c, i) => (spent += a.charms[i] ? c.cost : 0));
  return laurelsEarned(s) - spent;
}

/** Returns the Golden Apples a boon holds at a level. */
function held(boon: number, level: number): number {
  let sum = 0;
  for (let k = 0; k < level; k++) sum += BOONS[boon].costs[k];
  return sum;
}

/** Returns the Golden Apples not held by boons. */
export function apples(s: State): number {
  let sum = 0;
  for (let i = 0; i < BOONS.length; i++) sum += held(i, s.arena.boons[i]);
  return applesEarned(s) - sum;
}

const BOON_GATES: Record<BoonGate, (s: State) => boolean> = {
  start: () => true,
  boosts: (s) => s.boostUnlocked,
  incrementy: (s) => s.bestIncrementy.gt(0),
  challenges: (s) => challengesUnlocked(s) || s.collapse.unlocked,
  collapse: (s) => s.collapse.unlocked,
};

export function boonOpen(s: State, i: number): boolean {
  return BOON_GATES[BOONS[i].gate](s);
}

/** Moves Golden Apples into the next level of boon i. */
export function raiseBoon(s: State, i: number): boolean {
  const level = s.arena.boons[i];
  const cost = BOONS[i]?.costs[level];
  if (cost === undefined || !boonOpen(s, i) || apples(s) < cost) return false;
  s.arena.boons[i]++;
  return true;
}

/** Rests every opponent for the refund rest unless it already rests longer. */
function restAll(s: State): void {
  const until = s.playedMs + REFUND_REST_MS;
  for (const o of OPPONENTS) s.arena.rest[o.id] = Math.max(s.arena.rest[o.id], until);
}

/** Releases the Golden Apples of the top level of boon i and rests every opponent. */
export function lowerBoon(s: State, i: number): boolean {
  if (!(s.arena.boons[i] > 0)) return false;
  s.arena.boons[i]--;
  restAll(s);
  return true;
}

/** Refunds the top steady or growing rung, the top Rage step, or charm i, and rests every opponent. */
export function refundAbility(s: State, kind: Ability, i = 0): boolean {
  const a = s.arena;
  if (kind === "steady" && a.steady > 0) a.steady--;
  else if (kind === "growing" && a.growing > 0) a.growing--;
  else if (kind === "rage" && a.rage > 0) a.rage--;
  else if (kind === "charm" && a.charms[i]) a.charms[i] = a.worn[i] = false;
  else return false;
  if (!ownsRung(s, a.pick)) for (a.pick = REGROWTH.length - 1; !ownsRung(s, a.pick); a.pick--);
  restAll(s);
  return true;
}

function affordable(s: State, step: { cost: number; gate: Gate } | undefined): boolean {
  return !!step && laurels(s) >= step.cost && gateMet(s, step.gate);
}

/** Buys the next steady rung and picks it. */
export function buySteady(s: State): boolean {
  if (!affordable(s, STEADY[s.arena.steady + 1])) return false;
  s.arena.pick = ++s.arena.steady;
  return true;
}

/** Buys the next growing rung and picks it. */
export function buyGrowing(s: State): boolean {
  if (!affordable(s, GROWING[s.arena.growing])) return false;
  s.arena.pick = STEADY.length + s.arena.growing++;
  return true;
}

export function pickRegrowth(s: State, rung: number): boolean {
  if (rung < 0 || rung >= REGROWTH.length || !ownsRung(s, rung)) return false;
  s.arena.pick = rung;
  return true;
}

/** Buys charm i, or wears or removes it once owned. */
export function useCharm(s: State, i: number): boolean {
  if (i < 0 || i >= CHARMS.length) return false;
  if (s.arena.charms[i]) {
    s.arena.worn[i] = !s.arena.worn[i];
    return true;
  }
  if (!affordable(s, CHARMS[i])) return false;
  s.arena.charms[i] = true;
  s.arena.worn[i] = true;
  return true;
}

export function buyRage(s: State): boolean {
  if (!affordable(s, RAGE[s.arena.rage + 1])) return false;
  s.arena.rage++;
  return true;
}

/** Whether a tier has unlocked the perk, whether or not it is switched on. */
export function earnedPerk(s: State, id: PerkId): boolean {
  for (const o of OPPONENTS) {
    const n = s.arena.tiers[o.id];
    for (let i = 0; i < n; i++) if (o.tiers[i].perk === id) return true;
  }
  return false;
}

/** Whether the perk is unlocked and switched on. */
export function hasPerk(s: State, id: PerkId): boolean {
  return s.settings.perks[id] && earnedPerk(s, id);
}

export function togglePerk(s: State, id: PerkId): boolean {
  if (!earnedPerk(s, id)) return false;
  s.settings.perks[id] = !s.settings.perks[id];
  return true;
}

export const PERK_IDS = Object.keys(PERKS) as PerkId[];
