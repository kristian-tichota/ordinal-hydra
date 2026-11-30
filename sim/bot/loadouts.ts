import { UPGRADES } from "../../src/config";
import { buyUpgrade, refund } from "../../src/game/actions";
import { has } from "../../src/game/rules";
import type { State } from "../../src/game/state";

const FREE = [4, 8, 12];
const ORD_RESETS = [9, 10];
const COLUMNS = [
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
];

/** Returns the upgrades of a build given as column depths "abc". */
export function build(depths: string): readonly number[] {
  const [a, b, c] = [...depths].map(Number);
  return [...FREE, ...COLUMNS[1].slice(0, b), ...COLUMNS[2].slice(0, c), ...COLUMNS[0].slice(0, a)];
}

const MAIN_KEY = "123";

const MAIN_DEPTHS = [0, 1, 2].flatMap((a) => [1, 2].flatMap((b) => [1, 2, 3, 4].map((c) => `${a}${b}${c}`)));
const BUILT = new Map(MAIN_DEPTHS.map((d) => [d, build(d)]));

/** Returns main-run builds that differ from the given one in at most one column. */
export function nearBuilds(list: readonly number[]): readonly (readonly number[])[] {
  const depths = [...BUILT].find(([, l]) => l === list)?.[0] ?? MAIN_KEY;
  const near = new Set([depths]);
  for (let i = 0; i < 3; i++) for (let d = 0; d <= 4; d++) near.add(depths.slice(0, i) + String(d) + depths.slice(i + 1));
  return [...near].filter((d) => BUILT.has(d)).map((d) => BUILT.get(d) as readonly number[]);
}

/** Guide builds per Challenge, the Sluggish Milestone budget builds first. */
export const CHALLENGE_BUILDS: Readonly<Record<number, readonly (readonly number[])[]>> = Object.fromEntries(
  Object.entries({
    1: ["200", "202", "222", "123"],
    2: ["120", "113", "123", "133"],
    3: ["120", "310", "313", "323", "423", "424"],
    4: ["120", "130", "133", "233", "134", "234"],
    5: ["120", "310", "323", "423", "424"],
    6: ["120", "240", "243", "244"],
    7: ["120", "243", "244", "344"],
    8: ["000"],
  }).map(([c, list]) => [c, list.map(build)]),
);

const LISTS: readonly (readonly number[])[] = [...BUILT.values(), ...Object.values(CHALLENGE_BUILDS).flat()];

/** Returns the index of a known build, so a worker thread finds the same list. */
export function listId(list: readonly number[]): number {
  const i = LISTS.indexOf(list);
  if (i < 0) throw new Error(`unknown build ${list.join(",")}`);
  return i;
}

export function listAt(i: number): readonly number[] {
  return LISTS[i];
}

/** Holds the Booster upgrade priority list a player follows for the current goal. */
export class Loadout {
  private list: readonly number[] = BUILT.get(MAIN_KEY) as readonly number[];
  main: readonly number[] = this.list;

  /** Refunds and rebuys a list, by default the Challenge c build or the main run. */
  equip(s: State, c: number, list?: readonly number[]): void {
    this.list = list ?? (c > 0 ? (CHALLENGE_BUILDS[c]?.at(-1) ?? this.main) : this.main);
    refund(s);
    this.buy(s);
  }

  buy(s: State): void {
    for (const u of this.list) buyUpgrade(s, u);
  }

  /** Buys every upgrade except those that reset the ordinal or the base. */
  bulk(s: State): void {
    for (let u = 1; u <= UPGRADES.length; u++) if (!ORD_RESETS.includes(u)) buyUpgrade(s, u);
  }

  /** Whether every upgrade of the equipped list but the free ones is owned. */
  ready(s: State): boolean {
    return this.list.every((u) => FREE.includes(u) || has(s, u));
  }
}
