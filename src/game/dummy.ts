import { DUMMY_CEILINGS, DUMMY_FIRST, DUMMY_LIMITS, DUMMY_START, LAWS, MILESTONES, OPPONENTS, PUZZLES } from "../config";
import type { Regrowth } from "../math/battle";
import { type B, cmp, norm, writtenWithin } from "../math/buchholz";
import { type Cut, type Hy, chainTo, cut, maxLabel, node, ordOf, parse, termOf } from "../math/cut";
import { toHtml } from "../math/ordinal";
import { gateMet } from "./arena";
import type { State } from "./state";

export type DummyAction = "cut" | "grow" | "label" | "prune";

/** Hover arc order of the actions. */
export const DUMMY_ACTIONS: readonly DummyAction[] = ["grow", "label", "prune"];

/** Regrowth option labelled as in the Arena. */
export interface DummyLaw {
  readonly label: string;
  readonly law: Regrowth;
}

/** Build limits, ordinal ceiling, and regrowth laws the save has met. */
export interface DummyKit {
  readonly nodes: number;
  readonly depth: number;
  readonly label: number;
  readonly ceiling: B;
  readonly laws: readonly boolean[];
}

/** Panel and stage state: law index, counter, size, undo, kit, and terms. */
export interface DummyInfo {
  law: number;
  n: number;
  size: number;
  undo: boolean;
  kit: DummyKit;
  term: readonly [string, string];
  next: readonly [string, string];
  level: number;
}

/** Actions a node offers and which of them the save allows. */
export interface DummyActions {
  hasCut: boolean;
  hasGrow: boolean;
  hasLabel: boolean;
  hasPrune: boolean;
  canGrow: boolean;
  canLabel: boolean;
  /** Label the node takes from Label. */
  nextLabel: number;
}

/** Hover arc node, pin and aim state, actions, and button centres in DUMMY_ACTIONS order. */
export interface DummyMenu extends DummyActions {
  id: number;
  pinned: boolean;
  aim: DummyAction | null;
  readonly x: number[];
  readonly y: number[];
}

/** Finished blow: resulting hydra, counter, and cut record. */
export interface Hit {
  readonly hydra: Hy;
  readonly n: number;
  readonly cut: Cut | null;
}

const fixed = (c: number): DummyLaw => ({ label: String(c), law: { kind: "const", c } });

export const LAW_OPTIONS: readonly DummyLaw[] = [fixed(0), fixed(1), fixed(2), ...LAWS.map((l) => ({ label: l.label, law: l.value }))];

const COUNTER_AT = 3;
const PUZZLE_LABEL = new Map(PUZZLES.map((p) => [p.id, Math.max(maxLabel(parse(p.hydra)), p.hydra2 !== undefined ? maxLabel(parse(p.hydra2)) : 0)]));

/** Highest label any kit can open. */
export const LABEL_MAX = Math.max(...Object.values(DUMMY_LIMITS).map((l) => l.label), ...PUZZLE_LABEL.values());

/** Returns the ordinal of a hydra in Buchholz normal form. */
export const valueOf = (root: Hy): B => norm(termOf(root));

/** The largest ordinal before any milestone or puzzle: the first dummy's. */
export const FIRST_CEILING = valueOf(parse(DUMMY_FIRST));
const MILESTONE_CEILING = new Map(Object.entries(DUMMY_CEILINGS).map(([id, spec]) => [id, valueOf(parse(spec))]));
const PUZZLE_CEILING = new Map(
  PUZZLES.map((p) => {
    const a = valueOf(parse(p.hydra));
    const b = p.hydra2 !== undefined ? valueOf(parse(p.hydra2)) : a;
    return [p.id, cmp(a, b) >= 0 ? a : b];
  }),
);

const CNF_TERMS = 4;
const CNF_SHORT = 2;
const PSI_SHORT = 3;
const PSI_FULL_SUMMANDS = 48;
const PSI_SHORT_SUMMANDS = 96;

/** Returns the ordinal a dummy stands for in the game's notation, full and abbreviated: Cantor normal form when plain, else the normal form of its Buchholz value. */
export function dummyTerm(root: Hy): readonly [string, string] {
  if (maxLabel(root) === 0) {
    const o = ordOf(root);
    return [toHtml(o, CNF_TERMS), toHtml(o, CNF_SHORT, CNF_SHORT)];
  }
  const b = termOf(root);
  const short = writtenWithin(b, PSI_SHORT_SUMMANDS, PSI_SHORT) ?? "ψ(…)";
  return [writtenWithin(b, PSI_FULL_SUMMANDS) ?? short, short];
}

/** Whether the save has seen a hydra cut: a puzzle solved or an Arena tier won. */
export function dummyOpen(s: State): boolean {
  return s.puzzles.length > 0 || OPPONENTS.some((o) => s.arena.tiers[o.id] > 0);
}

