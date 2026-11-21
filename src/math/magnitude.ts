export interface Mag {
  readonly h: number;
  readonly x: number;
}

const TOP = 1e300;
const FLOOR = 300;

/** Builds the value 10^10^...^x with h exponentiations in normal form. */
export function norm(h: number, x: number): Mag {
  while (x >= TOP) {
    x = Math.log10(x);
    h++;
  }
  while (h > 0 && x < FLOOR) {
    x = Math.pow(10, x);
    h--;
  }
  return { h, x };
}

export function mag(x: number): Mag {
  return norm(0, x);
}

export function cmpMag(a: Mag, b: Mag): number {
  if (a.h !== b.h) return a.h < b.h ? -1 : 1;
  return a.x === b.x ? 0 : a.x < b.x ? -1 : 1;
}

function log10Of(a: Mag): Mag {
  return a.h === 0 ? { h: 0, x: Math.log10(a.x) } : norm(a.h - 1, a.x);
}

export function exp10Mag(a: Mag): Mag {
  return norm(a.h + 1, a.x);
}

function softMax(p: number, q: number): number {
  const hi = Math.max(p, q);
  const lo = Math.min(p, q);
  return hi - lo > 30 ? hi : hi + Math.log10(1 + Math.pow(10, lo - hi));
}

export function addMag(a: Mag, b: Mag): Mag {
  if (a.h === 0 && b.h === 0) {
    const s = a.x + b.x;
    return s < TOP ? { h: 0, x: s } : norm(1, softMax(Math.log10(a.x), Math.log10(b.x)));
  }
  if ((a.h === 0 && a.x <= 0) || (b.h === 0 && b.x <= 0)) return cmpMag(a, b) >= 0 ? a : b;
  if (a.h <= 1 && b.h <= 1) return norm(1, softMax(log10Of(a).x, log10Of(b).x));
  return cmpMag(a, b) >= 0 ? a : b;
}

export function mulMag(a: Mag, b: Mag): Mag {
  if (a.h === 0 && b.h === 0) {
    const p = a.x * b.x;
    if (p < TOP) return { h: 0, x: p };
  }
  if ((a.h === 0 && a.x <= 0) || (b.h === 0 && b.x <= 0)) return { h: 0, x: 0 };
  return exp10Mag(addMag(log10Of(a), log10Of(b)));
}

export function powMag(base: number, e: Mag): Mag {
  if (base <= 1) return { h: 0, x: base };
  if (e.h === 0 && e.x * Math.log10(base) < FLOOR) return { h: 0, x: Math.pow(base, e.x) };
  return exp10Mag(mulMag(e, { h: 0, x: Math.log10(base) }));
}

/** Returns the super-logarithm base 10 with the linear approximation on [0, 1]. */
export function slog(a: Mag): number {
  let s = a.h;
  let x = a.x;
  while (x > 1) {
    x = Math.log10(x);
    s++;
  }
  return s + x - 1;
}

function sup(s: string, html: boolean): string {
  return html ? `<sup>${s}</sup>` : `^${s}`;
}

function sci(x: number, html: boolean): string {
  const e = Math.floor(Math.log10(x) + 1e-12);
  const m = x / Math.pow(10, e);
  return `${m.toFixed(2)}×10${sup(String(e), html)}`;
}

function fixed(x: number): string {
  return x < 10 ? x.toFixed(2) : x < 1000 ? x.toFixed(1) : String(Math.round(x));
}

export function numText(x: number, html = false): string {
  if (!Number.isFinite(x)) return "∞";
  if (x < 1e15) {
    const r = Math.abs(x - Math.round(x)) < 1e-6 || x >= 1e6 ? Math.round(x) : Math.round(x * 100) / 100;
    return r.toLocaleString("en-US");
  }
  return sci(x, html);
}

export function magText(a: Mag, html = false): string {
  if (a.h === 0) return numText(a.x, html);
  if (a.h === 1) {
    if (a.x < 1e6) {
      const e = Math.floor(a.x);
      return `${Math.pow(10, a.x - e).toFixed(2)}×10${sup(String(e), html)}`;
    }
    const top = fixed(Math.log10(a.x));
    return html ? `10<sup>10<sup>${top}</sup></sup>` : `10^10^${top}`;
  }
  if (a.h === 2 && a.x < 1e6) {
    return html ? `10<sup>10<sup>${fixed(a.x)}</sup></sup>` : `10^10^${fixed(a.x)}`;
  }
  const s = slog(a);
  const body = s < 1e6 ? s.toFixed(2) : s < 1e15 ? numText(s) : `(${sci(s, html)})`;
  return `10↑↑${body}`;
}
