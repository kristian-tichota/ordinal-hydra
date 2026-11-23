/** A node of a hand-cut hydra; children stand in descending Buchholz order. */
export interface Hy {
  readonly id: number;
  readonly label: number;
  readonly kids: readonly Hy[];
  readonly key: string;
  readonly size: number;
}

export const PLAIN = 0;
export const MARK = 1;
export type CutRule = typeof PLAIN | typeof MARK;

/** One cut: its intermediate hydras, the node that regrows, and the copied and new ids. */
export interface Cut {
  readonly rule: CutRule;
  readonly stages: readonly Hy[];
  readonly anchor: number;
  readonly sources: readonly number[];
  readonly fresh: ReadonlySet<number>;
}

let nextId = 1;

/** Orders nodes as Buchholz summands; the sign follows a − b. */
export function cmp(a: Hy, b: Hy): number {
  if (a.key === b.key) return 0;
  if (a.label !== b.label) return a.label - b.label;
  for (let i = 0; i < a.kids.length && i < b.kids.length; i++) {
    const c = cmp(a.kids[i]!, b.kids[i]!);
    if (c !== 0) return c;
  }
  return a.kids.length - b.kids.length;
}

/** Creates a node over children, which it sorts; a missing id is drawn fresh. */
export function node(label: number, kids: readonly Hy[] = [], id = nextId++): Hy {
  const sorted = kids.length > 1 ? [...kids].sort((a, b) => cmp(b, a)) : kids;
  let key = String(label);
  let size = 1;
  if (sorted.length > 0) {
    key += "(";
    for (const k of sorted) {
      key += k.key;
      size += k.size;
    }
    key += ")";
  }
  return { id, label, kids: sorted, key, size };
}

/** Copies a subtree under fresh ids, which it records. */
function clone(n: Hy, fresh: Set<number>): Hy {
  const copy = node(
    n.label,
    n.kids.map((k) => clone(k, fresh)),
  );
  fresh.add(copy.id);
  return copy;
}

/** Parses root children: a digit is a label, and parentheses hold children. */
export function parse(spec: string): Hy {
  let at = 0;
  const list = (): Hy[] => {
    const out: Hy[] = [];
    while (at < spec.length && spec[at] !== ")") {
      const label = Number(spec[at++]);
      if (!Number.isInteger(label)) throw new Error(`Bad hydra: ${spec}`);
      let kids: Hy[] = [];
      if (spec[at] === "(") {
        at++;
        kids = list();
        at++;
      }
      out.push(node(label, kids));
    }
    return out;
  };
  const root = node(0, list());
  if (at !== spec.length) throw new Error(`Bad hydra: ${spec}`);
  return root;
}

/** Writes the root's children in the notation that parse reads. */
export function spec(root: Hy): string {
  return root.kids.map((k) => k.key).join("");
}

/** Splits off the bare root heads: returns the root without them, and their number. */
export function strip(root: Hy): [Hy, number] {
  const necks = root.kids.filter((k) => k.kids.length > 0);
  return necks.length === root.kids.length ? [root, 0] : [node(root.label, necks, root.id), root.kids.length - necks.length];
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

/** Lists one chain per distinct head above the root heads. */
export function heads(root: Hy): Hy[][] {
  const out: Hy[][] = [];
  const walk = (chain: Hy[]): void => {
    const at = chain[chain.length - 1]!;
    if (at.kids.length === 0) {
      if (chain.length > 2) out.push(chain.slice());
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

/** Replaces chain[depth] by rep and rebuilds its ancestors under their ids; returns the new root. */
function swap(chain: readonly Hy[], depth: number, rep: readonly Hy[]): Hy {
  let list = rep;
  for (let d = depth; d > 0; d--) {
    const p = chain[d - 1]!;
    const gone = chain[d]!;
    list = [node(p.label, p.kids.filter((k) => k !== gone).concat(list), p.id)];
  }
  return list[0]!;
}

function ids(n: Hy, out: number[]): number[] {
  out.push(n.id);
  for (const k of n.kids) ids(k, out);
  return out;
}

/** Cuts the head ending a chain of three or more nodes; a seared neck stays single. */
export function cut(chain: readonly Hy[], r: number, sear = false): Cut {
  const d = chain.length - 1;
  const head = chain[d]!;
  const fresh = new Set<number>();
  const stages: Hy[] = [];
  const parent = chain[d - 1]!;
  if (head.label === 0) {
    const trimmed = node(
      parent.label,
      parent.kids.filter((k) => k !== head),
      parent.id,
    );
    const copies = sear ? 1 : r;
    const run: Hy[] = [];
    if (copies === 0) stages.push(swap(chain, d - 1, run));
    for (let i = 0; i < copies; i++) {
      run.push(i === 0 ? trimmed : clone(trimmed, fresh));
      stages.push(swap(chain, d - 1, run));
    }
    return { rule: PLAIN, stages, anchor: chain[d - 2]!.id, sources: ids(trimmed, []), fresh };
  }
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
      fresh.add(sub.id);
    }
    return sub;
  };
  let graft = node(u, [], head.id);
  stages.push(swap(chain, d, [graft]));
  for (let k = 0; k < r; k++) {
    graft = unit(graft);
    stages.push(swap(chain, d, [graft]));
  }
  return { rule: MARK, stages, anchor: chain[j]!.id, sources: ids(chain[j]!, []).filter((x) => x !== head.id), fresh };
}
