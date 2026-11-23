import { type GoalKind, PUZZLES, type PuzzleSpec, type Seat } from "../config";
import { gateMet } from "./arena";
import type { State } from "./state";
import { type Cut, DRAIN, type Hy, PORTAL_IN, PORTAL_OUT, chainTo, cut, demote, fullShapeKey, hasPortal, heads, labelled, maxLabel, parse, removeRoot, strip } from "../math/cut";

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

const LOOSE: readonly Hy[] = [];

const bareCount = (h: Hy): number => h.kids.filter((k) => k.kids.length === 0).length;
const neckCount = (h: Hy): number => h.kids.filter((k) => k.kids.length > 0).length;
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
    const all = heads(h);
    for (const chain of all) {
      if (!isShape && side === 1 && chain.length === 2 && (p.n === 0 || p.frozen)) continue;
      out.push(side === 0 ? { weapon: "club", chain } : { weapon: "club", chain, side });
    }
    if (loose > 0 && (isShape || side === 0 || (p.n > 0 && !p.frozen))) {
      out.push(side === 0 ? { weapon: "club", chain: LOOSE } : { weapon: "club", chain: LOOSE, side });
    }
    if (p.brand > 0) {
      for (const chain of all) {
        if (searable(chain)) out.push(side === 0 ? { weapon: "brand", chain } : { weapon: "brand", chain, side });
      }
    }
    if (p.drain > 0) {
      for (const chain of labelled(h)) {
        out.push(side === 0 ? { weapon: "drain", chain } : { weapon: "drain", chain, side });
      }
    }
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
    let n = p.n;
    let bank = p.bank;
    if (side === 0) {
      if (p.frozen) bank++;
      else n++;
    } else if (!p.frozen && n > 0) n--;
    return { ...p, hydra, loose, hydra2, loose2, n, bank };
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
  let n = p.n;
  let bank = p.bank;
  if (seared) {
    if (side === 0) {
      if (p.frozen) bank++;
      else n++;
    } else if (!p.frozen && n > 0) n--;
  }
  const brand = seared ? p.brand - 1 : p.brand;
  if (side === 0) return { ...p, hydra: curH, loose: p.loose + curBare, hydra2: othH, loose2: p.loose2 + othBare, n, bank, brand };
  return { ...p, hydra: othH!, loose: p.loose + othBare, hydra2: curH, loose2: p.loose2 + curBare, n, bank, brand };
}

export const play = (p: Pos, m: Move): Pos => after(p, m, cutOf(p, m));

/** Returns the clicks that the nodes above the root necks still need. */
const owed = (p: Pos): number => {
  const o = (h: Hy): number => h.size - 1 - h.kids.length;
  return o(p.hydra) + (p.hydra2 ? o(p.hydra2) : 0);
};

/** Nodes above root necks that no puzzle of at most 32 cuts can clear. */
export const OVERGROWN = 64;

function toZero(p: Pos): number {
  if (p.n === 0) return 0;
  if (p.frozen || !p.hydra2) return Infinity;
  const avail = p.loose2 + bareCount(p.hydra2);
  if (avail >= p.n) return p.n;
  if (neckCount(p.hydra2) === 0) return Infinity;
  return p.n + (p.brand > 0 ? 0 : 1);
}

function minToZeroLeaf(u: Hy): number {
  if (u.kids.length === 0) return u.label;
  let clearKids = 0;
  for (const c of u.kids) clearKids += minDeleteZero(c);
  return clearKids + u.label;
}

function minDeleteZero(u: Hy): number {
  if (u.kids.length === 0) return u.label + 1;
  let best = Infinity;
  for (const c of u.kids) {
    const v = minToZeroLeaf(c);
    if (v < best) best = v;
  }
  return best + 1;
}

function minClearTreeZero(root: Hy): number {
  let sum = 0;
  for (const neck of root.kids) {
    if (neck.kids.length === 0) continue;
    let best = Infinity;
    let all = 0;
    for (const c of neck.kids) {
      const v = minToZeroLeaf(c) + 1;
      if (v < best) best = v;
      all += minDeleteZero(c);
    }
    sum += Math.min(best, all);
  }
  return sum;
}

