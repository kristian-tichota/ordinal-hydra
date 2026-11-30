import { createHash } from "node:crypto";
import { pacing } from "./spawn";

const PINS: readonly { args: string; md5: string }[] = [
  { args: "40", md5: "1695c10b2cc5" },
  { args: "12 --from collapse", md5: "9cb428d7f8cf" },
  { args: "24 --from singularity", md5: "d36160000e8c" },
  { args: "48 --from omega", md5: "c699ad4a0ae8" },
];

/** Plays one pacing run and returns the md5 of its output. */
async function run(args: string): Promise<string> {
  return createHash("md5").update(await pacing(args.split(" "))).digest("hex");
}

const results = await Promise.all(PINS.map((p) => run(p.args)));
let failed = 0;
PINS.forEach((p, i) => {
  const ok = results[i].startsWith(p.md5);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${p.args.padEnd(24)} ${results[i].slice(0, 12)}${ok ? "" : ` (pinned ${p.md5})`}`);
});
process.exit(failed ? 1 : 0);
