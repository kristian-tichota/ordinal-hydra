import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";

const PLANS = ["watcher", "dilation", "recurrence", "fixed", "induction", "fixed,dilation", "root"];

/** A pacing run and the milestones whose first times it compares. */
const SCENES: readonly { args: string; marks: readonly string[] }[] = [
  { args: "40 --casual", marks: ["shift 5", "shift 6", "shift 7", "boost 1", "boost 6", "boost 12", "boost 15"] },
  { args: "150", marks: ["shift 7", "boost 1", "boost 10", "boost 15", "boost 18", "boost 20"] },
  { args: "24 --from collapse", marks: ["collapse 1", "boost 10", "boost 15", "boost 18", "boost 20"] },
  { args: "150 --from singularity", marks: ["singularity 69", "omega 1", "omega 3", "singularity 100"] },
  { args: "300 --from omega", marks: ["omega 1", "omega 3", "singularity 200", "omega 5", "baseless 4", "omega 6"] },
  { args: "30 --from verse", marks: ["fractal shift 1", "fractal shift 4", "fractal shift 8", "end"] },
];

const args = process.argv.slice(2);
const only = args.includes("--scenes") ? args[args.indexOf("--scenes") + 1].split(",").map(Number) : null;
const plans = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--scenes");
if (plans.length === 0) plans.push(...PLANS);
const scenes = only ? SCENES.filter((_, i) => only.includes(i)) : SCENES;

/** Plays one pacing run and returns its report lines. */
function run(scene: string, plan: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "sim/pacing.ts", ...scene.split(" "), "--quiet", "--plan", plan], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out.trim().split("\n")) : reject(new Error(`${scene} ${plan} exited with ${code}`))));
  });
}

/** Runs tasks with at most limit at once. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = new Array<T>(tasks.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

const jobs = scenes.flatMap((scene) => plans.map((plan) => ({ scene, plan })));
const reports = await pool(
  jobs.map((j) => () => run(j.scene.args, j.plan)),
  Math.max(1, availableParallelism() - 2),
);

for (const scene of scenes) {
  console.log(`\n${scene.args}`);
  console.log(["plan".padEnd(11), ...scene.marks.map((m) => m.padStart(14))].join(""));
  for (const plan of plans) {
    const lines = reports[jobs.findIndex((j) => j.scene === scene && j.plan === plan)];
    const time = (mark: string): string => lines.find((l) => l.trim().endsWith(`  ${mark}`))?.trim().split(/\s+/)[0] ?? "-";
    const end = lines.at(-1)?.split("·").slice(1).join("·").trim() ?? "";
    console.log([plan.padEnd(11), ...scene.marks.map((m) => time(m).padStart(14))].join("") + `   ${end}`);
  }
}