/** Collects the build limits, ordinal ceiling, and regrowth laws the save has met. */
export function kitOf(s: State): DummyKit {
  let { nodes, depth, label } = DUMMY_START;
  for (const m of MILESTONES) {
    const lim = DUMMY_LIMITS[m.id];
    if (!lim || !s.playground.milestones.includes(m.id)) continue;
    nodes = Math.max(nodes, lim.nodes);
    depth = Math.max(depth, lim.depth);
    label = Math.max(label, lim.label);
  }
  for (const id of s.puzzles) label = Math.max(label, PUZZLE_LABEL.get(id) ?? 0);
  let ceiling = FIRST_CEILING;
  const raise = (b: B | undefined): void => {
    if (b && cmp(b, ceiling) > 0) ceiling = b;
  };
  for (const id of s.playground.milestones) raise(MILESTONE_CEILING.get(id));
  for (const id of s.puzzles) raise(PUZZLE_CEILING.get(id));
  const laws = LAW_OPTIONS.map((_, i) => {
    if (i < COUNTER_AT) return true;
    return gateMet(s, LAWS[i - COUNTER_AT]!.gate) || (i === COUNTER_AT && s.puzzles.length > 0);
  });
  return { nodes, depth, label, ceiling, laws };
}

/** Returns the nodes above the body. */
export const sizeOf = (root: Hy): number => root.size - 1;

/** Returns the edges from a node to its deepest descendant. */
export function depthOf(n: Hy): number {
  let d = 0;
  for (const k of n.kids) d = Math.max(d, 1 + depthOf(k));
  return d;
}

/** Whether a hydra's ordinal stays at or below the largest the save has met. */
export function within(root: Hy, kit: DummyKit): boolean {
  return cmp(valueOf(root), kit.ceiling) <= 0;
}

/** Whether a built hydra keeps within a kit's limits with plain root necks. */
export function fits(root: Hy, kit: DummyKit): boolean {
  return sizeOf(root) <= kit.nodes && depthOf(root) <= kit.depth && maxLabel(root) <= kit.label && root.kids.every((k) => k.label === 0) && within(root, kit);
}

/** Replaces the node ending a chain, or removes it when rep is null, keeping every id. */
function replace(chain: readonly Hy[], rep: Hy | null): Hy {
  if (chain.length === 1) return rep ?? chain[0]!;
  let cur = rep;
  for (let d = chain.length - 1; d > 0; d--) {
    const p = chain[d - 1]!;
    const kids = p.kids.filter((k) => k !== chain[d]);
    if (cur) kids.push(cur);
    cur = node(p.label, kids, p.id, p.portal);
  }
  return cur!;
}

/** Adds a plain head on a node, or returns null past the kit's limits or its largest ordinal. */
export function grow(root: Hy, id: number, kit: DummyKit): Hy | null {
  const chain = chainTo(root, id);
  if (!chain || sizeOf(root) >= kit.nodes || chain.length > kit.depth) return null;
  const at = chain[chain.length - 1]!;
  const next = replace(chain, node(at.label, [...at.kids, node(0)], at.id, at.portal));
  return within(next, kit) ? next : null;
}

/** Removes a node above the body with everything above it. */
export function prune(root: Hy, id: number): Hy | null {
  const chain = chainTo(root, id);
  return chain && chain.length >= 2 ? replace(chain, null) : null;
}

/** Steps the label of a node two or more edges above the body, wrapping to 0 past the kit's highest. */
export function relabel(root: Hy, id: number, kit: DummyKit): Hy | null {
  const chain = chainTo(root, id);
  if (!chain || chain.length < 3 || kit.label < 1) return null;
  const at = chain[chain.length - 1]!;
  const next = replace(chain, node(at.label >= kit.label ? 0 : at.label + 1, at.kids, at.id, at.portal));
  if (within(next, kit)) return next;
  return at.label > 0 ? replace(chain, node(0, at.kids, at.id, at.portal)) : null;
}

/** Returns the copies a cut regrows under a law. */
export function copiesOf(law: Regrowth, n: number, root: Hy): number {
  return law.kind === "const" ? law.c : law.kind === "lin" ? n : root.kids.length;
}

/** Writes into out the actions node id offers and the kit allows. */
export function actionsAt(out: DummyActions, root: Hy, id: number, kit: DummyKit): void {
  const chain = chainTo(root, id);
  const depth = chain ? chain.length - 1 : -1;
  out.hasCut = depth >= 1 && chain![depth]!.kids.length === 0;
  out.hasGrow = depth >= 0;
  out.hasLabel = kit.label > 0 && depth >= 2;
  out.hasPrune = depth >= 1;
  out.canGrow = out.hasGrow && grow(root, id, kit) !== null;
  const next = out.hasLabel ? relabel(root, id, kit) : null;
  const at = next ? chainTo(next, id) : null;
  out.canLabel = next !== null;
  out.nextLabel = at ? at[at.length - 1]!.label : 0;
}

/** Cuts the head of id under law, or returns null. */
export function strike(root: Hy, n: number, id: number, law: Regrowth): Hit | null {
  const chain = chainTo(root, id);
  if (!chain || chain.length < 2) return null;
  const at = chain[chain.length - 1]!;
  if (at.kids.length > 0) return null;
  if (chain.length === 2) return { hydra: replace(chain, null), n: n + 1, cut: null };
  const c = cut(chain, copiesOf(law, n, root));
  return { hydra: c.stages[c.stages.length - 1]!, n, cut: c };
}
