import Decimal from "break_eternity.js";
import * as Bu from "../buchholz";
import { type Ord, nat, natSum, omegaPow } from "../ordinal";

export type Regrowth = { kind: "const"; c: number } | { kind: "lin" } | { kind: "chorus" };
export type AspectId = "hydria" | "spire" | "aegis";
export type GiftMode = "rage" | "brood";

export const EXACT_LIMIT = 1e300;
export const EXACT_INT = 2 ** 53;
export const TOWER_LIMIT = Decimal.fromComponents(1, 3, 300);
export const CUT_WALK = 4096;
export const GROUPED_CUTS = 4096;
export const TORCH_COPIES = 4096;
export const BLOOD_CAP = 1e15;
export const COPIES_CAP = 1e15;
export const FINAL_BLOWS = 5;
export const UNKNOWN = new Decimal(Infinity);

/** A count: a number, or H or G at an index, ranked by key. */
export type Strength =
  | { kind: "num"; mag: Decimal }
  | { kind: "fgh"; index: Ord; arg: Decimal; approx: boolean }
  | { kind: "term"; term: Bu.B; key: Bu.B; label: string; arg: Decimal; slow: boolean; approx: boolean; add: number };

/** Rules an opponent fights by. */
export interface Rules {
  lull?: boolean;
  torch?: boolean;
  blood?: boolean;
  volley?: boolean;
  hubris?: boolean;
}

/** A hydra copy and its active duel modifiers. */
export interface Fighter {
  ord: Ord;
  term: Bu.B | null;
  label: string;
  n0: number;
  rawN0: number;
  regrowth: Regrowth;
  aspects: readonly AspectId[];
  brood: number;
  divisor: number;
  canopy: boolean;
  pulse: boolean;
}

export type DuelLevel = 1 | 2 | 3 | 4 | 5;

export interface CanopyTerm {
  readonly exp: Ord;
  readonly coef: Decimal;
}

export interface Battle {
  ord: Ord;
  n: Decimal;
  regrew: number;
  gain: Decimal;
  mark: Ord | null;
  collapsed?: boolean;
  floor?: Decimal | undefined;
  exactCount?: Strength | undefined;
  canopy?: readonly CanopyTerm[] | undefined;
}

export interface TermBattle {
  term: Bu.B;
  n: number;
  regrew: number;
  gain: number;
  mark: Bu.B | null;
  collapsed?: boolean;
}

/** Returns the total count of root necks in a CNF ordinal. */
export function rootNecksOrd(alpha: Ord): number {
  let w = 0;
  for (const t of alpha) w += t.coef;
  return w;
}

export function rootNecksTerm(t: Bu.B): number {
  let n = 0;
  for (const s of t) n += s.n;
  return n;
}

/** Applies Hubris division and Hydria halving to a raw regrowth count. */
export function effRegrowth(raw: number, divisor: number, pulse: boolean): number {
  let r = Math.floor(raw / Math.max(1, divisor));
  if (pulse) r = Math.floor(r / 2);
  return r;
}

/** Returns the counter drain imposed by Blood-Price for r regrown copies. */
export function bloodDrain(r: number): number {
  return r > 0 ? Math.ceil(r / 3) : 0;
}

/** Prepares a fighter by applying Brood, the Spire, Hubris, and Lull. */
export function prepare(rules: Rules, f: Fighter): Fighter {
  let ord = f.ord;
  let term = f.term;
  let label = f.label;
  const rawN0 = f.n0;
  let n0 = f.n0;
  if (f.brood > 0) {
    if (term) term = Bu.natAdd(term, Bu.nat(f.brood));
    else ord = natSum(ord, nat(f.brood));
  }
  const spire = f.aspects.includes("spire");
  if (spire) {
    if (term) {
      term = [{ v: 0, a: term, n: 1 }];
      label = Bu.termHtml(term);
    } else {
      ord = ord.length > 0 ? omegaPow(ord) : [];
    }
    n0 = 1;
  }
  const divisor = rules.hubris ? Math.max(1, rawN0) : 1;
  const canopy = Boolean(rules.volley || f.aspects.includes("aegis"));
  const pulse = f.aspects.includes("hydria");
  const startN = rules.lull ? 1 : n0;
  return { ...f, ord, term, label, n0: startN, rawN0, divisor, canopy, pulse };
}

/** Removes k copies of term i of a CNF ordinal. */
export function dropCopies(ord: Ord, i: number, k = 1): Ord {
  const rest = ord.slice();
  if (rest[i].coef > k) rest[i] = { exp: rest[i].exp, coef: rest[i].coef - k };
  else rest.splice(i, 1);
  return rest;
}

export const dropTail = (e: Ord, m: number): Ord => dropCopies(e, e.length - 1, m);
