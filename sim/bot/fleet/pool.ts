import { availableParallelism } from "node:os";
import { MessageChannel, type MessagePort, Worker, isMainThread, receiveMessageOnPort } from "node:worker_threads";
import type { Batch, Reply } from "./host";

/** Milliseconds a lane may take on one batch before the pool gives up on it. */
const TIMEOUT_MS = 30 * 60_000;
/** Default worker count: lookahead waits on its slowest copy, so more lanes stop paying off around here. */
const MAX_WORKERS = 12;

interface Lane {
  worker: Worker;
  port: MessagePort;
}

/** A lane's replies to a batch, with each job's milliseconds. */
export interface Done {
  replies: Reply[];
  ms: number[];
}

/** Worker threads that each host forked players, driven by blocking calls from the bot loop. */
export class Pool {
  private readonly lanes: Lane[];
  private readonly flags: Int32Array;

  constructor(readonly size: number) {
    this.flags = new Int32Array(new SharedArrayBuffer(4 * size));
    this.lanes = Array.from({ length: size }, (_, lane) => {
      const { port1, port2 } = new MessageChannel();
      const worker = new Worker(new URL("./worker.ts", import.meta.url), { workerData: { port: port2, flags: this.flags, lane }, transferList: [port2], execArgv: ["--import", "tsx"] });
      worker.unref();
      port1.unref();
      return { worker, port: port1 };
    });
  }

  /** Sends each lane its batch and blocks until every lane replies; a null batch skips the lane. */
  run(batches: readonly (Batch | null)[]): (Done | null)[] {
    batches.forEach((b, i) => b && this.lanes[i].port.postMessage(b));
    return batches.map((b, i) => (b ? this.reply(i) : null));
  }

  private reply(i: number): Done {
    const start = Date.now();
    while (Atomics.load(this.flags, i) === 0) {
      if (Atomics.wait(this.flags, i, 0, TIMEOUT_MS) === "timed-out" && Date.now() - start >= TIMEOUT_MS) throw new Error(`fleet lane ${i} timed out`);
    }
    Atomics.store(this.flags, i, 0);
    let got = receiveMessageOnPort(this.lanes[i].port);
    while (!got) got = receiveMessageOnPort(this.lanes[i].port);
    const msg = got.message as Partial<Done> & { error?: string };
    if (msg.error !== undefined || !msg.replies || !msg.ms) throw new Error(`fleet lane ${i}: ${msg.error}`);
    return { replies: msg.replies, ms: msg.ms };
  }
}

let shared: Pool | null | undefined;

/** Returns the worker count: SIM_WORKERS when set, else one per core but one up to MAX_WORKERS; 0 under vitest or off the main thread. */
function workerCount(): number {
  if (!isMainThread || process.env["VITEST"]) return 0;
  const set = process.env["SIM_WORKERS"];
  if (set !== undefined && set !== "") return Math.max(0, Math.floor(Number(set)) || 0);
  return Math.max(0, Math.min(MAX_WORKERS, availableParallelism() - 1));
}

/** Returns the shared pool, started on first use, or null to keep forked players in-process. */
export function pool(): Pool | null {
  if (shared === undefined) {
    const n = workerCount();
    shared = n > 0 ? new Pool(n) : null;
  }
  return shared;
}
