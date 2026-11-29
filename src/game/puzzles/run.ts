import type { PuzzleSpec, Seat } from "../../config";
import { type Cut, type Hy, chainTo, parse } from "../../math/cut";
import { type Goal, LOOSE, type Move, OVERGROWN, type Pos, type Side, type Weapon, after, begin, cutOf, goalOf, met, moves, owed, play, searable, slain, total, wonPos } from "./position";
import { chance } from "./solver";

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
