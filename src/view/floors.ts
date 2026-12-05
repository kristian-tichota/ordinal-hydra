import { type X, cmpP, finite } from "../math/extended";
import type { PNode } from "../math/psi";

/** A node of a floor: a mini-hydra node whose kind may name a floor of its own. */
export interface FloorNode {
  readonly label: number;
  readonly kids: readonly FloorNode[];
}

/** The first node kind that names a registered floor; smaller kinds are finite labels. */
export const FLOOR_KIND = 64;
const LAST_KIND = 255;
const kinds = new Map<string, number>();
const shapes: (readonly FloorNode[] | undefined)[] = [];

/** Returns the node kind of a label: the label itself when finite and small, else its registered floor. */
export function kindOf(l: X): number {
  const n = finite(l);
  if (n !== null && n < FLOOR_KIND) return n;
  const key = JSON.stringify(l);
  let k = kinds.get(key);
  if (k === undefined) {
    if (FLOOR_KIND + kinds.size > LAST_KIND) {
      kinds.clear();
      shapes.length = 0;
    }
    k = FLOOR_KIND + kinds.size;
    kinds.set(key, k);
    shapes[k] = floorKids(l);
  }
  return k;
}

/** Returns the mini-hydra of a floor kind. */
export function floorOf(kind: number): readonly FloorNode[] | undefined {
  return shapes[kind];
}

function floorKids(t: X): FloorNode[] {
  return t.map((p) => ({ label: kindOf(p.l), kids: floorKids(p.a) }));
}

function kidsOf(t: X): PNode[] {
  const out: PNode[] = [];
  for (let i = 0; i < t.length; ) {
    let j = i + 1;
    while (j < t.length && cmpP(t[j], t[i]) === 0) j++;
    const node: PNode = { label: kindOf(t[i].l), kids: kidsOf(t[i].a) };
    if (j - i > 1) node.copies = j - i;
    out.push(node);
    i = j;
  }
  return out;
}

/** Builds the hydra of an extended term; transfinite labels become floor kinds. */
export function xTree(t: X): PNode {
  if (FLOOR_KIND + kinds.size * 2 > LAST_KIND) {
    kinds.clear();
    shapes.length = 0;
  }
  return { label: 0, kids: kidsOf(t) };
}
