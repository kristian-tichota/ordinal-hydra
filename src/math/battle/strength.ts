import Decimal from "break_eternity.js";
import * as Bu from "../buchholz";
import { bigText } from "../magnitude";
import { ONE, type Ord, ZERO, add, cmp, finiteValue, isZero, nat, natSum, omegaPow, toHtml, toText } from "../ordinal";
import type { Strength } from "./core";
import { hardy } from "./hardy";

function flat(b: Bu.B): Ord {
  let out: Ord = ZERO;
  for (const t of b) out = add(out, omegaPow(flat(t.a), t.n));
  return out;
}

function slowLevel(t: Bu.B): Ord {
  const top = t[0]?.a[0];
  if (!top || top.v === 0) return nat(2);
  let e: Ord = ONE;
  for (const s of top.a) if (s.v === 1) e = add(e, omegaPow(flat(s.a), s.n));
  const k = finiteValue(e);
  return k === null ? e : nat(k + 2);
}

function ordTerm(o: Ord): Bu.B {
  return o.map((t) => ({ v: 0, a: ordTerm(t.exp), n: t.coef }));
}

function shift(b: Bu.B): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const t of b) {
    const s = t.v > 0 ? [{ v: t.v - 1, a: shift(t.a), n: t.n }] : ordTerm(omegaPow(Bu.topLabel(t.a) > 0 ? slowLevel([t]) : flat(t.a), t.n));
    out = Bu.natAdd(out, s);
  }
  return out;
}

const slowKeys = new WeakMap<Bu.B, Bu.B>();

/** Returns the Hardy index ranking G_t by the Girard–Wainer level shift. */
export function slowKey(t: Bu.B): Bu.B {
  let key = slowKeys.get(t);
  if (!key) slowKeys.set(t, (key = Bu.topLabel(t) > 1 ? Bu.psi(0, shift(t[0].a)) : Bu.psi(0, ordTerm(slowLevel(t)))));
  return key;
}

const settledFgh = new WeakMap<object, Strength>();

/** Applies the lowest terms of an H symbol while the result fits a Decimal. */
function settled(s: Strength): Strength {
  if (s.kind !== "fgh") return s;
  let out = settledFgh.get(s);
  if (!out) {
    const h = hardy(s.index, s.arg);
    settledFgh.set(s, (out = h.kind === "num" ? h : { ...h, approx: s.approx }));
  }
  return out;
}

/** Orders counts: numbers below symbols past Decimal range, symbols by Hardy index, then argument. */
export function cmpStrength(x: Strength, y: Strength): number {
  const a = settled(x);
  const b = settled(y);
  if (a.kind === "num" && b.kind === "num") return a.mag.cmp(b.mag);
  if (a.kind === "num" || b.kind === "num") return a.kind === "num" ? -1 : 1;
  if (a.kind === "fgh" && b.kind === "fgh") return cmp(a.index, b.index) || a.arg.cmp(b.arg);
  const ka = a.kind === "term" ? a.key : ordTerm(a.index);
  const kb = b.kind === "term" ? b.key : ordTerm(b.index);
  return Math.sign(Bu.cmp(ka, kb)) || a.arg.cmp(b.arg) || (a.kind === "term" ? a.add : 0) - (b.kind === "term" ? b.add : 0);
}

function single(index: Ord): Ord | null {
  return index.length === 1 && index[0].coef === 1 && !isZero(index[0].exp) ? index[0].exp : null;
}

function termCount(s: Extract<Strength, { kind: "term" }>, arg: string, label: string): string {
  return `${s.approx ? "≈" : ""}${s.slow ? "G" : "H"}<sub>${label}</sub>(${arg})${s.add ? `+${s.add}` : ""}`;
}

/** Turns sub- and superscripts into plain text. */
export function plainText(html: string): string {
  return html.replace(/<sub>(.*?)<\/sub>/g, "_$1").replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")");
}

export function strengthHtml(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag, true);
  if (s.kind === "term") return termCount(s, bigText(s.arg, true), s.label || Bu.termHtml(s.term));
  const delta = single(s.index);
  const head = delta ? `f<sub>${toHtml(delta, 2)}</sub>` : `H<sub>${toHtml(s.index, 2)}</sub>`;
  return `${s.approx ? "≈" : ""}${head}(${bigText(s.arg, true)})`;
}

export function strengthText(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag);
  if (s.kind === "term") return plainText(termCount(s, bigText(s.arg), s.label || Bu.termHtml(s.term)));
  const delta = single(s.index);
  return `${delta ? `f_${toText(delta)}` : `H_${toText(s.index)}`}(${bigText(s.arg)})`;
}

export function maxStrength(a: Strength | undefined, b: Strength | undefined): Strength | undefined {
  if (!a) return b;
  if (!b) return a;
  return cmpStrength(a, b) >= 0 ? a : b;
}

export function capStrength(val: Strength | undefined, cap: Strength | undefined): Strength | undefined {
  if (!val || !cap) return val;
  return cmpStrength(val, cap) <= 0 ? val : cap;
}

export function advanceStrength(prev: Strength | undefined, added: Ord, cap: Strength | undefined, fallbackArg: Decimal): Strength | undefined {
  const baseIdx = prev && prev.kind === "fgh" ? prev.index : ZERO;
  const baseArg = prev && prev.kind === "fgh" ? prev.arg : prev && prev.kind === "num" && prev.mag.isFinite() ? Decimal.max(2, prev.mag) : Decimal.max(2, fallbackArg);
  const next: Strength = { kind: "fgh", index: natSum(baseIdx, added), arg: baseArg, approx: true };
  return capStrength(maxStrength(prev, next), cap);
}
