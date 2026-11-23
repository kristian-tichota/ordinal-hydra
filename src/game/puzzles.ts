import { type GoalKind, PUZZLES, type PuzzleSpec, type Seat } from "../config";
import { gateMet } from "./arena";
import type { State } from "./state";
import { type Cut, type Hy, chainTo, cut, heads, parse, strip } from "../math/cut";

export type Weapon = "club" | "brand";
export type Tool = Weapon | "note";

/** A position: necks, loose root heads, live counter, banked count, and charges. */
export interface Pos {
  readonly hydra: Hy;
  readonly loose: number;
  readonly n: number;
  readonly bank: number;
  readonly brand: number;
  readonly note: number;
}

/** A click on the head ending a chain; an empty chain is a loose head. */
export interface Move {
  readonly weapon: Tool;
  readonly chain: readonly Hy[] | null;
}

export interface Goal {
  readonly kind: GoalKind;
  readonly count: number;
}

const LOOSE: readonly Hy[] = [];

/** Returns the count once the loose heads fall. */
export const total = (p: Pos): number => p.n + p.bank + p.loose;
export const slain = (p: Pos): boolean => p.hydra.kids.length === 0;
export const posKey = (p: Pos): string => `${p.hydra.key}|${p.loose}|${p.n}|${p.bank}|${p.brand}|${p.note}`;

export function met(goal: Goal, count: number): boolean {
  return goal.kind === "least" ? count >= goal.count : goal.kind === "most" ? count <= goal.count : count === goal.count;
}

/** Builds a starting position from a hydra whose root heads may be bare. */
export function begin(hydra: Hy, n: number, brand = 0, note = 0): Pos {
  const [necks, loose] = strip(hydra);
  return { hydra: necks, loose, n, bank: 0, brand, note };
}

/** Returns whether a chain ends in a plain head on a root neck. */
export function searable(chain: readonly Hy[]): boolean {
  return chain.length === 3 && chain[2]!.label === 0;
}

/** Lists one move per distinct head and weapon. */
export function moves(p: Pos): Move[] {
  const out: Move[] = [];
  const all = heads(p.hydra);
  for (const chain of all) out.push({ weapon: "club", chain });
  if (p.loose > 0) out.push({ weapon: "club", chain: LOOSE });
  if (p.brand > 0) for (const chain of all) if (searable(chain)) out.push({ weapon: "brand", chain });
  if (p.note > 0 && p.n > 1) out.push({ weapon: "note", chain: null });
  return out;
}

/** Returns the cut a move makes above the root heads, or null. */
export function cutOf(p: Pos, m: Move): Cut | null {
  return m.chain && m.chain.length > 0 ? cut(m.chain, p.n, m.weapon === "brand") : null;
}

/** Applies a move whose cut is given. */
export function after(p: Pos, m: Move, c: Cut | null): Pos {
  if (!m.chain) return { ...p, n: 1, bank: p.bank + p.n - 1, note: p.note - 1 };
  if (!c) return { ...p, loose: p.loose - 1, n: p.n + 1 };
  const [hydra, bare] = strip(c.stages[c.stages.length - 1]!);
  const seared = m.weapon === "brand";
  return { ...p, hydra, loose: p.loose + bare, n: seared ? p.n + 1 : p.n, brand: seared ? p.brand - 1 : p.brand };
}

export const play = (p: Pos, m: Move): Pos => after(p, m, cutOf(p, m));

/** Returns the clicks that the nodes above the root necks still need. */
const owed = (p: Pos): number => p.hydra.size - 1 - p.hydra.kids.length;

/** Returns whether clicks cannot clear the nodes above the root necks; a cut at n = 0 clears several. */
const beyond = (p: Pos, clicks: number): boolean => p.n > 0 && owed(p) > clicks;

/** Returns whether the count can still meet the goal; past n = 0 every root neck adds one. */
function feasible(p: Pos, goal: Goal): boolean {
  return goal.kind === "least" || total(p) + (p.n > 0 ? p.hydra.kids.length : 0) <= goal.count;
}

