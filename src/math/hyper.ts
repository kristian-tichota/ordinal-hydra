import Decimal from "break_eternity.js";
import OmegaNum from "omega_num.js";
import { bigText, numText } from "./magnitude";

export { OmegaNum };

export const HUGE_ZERO = new OmegaNum(0);

const MSI = Number.MAX_SAFE_INTEGER;

/** Returns the arrow count of the outermost operator, 0 for a plain number. */
export function topArrow(x: OmegaNum): number {
  return x.array.length - 1;
}

/** Returns how often the outermost operator repeats, or the value itself for a plain number. */
export function topCount(x: OmegaNum): number {
  return x.array[x.array.length - 1];
}

/** Converts a value below 10↑↑9e15 to a Decimal. */
export function hugeToDecimal(x: OmegaNum): Decimal {
  return Decimal.fromComponents(x.sign, x.array[1] ?? 0, x.array[0]);
}

/** Applies (10{k})^n to x on its operator array, as Ordinal Markup's Fractal Engine does. */
export function arrowIncrease(x: OmegaNum, k: number, n: OmegaNum): OmegaNum {
  const t = topArrow(x);
  if (k > t) {
    if (n.gte(MSI)) return OmegaNum.arrow(10, k, n);
    const a = x.array.slice();
    for (let i = t + 1; i < k; i++) a[i] = 0;
    a[k] = n.toNumber();
    return OmegaNum.fromArray(a, x.sign);
  }
  if (k === t) {
    const count = n.add(x.array[t]);
    if (count.gt(MSI)) return OmegaNum.arrow(10, k + 1, count);
    const a = x.array.slice();
    a[t] = count.toNumber();
    return OmegaNum.fromArray(a, x.sign);
  }
  if (k === t - 1) {
    const a = x.array.slice();
    a[t]--;
    return OmegaNum.arrow(10, t, OmegaNum.fromArray(a, x.sign).add(n));
  }
  return x;
}

function arrows(n: number): string {
  return n <= 3 ? "↑".repeat(n) : `{${n}}`;
}

/** Formats an OmegaNum: as a Decimal below 10↑↑9e15, otherwise as 10{k}n. */
export function hugeText(x: OmegaNum, html = false): string {
  if (x.isNaN()) return "NaN";
  if (!x.isFinite()) return "∞";
  const t = topArrow(x);
  if (t <= 1) return bigText(hugeToDecimal(x), html);
  return `10${arrows(t + 1)}${numText(topCount(x) + 2, html)}`;
}
