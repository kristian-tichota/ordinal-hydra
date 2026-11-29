import type { GoalKind, PuzzleSpec } from "../../config";
import { type Cut, DRAIN, type Hy, cut, demote, fullShapeKey, heads, labelled, parse, removeRoot, strip } from "../../math/cut";

export type Weapon = "club" | "brand" | "drain";
export type Tool = Weapon | "note" | "freeze";
export type Side = 0 | 1;

/** A position: hydras, loose root heads, live counter, bank, freeze state, and tool charges. */
export interface Pos {
  readonly hydra: Hy;
  readonly loose: number;
  readonly hydra2: Hy | null;
  readonly loose2: number;
  readonly n: number;
  readonly bank: number;
  readonly frozen: boolean;
  readonly brand: number;
  readonly note: number;
  readonly drain: number;
  readonly freeze: number;
}

/** A click on a node ending a chain; an empty chain is a loose head, null is a stage tool. */
export interface Move {
  readonly weapon: Tool;
  readonly chain: readonly Hy[] | null;
  readonly side?: Side;
}

export interface Goal {
  readonly kind: GoalKind;
  readonly count: number;
  readonly target?: string;
  readonly target2?: string;
}

export const LOOSE: readonly Hy[] = [];

export const bareCount = (h: Hy): number => h.kids.filter((k) => k.kids.length === 0).length;
export const neckCount = (h: Hy): number => h.kids.filter((k) => k.kids.length > 0).length;
const necksLeft = (h: Hy): boolean => h.kids.some((k) => k.kids.length > 0);

/** Returns the count once remaining `+` root heads fall. */
export const total = (p: Pos): number => p.n + p.bank + p.loose + bareCount(p.hydra);
export const slain = (p: Pos): boolean => !necksLeft(p.hydra) && (!p.hydra2 || !necksLeft(p.hydra2));

export const posKey = (p: Pos): string =>
  `${p.hydra.key}|${p.loose}|${p.hydra2 ? p.hydra2.key : ""}|${p.loose2}|${p.n}|${p.bank}|${p.frozen ? 1 : 0}|${p.brand}|${p.note}|${p.drain}|${p.freeze}`;

export function met(goal: Goal, count: number): boolean {
  return goal.kind === "least" ? count >= goal.count : goal.kind === "most" ? count <= goal.count : count === goal.count;
}

/** Builds the runtime goal of a puzzle specification. */
export function goalOf(spec: PuzzleSpec): Goal {
  if (spec.goal !== "shape") return { kind: spec.goal, count: spec.count };
  return {
    kind: "shape",
    count: 0,
    target: parse(spec.target ?? "").shapeKey,
    ...(spec.hydra2 !== undefined ? { target2: parse(spec.target2 ?? "").shapeKey } : {}),
  };
}

/** Returns whether a position satisfies the goal. */
export function wonPos(p: Pos, goal: Goal): boolean {
  if (goal.kind === "shape") {
    return fullShapeKey(p.hydra, p.loose) === goal.target && (!p.hydra2 || fullShapeKey(p.hydra2, p.loose2) === goal.target2);
  }
  return slain(p) && met(goal, total(p));
}

/** Builds a starting position from one or two hydras and tool charges. */
export function begin(hydra: Hy, n: number, brand = 0, note = 0, drain = 0, freeze = 0, hydra2: Hy | null = null): Pos {
  const [necks, loose] = strip(hydra);
  let necks2: Hy | null = null;
  let loose2 = 0;
  if (hydra2) [necks2, loose2] = strip(hydra2);
  return { hydra: necks, loose, hydra2: necks2, loose2, n, bank: 0, frozen: false, brand, note, drain, freeze };
}

/** Builds the starting position of a puzzle specification. */
export function startPos(spec: PuzzleSpec, armed = true): Pos {
  return begin(
    parse(spec.hydra),
    spec.n0,
    armed ? (spec.brand ?? 0) : 0,
    armed ? (spec.note ?? 0) : 0,
    armed ? (spec.drain ?? 0) : 0,
    armed ? (spec.freeze ?? 0) : 0,
    spec.hydra2 !== undefined ? parse(spec.hydra2) : null,
  );
}

/** Returns whether a chain ends in a plain head on a root neck. */
export function searable(chain: readonly Hy[]): boolean {
  return chain.length === 3 && chain[2]!.label === 0;
}

