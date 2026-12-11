import { base, psiMode } from "./rules";
import type { State } from "./state";

const SIZE = 64;

/** Ring of the ordinals that resets cleared, newest last: ordinal, overflow, base, and ψ scale. */
export class Cleared {
  readonly ord = new Float64Array(SIZE);
  readonly over = new Float64Array(SIZE);
  readonly base = new Float64Array(SIZE);
  readonly psi = new Uint8Array(SIZE);
  /** Entries written so far; entry n sits at n % SIZE. */
  count = 0;
  /** Entries read so far. */
  read = 0;
  /** Ordinal clears made outside player commands. */
  clears = 0;
  /** Collapses made outside player commands. */
  collapses = 0;
  /** Factor Boost resets made outside player commands, Collapses included. */
  boosts = 0;
  /** Factor Shift resets made outside player commands, deeper resets included. */
  runs = 0;
  /** Resets and ordinal clears made inside player commands. */
  manual = 0;
  /** Player commands in progress. */
  hand = 0;
  /** Highest OP that a reset met since the last take. */
  private op = 0;

  push(s: State): void {
    if (s.op > this.op) this.op = s.op;
    const i = this.count++ % SIZE;
    this.ord[i] = s.ord;
    this.over[i] = s.over;
    this.base[i] = base(s);
    this.psi[i] = psiMode(s) ? 1 : 0;
    if (this.count - this.read > SIZE) this.read = this.count - SIZE;
  }

  /** Returns the highest OP that a reset met since the last call, and starts over. */
  takeOp(): number {
    const op = this.op;
    this.op = 0;
    return op;
  }

  /** Marks every entry as read. */
  skip(): void {
    this.read = this.count;
  }
}

const watched = new WeakMap<State, Cleared>();

/** Starts recording the ordinals that resets clear in a state. */
export function watchCleared(s: State): Cleared {
  let w = watched.get(s);
  if (!w) {
    w = new Cleared();
    watched.set(s, w);
  }
  return w;
}

/** Runs a player command; the resets it makes count as manual. */
export function byHand<T>(s: State, act: () => T): T {
  const w = watched.get(s);
  if (!w) return act();
  w.hand++;
  try {
    return act();
  } finally {
    w.hand--;
  }
}

/** Counts a Collapse, when the state is watched. */
export function noteCollapse(s: State): void {
  const w = watched.get(s);
  if (w && w.hand > 0) w.manual++;
  else if (w) w.collapses++;
}

/** Counts a Factor Shift reset, when the state is watched. */
export function noteRun(s: State): void {
  const w = watched.get(s);
  if (w && w.hand > 0) w.manual++;
  else if (w) w.runs++;
}

/** Counts a Factor Boost reset, when the state is watched. */
export function noteBoost(s: State): void {
  const w = watched.get(s);
  if (w && w.hand > 0) w.manual++;
  else if (w) w.boosts++;
}

/** Records the ordinal a reset is about to clear, when the state is watched. */
export function noteCleared(s: State): void {
  const w = watched.get(s);
  if (!w || s.ord <= 0) return;
  w.push(s);
  if (w.hand > 0) w.manual++;
  else w.clears++;
}
