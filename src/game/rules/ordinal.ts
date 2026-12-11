import { COLLAPSE, CORE, REPLAY_RULES } from "../../config";
import { BHO, PSI_UNIT } from "../../math/psi";
import type { State } from "../state";
import { double, has, hasFunction, inChal, inReplay, inVerse, milestone, omegaSum } from "./status";

export function baseAt(s: State, shifts: number): number {
  if (inReplay(s)) return REPLAY_RULES.startBase + shifts;
  let b = CORE.startBase - shifts + (inChal(s, 3) ? 5 : 0) + (inChal(s, 4) ? shifts : 0);
  if (b >= 8 && has(s, 9)) b -= 4;
  if (has(s, 10) && s.op <= PSI_UNIT) b = 5;
  if (has(s, 23) && b === 6) b = 5;
  return b;
}

export function base(s: State): number {
  return baseAt(s, s.shifts);
}

/** Returns the base of exponent levels: the replay start base with the first replay upgrade, else the base. */
export function subBase(s: State, b = base(s)): number {
  return inReplay(s) && s.oracle.owned[0] ? REPLAY_RULES.startBase : b;
}

/** Returns what Markup reads ω as: 10, plus the Factor Shifts in a replay with the second replay upgrade. */
export function readBase(s: State): number {
  return inReplay(s) && s.oracle.owned[1] ? 10 + REPLAY_RULES.readStep * s.shifts : 10;
}

const SCALE_SIZE = 1100;
const scales: Float64Array[] = [];
const heads = new Float64Array(4096);
let top = 0;

const powerTables: Float64Array[] = [];

function powers(b: number): Float64Array {
  let table = powerTables[b];
  if (!table) {
    table = powerTables[b] = new Float64Array(SCALE_SIZE);
    for (let e = 0; e < SCALE_SIZE; e++) table[e] = Math.pow(b, e);
  }
  return table;
}

/** Returns ω to the exponent e, with e in base b and ω read as r: the scale of a digit at place e. */
function digitScale(e: number, b: number, r: number): number {
  if (e >= SCALE_SIZE) return Math.pow(r, readPoints(e, b, 0, b, r));
  const key = b * 64 + r;
  let table = scales[key];
  if (!table) table = scales[key] = new Float64Array(SCALE_SIZE).fill(NaN);
  if (Number.isNaN(table[e])) table[e] = Math.pow(r, readPoints(e, b, 0, b, r));
  return table[e];
}

const pointsKey = { ord: NaN, b: NaN, over: NaN, sub: NaN, read: NaN, value: 0 };

/** Returns the ordinal read with ω as read (10 by default), the Ordinal Points value of a hydra; exponents use base sub. */
export function ordPoints(ord: number, b: number, over: number, sub = b, read = 10): number {
  const k = pointsKey;
  if (ord !== k.ord || b !== k.b || over !== k.over || sub !== k.sub || read !== k.read) {
    k.value = readPoints(ord, b, over, sub, read);
    k.ord = ord;
    k.b = b;
    k.over = over;
    k.sub = sub;
    k.read = read;
  }
  return k.value;
}

function readPoints(ord: number, b: number, over: number, sub: number, read: number): number {
  if (ord > CORE.epsilonOrd && b <= 3) return Math.round(ord / PSI_UNIT + 1) * PSI_UNIT;
  const start = top;
  if (ord >= b) {
    const pows = powers(b);
    for (let e = Math.floor(Math.log(ord + 0.1) / Math.log(b)); e > 0 && ord >= b; e--) {
      const p = e < SCALE_SIZE ? pows[e] : Math.pow(b, e);
      const c = Math.floor((ord + 0.1) / p);
      if (c < 1) continue;
      heads[top++] = digitScale(e, sub, read) * c;
      ord -= p * c;
    }
  }
  let out = ord + over;
  while (top > start) out = Math.min(CORE.opCap, heads[--top] + out);
  return out;
}

export function markupMult(s: State): number {
  return (
    (has(s, 5) ? 5 : 1) *
    (has(s, 15) && base(s) < 6 ? 666666 : 1) *
    (inChal(s, 7) ? Math.max(s.completions[5], 1) : 1) *
    (inChal(s, 8) ? Math.max(s.completions[6], 1) : 1) *
    (s.iups[8] ? Math.pow(double(s), hasFunction(s, 32) ? 2 : 1) : 1) *
    Math.max(omegaSum(s), 1) *
    (hasFunction(s, 42) ? 4 : 1) *
    s.collapse.mult[2]
  );
}

