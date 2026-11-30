import type { Style } from "../../../src/config";
import { deserialize } from "../../../src/game/state";
import { type Build, wins } from "../arena";
import { listAt } from "../loadouts";
import { Player, type Seed } from "../player";
import { type Goal, reached } from "./goal";

export type Job =
  | { op: "sprout"; id: number; seed: Seed; c: number; list: number; equip: number }
  | { op: "until"; id: number; goal: Goal; end: number }
  | { op: "seed"; id: number }
  | { op: "duel"; state: string; style: Style; builds: Build[] };

/** One lane's work for a round: copies to forget, then jobs in order. */
export interface Batch {
  drop: number[];
  jobs: Job[];
}

export type Reply = number | Seed | boolean[];

/** Holds forked players by id and runs jobs on them, in a worker thread or in-process. */
export class Host {
  private readonly copies = new Map<number, Player>();

  /** Drops copies and runs jobs in order; with ms, also records each job's milliseconds. */
  run(batch: Batch, ms?: number[]): Reply[] {
    for (const id of batch.drop) this.copies.delete(id);
    return batch.jobs.map((j) => {
      const start = performance.now();
      const reply = this.job(j);
      ms?.push(performance.now() - start);
      return reply;
    });
  }

  private job(j: Job): Reply {
    if (j.op === "duel") {
      const s = deserialize(j.state);
      return j.builds.map((b) => wins(s, j.style, b));
    }
    if (j.op === "sprout") {
      const p = Player.sprout(j.seed, j.c, j.list < 0 ? undefined : listAt(j.list));
      if (j.equip >= 0) {
        p.loadout.main = listAt(j.equip);
        p.loadout.equip(p.s, 0);
      }
      this.copies.set(j.id, p);
      return p.s.challenge;
    }
    const p = this.copies.get(j.id);
    if (!p) throw new Error(`no forked player ${j.id}`);
    if (j.op === "seed") return p.seed();
    const goal = j.goal;
    return p.until((s) => reached(goal, s), j.end);
  }
}
