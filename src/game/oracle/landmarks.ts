import { NAMED, ORACLE } from "../../config";
import { type X, cmp, html, omega } from "../../math/extended";
import { ceiling, nextEntry, onTape } from "../../math/tape";

/** A milestone on a label tape: a named ordinal or a tape ceiling, with its label html. */
export interface Milestone {
  readonly term: X;
  readonly html: string;
}

const CACHE = new Map<number, readonly Milestone[]>();

/** Returns the milestones on tape s, ascending: named ordinals and every ceiling up to s. */
export function milestones(s: number): readonly Milestone[] {
  let hit = CACHE.get(s);
  if (hit) return hit;
  const out: Milestone[] = NAMED.filter((n) => onTape(s, n.term)).map((n) => ({ term: n.term, html: n.name }));
  for (let k = ORACLE.haltTape; k <= s; k++) {
    const c = ceiling(k);
    if (!out.some((m) => cmp(m.term, c) === 0)) out.push({ term: c, html: html(c) });
  }
  out.sort((a, b) => cmp(a.term, b.term));
  CACHE.set(s, (hit = out));
  return hit;
}

/** Returns the index of the last milestone at most t on tape s, or −1 below the first. */
export function milestoneAt(s: number, t: X): number {
  const list = milestones(s);
  let k = 0;
  while (k < list.length && cmp(list[k].term, t) <= 0) k++;
  return k - 1;
}

const SEGMENTS = new Map<number, readonly X[]>();
const FINE = 2;

/** Returns the entries from ceiling j − 1 (ω for j = 0) up to ceiling j on the tape FINE cells longer. */
function segment(j: number): readonly X[] {
  let hit = SEGMENTS.get(j);
  if (hit) return hit;
  const tape = ORACLE.haltTape + j + FINE;
  const hi = ceiling(ORACLE.haltTape + j);
  const out: X[] = [];
  for (let t: X | null = j === 0 ? omega : ceiling(ORACLE.haltTape + j - 1); t && cmp(t, hi) < 0; t = nextEntry(tape, t)) out.push(t);
  SEGMENTS.set(j, (hit = out));
  return hit;
}

/** Returns how far t has climbed: the ceilings it reached plus its share of the way to the next, refined on every tape up to the given one. */
export function progressOf(t: X, tape = 0): number {
  let j = 0;
  while (cmp(ceiling(ORACLE.haltTape + j), t) <= 0) j++;
  const seg = segment(j);
  if (cmp(seg[0], t) > 0) return j;
  let lo = 0;
  let hi = seg.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cmp(seg[mid], t) <= 0) lo = mid;
    else hi = mid - 1;
  }
  let at = j + lo / seg.length;
  let width = 1 / seg.length;
  let from = seg[lo];
  let to = lo + 1 < seg.length ? seg[lo + 1] : ceiling(ORACLE.haltTape + j);
  for (let s = ORACLE.haltTape + j + FINE + 1; s <= tape && cmp(from, t) < 0; s++) {
    let n = 1;
    let k = 0;
    let pick = from;
    let after = to;
    for (let e = nextEntry(s, from); e && cmp(e, to) < 0; e = nextEntry(s, e), n++) {
      if (cmp(e, t) <= 0) {
        k = n;
        pick = e;
      } else if (after === to) after = e;
    }
    at += (width * k) / n;
    width /= n;
    from = pick;
    to = after;
  }
  return at;
}
