import { type MessagePort, workerData } from "node:worker_threads";
import { type Batch, Host } from "./host";

const { port, flags, lane } = workerData as { port: MessagePort; flags: Int32Array; lane: number };
const host = new Host();

port.on("message", (batch: Batch) => {
  let reply: object;
  try {
    const ms: number[] = [];
    reply = { replies: host.run(batch, ms), ms };
  } catch (e) {
    reply = { error: e instanceof Error ? (e.stack ?? e.message) : String(e) };
  }
  port.postMessage(reply);
  Atomics.store(flags, lane, 1);
  Atomics.notify(flags, lane);
});
