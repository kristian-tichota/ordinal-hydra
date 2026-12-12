import { createHash } from "node:crypto";
import { pacing } from "./spawn";

const PINS: readonly { args: string; md5: string }[] = [
  { args: "40", md5: "b2f69d655d7f" },
  { args: "12 --from collapse", md5: "7f28c75409d9" },
  { args: "24 --from singularity", md5: "8436c5842a71" },
  { args: "48 --from omega", md5: "c13454d70cad" },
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
