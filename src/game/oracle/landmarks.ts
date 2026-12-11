import { NAMED, ORACLE } from "../../config";
import { type X, cmp, html } from "../../math/extended";
import { ceiling, onTape } from "../../math/tape";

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
