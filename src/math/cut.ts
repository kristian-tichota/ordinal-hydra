import * as Bu from "./buchholz";
import { type Ord, ZERO, natSum, omegaPow } from "./ordinal";

export type Portal = 0 | 1 | 2;
export const PORTAL_IN = 1;
export const PORTAL_OUT = 2;

/** A node of a hand-cut hydra; children stand in descending Buchholz order. */
export interface Hy {
  readonly id: number;
  readonly label: number;
  readonly portal: Portal;
  readonly kids: readonly Hy[];
  readonly key: string;
  readonly shapeKey: string;
  readonly size: number;
}

export const PLAIN = 0;
export const MARK = 1;
export const DRAIN = 2;
export type CutRule = typeof PLAIN | typeof MARK | typeof DRAIN;

/** One cut: its intermediate hydras, anchor, sources, fresh ids with the id each copies, and portal state. */
export interface Cut {
  readonly rule: CutRule;
  readonly stages: readonly Hy[];
  readonly otherStages?: readonly Hy[];
  readonly anchor: number;
  readonly sources: readonly number[];
  readonly fresh: ReadonlyMap<number, number>;
  readonly warped: boolean;
  /** Per stage, the id of the head the next stacked copy grows on. */
  readonly spots?: readonly number[];
}

const EMPTY_FRESH: ReadonlyMap<number, number> = new Map();
let nextId = 1;

/** Orders nodes as Buchholz summands; the sign follows a − b. */
export function cmp(a: Hy, b: Hy): number {
  if (a.key === b.key) return 0;
  if (a.label !== b.label) return a.label - b.label;
  if (a.portal !== b.portal) return a.portal - b.portal;
  for (let i = 0; i < a.kids.length && i < b.kids.length; i++) {
    const c = cmp(a.kids[i]!, b.kids[i]!);
    if (c !== 0) return c;
  }
  return a.kids.length - b.kids.length;
}

function cmpShape(a: Hy, b: Hy): number {
  if (a.shapeKey === b.shapeKey) return 0;
  if (a.label !== b.label) return a.label - b.label;
  for (let i = 0; i < a.kids.length && i < b.kids.length; i++) {
    const c = cmpShape(a.kids[i]!, b.kids[i]!);
    if (c !== 0) return c;
  }
  return a.kids.length - b.kids.length;
}

/** Creates a node over sorted children with optional id and portal endpoint. */
export function node(label: number, kids: readonly Hy[] = [], id = nextId++, portal: Portal = 0): Hy {
  const sorted = kids.length > 1 ? [...kids].sort((a, b) => cmp(b, a)) : kids;
  const mark = portal === PORTAL_IN ? "<" : portal === PORTAL_OUT ? ">" : "";
  let key = `${label}${mark}`;
  let size = 1;
  let plainPortals = portal === 0;
  if (sorted.length > 0) {
    key += "(";
    for (const k of sorted) {
      key += k.key;
      size += k.size;
      if (k.key !== k.shapeKey) plainPortals = false;
    }
    key += ")";
  }
  let shapeKey = key;
  if (!plainPortals) {
    const byShape = kids.length > 1 ? [...kids].sort((a, b) => cmpShape(b, a)) : kids;
    shapeKey = String(label);
    if (byShape.length > 0) {
      shapeKey += "(";
      for (const k of byShape) shapeKey += k.shapeKey;
      shapeKey += ")";
    }
  }
  return { id, label, portal, kids: sorted, key, shapeKey, size };
}

/** Copies a subtree under fresh ids without portal markers. */
function clone(n: Hy, fresh: Map<number, number>): Hy {
  const copy = node(
    n.label,
    n.kids.map((k) => clone(k, fresh)),
  );
  fresh.set(copy.id, n.id);
  return copy;
}

function readPortal(spec: string, at: number): [Portal, number] {
  if (spec[at] === "<") return [PORTAL_IN, at + 1];
  if (spec[at] === ">") return [PORTAL_OUT, at + 1];
  return [0, at];
}