function countAtLeast(h: Hy, label: number): number {
  let c = h.label >= label ? 1 : 0;
  for (const k of h.kids) c += countAtLeast(k, label);
  return c;
}

function maxKidsOfLabel(h: Hy, label: number): number {
  let m = h.label === label ? h.kids.length : 0;
  for (const k of h.kids) m = Math.max(m, maxKidsOfLabel(k, label));
  return m;
}

function heightOf(h: Hy): number {
  let m = 0;
  for (const k of h.kids) {
    const v = 1 + heightOf(k);
    if (v > m) m = v;
  }
  return m;
}

function maxChildHeightOfLabel(h: Hy, label: number): number {
  let m = 0;
  if (h.label === label) for (const k of h.kids) m = Math.max(m, heightOf(k));
  for (const k of h.kids) m = Math.max(m, maxChildHeightOfLabel(k, label));
  return m;
}

function minShrinkZero(u: Hy, maxH: number): number {
  if (u.kids.length === 0 || u.portal === PORTAL_IN) return 0;
  let sum = 0;
  if (maxH === 0) {
    for (const c of u.kids) sum += minDeleteZero(c);
    return sum;
  }
  for (const c of u.kids) sum += Math.min(minDeleteZero(c), minShrinkZero(c, maxH - 1));
  return sum;
}

function findUniqueLabelCuts(h: Hy, minLabel: number, maxKids: number, maxChildH: number): number {
  if (h.label >= minLabel) {
    if (h.portal === PORTAL_IN) return 0;
    let base = 0;
    const deltas: number[] = [];
    for (const c of h.kids) {
      const del = minDeleteZero(c);
      const keep = minShrinkZero(c, maxChildH);
      if (keep < del) {
        base += keep;
        deltas.push(del - keep);
      } else base += del;
    }
    if (deltas.length > maxKids) {
      deltas.sort((a, b) => a - b);
      for (let i = 0; i < deltas.length - maxKids; i++) base += deltas[i]!;
    }
    return base;
  }
  for (const k of h.kids) {
    const r = findUniqueLabelCuts(k, minLabel, maxKids, maxChildH);
    if (r >= 0) return r;
  }
  return -1;
}

function canWarpLabel(h: Hy, minLabel: number): boolean {
  if (h.portal === PORTAL_IN) {
    for (const c of h.kids) {
      if (c.kids.length > 0 && maxLabel(c) >= minLabel) return true;
    }
  }
  for (const k of h.kids) if (canWarpLabel(k, minLabel)) return true;
  return false;
}

/** Returns whether clicks cannot clear the nodes above the root necks; a cut at n = 0 clears several. */
const beyond = (p: Pos, clicks: number): boolean => {
  if (owed(p) <= clicks) return false;
  const tz = toZero(p);
  if (tz >= clicks) return true;
  if (!hasPortal(p.hydra, PORTAL_IN) && tz + minClearTreeZero(p.hydra) > clicks) return true;
  return false;
};

/** Returns whether the count can still meet the goal; past n = 0 every `+` root neck adds one. */
function feasible(p: Pos, goal: Goal): boolean {
  if (goal.kind === "least") return true;
  if (p.n === 0 || (p.hydra2 !== null && !p.frozen)) return true;
  return total(p) + neckCount(p.hydra) <= goal.count;
}

