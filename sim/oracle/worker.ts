import { parentPort } from "node:worker_threads";
import { ORACLE } from "../../src/config";
import { tape } from "../../src/math/tape";
import { runPart } from "./attempt";
import { closing } from "./campaign";
import type { Job } from "./pool";

for (let s = 1; s <= ORACLE.maxTape; s++) tape(s);

parentPort?.on("message", (job: Job) => {
  try {
    const result = job.kind === "part" ? runPart(job.o, job.c, job.part) : closing(job.o, job.cap);
    parentPort?.postMessage({ result });
  } catch (e) {
    parentPort?.postMessage({ error: String((e as Error).stack ?? e) });
  }
});
