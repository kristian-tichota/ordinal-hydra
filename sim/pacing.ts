import { ACTIVE, DAILY } from "./bot/habits";
import { Player } from "./bot/player";

const args = process.argv.slice(2);
const hours = Number(args.find((a) => !a.startsWith("--")) ?? 72);
const player = new Player(args.includes("--sleep") ? DAILY : ACTIVE, !args.includes("--quiet"));
player.run(hours);
console.log("\n" + player.report());