/** True for OP at the cap of the base, from 1e257 below the ψ overflow. */
export function opCapped(op: number): boolean {
  return op >= CORE.opCapFrom && op < CORE.overflowOp;
}

export function markupGain(s: State): number {
  const b = base(s);
  const pending = ordPoints(s.ord, b, s.over, subBase(s, b), readBase(s));
  if (pending >= 9e257 && pending <= 1.1e258) return CORE.opCap;
  return pending * (pending >= CORE.overflowOp ? 1 : markupMult(s));
}

function tetrate(times: number, on: number): number {
  if (times < 1) return on;
  return times < 5 ? tetrate(times - 1, Math.pow(2, on) * on) : Infinity;
}

/** Returns the Hardy number of an ordinal below omega cubed in closed form. */
export function smallNumber(ord: number, over: number, b: number): number {
  return tetrate(((ord % b ** 3) + 0.1) / b ** 2, Math.pow(2, Math.floor(((ord % b ** 2) + 0.1) / b)) * (b + over + (ord % b)));
}

export function markupNumber(s: State): number {
  if (milestone(s, 1.5)) return COLLAPSE.markupNumbers[1.5];
  return milestone(s, 15) ? COLLAPSE.markupNumbers[15] : CORE.markupNumber;
}

export function canMarkup(s: State): boolean {
  if (inVerse(s)) return false;
  const b = base(s);
  return s.ord >= b ** 3 || smallNumber(s.ord, s.over, b) >= markupNumber(s);
}

/** The factors of passive OP around the ℵ₃ multiplier; flat is 0 when nothing earns it. */
export interface PassiveParts {
  five: number;
  flat: number;
  base: number;
  fn: number;
  omega: number;
}

/** Fills the passive OP factors at a shift count, so callers can reuse them while ℵ₃ grows. */
export function passiveParts(s: State, shifts: number, out: PassiveParts): PassiveParts {
  out.flat = (has(s, 7) ? CORE.passiveOp : 0) + (milestone(s, 15) ? COLLAPSE.passiveOp : 0);
  if (out.flat === 0) return out;
  out.five = has(s, 5) ? Math.pow(5, inChal(s, 1) ? 4 : 1) : 1;
  out.base = has(s, 19) && baseAt(s, shifts) <= 5.5 ? 666666 : 1;
  out.fn = hasFunction(s, 42) ? 4 : 1;
  out.omega = Math.max(omegaSum(s), 1);
  return out;
}

/** Returns passive OP from its factors and an ℵ₃ multiplier, multiplied in one fixed order. */
export function passiveFrom(p: PassiveParts, mult: number): number {
  return p.flat === 0 ? 0 : p.five * mult * p.flat * p.base * p.fn * p.omega;
}

const passive: PassiveParts = { five: 1, flat: 0, base: 1, fn: 1, omega: 1 };

export function passiveOp(s: State, shifts = s.shifts): number {
  return passiveFrom(passiveParts(s, shifts, passive), s.collapse.mult[2]);
}

export function atPeak(s: State): boolean {
  return s.op >= BHO || s.ord >= BHO || s.boosts >= COLLAPSE.bhoBoosts;
}

function validInBase(x: number, b: number): boolean {
  for (const d of x.toString()) if (!(Number(d) < b - 0.5 || d === "e" || d === ".")) return false;
  return true;
}

/** Converts an OP amount to the ordinal that pays it in base b. */
export function opToOrd(x: number, b: number, trim = 0): number {
  if (x <= 1e-12 || trim >= 12) return 0;
  if (x === 5e270 && b === 3) return 3 ** 27;
  if (x >= PSI_UNIT && b === 3) return x;
  const exp = Math.floor(Math.log10(x) + 1e-12);
  if (!validInBase(exp, b)) return b ** opToOrd(exp, b, trim + 1);
  const coef = Math.floor(x / 10 ** exp + 1e-12);
  if (coef >= b) return b ** (opToOrd(exp, b, trim + 1) + 1);
  return b ** opToOrd(exp, b, trim + 1) * coef + opToOrd(x - coef * 10 ** exp, b, trim + 1);
}

export function psiMode(s: State): boolean {
  return s.ord >= CORE.psiModeOrd && base(s) <= 3;
}
