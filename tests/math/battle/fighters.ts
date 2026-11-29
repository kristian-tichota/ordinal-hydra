import Decimal from "break_eternity.js";
import { expect } from "vitest";
import type * as Bu from "../../../src/math/buchholz";
import { type AspectId, type Battle, type Fighter, type Regrowth, type Rules, prepare } from "../../../src/math/battle/core";
import { shown } from "../../../src/math/battle/blow";
import { strike } from "../../../src/math/battle/strike";
import { type Ord, omegaPow } from "../../../src/math/ordinal";

export type Worn = AspectId | "none" | readonly AspectId[];

export const w = (e: Ord, c = 1): Ord => omegaPow(e, c);
export const lin: Regrowth = { kind: "lin" };
export const chorus: Regrowth = { kind: "chorus" };

const wornList = (a: Worn): AspectId[] => (a === "none" ? [] : typeof a === "string" ? [a] : [...a]);

/** Builds an unprepared CNF fighter. */
export const mkFighter = (ord: Ord, n0: number, regrowth: Regrowth, aspect: Worn = "none", brood = 0): Fighter => ({
  ord,
  term: null,
  label: "",
  n0,
  rawN0: n0,
  regrowth,
  aspects: wornList(aspect),
  brood,
  divisor: 1,
  canopy: false,
  pulse: false,
});

/** Builds an unprepared Buchholz fighter. */
export const mkTerm = (term: Bu.B, n0: number, regrowth: Regrowth, aspect: Worn = "none", brood = 0): Fighter => ({ ...mkFighter([], n0, regrowth, aspect, brood), term });

export function initBattle(f: Fighter): Battle {
  return { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
}

/** Plays a prepared copy of raw blow by blow to the end. */
export function exactSim(rules: Rules, raw: Fighter, limit = 1e5): { count: Decimal; collapsed: boolean } {
  const f = prepare(rules, raw);
  let b = initBattle(f);
  for (let i = 0; i < limit && b.ord.length > 0 && !b.collapsed; i++) b = strike(b, rules, f, 1);
  expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
  return { count: shown(b, rules, f.n0), collapsed: Boolean(b.collapsed) };
}
