import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const PINS: readonly { args: string; md5: string }[] = [
  { args: "600", md5: "d25efea1d729" },
  { args: "24 --from collapse", md5: "66d02beee80b" },
  { args: "24 --from singularity", md5: "fc7a0c6b1b50" },
  { args: "48 --from omega", md5: "ee69c5801b25" },
];

/** Plays one pacing run quietly and returns the md5 of its output. */
function run(args: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "sim/pacing.ts", ...args.split(" "), "--quiet"], { stdio: ["ignore", "pipe", "inherit"] });
    const hash = createHash("md5");
    child.stdout.on("data", (chunk: Buffer) => hash.update(chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(hash.digest("hex")) : reject(new Error(`sim ${args} exited with ${code}`))));
  });
}

const results = await Promise.all(PINS.map((p) => run(p.args)));
let failed = 0;
PINS.forEach((p, i) => {
  const ok = results[i].startsWith(p.md5);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${p.args.padEnd(24)} ${results[i].slice(0, 12)}${ok ? "" : ` (pinned ${p.md5})`}`);
});
process.exit(failed ? 1 : 0);