/** Parses root children: digits are labels, `<`/`>` mark portals, parentheses hold children. */
export function parse(spec: string): Hy {
  let [rootPortal, at] = readPortal(spec, 0);
  const list = (): Hy[] => {
    const out: Hy[] = [];
    while (at < spec.length && spec[at] !== ")") {
      const label = Number(spec[at++]);
      if (!Number.isInteger(label)) throw new Error(`Bad hydra: ${spec}`);
      let portal: Portal = 0;
      [portal, at] = readPortal(spec, at);
      let kids: Hy[] = [];
      if (spec[at] === "(") {
        at++;
        kids = list();
        at++;
      }
      out.push(node(label, kids, nextId++, portal));
    }
    return out;
  };
  const root = node(0, list(), nextId++, rootPortal);
  if (at !== spec.length) throw new Error(`Bad hydra: ${spec}`);
  return root;
}

/** Writes the root's children in the notation that parse reads. */
export function spec(root: Hy): string {
  const mark = root.portal === PORTAL_IN ? "<" : root.portal === PORTAL_OUT ? ">" : "";
  return mark + root.kids.map((k) => k.key).join("");
}

/** Returns the Kirby–Paris ordinal of a plain hydra: the natural sum of ω to the ordinal of each child. */
export function ordOf(root: Hy): Ord {
  let out: Ord = ZERO;
  for (const k of root.kids) out = natSum(out, omegaPow(ordOf(k)));
  return out;
}

/** Returns the Buchholz term of a hydra: the natural sum of D_ν over each child of label ν. */
export function termOf(root: Hy): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const k of root.kids) out = Bu.natAdd(out, Bu.psi(k.label, termOf(k)));
  return out;
}

/** Splits off plain bare root heads without portals, returning the root and count. */
export function strip(root: Hy): [Hy, number] {
  const kept = root.kids.filter((k) => k.kids.length > 0 || k.portal !== 0);
  return kept.length === root.kids.length ? [root, 0] : [node(root.label, kept, root.id, root.portal), root.kids.length - kept.length];
}

/** Returns whether any node in root carries the given portal role. */
export function hasPortal(root: Hy, portal: 1 | 2): boolean {
  if (root.portal === portal) return true;
  for (const k of root.kids) if (hasPortal(k, portal)) return true;
  return false;
}

/** Returns the canonical silhouette key after recombining loose plain root heads. */
export function fullShapeKey(root: Hy, loose: number): string {
  if (loose === 0) return root.shapeKey;
  const kids = [...root.kids];
  for (let i = 0; i < loose; i++) kids.push(node(0));
  return node(0, kids).shapeKey;
}

/** Returns the maximum node label in a tree. */
export function maxLabel(root: Hy): number {
  let max = root.label;
  for (const k of root.kids) {
    const v = maxLabel(k);
    if (v > max) max = v;
  }
  return max;
}

/** Returns the nodes from the root to the node of an id, or null. */
export function chainTo(root: Hy, id: number): Hy[] | null {
  if (root.id === id) return [root];
  for (const k of root.kids) {
    const rest = chainTo(k, id);
    if (rest) {
      rest.unshift(root);
      return rest;
    }
  }
  return null;
}

/** Lists one chain per distinct clickable head, including bare portal root heads. */
export function heads(root: Hy): Hy[][] {
  const out: Hy[][] = [];
  const walk = (chain: Hy[]): void => {
    const at = chain[chain.length - 1]!;
    if (at.kids.length === 0) {
      if (chain.length > 2 || (chain.length === 2 && at.portal !== 0)) out.push(chain.slice());
      return;
    }
    for (let i = 0; i < at.kids.length; i++) {
      if (i > 0 && at.kids[i]!.key === at.kids[i - 1]!.key) continue;
      chain.push(at.kids[i]!);
      walk(chain);
      chain.pop();
    }
  };
  walk([root]);
  return out;
}

