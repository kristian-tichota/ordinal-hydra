import { ORACLE, ORACLE_UPGRADES, REPLAYS } from "../../config";
import { type X, cmp } from "../../math/extended";
import { ceiling } from "../../math/tape";
import type { Oracle } from "../state";
import { reach, topLabel } from "./machine";
import { haltTape, restartRun } from "./run";

/** Ω₁ speed factor and Frequency terms of the machine, before or after the Limit. */
export interface Effects {
  readonly speed: number;
  readonly freqMult: number;
  readonly freqGrowth: number;
}

const CACHE = new Map<number, Effects>();

/** Returns the machine's effects with every replay completion. */
export function effects(o: Oracle): Effects {
  let key = 0;
  for (const n of o.replays) key = key * 4 + Math.min(3, n);
  key = key * 2 + (o.limit ? 1 : 0);
  let fx = CACHE.get(key);
  if (!fx) {
    const post = o.limit;
    fx = { speed: (post ? ORACLE.limitSpeed : 1) * replaySpeed(o), freqMult: post ? ORACLE.limitMult : ORACLE.freqMult, freqGrowth: post ? ORACLE.limitGrowth : ORACLE.tutorialGrowth };
    CACHE.set(key, fx);
  }
  return fx;
}

/** Returns the Ω₁ speed factor every replay completion grants together. */
export function replaySpeed(o: Oracle): number {
  let m = 1;
  REPLAYS.forEach((r, i) => {
    for (let k = 0; k < Math.min(o.replays[i] ?? 0, r.speed.length); k++) m *= r.speed[k];
  });
  return m;
}

/** True when upgrade i is affordable outside a replay. */
export function canBuyUpgrade(o: Oracle, i: number): boolean {
  return o.active && o.limit && !o.closed && o.replay === 0 && !o.owned[i] && o.states >= (ORACLE_UPGRADES[i]?.cost ?? Infinity);
}

export function buyUpgrade(o: Oracle, i: number): boolean {
  if (!canBuyUpgrade(o, i)) return false;
  o.states -= ORACLE_UPGRADES[i].cost;
  o.owned[i] = true;
  return true;
}

export function spentStates(o: Oracle): number {
  return ORACLE_UPGRADES.reduce((n, u, i) => n + (o.owned[i] ? u.cost : 0), 0);
}

export function canRefund(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && o.replay === 0 && spentStates(o) > 0;
}

/** Returns every upgrade's States and restarts the run. */
export function refund(o: Oracle): boolean {
  if (!canRefund(o)) return false;
  o.states += spentStates(o);
  o.owned = o.owned.map(() => false);
  restartRun(o);
  return true;
}

/** Returns the subscript the next Halt needs: a tape ceiling rising every two Halts. */
export function haltNeed(o: Oracle): X {
  return ceiling(haltTape(o.halts));
}

/** Returns the States a Halt grants: one plus one per ceiling reached. */
export function haltGain(o: Oracle): number {
  return 1 + reach(o);
}

export function canHalt(o: Oracle): boolean {
  return o.active && o.limit && !o.closed && cmp(topLabel(o), haltNeed(o)) >= 0;
}

/** Halts the machine: grants States and restarts the run. */
export function halt(o: Oracle): boolean {
  if (!canHalt(o)) return false;
  o.states += haltGain(o);
  o.halts++;
  restartRun(o);
  return true;
}
