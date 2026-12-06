import Decimal from "break_eternity.js";

const EXACT = 1e300;
const SCI_LOG = 1e6;
const LAYER_LIMIT = 9e15;
const DIGITS = 17;
/** Where plain numbers give way to powers of ten, by notation: standard, scientific, engineering. */
const SCI_FROM = [1e15, 1e6, 1e6];

let notation = 0;
let epoch = 0;

/** Sets how large numbers read: 0 standard, 1 scientific, 2 engineering. */
export function setNotation(n: number): void {
  if (n === notation) return;
  notation = n;
  epoch++;
}

/** Returns a counter that grows whenever the notation changes. */
export function formatEpoch(): number {
  return epoch;
}

/** Returns the shown exponent of 10^e: a multiple of 3 in engineering notation. */
export function shownExponent(e: number): number {
  return notation === 2 ? Math.floor(e / 3) * 3 : e;
}

function sup(s: string, html: boolean): string {
  return html ? `<sup>${s}</sup>` : `^${s}`;
}

/** Writes m×10^e with two decimals, carrying a mantissa that rounds up to the next step. */
export function mantissaText(m: number, e: number, html: boolean, short = false): string {
  const step = notation === 2 ? 3 : 1;
  const places = (x: number): number => ((!short && notation !== 2) || x < 10 ? 2 : x < 100 ? 1 : 0);
  if (Number(m.toFixed(places(m))) >= 10 ** step) {
    m /= 10 ** step;
    e += step;
  }
  return `${m.toFixed(places(m))}×10${sup(String(e), html)}`;
}

function sci(x: number, html: boolean): string {
  const e = shownExponent(Math.floor(Math.log10(x) + 1e-12));
  return mantissaText(x / Math.pow(10, e), e, html);
}

function fixed(x: number): string {
  if (Math.abs(x - Math.round(x)) < 1e-6 || x >= 1000) return String(Math.round(x));
  return x < 10 ? x.toFixed(2) : x.toFixed(1);
}

export function numText(x: number, html = false): string {
  if (!Number.isFinite(x)) return "∞";
  if (x < SCI_FROM[notation]) {
    const r = Math.abs(x - Math.round(x)) < 1e-6 || x >= 1e3 ? Math.round(x) : Math.round(x * 100) / 100;
    return r.toLocaleString("en-US");
  }
  return sci(x, html);
}

/** Formats a Decimal: exact, scientific, double exponent, or tower notation. */
export function bigText(a: Decimal, html = false): string {
  if (a.lt(EXACT)) return numText(a.toNumber(), html);
  const lg = a.log10();
  if (lg.lt(SCI_LOG)) {
    const x = lg.toNumber();
    const e = shownExponent(Math.floor(x));
    return mantissaText(Math.pow(10, x - e), e, html);
  }
  const top = lg.log10();
  if (top.lt(SCI_LOG)) {
    const shown = fixed(top.toNumber());
    return html ? `10<sup>10<sup>${shown}</sup></sup>` : `10^10^${shown}`;
  }
  const s = a.slog(10, 100, true).toNumber();
  const body = s < 1e3 && Math.abs(s - Math.round(s)) >= 1e-6 ? s.toFixed(2) : s < 1e15 ? numText(s) : `(${sci(s, html)})`;
  return `10↑↑${body}`;
}

/** Raises base to e, exactly while the result fits a double. */
export function powBig(base: number, e: Decimal | number): Decimal {
  const x = typeof e === "number" ? e : e.layer === 0 ? e.sign * e.mag : Infinity;
  const p = Math.pow(base, x);
  return p < EXACT ? new Decimal(p) : Decimal.pow(base, e);
}

/** Returns log10 of a positive Decimal as a number without allocating. */
export function log10Of(a: Decimal): number {
  if (a.sign <= 0) return -Infinity;
  if (a.layer === 0) return Math.log10(a.mag);
  if (a.layer === 1) return a.mag;
  return Infinity;
}

/** Adds x ≥ 1 to a positive layer-1 Decimal in place, exactly as Decimal.add does. */
function addToLayerOne(a: Decimal, x: number): Decimal {
  const lx = Math.log10(x);
  if (x < LAYER_LIMIT) {
    if (Math.abs(a.mag - lx) > DIGITS) return a;
    return a.fromComponents(1, 1, lx + Math.log10(1 + Math.pow(10, a.mag - lx)));
  }
  const hi = Math.max(a.mag, lx);
  const lo = a.mag > lx ? lx : a.mag;
  if (hi - lo > DIGITS) return a.mag > lx ? a : a.fromComponents(1, 1, lx);
  return a.fromComponents(1, 1, lo + Math.log10(1 + Math.pow(10, hi - lo)));
}

/** Adds a number to a Decimal in place while both stay in double range. */
export function addInPlace(a: Decimal, x: number): Decimal {
  if (a.layer === 0 && Number.isFinite(x)) {
    const sum = a.sign * a.mag + x;
    if (Math.abs(sum) < EXACT) return a.fromNumber(sum);
  }
  if (a.layer === 1 && a.sign === 1 && a.mag > 0 && x >= 1 && x < Infinity) return addToLayerOne(a, x);
  return a.add(x);
}

/** Returns a dyadic rational as p/q in lowest terms. */
export function dyadicText(x: number): string {
  let q = 1;
  while (q < 2 ** 52 && !Number.isInteger(x * q)) q *= 2;
  return q === 1 ? String(x) : `${x * q}/${q}`;
}
