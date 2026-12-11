import { REPLAYS } from "../src/config";
import { factorShift, markup, maxAll, maximize, successor } from "../src/game/actions";
import { startOracleDebug } from "../src/game/debug";
import { enterReplay, restartRun } from "../src/game/oracle";
import { canMarkup, markupGain, shiftAllowed, shiftCost } from "../src/game/rules";
import { type State, fresh } from "../src/game/state";
import { play } from "../src/game/tick";

const STEP_MS = 50;
const CLICKS_PER_S = 6;
const CAP_H = Number(process.argv[2] ?? 12);
const GOALS = (process.argv[3] ?? "1e20,1e30,1e40,1e55,1e70,1e100,1e150,1e200").split(",").map(Number);

/** Returns a state inside replay 1 with the given replay upgrades owned. */
function replay(owned: boolean[]): State {
  const s = fresh();
  s.verse.active = true;
  startOracleDebug(s);
  s.oracle.limit = true;
  s.oracle.owned = owned.slice();
  s.oracle.replays = REPLAYS.map(() => 0);
  restartRun(s.oracle);
  enterReplay(s, 1);
  s.oracle.replays[0] = REPLAYS[0].goals.length;
  return s;
}

/** Plays the replay with at most k Factor Shifts; returns hours to each goal or Infinity. */
function run(k: number, owned: boolean[]): number[] {
  const s = replay(owned);
  const at = GOALS.map(() => Infinity);
  const clickEvery = Math.round(1000 / CLICKS_PER_S / STEP_MS);
  for (let i = 0; i * STEP_MS < CAP_H * 3600e3; i++) {
    if (i % clickEvery === 0) {
      successor(s, true);
      maximize(s);
    }
    if (s.shifts < k && shiftAllowed(s) && s.op >= shiftCost(s)) factorShift(s);
    else if (canMarkup(s) && markupGain(s) >= Math.max(1, s.op)) markup(s);
    maxAll(s);
    play(s, STEP_MS);
    const h = (i * STEP_MS) / 3600e3;
    for (let g = 0; g < GOALS.length; g++) if (at[g] === Infinity && s.op >= GOALS[g]) at[g] = h;
    if (at[at.length - 1] < Infinity) break;
  }
  return at;
}

const cell = (h: number): string => (h === Infinity ? "—" : h < 1 ? `${Math.round(h * 60)}m` : `${h.toFixed(1)}h`).padStart(7);
console.log(`hours to OP, cap ${CAP_H} h; rows: Factor Shifts k, owned upgrades`);
console.log(`${"".padEnd(10)}${GOALS.map((g) => g.toExponential(0).padStart(7)).join("")}`);
const SETS = (process.argv[4] ?? "00,10,01,11").split(",").map((t) => [...t].map((c) => c === "1"));
for (const owned of SETS) for (let k = 0; k <= 7; k++) console.log(`${`k${k} ${owned.map((o, i) => (o ? `U${i + 1}` : "  ")).join("")}`.padEnd(10)}${run(k, owned).map(cell).join("")}`);
process.exit(0);
