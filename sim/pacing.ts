import { ACTIVE, DAILY } from "./bot/habits";
import { Player } from "./bot/player";
import { STAGES, type Stage, stage } from "./bot/stages";

const args = process.argv.slice(2);
const hours = Number(args.find((a) => /^\d/.test(a)) ?? 72);
const from = (args.includes("--from") ? args[args.indexOf("--from") + 1] : "start") as Stage;
if (!STAGES.includes(from)) throw new Error(`--from takes one of ${STAGES.join(", ")}`);
const habits = args.includes("--sleep") ? DAILY : ACTIVE;
const casual = args.includes("--casual");
const player = new Player({ ...habits, arena: !args.includes("--no-arena"), tuned: !casual, duelEveryMs: casual ? 120_000 : habits.duelEveryMs }, !args.includes("--quiet"), stage(from));
player.run(hours);
console.log("\n" + player.report());
