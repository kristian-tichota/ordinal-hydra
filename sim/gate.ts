import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

const PINS: readonly { args: string; md5: string }[] = [
  { args: "40", md5: "8267ab23aaa7" },
  { args: "12 --from collapse", md5: "cadb6211afb6" },
  { args: "24 --from singularity", md5: "fdb5ecd105be" },
  { args: "48 --from omega", md5: "dbb06268817a" },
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
