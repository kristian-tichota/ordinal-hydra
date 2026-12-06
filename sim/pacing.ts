import { CLOCK_BASE } from "../src/config";
import { ACTIVE, DAILY } from "./bot/habits";
import { Player } from "./bot/player";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { deserialize, fresh, serialize } from "../src/game/state";
import { exitChallenge } from "../src/game/actions";
import { STAGES, type Stage, stage } from "./bot/stages";

const args = process.argv.slice(2);
const hours = Number(args.find((a, i) => /^\d/.test(a) && !args[i - 1]?.startsWith("--")) ?? 72);
const from = (args.includes("--from") ? args[args.indexOf("--from") + 1] : "start") as Stage;
if (!STAGES.includes(from)) throw new Error(`--from takes one of ${STAGES.join(", ")}`);
const habits = args.includes("--sleep") ? DAILY : ACTIVE;
const casual = args.includes("--casual");
const om = args.includes("--om");
const plan = om ? "root" : args.includes("--plan") ? args[args.indexOf("--plan") + 1] : habits.plan;
const flag = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const load = flag("--load");
const start = load ? deserialize(readFileSync(load, "utf8")) : stage(from);
if (load) exitChallenge(start);
if (om) {
  const blank = fresh();
  start.arena = blank.arena;
  start.puzzles = blank.puzzles;
  start.tree.root = Math.round(1 / CLOCK_BASE) - 1;
}
const puzzles = !om && !args.includes("--no-puzzles");
const player = new Player({ ...habits, arena: !om && !args.includes("--no-arena"), tuned: !casual, duelEveryMs: casual ? 120_000 : habits.duelEveryMs, plan, puzzleMs: puzzles ? habits.puzzleMs : Infinity }, !args.includes("--quiet"), start);
const saveDir = flag("--save");
if (saveDir) {
  mkdirSync(saveDir, { recursive: true });
  player.journal.onFirst = (key) => writeFileSync(`${saveDir}/${key.replace(/[ .]/g, "_")}.json`, serialize(player.s));
}
player.run(hours);
console.log("\n" + player.report());
