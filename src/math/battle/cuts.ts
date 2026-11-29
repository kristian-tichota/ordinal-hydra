import Decimal from "break_eternity.js";
import { powBig } from "../magnitude";
import { type Ord, fund, isSucc, isZero, pred } from "../ordinal";
import { BLOOD_CAP, CUT_WALK, EXACT_INT, dropTail } from "./core";
import { slow } from "./hardy";

/** Returns the non-bare cuts that clear one neck ω^exp under constant regrowth r. */
export function nonRootTerm(exp: Ord, r: number): Decimal {
  if (isZero(exp)) return new Decimal(0);
  if (r === 0) return new Decimal(1);
  if (r > 1) {
    const heads = slow([{ exp, coef: 1 }], r);
    if (heads.gt(EXACT_INT)) return heads.sub(1).div(r - 1).floor();
  }
  let total = new Decimal(0);
  let mult = new Decimal(1);
  let cur = exp;
  for (let steps = 0; !isZero(cur); steps++) {
    if (steps > CUT_WALK) {
      const rest = r === 1 ? new Decimal(steps) : slow([{ exp: cur, coef: 1 }], r).sub(1).div(r - 1).floor();
      return total.add(mult.mul(rest));
    }
    if (isSucc(cur)) {
      const k = cur[cur.length - 1].coef;
      if (r === 1) total = total.add(mult.mul(k));
      else {
        const grow = powBig(r, k);
        total = total.add(mult.mul(grow.sub(1).div(r - 1)));
        mult = mult.mul(grow);
      }
      cur = dropTail(cur, k);
    } else {
      total = total.add(mult);
      cur = fund(cur, r);
    }
  }
  return total;
}

export function nonRootCuts(alpha: Ord, r: number): Decimal {
  let total = new Decimal(0);
  for (const t of alpha) if (!isZero(t.exp)) total = total.add(nonRootTerm(t.exp, r).mul(t.coef));
  return total;
}

function firstDiveCuts(exp: Ord, r: number, limit = 256): number {
  let cur = exp;
  let cuts = 1;
  while (!isZero(cur) && cuts < limit) {
    if (isSucc(cur)) {
      cur = pred(cur);
      if (!isZero(cur)) cuts++;
    } else {
      cur = fund(cur, r);
      cuts++;
    }
  }
  return cuts;
}

export interface BloodRun {
  n: number;
  count: Decimal;
  collapsed: boolean;
}

/** Cuts k copies of ω^exp under constant regrowth and Blood-Price until a fatal dive. */
export function bloodTerm(run: BloodRun, exp: Ord, k: number, r: number, drain: number, heal: number): void {
  if (isZero(exp)) {
    run.n = Math.min(BLOOD_CAP, run.n + k);
    run.count = run.count.add(k);
    return;
  }
  const net = drain - heal;
  const gain = slow([{ exp, coef: 1 }], r);
  const cuts = nonRootTerm(exp, r);
  const step = gain.add(cuts.mul(heal - drain)).toNumber();
  for (let j = 0; j < k; j++) {
    if (firstDiveCuts(exp, r, Math.min(256, Math.ceil(run.n / net))) * net >= run.n) {
      run.count = run.count.add(heal * Math.floor((run.n - 1) / net));
      run.collapsed = true;
      return;
    }
    run.count = run.count.add(gain).add(cuts.mul(heal));
    run.n = Math.min(BLOOD_CAP, run.n + step);
    if (j >= 64 && step >= 0) {
      run.count = run.count.add(gain.add(cuts.mul(heal)).mul(k - j - 1));
      run.n = Math.min(BLOOD_CAP, run.n + step * (k - j - 1));
      return;
    }
  }
}

/** Plays one Torch neck ω^exp from counter n under constant regrowth and Blood-Price. */
export function bloodTorch(exp: Ord, n: number, r: number, drain: number, heal: number): BloodRun {
  const sub: BloodRun = { n, count: new Decimal(0), collapsed: false };
  for (let m = exp.length - 1; m >= 0 && !sub.collapsed; m--) bloodTerm(sub, exp[m].exp, exp[m].coef, r, drain, heal);
  return sub;
}

/** Returns the successor steps a Torch neck ω^exp takes before its first limit step. */
function torchLead(exp: Ord): number {
  const last = exp[exp.length - 1];
  return last && isZero(last.exp) ? last.coef : 0;
}

/** Returns the +1 steps of one Torch neck ω^exp, its last bare head included. */
function torchGain(exp: Ord, r: number): Decimal {
  if (r === 0) {
    const lead = torchLead(exp);
    return new Decimal(lead + (exp.length === (lead > 0 ? 1 : 0) ? 1 : 0));
  }
  return slow(exp, r).add(1);
}

/** Returns the limit steps of the Torch necks of alpha under constant regrowth r. */
export function torchLimitCuts(alpha: Ord, r: number): Decimal {
  let total = new Decimal(0);
  for (const t of alpha) {
    if (isZero(t.exp)) continue;
    const one = r === 0 ? new Decimal(dropTail(t.exp, torchLead(t.exp)).length > 0 ? 1 : 0) : nonRootCuts(t.exp, r);
    total = total.add(one.mul(t.coef));
  }
  return total;
}

/** Returns the +1 steps and heals of the Torch necks of alpha. */
export function torchSum(alpha: Ord, r: number, heal: number): Decimal {
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add((isZero(t.exp) ? new Decimal(1) : torchGain(t.exp, r)).mul(t.coef));
  return heal > 0 ? sum.add(torchLimitCuts(alpha, r).mul(heal)) : sum;
}