/** Lists one chain per distinct labelled node above the root. */
export function labelled(root: Hy): Hy[][] {
  const out: Hy[][] = [];
  const walk = (chain: Hy[]): void => {
    const at = chain[chain.length - 1]!;
    if (chain.length >= 2 && at.label >= 1) out.push(chain.slice());
    for (let i = 0; i < at.kids.length; i++) {
      if (i > 0 && at.kids[i]!.key === at.kids[i - 1]!.key) continue;
      chain.push(at.kids[i]!);
      walk(chain);
      chain.pop();
    }
  };
  walk([root]);
  return out;
}

/** Replaces chain[depth] by rep and rebuilds its ancestors under their ids. */
function swap(chain: readonly Hy[], depth: number, rep: readonly Hy[]): Hy {
  let list = rep;
  for (let d = depth; d > 0; d--) {
    const p = chain[d - 1]!;
    const gone = chain[d]!;
    list = [node(p.label, p.kids.filter((k) => k !== gone).concat(list), p.id, p.portal)];
  }
  return list[0]!;
}

function attachToExit(n: Hy, add: readonly Hy[]): Hy {
  if (n.portal === PORTAL_OUT) return node(n.label, n.kids.concat(add), n.id, n.portal);
  let changed = false;
  const kids = n.kids.map((k) => {
    const next = attachToExit(k, add);
    if (next !== k) changed = true;
    return next;
  });
  return changed ? node(n.label, kids, n.id, n.portal) : n;
}

/** Removes a bare portal root head from its root. */
export function removeRoot(chain: readonly Hy[]): Hy {
  return swap(chain, 1, []);
}

/** Lowers the label of the node ending chain by one without regrowth. */
export function demote(chain: readonly Hy[]): Cut {
  const d = chain.length - 1;
  const target = chain[d]!;
  const lowered = node(target.label - 1, target.kids, target.id, target.portal);
  return { rule: DRAIN, stages: [swap(chain, d, [lowered])], anchor: target.id, sources: [target.id], fresh: EMPTY_FRESH, warped: false };
}

function ids(n: Hy, out: number[]): number[] {
  out.push(n.id);
  for (const k of n.kids) ids(k, out);
  return out;
}

/** Cuts the head ending a chain of three or more nodes; portals redirect regrowth. */
export function cut(chain: readonly Hy[], r: number, sear = false, other: Hy | null = null): Cut {
  return chain[chain.length - 1]!.label === 0 ? cutPlain(chain, r, sear, other) : cutMarked(chain, r, other);
}

/** Cuts a plain head: its trimmed parent regrows r copies, or one when seared. */
function cutPlain(chain: readonly Hy[], r: number, sear: boolean, other: Hy | null): Cut {
  const d = chain.length - 1;
  const head = chain[d]!;
  const fresh = new Map<number, number>();
  const stages: Hy[] = [];
  const parent = chain[d - 1]!;
  const trimmed = node(
    parent.label,
    parent.kids.filter((k) => k !== head),
    parent.id,
    parent.portal,
  );
  const copies = sear ? 1 : r;
  const anchor = chain[d - 2]!;
  const removed = swap(chain, d - 1, []);
  const exitInCur = !sear && anchor.portal === PORTAL_IN && hasPortal(removed, PORTAL_OUT);
  const exitInOther = !sear && anchor.portal === PORTAL_IN && other !== null && hasPortal(other, PORTAL_OUT);
  if ((exitInCur || exitInOther) && copies > 0) {
    const warped: Hy[] = [];
    const otherStages: Hy[] | undefined = exitInOther ? [] : undefined;
    for (let i = 0; i < copies; i++) {
      warped.push(clone(trimmed, fresh));
      if (exitInCur) stages.push(attachToExit(removed, warped));
      else {
        stages.push(removed);
        otherStages!.push(attachToExit(other!, warped));
      }
    }
    return {
      rule: PLAIN,
      stages,
      ...(otherStages ? { otherStages } : {}),
      anchor: anchor.id,
      sources: ids(trimmed, []),
      fresh,
      warped: true,
    };
  }
  const run: Hy[] = [];
  if (copies === 0) stages.push(removed);
  for (let i = 0; i < copies; i++) {
    run.push(i === 0 ? trimmed : clone(trimmed, fresh));
    stages.push(swap(chain, d - 1, run));
  }
  return { rule: PLAIN, stages, anchor: anchor.id, sources: ids(trimmed, []), fresh, warped: false };
}

