import { availableParallelism } from "node:os";
import { Worker, isMainThread } from "node:worker_threads";
import type { Oracle } from "../../src/game/state";
import { type Part, type Try, attempt, finish, parts, runPart } from "./attempt";

/** A job a worker runs: one search part or a closing run. */
export type Job = { kind: "part"; o: Oracle; c: number; part: Part } | { kind: "closing"; o: Oracle; cap: number };

interface Waiting {
  job: Job;
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
}

/** Worker threads running solver jobs; with no workers, jobs run in this thread. */
export class Pool {
  private readonly idle: Worker[] = [];
  private readonly queue: Waiting[] = [];
  private readonly busy = new Map<Worker, Waiting>();
  private readonly workers: Worker[] = [];

  constructor(readonly size: number) {
    for (let k = 0; k < size; k++) {
      const w = new Worker(new URL("./worker.ts", import.meta.url), { execArgv: ["--import", "tsx"] });
      w.on("message", (msg: { result?: unknown; error?: string }) => {
        const job = this.busy.get(w);
        this.busy.delete(w);
        this.idle.push(w);
        if (job) msg.error === undefined ? job.resolve(msg.result) : job.reject(new Error(msg.error));
        this.pump();
      });
      w.on("error", (e: Error) => {
        const job = this.busy.get(w);
        if (job) job.reject(e);
      });
      this.workers.push(w);
      this.idle.push(w);
    }
  }

  private pump(): void {
    while (this.idle.length > 0 && this.queue.length > 0) {
      const w = this.idle.pop() as Worker;
      const job = this.queue.shift() as Waiting;
      this.busy.set(w, job);
      w.postMessage(job.job);
    }
  }

  run<T>(job: Job, local: () => T): Promise<T> {
    if (this.size === 0) return Promise.resolve(local());
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ job, resolve: resolve as (v: unknown) => void, reject });
      this.pump();
    });
  }

  /** Searches Challenge c's next completion across the workers; best first. */
  async attempt(o: Oracle, c: number, farm: readonly number[]): Promise<Try[]> {
    if (this.size === 0) return attempt(o, c, farm);
    const results = await Promise.all(parts(o, c, farm).map((part) => this.run<Try[]>({ kind: "part", o, c, part }, () => runPart(o, c, part))));
    const all = finish(o, c, results.flat());
    return all.length ? all : [{ p: [0, 0, 0], freq: true, tape: 0, how: "", sec: Infinity, o, plain: true, order: null, manual: false }];
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}

export const pool = new Pool(isMainThread ? Number(process.env["ORACLE_WORKERS"] ?? Math.max(0, Math.min(22, Math.floor(availableParallelism() * 0.75)))) : 0);