/** Lists one move per distinct target and tool. */
export function moves(p: Pos, goal?: Goal): Move[] {
  const out: Move[] = [];
  const isShape = goal?.kind === "shape";
  const addTree = (h: Hy, loose: number, side: Side): void => {
    const add = (weapon: Weapon, chain: readonly Hy[]): void => {
      out.push(side === 0 ? { weapon, chain } : { weapon, chain, side });
    };
    const all = heads(h);
    for (const chain of all) {
      if (!isShape && side === 1 && chain.length === 2 && (p.n === 0 || p.frozen)) continue;
      add("club", chain);
    }
    if (loose > 0 && (isShape || side === 0 || (p.n > 0 && !p.frozen))) add("club", LOOSE);
    if (p.brand > 0) for (const chain of all) if (searable(chain)) add("brand", chain);
    if (p.drain > 0) for (const chain of labelled(h)) add("drain", chain);
  };
  addTree(p.hydra, p.loose, 0);
  if (p.hydra2) addTree(p.hydra2, p.loose2, 1);
  if (p.note > 0 && p.n > 1 && !p.frozen) out.push({ weapon: "note", chain: null });
  if (p.freeze > 0 && !p.frozen) out.push({ weapon: "freeze", chain: null });
  return out;
}

/** Returns the cut or demotion a move makes on a tree, or null. */
export function cutOf(p: Pos, m: Move): Cut | null {
  if (!m.chain || m.chain.length === 0) return null;
  if (m.weapon === "drain") return demote(m.chain);
  if (m.chain.length < 3) return null;
  const other = (m.side ?? 0) === 0 ? p.hydra2 : p.hydra;
  return cut(m.chain, p.n, m.weapon === "brand", other);
}

/** Returns the counter and bank once a root head falls on a side. */
function fall(p: Pos, side: Side): { n: number; bank: number } {
  if (side === 0) return p.frozen ? { n: p.n, bank: p.bank + 1 } : { n: p.n + 1, bank: p.bank };
  return { n: !p.frozen && p.n > 0 ? p.n - 1 : p.n, bank: p.bank };
}

/** Applies a move whose cut is given. */
export function after(p: Pos, m: Move, c: Cut | null): Pos {
  if (m.weapon === "note") return { ...p, n: 1, bank: p.bank + p.n - 1, note: p.note - 1 };
  if (m.weapon === "freeze") return { ...p, frozen: true, freeze: p.freeze - 1 };
  const side: Side = m.side ?? 0;
  if (!c) {
    let hydra = p.hydra;
    let hydra2 = p.hydra2;
    let loose = p.loose;
    let loose2 = p.loose2;
    if (m.chain!.length === 0) {
      if (side === 0) loose--;
      else loose2--;
    } else if (side === 0) hydra = removeRoot(m.chain!);
    else hydra2 = removeRoot(m.chain!);
    return { ...p, hydra, loose, hydra2, loose2, ...fall(p, side) };
  }
  const [curH, curBare] = strip(c.stages[c.stages.length - 1]!);
  if (c.rule === DRAIN) {
    return side === 0
      ? { ...p, hydra: curH, loose: p.loose + curBare, drain: p.drain - 1 }
      : { ...p, hydra2: curH, loose2: p.loose2 + curBare, drain: p.drain - 1 };
  }
  let othH = side === 0 ? p.hydra2 : p.hydra;
  let othBare = 0;
  if (c.otherStages) [othH, othBare] = strip(c.otherStages[c.otherStages.length - 1]!);
  const seared = m.weapon === "brand";
  const { n, bank } = seared ? fall(p, side) : p;
  const brand = seared ? p.brand - 1 : p.brand;
  if (side === 0) return { ...p, hydra: curH, loose: p.loose + curBare, hydra2: othH, loose2: p.loose2 + othBare, n, bank, brand };
  return { ...p, hydra: othH!, loose: p.loose + othBare, hydra2: curH, loose2: p.loose2 + curBare, n, bank, brand };
}

export const play = (p: Pos, m: Move): Pos => after(p, m, cutOf(p, m));

/** Returns the clicks that the nodes above the root necks still need. */
export const owed = (p: Pos): number => {
  const o = (h: Hy): number => h.size - 1 - h.kids.length;
  return o(p.hydra) + (p.hydra2 ? o(p.hydra2) : 0);
};

/** Nodes above root necks that no puzzle of at most 32 cuts can clear. */
export const OVERGROWN = 64;