/** Cuts a labelled head: a lowered copy of its ancestry grafts r times. */
function cutMarked(chain: readonly Hy[], r: number, other: Hy | null): Cut {
  const d = chain.length - 1;
  const head = chain[d]!;
  const fresh = new Map<number, number>();
  const stages: Hy[] = [];
  const parent = chain[d - 1]!;
  const u = head.label - 1;
  let j = d - 1;
  while (j > 1 && chain[j]!.label > u) j--;
  const unit = (inner: Hy): Hy => {
    let sub = inner;
    for (let e = d - 1; e >= j; e--) {
      const o = chain[e]!;
      const kids = o.kids.filter((k) => k !== chain[e + 1]).map((k) => clone(k, fresh));
      kids.push(sub);
      sub = node(e === j ? u : o.label, kids);
      fresh.set(sub.id, o.id);
    }
    return sub;
  };
  const removed = swap(chain, d, []);
  const exitInCur = parent.portal === PORTAL_IN && hasPortal(removed, PORTAL_OUT);
  const exitInOther = parent.portal === PORTAL_IN && other !== null && hasPortal(other, PORTAL_OUT);
  let graft = node(u, [], head.id, 0);
  if (exitInCur || exitInOther) {
    const otherStages: Hy[] | undefined = exitInOther ? [] : undefined;
    const pushStage = (g: Hy): void => {
      if (exitInCur) stages.push(attachToExit(removed, [g]));
      else {
        stages.push(removed);
        otherStages!.push(attachToExit(other!, [g]));
      }
    };
    pushStage(graft);
    for (let k = 0; k < r; k++) {
      graft = unit(graft);
      pushStage(graft);
    }
    return {
      rule: MARK,
      stages,
      ...(otherStages ? { otherStages } : {}),
      anchor: chain[j]!.id,
      sources: ids(chain[j]!, []).filter((x) => x !== head.id),
      fresh,
      warped: true,
    };
  }
  stages.push(swap(chain, d, [graft]));
  for (let k = 0; k < r; k++) {
    graft = unit(graft);
    stages.push(swap(chain, d, [graft]));
  }
  return { rule: MARK, stages, anchor: chain[j]!.id, sources: ids(chain[j]!, []).filter((x) => x !== head.id), fresh, warped: false };
}

/** Cuts a labelled head into copies stacked on it, the head keeping its place. */
export function stack(chain: readonly Hy[], r: number): Cut {
  const d = chain.length - 1;
  const head = chain[d]!;
  const fresh = new Map<number, number>();
  const u = head.label - 1;
  let j = d - 1;
  while (j > 1 && chain[j]!.label > u) j--;
  const copy = (top: Hy): Hy[] => {
    let sub = top;
    for (let e = d - 1; e > j; e--) {
      const o = chain[e]!;
      const kids = o.kids.filter((k) => k !== chain[e + 1]).map((k) => clone(k, fresh));
      kids.push(sub);
      sub = node(o.label, kids);
      fresh.set(sub.id, o.id);
    }
    const kids = chain[j]!.kids.filter((k) => k !== chain[j + 1]).map((k) => clone(k, fresh));
    kids.push(sub);
    return kids;
  };
  let graft = node(u, [], head.id);
  const stages = [swap(chain, d, [graft])];
  const spots = [head.id];
  for (let k = 0; k < r; k++) {
    const spot = spots[spots.length - 1]!;
    const top = node(u, []);
    fresh.set(top.id, head.id);
    const path = chainTo(graft, spot)!;
    graft = swap(path, path.length - 1, [node(u, copy(top), spot)]);
    stages.push(swap(chain, d, [graft]));
    spots.push(top.id);
  }
  return { rule: MARK, stages, anchor: head.id, sources: ids(chain[j]!, []).filter((x) => x !== chain[j]!.id), fresh, warped: false, spots };
}
