import checkpoints from "../src/config/checkpoints.json";
import { LEAVES, REPLAYS, REPLAY_RULES, ROUTE, ROUTES } from "../src/config";
import { factorShift, markup, maxAll, maximize, successor } from "../src/game/actions";
import { startOracleDebug } from "../src/game/debug";
import { enterReplay, restartRun } from "../src/game/oracle";
import { canMarkup, markupGain, shiftAllowed, shiftCost } from "../src/game/rules";
import { type State, deserialize } from "../src/game/state";
import { play } from "../src/game/tick";
import { placeLeaf, raiseRoot } from "../src/game/tree";

const STEP_MS = 50;
const CLICKS_PER_S = 6;
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CAP_H = Number(arg("hours", "6"));
const GOALS = arg("goals", "1e110,1e130,1e160,1e200,1e250").split(",").map(Number);
const SETS = arg("sets", "00,11").split(",").map((t) => [...t].map((c) => c === "1"));
const TREES = arg("trees", "none").split(",");
const PEAKS = arg("peaks", "0").split(",").map(Number);
const END = checkpoints.find((c) => c.name === "End")!;
REPLAY_RULES.readStep = Number(arg("step", String(REPLAY_RULES.readStep)));
REPLAY_RULES.startBase = Number(arg("start", String(REPLAY_RULES.startBase)));
REPLAY_RULES.shiftCosts = arg("costs", REPLAY_RULES.shiftCosts.join(",")).split(",").map(Number);

/** Rebuilds the tree from empty: the root as high as it goes, then every leaf of the named routes ("none" keeps it empty). */
function build(s: State, plan: string): void {
  s.tree.held = s.tree.held.map(() => 0);
  s.tree.root = 0;
  if (plan === "none") return;
  while (raiseRoot(s));
  const routes = plan === "root" ? [] : plan.split("+").map((n) => ROUTE[n as keyof typeof ROUTE]);
  for (const r of routes) for (let k = 0; k < LEAVES; k++) placeLeaf(s, r, k);
  while (raiseRoot(s));
}

/** Returns the end-of-game state inside replay 1 with the given upgrades, tree, and ITTM ceilings reached. */
function replay(owned: boolean[], tree: string, peak: number): State {
  const s = deserialize(JSON.stringify(END.save));
  startOracleDebug(s);
  s.oracle.limit = true;
  s.oracle.owned = owned.slice();
  s.oracle.peak = peak;
  s.oracle.replays = REPLAYS.map(() => 0);
  restartRun(s.oracle);
  build(s, tree);
  enterReplay(s, 1);
  s.oracle.replays[0] = REPLAYS[0].goals.length;
  for (const id of Object.keys(s.settings.perks) as (keyof typeof s.settings.perks)[]) s.settings.perks[id] = id === "autoMarkup" || id === "smartMax";
  return s;
}

/** Plays the replay with at most k Factor Shifts; returns hours to each goal or Infinity. */
function run(k: number, owned: boolean[], tree: string, peak: number): number[] {
  const s = replay(owned, tree, peak);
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
console.log(`hours to OP from the end-of-game save, cap ${CAP_H} h; rows: tree, ITTM ceilings, upgrades, Factor Shifts`);
console.log(`${"".padEnd(26)}${GOALS.map((g) => g.toExponential(0).padStart(7)).join("")}`);
for (const tree of TREES)
  for (const peak of PEAKS)
    for (const owned of SETS)
      for (let k = 0; k <= 7; k++) {
        const label = `${tree} p${peak} ${owned.map((o, i) => (o ? `U${i + 1}` : "  ")).join("")} k${k}`;
        console.log(`${label.padEnd(26)}${run(k, owned, tree, peak).map(cell).join("")}`);
      }
void ROUTES;
process.exit(0);
