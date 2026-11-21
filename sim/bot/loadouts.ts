import { buyUpgrade, refund } from "../../src/game/actions";
import { has } from "../../src/game/rules";
import type { State } from "../../src/game/state";

const FREE = [4, 8, 12];
const MAIN = [...FREE, 2, 3, 1, 6, 5, 7, 11];
const BASE_NINE = [...FREE, 1, 5, 9, 3, 7, 11, 15, 2, 6, 13];
const BASE_FIVE = [...FREE, 2, 6, 10, 3, 7, 11, 15, 1, 5, 9, 13];
const DRAIN = [...FREE, 2, 6, 10, 14, 3, 7, 11, 15, 1, 5, 9, 13];
const ALL_AT_ONCE = [...FREE, 2, 6, 10, 14, 1, 5, 3, 7, 11, 15, 9, 13];

const FOR_CHALLENGE: Record<number, readonly number[]> = { 3: BASE_NINE, 4: BASE_FIVE, 5: BASE_NINE, 6: DRAIN, 7: ALL_AT_ONCE };
const NEEDS: Record<number, readonly number[]> = { 3: [9], 4: [10], 5: [9], 6: [14], 7: [14, 5, 7] };

/** Holds the Booster upgrade priority list a player follows for the current goal. */
export class Loadout {
  private list: readonly number[] = MAIN;

  /** Refunds and rebuys for the given Challenge, or the main run when c is 0. */
  equip(s: State, c: number): void {
    this.list = FOR_CHALLENGE[c] ?? MAIN;
    refund(s);
    this.buy(s);
  }

  buy(s: State): void {
    for (const u of this.list) buyUpgrade(s, u);
  }

  /** Whether the equipped upgrades make the Challenge worth trying. */
  ready(s: State, c: number): boolean {
    return (NEEDS[c] ?? []).every((u) => has(s, u));
  }
}