/** Returns whether clicks suffice to slay the hydra with the goal met. */
export function solvable(p: Pos, clicks: number, goal: Goal, memo = new Map<string, boolean>()): boolean {
  if (slain(p)) return met(goal, total(p));
  if (beyond(p, clicks) || !feasible(p, goal)) return false;
  const key = `${posKey(p)}|${clicks}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let win = false;
  for (const m of moves(p)) {
    if (solvable(play(p, m), clicks - 1, goal, memo)) {
      win = true;
      break;
    }
  }
  memo.set(key, win);
  return win;
}

/** Returns whether the solver forces the goal within its clicks against an alternating spoiler. */
export function forced(p: Pos, clicks: number, goal: Goal, mine: boolean, memo = new Map<string, boolean>()): boolean {
  if (slain(p)) return met(goal, total(p));
  if (!feasible(p, goal) || (mine && clicks === 0) || beyond(p, 2 * clicks + 1)) return false;
  const key = `${posKey(p)}|${clicks}|${mine ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let win = !mine;
  for (const m of moves(p)) {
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
  const list = moves(p);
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
}

/** Active attempt at a puzzle with loose head identifiers ordered oldest first. */
export interface Run {
  readonly spec: PuzzleSpec;
  readonly goal: Goal;
  phase: Phase;
  pos: Pos;
  left: number;
  loose: number[];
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

const bareIds = (h: Hy): number[] => h.kids.filter((k) => k.kids.length === 0).map((k) => k.id);

/** Starts a puzzle; a contest waits for a turn-order choice. */
export function enter(spec: PuzzleSpec): Run {
  const hydra = parse(spec.hydra);
  return {
    spec,
    goal: { kind: spec.goal, count: spec.count },
    phase: spec.kind === "contest" ? "seat" : "play",
    pos: begin(hydra, spec.n0, spec.brand ?? 0, spec.note ?? 0),
    left: spec.cuts,
    loose: bareIds(hydra),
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

/** Nodes above root necks that no puzzle of at most 32 cuts can clear. */
export const OVERGROWN = 64;

/** Returns the phase after a move: lost only when slain short, out of cuts, or overgrown. */
function judge(run: Run): Phase {
  const { pos, goal, left } = run;
  if (slain(pos)) return met(goal, total(pos)) ? "won" : "lost";
  const spent = left === 0 && !(run.seat && run.crab);
  return spent || owed(pos) > OVERGROWN ? "lost" : "play";
}

/** Removes a loose head by id, or the oldest one; returns its id. */
function shed(run: Run, id: number): number {
  const at = run.loose.indexOf(id);
  return run.loose.splice(at < 0 ? 0 : at, 1)[0]!;
}

function land(run: Run, move: Move, crab: boolean, id: number): Blow {
  const fell = move.chain === LOOSE ? shed(run, id) : -1;
  const c = cutOf(run.pos, move);
  run.pos = after(run.pos, move, c);
  if (c) for (const bare of bareIds(c.stages[c.stages.length - 1]!)) run.loose.push(bare);
  if (!crab) run.left--;
  if (run.seat) run.crab = !crab;
  run.phase = judge(run);
  return { move, cut: c, fell, crab };
}

/** Returns the held weapon's move on the head of an id, or null. */
export function aim(run: Run, id: number): Move | null {
  if (run.loose.includes(id)) return { weapon: "club", chain: LOOSE };
  const chain = chainTo(run.pos.hydra, id);
  if (!chain || chain.length < 3 || chain[chain.length - 1]!.kids.length > 0) return null;
  if (run.weapon === "brand") return run.pos.brand > 0 && searable(chain) ? { weapon: "brand", chain } : null;
  return { weapon: "club", chain };
}

const mine = (run: Run): boolean => run.phase === "play" && !run.crab && run.left > 0;

function act(run: Run, move: Move, id: number): Blow {
  run.history.push({ pos: run.pos, left: run.left, loose: run.loose.slice() });
  run.weapon = "club";
  return land(run, move, false, id);
}

/** Applies the player's click on a head; a negative id takes the oldest loose head. */
export function strike(run: Run, id: number): Blow | null {
  if (!mine(run)) return null;
  const move = id < 0 ? (run.loose.length > 0 ? { weapon: "club" as const, chain: LOOSE } : null) : aim(run, id);
  return move ? act(run, move, id) : null;
}

/** Plays the note: the live counter falls to 1. */
export function sing(run: Run): Blow | null {
  return mine(run) && run.pos.note > 0 && run.pos.n > 1 ? act(run, { weapon: "note", chain: null }, -1) : null;
}

/** Plays the Crab's reply: the move that leaves a random solver the least chance. */
export function reply(run: Run): Blow | null {
  if (run.phase !== "play" || !run.crab) return null;
  let best: Move | null = null;
  let low = Infinity;
  for (const m of moves(run.pos)) {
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
  run.crab = false;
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
