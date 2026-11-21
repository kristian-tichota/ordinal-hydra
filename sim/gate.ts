import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const PINS: readonly { args: string; md5: string }[] = [
  { args: "600", md5: "685be48061e7" },
  { args: "24 --from collapse", md5: "b7c5698bbbb2" },
  { args: "24 --from singularity", md5: "da6ed138b515" },
  { args: "48 --from omega", md5: "4decf8f77368" },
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
