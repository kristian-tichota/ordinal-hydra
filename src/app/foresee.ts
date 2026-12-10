import { watchCleared } from "../game/cleared";
import { base, psiMode } from "../game/rules";
import { type State, deserialize, serialize } from "../game/state";
import { play } from "../game/tick";
import { rank } from "../view/pace";

/** Seconds of play a copy of the run looks ahead. */
const LOOK_S = 2;
/** Seconds whose highest ordinal shows when the run does not loop, as long as the pace holds a drop. */
const HOLD_S = 0.25;
/** Seconds at the end of the look, at least, from which a loop's settled peak is read. */
const SETTLED_S = 1;
/** Longest reset cycle, in seconds, that counts as a fast loop, as in the pace. */
const CYCLE_S = 1.5;
/** Reset levels that can bound a loop's cycle: a clear that lowers the ordinal, a Factor Boost or Collapse, a Collapse. */
const LEVELS = 3;

/** What a player change leads to: the highest ordinal to show, the loop period in seconds, and the steps to skip. */
export interface Foresight {
  ord: number;
  over: number;
  base: number;
  psi: boolean;
  /** Loop period in seconds, or Infinity when the run does not loop fast. */
  period: number;
  /** Simulation steps to skip: the cycle in progress before the change and a settling transient. */
  skip: number;
}

/**
 * Plays a copy of the run ahead in steps of stepMs game milliseconds, stepS real seconds each, sampled like the loop
 * samples the live run. When resets of one level (Collapse, Factor Boost, or a clear that lowers the ordinal) keep
 * repeating at most 1.5 s apart, the run loops: it shows the highest ordinal of the last two reset gaps of the look,
 * and at least of its last second, where the loop has settled, and the steps before them are skipped, so neither the cycle in progress under the old
 * rules nor a settling transient shows. Any other run shows the highest ordinal of the next 0.25 s.
 */
export function foresee(s: State, stepMs: number, stepS: number, out: Foresight): void {
  const c = deserialize(serialize(s));
  const cleared = watchCleared(c);
  const steps = Math.ceil(LOOK_S / stepS);
  const peak = new Float64Array(steps);
  const ords = new Float64Array(steps);
  const overs = new Float64Array(steps);
  const bases = new Float64Array(steps);
  const psis = new Uint8Array(steps);
  const level = new Uint8Array(steps);
  for (let i = 0; i < steps; i++) {
    const count = cleared.count;
    const collapses = cleared.collapses;
    const shifts = c.shifts;
    play(c, stepMs);
    let gone = -Infinity;
    peak[i] = -Infinity;
    const take = (ord: number, over: number, b: number, psi: boolean): number => {
      const r = rank(ord, psi ? 3 : b, psi);
      if (r < peak[i]) return r;
      peak[i] = r;
      ords[i] = ord;
      overs[i] = over;
      bases[i] = psi ? 3 : b;
      psis[i] = psi ? 1 : 0;
      return r;
    };
    for (; cleared.read < cleared.count; cleared.read++) {
      const k = cleared.read % cleared.ord.length;
      gone = Math.max(gone, take(cleared.ord[k], cleared.over[k], cleared.base[k], cleared.psi[k] === 1));
    }
    const end = take(c.ord, c.over, base(c), psiMode(c));
    level[i] = cleared.collapses !== collapses ? 3 : c.shifts < shifts ? 2 : cleared.count !== count && end < gone ? 1 : 0;
  }
  const maxGap = Math.floor(CYCLE_S / stepS);
  let from = 0;
  let to = Math.max(1, Math.round(HOLD_S / stepS));
  out.period = Infinity;
  for (let l = LEVELS; l > 0 && out.period === Infinity; l--) {
    let count = 0;
    let first = 0;
    let last = 0;
    let gap = 0;
    for (let i = 0; i < steps; i++) {
      if (level[i] < l) continue;
      if (count++ === 0) first = i;
      else gap = Math.max(gap, i - last);
      last = i;
    }
    if (count < 2 || gap > maxGap || steps - 1 - last > maxGap) continue;
    out.period = gap * stepS;
    from = Math.max(first + 1, steps - Math.max(2 * gap + 1, Math.round(SETTLED_S / stepS)));
    to = steps;
  }
  let best = from;
  for (let i = from; i < to; i++) if (peak[i] >= peak[best]) best = i;
  out.ord = ords[best];
  out.over = overs[best];
  out.base = bases[best];
  out.psi = psis[best] === 1;
  out.skip = out.period < Infinity ? from : 0;
}