/** Returns whether clicks suffice to meet the goal. */
export function solvable(p: Pos, clicks: number, goal: Goal, memo = new Map<string, boolean>()): boolean {
  if (goal.kind === "shape") {
    const tA = parse(goal.target!.slice(2, -1) || "");
    const tB = goal.target2 ? parse(goal.target2.slice(2, -1) || "") : null;
    const reqMaxA = maxLabel(tA);
    const reqMax = Math.max(reqMaxA, tB ? maxLabel(tB) : 0);
    const tgtNodes = tA.size - 1 + (tB ? tB.size - 1 : 0);
    const tgtBareA = bareCount(tA);
    const tgtRootKidsA = tA.kids.length;
    const emptyB = tB !== null && tB.kids.length === 0;
    const tgtMaxKidsReq = reqMaxA > 0 ? maxKidsOfLabel(tA, reqMaxA) : 0;
    const tgtMaxChildH = reqMaxA > 0 ? maxChildHeightOfLabel(tA, reqMaxA) : 0;
    const search = (cur: Pos, k: number): boolean => {
      if (wonPos(cur, goal)) return true;
      if (k === 0 || owed(cur) > OVERGROWN) return false;
      const needB =
        emptyB && cur.hydra2
          ? cur.loose2 + (hasPortal(cur.hydra2, PORTAL_IN) ? cur.hydra2.kids.length : bareCount(cur.hydra2) + minClearTreeZero(cur.hydra2))
          : 0;
      let needA = Math.max(0, cur.loose - tgtBareA, cur.loose + cur.hydra.kids.length - tgtRootKidsA);
      if (reqMax > 0) {
        const cA = countAtLeast(cur.hydra, reqMaxA);
        const canIn = cur.hydra2 !== null && hasPortal(cur.hydra, PORTAL_OUT) && canWarpLabel(cur.hydra2, reqMaxA);
        if (reqMaxA > 0 && cA === 0 && !canIn) return false;
        if (reqMaxA > 0 && cA === 1 && !canIn) {
          const ex = findUniqueLabelCuts(cur.hydra, reqMaxA, tgtMaxKidsReq, tgtMaxChildH);
          if (ex > 0) needA += ex;
        }
      }
      if (needA + needB > k) return false;
      const tz = toZero(cur);
      const curNodes = cur.hydra.size - 1 + cur.loose + (cur.hydra2 ? cur.hydra2.size - 1 + cur.loose2 : 0);
      if (curNodes - tgtNodes > k) {
        if (tz >= k) return false;
        if (Math.max(tz + 1, Math.max(tz, needB) + needA) > k) return false;
      }
      const key = `${posKey(cur)}|${k}`;
      const hit = memo.get(key);
      if (hit !== undefined) return hit;
      let win = false;
      for (const m of moves(cur, goal)) {
        if (search(play(cur, m), k - 1)) {
          win = true;
          break;
        }
      }
      memo.set(key, win);
      return win;
    };
    return search(p, clicks);
  }
  const search = (cur: Pos, k: number): boolean => {
    if (slain(cur)) return met(goal, total(cur));
    if (k === 0 || owed(cur) > OVERGROWN || beyond(cur, k) || !feasible(cur, goal)) return false;
    const key = `${posKey(cur)}|${k}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let win = false;
    for (const m of moves(cur, goal)) {
      if (search(play(cur, m), k - 1)) {
        win = true;
        break;
      }
    }
    memo.set(key, win);
    return win;
  };
  return search(p, clicks);
}

/** Returns whether the solver forces the goal within its clicks against an alternating spoiler. */
export function forced(p: Pos, clicks: number, goal: Goal, mine: boolean, memo = new Map<string, boolean>()): boolean {
  if (slain(p)) return met(goal, total(p));
  if (!feasible(p, goal) || (mine && clicks === 0) || beyond(p, 2 * clicks + 1)) return false;
  const key = `${posKey(p)}|${clicks}|${mine ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let win = !mine;
  for (const m of moves(p, goal)) {
    if (forced(play(p, m), mine ? clicks - 1 : clicks, goal, !mine, memo) === mine) {
      win = mine;
      break;
    }
  }
  memo.set(key, win);
  return win;
}

/** Returns a random solver's win chance against a spoiler that minimises it. */
export function chance(p: Pos, clicks: number, goal: Goal, mine: boolean, memo: Map<string, number>): number {
  if (slain(p)) return met(goal, total(p)) ? 1 : 0;
  if (!feasible(p, goal) || (mine && clicks === 0) || beyond(p, 2 * clicks + 1)) return 0;
  const key = `${posKey(p)}|${clicks}|${mine ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const list = moves(p, goal);
  let v = mine ? 0 : 1;
  for (const m of list) {
    const x = chance(play(p, m), mine ? clicks - 1 : clicks, goal, !mine, memo);
    v = mine ? v + x / list.length : Math.min(v, x);
  }
  memo.set(key, v);
  return v;
}

export type Phase = "seat" | "play" | "won" | "lost";

interface Frame {
  readonly pos: Pos;
  readonly left: number;
  readonly loose: readonly number[];
  readonly loose2: readonly number[];
}

/** Active attempt at a puzzle with loose head identifiers ordered oldest first. */
export interface Run {
  readonly spec: PuzzleSpec;
  readonly goal: Goal;
  phase: Phase;
  pos: Pos;
  left: number;
  loose: number[];
  loose2: number[];
  seat: Seat | null;
  crab: boolean;
  weapon: Weapon;
  readonly history: Frame[];
  readonly memo: Map<string, number>;
}

/** One click: its move, its cut, the fallen loose head, and its maker. */
export interface Blow {
  readonly move: Move;
  readonly cut: Cut | null;
  readonly fell: number;
  readonly crab: boolean;
}

const bareIds = (h: Hy): number[] => h.kids.filter((k) => k.kids.length === 0 && k.portal === 0).map((k) => k.id);

/** Starts a puzzle; a contest waits for a turn-order choice. */
export function enter(spec: PuzzleSpec): Run {
  const hydra = parse(spec.hydra);
  const hydra2 = spec.hydra2 !== undefined ? parse(spec.hydra2) : null;
  return {
    spec,
    goal: goalOf(spec),
    phase: spec.kind === "contest" ? "seat" : "play",
    pos: begin(hydra, spec.n0, spec.brand ?? 0, spec.note ?? 0, spec.drain ?? 0, spec.freeze ?? 0, hydra2),
    left: spec.cuts,
    loose: bareIds(hydra),
    loose2: hydra2 ? bareIds(hydra2) : [],
    seat: null,
    crab: false,
    weapon: "club",
    history: [],
    memo: new Map(),
  };
}

/** Takes a seat in a contest; the Crab moves first from the second seat. */
export function sit(run: Run, seat: Seat): void {
  if (run.phase !== "seat") return;
  run.seat = seat;
  run.crab = seat === "second";
  run.phase = "play";
}

/** Returns the phase after a move: won immediately on silhouette match, or on slain count match. */
function judge(run: Run): Phase {
  const { pos, goal, left } = run;
  if (goal.kind === "shape") {
    if (wonPos(pos, goal)) return "won";
    return left === 0 || owed(pos) > OVERGROWN ? "lost" : "play";
  }
  if (slain(pos)) return met(goal, total(pos)) ? "won" : "lost";
  const spent = left === 0 && !(run.seat && run.crab);
  return spent || owed(pos) > OVERGROWN ? "lost" : "play";
}

/** Removes a loose head by id, or the oldest one; returns its id. */
function shed(run: Run, id: number, side: Side): number {
  const list = side === 0 ? run.loose : run.loose2;
  const at = list.indexOf(id);
  return list.splice(at < 0 ? 0 : at, 1)[0]!;
}

function land(run: Run, move: Move, crab: boolean, id: number): Blow {
  const side: Side = move.side ?? 0;
  const fell = move.chain === LOOSE ? shed(run, id, side) : -1;
  const c = cutOf(run.pos, move);
  run.pos = after(run.pos, move, c);
  if (c) {
    const curLoose = side === 0 ? run.loose : run.loose2;
    for (const bare of bareIds(c.stages[c.stages.length - 1]!)) curLoose.push(bare);
    if (c.otherStages) {
      const othLoose = side === 0 ? run.loose2 : run.loose;
      for (const bare of bareIds(c.otherStages[c.otherStages.length - 1]!)) othLoose.push(bare);
    }
  }
  if (!crab) run.left--;
  if (run.seat) run.crab = !crab;
  run.phase = judge(run);
  return { move, cut: c, fell, crab };
}

/** Returns the held weapon's move on the node of an id, or null. */
export function aim(run: Run, id: number): Move | null {
  const isShape = run.goal.kind === "shape";
  if (run.loose.includes(id)) return run.weapon === "club" ? { weapon: "club", chain: LOOSE, side: 0 } : null;
  if (run.loose2.includes(id)) {
    return run.weapon === "club" && (isShape || (run.pos.n > 0 && !run.pos.frozen)) ? { weapon: "club", chain: LOOSE, side: 1 } : null;
  }
  let side: Side = 0;
  let chain = chainTo(run.pos.hydra, id);
  if (!chain && run.pos.hydra2) {
    chain = chainTo(run.pos.hydra2, id);
    side = 1;
  }
  if (!chain || chain.length < 2) return null;
  const target = chain[chain.length - 1]!;
  if (run.weapon === "drain") {
    return run.pos.drain > 0 && target.label >= 1 ? { weapon: "drain", chain, side } : null;
  }
  if (target.kids.length > 0) return null;
  if (chain.length === 2) {
    if (run.weapon !== "club" || target.portal === 0) return null;
    return side === 0 || isShape || (run.pos.n > 0 && !run.pos.frozen) ? { weapon: "club", chain, side } : null;
  }
  if (run.weapon === "brand") return run.pos.brand > 0 && searable(chain) ? { weapon: "brand", chain, side } : null;
  return { weapon: "club", chain, side };
}

const mine = (run: Run): boolean => run.phase === "play" && !run.crab && run.left > 0;

function act(run: Run, move: Move, id: number): Blow {
  run.history.push({ pos: run.pos, left: run.left, loose: run.loose.slice(), loose2: run.loose2.slice() });
  run.weapon = "club";
  return land(run, move, false, id);
}

/** Applies the player's click on a node; −1 takes the oldest `+` loose head, −2 takes the oldest `−` loose head. */
export function strike(run: Run, id: number): Blow | null {
  if (!mine(run)) return null;
  if (id === -1) return run.weapon === "club" && run.loose.length > 0 ? act(run, { weapon: "club", chain: LOOSE, side: 0 }, id) : null;
  if (id === -2) {
    const ok = run.goal.kind === "shape" || (run.pos.n > 0 && !run.pos.frozen);
    return run.weapon === "club" && run.loose2.length > 0 && ok ? act(run, { weapon: "club", chain: LOOSE, side: 1 }, id) : null;
  }
  const move = aim(run, id);
  return move ? act(run, move, id) : null;
}

/** Plays the note: the live counter falls to 1. */
export function sing(run: Run): Blow | null {
  return mine(run) && run.pos.note > 0 && run.pos.n > 1 && !run.pos.frozen ? act(run, { weapon: "note", chain: null }, -1) : null;
}

/** Locks the live counter for the remainder of the attempt. */
export function freeze(run: Run): Blow | null {
  return mine(run) && run.pos.freeze > 0 && !run.pos.frozen ? act(run, { weapon: "freeze", chain: null }, -1) : null;
}

/** Plays the Crab's reply: the move that leaves a random solver the least chance. */
export function reply(run: Run): Blow | null {
  if (run.phase !== "play" || !run.crab) return null;
  let best: Move | null = null;
  let low = Infinity;
  for (const m of moves(run.pos, run.goal)) {
    const v = chance(play(run.pos, m), run.left, run.goal, true, run.memo);
    if (v < low) {
      low = v;
      best = m;
    }
  }
  return best ? land(run, best, true, -1) : null;
}

/** Takes back the player's last click and the Crab's reply to it. */
export function undo(run: Run): boolean {
  const f = run.history.pop();
  if (!f) return false;
  run.pos = f.pos;
  run.left = f.left;
  run.loose = f.loose.slice();
  run.loose2 = f.loose2.slice();
  run.crab = false;
  run.weapon = "club";
  run.phase = "play";
  return true;
}

const PREVIEW = typeof location !== "undefined" && new URLSearchParams(location.search).has("puzzles");
const BY_ID = new Map(PUZZLES.map((p) => [p.id, p]));

/** Returns whether main progress shows a puzzle and every prerequisite on the map. */
export function puzzleShown(s: State, spec: PuzzleSpec): boolean {
  return PREVIEW || (gateMet(s, spec.gate) && spec.after.every((id) => puzzleShown(s, BY_ID.get(id)!)));
}

/** Returns whether a puzzle can be entered: it is shown and every prerequisite is solved. */
export function puzzleOpen(s: State, spec: PuzzleSpec): boolean {
  return PREVIEW || (puzzleShown(s, spec) && spec.after.every((id) => s.puzzles.includes(id)));
}

/** Returns the next open unsolved puzzle, preferring direct dependents of currentId. */
export function nextPuzzle(s: State, currentId?: string): PuzzleSpec | null {
  const open = PUZZLES.filter((p) => p.id !== currentId && !s.puzzles.includes(p.id) && puzzleOpen(s, p));
  return (currentId ? open.find((p) => p.after.includes(currentId)) : undefined) ?? open[0] ?? null;
}
