import type { Style } from "../../../src/config";
import { type State, serialize } from "../../../src/game/state";
import type { Build } from "../arena";
import { listId } from "../loadouts";
import type { Seed } from "../player";
import type { Goal } from "./goal";
import { type Batch, Host, type Job, type Reply } from "./host";
import { type Pool, pool } from "./pool";

/** Weight of the latest round in the running cost of a copy kind. */
const COST_RATE = 0.2;
/** Fewest Arena builds worth spreading over worker threads. */
const MIN_DUELS = 8;

let nextId = 1;
const drops: number[][] = [];
/** Running milliseconds per until call, by the Challenge a copy plays (0 for the main run). */
const costs = new Map<number, number>();

/** A forked player held by a fleet, in a worker thread or in-process. */
export class Copy {
  challenge = 0;
  lane = -1;

  constructor(
    private readonly fleet: Fleet,
    readonly id: number,
    readonly kind: number,
  ) {}

  /** Plays until the goal holds or end; returns when it held, or Infinity, exactly as Player.until. */
  until(goal: Goal, end: number): number {
    return this.fleet.until(this, goal, end);
  }

  /** Returns what a fork of this copy starts from. */
  seed(): Seed {
    return this.fleet.round([this], [{ op: "seed", id: this.id }])[0] as Seed;
  }
}

interface Ahead {
  goal: Goal;
  end: number;
  at: number;
}

function sameGoal(a: Goal, b: Goal): boolean {
  return a.kind === "boost" ? b.kind === "boost" && a.boosts === b.boosts && a.capped === b.capped : b.kind === "complete" && a.c === b.c && a.done === b.done;
}

const weight = (copy: Copy): number => costs.get(copy.kind) ?? 1;

/** Returns whether each build wins an opponent's next tier, tried on worker threads; null when they are off or the list is short. */
export function duels(s: State, style: Style, builds: readonly Build[]): boolean[] | null {
  const p = pool();
  if (!p || builds.length < MIN_DUELS) return null;
  const state = serialize(s);
  const batches: (Batch | null)[] = Array.from({ length: Math.min(p.size, builds.length) }, (_, i) => ({ drop: (drops[i] ?? []).splice(0), jobs: [{ op: "duel", state, style, builds: builds.filter((_, k) => k % p.size === i) }] }));
  const out = p.run(batches);
  return builds.map((_, k) => (out[k % p.size]!.replies[0] as boolean[])[Math.floor(k / p.size)]);
}

/** Forked players that advance in rounds: run ahead together on worker threads when a pool is up, one by one otherwise. */
export class Fleet {
  private readonly pool: Pool | null = pool();
  private readonly host: Host | null = this.pool ? null : new Host();
  private readonly copies: Copy[] = [];
  private readonly sprouts: { copy: Copy; job: Job }[] = [];
  private readonly ahead = new Map<Copy, Ahead>();
  private readonly spoiled = new Set<Copy>();

  /** Forks a player from a seed, optionally inside Challenge c with a build or with a main build equipped. */
  add(seed: Seed, c = 0, list?: readonly number[], equip?: readonly number[]): Copy {
    const copy = new Copy(this, nextId++, c);
    this.copies.push(copy);
    this.sprouts.push({ copy, job: { op: "sprout", id: copy.id, seed, c, list: list ? listId(list) : -1, equip: equip ? listId(equip) : -1 } });
    return copy;
  }

  /** Creates the copies added since the last round, which sets their Challenge. */
  settle(): void {
    if (this.sprouts.length > 0) this.round([], []);
  }

  /** Plays copies to their goals in one parallel round; each result waits for the matching until call. */
  prefetch(jobs: readonly { copy: Copy; goal: Goal; end: number }[]): void {
    if (!this.pool) return;
    for (const copy of this.ahead.keys()) this.spoiled.add(copy);
    this.ahead.clear();
    const replies = this.round(
      jobs.map((j) => j.copy),
      jobs.map((j): Job => ({ op: "until", id: j.copy.id, goal: j.goal, end: j.end })),
    );
    jobs.forEach((j, k) => this.ahead.set(j.copy, { goal: j.goal, end: j.end, at: replies[k] as number }));
  }

  until(copy: Copy, goal: Goal, end: number): number {
    if (this.spoiled.has(copy)) throw new Error(`forked player ${copy.id} played ahead without its result being used`);
    const pre = this.ahead.get(copy);
    if (pre) {
      if (pre.end !== end || !sameGoal(pre.goal, goal)) throw new Error(`forked player ${copy.id} played ahead to another goal`);
      this.ahead.delete(copy);
      return pre.at;
    }
    return this.round([copy], [{ op: "until", id: copy.id, goal, end }])[0] as number;
  }

  /** Runs pending sprouts and then the jobs, grouped by lane; returns the jobs' replies in order. */
  round(owners: readonly Copy[], jobs: readonly Job[]): Reply[] {
    const sprouts = this.sprouts.splice(0);
    if (this.host) {
      const replies = this.host.run({ drop: [], jobs: [...sprouts.map((x) => x.job), ...jobs] });
      sprouts.forEach((x, k) => (x.copy.challenge = replies[k] as number));
      return replies.slice(sprouts.length);
    }
    const pool = this.pool as Pool;
    this.place(pool.size, sprouts.map((x) => x.copy));
    const batches: (Batch | null)[] = Array.from({ length: pool.size }, () => null);
    const lane = (i: number): Batch => (batches[i] ??= { drop: (drops[i] ?? []).splice(0), jobs: [] });
    const slots: { lane: number; k: number }[] = [];
    for (const x of sprouts) lane(x.copy.lane).jobs.push(x.job);
    owners.forEach((copy, k) => {
      const b = lane(copy.lane);
      slots.push({ lane: copy.lane, k: b.jobs.length });
      b.jobs.push(jobs[k]);
    });
    const out = pool.run(batches);
    const taken = new Array<number>(pool.size).fill(0);
    for (const x of sprouts) x.copy.challenge = out[x.copy.lane]!.replies[taken[x.copy.lane]++] as number;
    owners.forEach((copy, k) => {
      const at = slots[k];
      if (jobs[k].op === "until") costs.set(copy.kind, (1 - COST_RATE) * weight(copy) + COST_RATE * out[at.lane]!.ms[at.k]);
    });
    return slots.map((at) => out[at.lane]!.replies[at.k]);
  }

  /** Gives new copies lanes, heaviest first onto the lightest lane, so no lane waits on two slow copies. */
  private place(size: number, fresh: readonly Copy[]): void {
    const load = new Array<number>(size).fill(0);
    for (const copy of this.copies) if (copy.lane >= 0) load[copy.lane] += weight(copy);
    for (const copy of [...fresh].sort((a, b) => weight(b) - weight(a))) {
      let best = 0;
      for (let i = 1; i < size; i++) if (load[i] < load[best]) best = i;
      copy.lane = best;
      load[best] += weight(copy);
    }
  }

  /** Forgets every copy; worker threads drop them with their next batch. */
  close(): void {
    if (this.host) this.host.run({ drop: this.copies.map((copy) => copy.id), jobs: [] });
    else for (const copy of this.copies) if (copy.lane >= 0) (drops[copy.lane] ??= []).push(copy.id);
    this.copies.length = 0;
    this.sprouts.length = 0;
    this.ahead.clear();
  }
}
