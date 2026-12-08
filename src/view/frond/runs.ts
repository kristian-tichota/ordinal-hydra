import { type Ord, cmp, finiteValue } from "../../math/ordinal";
import { crown } from "../../math/stride";
import { smooth } from "../num";
import { SHOWN } from "./consts";

/** Returns the drawn size of a run: its count, or Infinity past the drawn copies. */
export function drawnCount(count: number): number {
  return count <= SHOWN ? count : Infinity;
}

/** Returns the queue limit that shows a whole run of m copies. */
export function limitOf(m: number): number {
  return m === Infinity ? SHOWN : m - 0.5;
}

export function height(exp: Ord): number {
  const n = finiteValue(exp);
  return n === null ? 3 : Math.min(3, n);
}

export function slotOf(exp: Ord): number {
  if (exp.length === 0) return 0;
  const n = finiteValue(exp);
  return n !== null ? Math.min(3, n) : Math.min(3, crown(exp) + 1);
}

export function sameStem(a: Ord, b: Ord): boolean {
  const n = a.length - (crown(a) > 0 ? 1 : 0);
  if (b.length - (crown(b) > 0 ? 1 : 0) !== n) return false;
  for (let i = 0; i < n; i++) if (a[i].coef !== b[i].coef || cmp(a[i].exp, b[i].exp) !== 0) return false;
  return true;
}

export function depthOf(exp: Ord): number {
  let d = 0;
  for (const t of exp) d = Math.max(d, 1 + depthOf(t.exp));
  return d;
}

export function hasStems(exp: Ord): boolean {
  for (let i = 0; i < exp.length; i++) if (exp[i].exp.length > 0) return true;
  return false;
}

/** Returns a smooth scroll integral from 0 to turns with zero velocity at both ends. */
export function smoothScroll(t: number, turns: number): number {
  return turns * smooth(t);
}

/** Returns a smooth ease-in, constant-speed, ease-out progression on [0, 1]. */
export function cruise(t: number, ramp: number): number {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const v = 1 / (1 - ramp);
  if (u < ramp) return (0.5 * v * u * u) / ramp;
  if (u > 1 - ramp) {
    const d = 1 - u;
    return 1 - (0.5 * v * d * d) / ramp;
  }
  return v * (u - 0.5 * ramp);
}
