import { REPLAYS } from "../../config";
import { type State, deserialize, fresh, serialize } from "../state";

/** State keys that stay live through a replay; every other key belongs to the main game. */
const LIVE = new Set<string>(["version", "oracle", "settings", "story", "records", "tree", "arena", "puzzles", "playground", "presets", "playedMs", "gameMs", "lastTick"]);

let mainKeys: (keyof State)[] | null = null;

function keys(): (keyof State)[] {
  return (mainKeys ??= (Object.keys(fresh()) as (keyof State)[]).filter((k) => !LIVE.has(k)));
}

/** Copies every main-game key from one state into another. */
function take(to: State, from: State): void {
  const out = to as unknown as Record<string, unknown>;
  const src = from as unknown as Record<string, unknown>;
  for (const k of keys()) out[k] = src[k];
}

/** Returns replay r's goal for its next completion, or null when every completion is done. */
export function replayGoal(s: State, r: number): number | null {
  return REPLAYS[r - 1]?.goals[s.oracle.replays[r - 1] ?? 0] ?? null;
}

export function canEnterReplay(s: State, r: number): boolean {
  const o = s.oracle;
  return o.active && o.limit && !o.closed && o.replay === 0 && replayGoal(s, r) !== null;
}

/** Sets the main game aside and starts replay r from a new main game; the machine keeps running. */
export function enterReplay(s: State, r: number): boolean {
  if (!canEnterReplay(s, r)) return false;
  s.oracle.stash = serialize(s);
  take(s, fresh());
  s.oracle.replay = r;
  return true;
}

/** Ends the replay and restores the main game set aside on entry. */
export function exitReplay(s: State): boolean {
  const o = s.oracle;
  if (o.replay === 0) return false;
  if (o.stash !== "") take(s, deserialize(o.stash));
  o.replay = 0;
  o.stash = "";
  return true;
}

/** Completes the replay once OP reaches its goal; returns the replay completed or 0. */
export function checkReplay(s: State): number {
  const r = s.oracle.replay;
  const goal = r > 0 ? replayGoal(s, r) : null;
  if (goal === null || s.op < goal) return 0;
  s.oracle.replays[r - 1]++;
  exitReplay(s);
  return r;
}
