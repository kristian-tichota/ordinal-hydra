import { type Landmark, LANDMARKS } from "../../config";
import { type X, cmp, html } from "../../math/extended";

/** Returns the highest landmark at most t and the next one above it; null at either end. */
export function landmarkAt(t: X): { last: Landmark | null; next: Landmark | null } {
  let k = 0;
  while (k < LANDMARKS.length && cmp(LANDMARKS[k].term, t) <= 0) k++;
  return { last: LANDMARKS[k - 1] ?? null, next: LANDMARKS[k] ?? null };
}

/** Returns a landmark's label: notation for written terms, else its name. */
export function landmarkHtml(l: Landmark): string {
  return /^[ψω]/.test(l.name) ? html(l.term) : l.name;
}
