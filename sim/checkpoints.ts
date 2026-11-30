import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { omegaUnlocked } from "../src/game/omega";
import { inVerse } from "../src/game/rules";
import { singularityUnlocked } from "../src/game/singularity";
import { type State, deserialize } from "../src/game/state";

const OUT = "src/config/checkpoints.json";

function title(file: string): string {
  const key = file.replace(/\.json$/, "");
  const challenge = /^challenge_(\d)_(\d+)$/.exec(key);
  if (challenge) return `Challenge ${challenge[1]} · ${challenge[2]}`;
  const words = key.replace(/_/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}

function layer(s: State): string {
  if (inVerse(s)) return "Incrementyverse";
  if (omegaUnlocked(s)) return "Omega";
  if (singularityUnlocked(s)) return "Singularity";
  if (s.collapse.unlocked) return "Collapse";
  if (s.boostUnlocked) return "Boosts";
  return "Markup";
}

/** Bundles the saves of `npm run sim -- … --save <dir>` runs, in argument order, into the Debug checkpoint list. */
const list = process.argv.slice(2).flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const text = readFileSync(`${dir}/${f}`, "utf8");
      const s = deserialize(text);
      return { group: layer(s), name: title(f), ms: s.playedMs, save: JSON.parse(text) as unknown };
    })
    .sort((a, b) => a.ms - b.ms),
);
writeFileSync(OUT, `[\n${list.map((c) => JSON.stringify(c)).join(",\n")}\n]\n`);
console.log(`${list.length} checkpoints → ${OUT}`);
