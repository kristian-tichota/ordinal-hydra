import Decimal from "break_eternity.js";
import { powBig } from "../magnitude";
import { OMEGA, type Ord, ZERO, add, cmp, fund, isSucc, isZero, nat, omegaPow, pred } from "../ordinal";
import { EXACT_INT, GROUPED_CUTS, type Strength, TOWER_LIMIT, bloodDrain, effRegrowth, rootNecksOrd } from "./core";
import { nonRootTerm } from "./cuts";
import { floorSum, hardy, slow, slowAt } from "./hardy";

/** Returns the Hardy index that breadth-first Chorus regrowth on ω^exp grows like. */
export function chorusLevel(exp: Ord): Ord {
  let out: Ord = ZERO;
  for (const t of exp) {
    if (!isZero(t.exp)) out = add(out, omegaPow(add(nat(2), t.exp), t.coef));
    else out = add(out, t.coef === 1 ? OMEGA : omegaPow(nat(2), t.coef - 1));
  }
  return out;
}

const CHORUS_STEPS = 600;
const CHORUS_FUND = 500;

/** Adds count copies of ω^exp to terms kept in descending order. */
export function addCanopyTerm(terms: { exp: Ord; coef: Decimal }[], exp: Ord, count: Decimal): void {
  if (count.lte(0)) return;
  for (let i = 0; i < terms.length; i++) {
    const c = cmp(terms[i].exp, exp);
    if (c === 0) {
      terms[i].coef = terms[i].coef.add(count);
      return;
    }
    if (c < 0) {
      terms.splice(i, 0, { exp, coef: count });
      return;
    }
  }
  terms.push({ exp, coef: count });
}

/** Cuts k successor necks at Chorus width w; returns the new width and the copies spawned. */
export function chorusSpawn(w: Decimal, k: Decimal, div: number): { w: Decimal; spawned: Decimal } {
  let spawned = new Decimal(0);
  if (k.lte(64) && w.lt(1e12)) {
    const kNum = k.toNumber();
    for (let i = 0; i < kNum; i++) {
      const r = w.div(div).floor();
      spawned = spawned.add(r);
      w = w.add(r).sub(1);
    }
    return { w, spawned };
  }
  let rem = k;
  while (rem.gt(0) && w.lt(4 * div)) {
    const r = w.div(div).floor();
    spawned = spawned.add(r);
    w = w.add(r).sub(1);
    rem = rem.sub(1);
  }
  if (rem.gt(0)) {
    const mult = 1 + 1 / div;
    const nextW = rem.gt(TOWER_LIMIT) || w.gt(TOWER_LIMIT) ? powBig(mult, rem).mul(w) : w.mul(powBig(mult, rem));
    spawned = spawned.add(nextW.sub(w));
    w = nextW;
  }
  return { w, spawned };
}

export function evalChorusCanopy(alpha: Ord, divisor: number, pulse: boolean, nStart: number): Strength {
  const div = divisor * (pulse ? 2 : 1);
  const terms: { exp: Ord; coef: Decimal }[] = alpha.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
  let w = new Decimal(rootNecksOrd(alpha));
  let pulseBonus = new Decimal(0);
  const finish = (): Strength => {
    let index: Ord = ZERO;
    for (const t of terms) if (!isZero(t.exp)) index = add(index, chorusLevel(t.exp));
    const out = hardy(index, w);
    return out.kind === "num" ? { kind: "num", mag: out.mag.add(nStart).add(pulseBonus) } : { ...out, approx: true };
  };
  let steps = 0;
  while (terms.length > 0 && !isZero(terms[0].exp)) {
    if (++steps > CHORUS_STEPS || !w.isFinite()) return finish();
    const top = terms[0];
    const exp = top.exp;
    const k = top.coef;
    if (isSucc(exp)) {
      terms.shift();
      const prev = pred(exp);
      if (w.lt(div)) w = w.sub(k);
      else if (w.lt(2 * div)) addCanopyTerm(terms, prev, k);
      else {
        const grown = chorusSpawn(w, k, div);
        w = grown.w;
        addCanopyTerm(terms, prev, grown.spawned);
      }
    } else {
      const r = w.div(div).floor();
      if (r.lte(0)) {
        terms.shift();
        w = w.sub(k);
      } else {
        const rNum = r.toNumber();
        if (rNum > CHORUS_FUND) return finish();
        terms.shift();
        addCanopyTerm(terms, fund(exp, rNum), k);
      }
    }
    if (pulse) pulseBonus = pulseBonus.add(k);
  }
  return { kind: "num", mag: w.add(nStart).add(pulseBonus) };
}

export function evalCanopyPulseHardy(alpha: Ord, n0: number, divisor: number): Strength {
  const div = 2 * divisor;
  const terms: { exp: Ord; coef: Decimal }[] = alpha.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
  let n = new Decimal(n0);
  let bare = new Decimal(0);
  const addTerm = (exp: Ord, count: Decimal): void => {
    if (count.lte(0)) return;
    if (isZero(exp)) bare = bare.add(count);
    else addCanopyTerm(terms, exp, count);
  };
  const finish = (): Strength => {
    for (const t of terms) {
      const r = n.div(div).floor();
      const heads = slowAt([{ exp: t.exp, coef: 1 }], r);
      const cuts = r.lt(EXACT_INT) ? nonRootTerm(t.exp, r.toNumber()) : heads.div(r.sub(1));
      n = n.add(cuts.mul(t.coef));
      bare = bare.add(heads.mul(t.coef));
    }
    return { kind: "num", mag: n.add(bare) };
  };
  while (terms.length > 0 && isZero(terms[terms.length - 1].exp)) bare = bare.add(terms.pop()!.coef);
  let steps = 0;
  while (terms.length > 0) {
    if (++steps > CHORUS_STEPS) return finish();
    const top = terms[0];
    const exp = top.exp;
    const k = top.coef;
    if (isSucc(exp)) {
      terms.shift();
      addTerm(pred(exp), floorSum(n, k, div));
      n = n.add(k);
      continue;
    }
    const r = n.div(div).floor();
    if (r.lte(0)) {
      terms.shift();
      const skip = Decimal.min(k, Math.max(1, div - n.toNumber()));
      n = n.add(skip);
      if (k.gt(skip)) addTerm(exp, k.sub(skip));
      continue;
    }
    if (r.toNumber() > CHORUS_FUND) return finish();
    terms.shift();
    if (k.gt(GROUPED_CUTS)) {
      addTerm(fund(exp, r.toNumber()), k);
      n = n.add(k);
      continue;
    }
    for (let left = k.toNumber(); left > 0; ) {
      const x = n.toNumber();
      const g = Math.min(left, div - (x % div));
      addTerm(fund(exp, Math.floor(x / div)), new Decimal(g));
      n = n.add(g);
      left -= g;
    }
  }
  return { kind: "num", mag: n.add(bare) };
}

export function evalCanopyBloodHardy(alpha: Ord, startN: number, divisor: number, pulse: boolean): Strength {
  const terms: { exp: Ord; coef: Decimal }[] = [];
  let bare = new Decimal(0);
  for (const t of alpha) {
    if (isZero(t.exp)) bare = bare.add(t.coef);
    else terms.push({ exp: t.exp, coef: new Decimal(t.coef) });
  }
  const addTerm = (exp: Ord, count: Decimal): void => {
    if (count.lte(0)) return;
    if (isZero(exp)) bare = bare.add(count);
    else addCanopyTerm(terms, exp, count);
  };
  let n = startN;
  let blows = new Decimal(startN);
  const finishConst = (r: number): Strength => {
    let sum = blows.add(bare);
    for (const t of terms) sum = sum.add(slow([{ exp: t.exp, coef: 1 }], r).add(pulse ? nonRootTerm(t.exp, r) : 0).mul(t.coef));
    return { kind: "num", mag: sum };
  };
  let guard = 0;
  while (terms.length > 0 && ++guard < 600) {
    const r = effRegrowth(n, divisor, pulse);
    const drain = bloodDrain(r);
    const net = drain - (pulse ? 1 : 0);
    if (r === 0) {
      if (!pulse) return { kind: "num", mag: blows.add(bare) };
      const top = terms[0];
      const need = Math.max(1, 2 * divisor - n);
      const take = Decimal.min(top.coef, need);
      n += take.toNumber();
      blows = blows.add(take);
      if (top.coef.gt(take)) top.coef = top.coef.sub(take);
      else terms.shift();
      continue;
    }
    if (net === 0) return finishConst(r);
    const top = terms[0];
    if (top.coef.gt(1)) top.coef = top.coef.sub(1);
    else terms.shift();
    const nextN = n - drain + (pulse ? 1 : 0);
    if (nextN <= 0) return { kind: "num", mag: blows };
    n = nextN;
    if (pulse) blows = blows.add(1);
    if (isSucc(top.exp)) addTerm(pred(top.exp), new Decimal(r));
    else addTerm(fund(top.exp, r), new Decimal(1));
  }
  return { kind: "num", mag: blows.add(bare) };
}

export function evalChorusCanopyBlood(alpha: Ord, startN: number, divisor: number, pulse: boolean): Strength {
  const terms: { exp: Ord; coef: Decimal }[] = [];
  let bare = new Decimal(0);
  let w = new Decimal(0);
  for (const t of alpha) {
    w = w.add(t.coef);
    if (isZero(t.exp)) bare = bare.add(t.coef);
    else terms.push({ exp: t.exp, coef: new Decimal(t.coef) });
  }
  const addTerm = (exp: Ord, count: Decimal): void => {
    if (count.lte(0)) return;
    if (isZero(exp)) bare = bare.add(count);
    else addCanopyTerm(terms, exp, count);
  };
  let n = startN;
  let blows = new Decimal(startN);
  let guard = 0;
  while (terms.length > 0 && ++guard < 600) {
    const r = w.gt(1e9) ? 1e9 : effRegrowth(w.toNumber(), divisor, pulse);
    const drain = bloodDrain(r);
    const net = drain - (pulse ? 1 : 0);
    if (r === 0) {
      const top = terms.shift()!;
      w = w.sub(top.coef);
      if (pulse) {
        n += top.coef.toNumber();
        blows = blows.add(top.coef);
      }
      continue;
    }
    if (net === 0 && r === 1) {
      let sum = blows.add(bare);
      for (const t of terms) sum = sum.add(slow([{ exp: t.exp, coef: 1 }], 1).add(nonRootTerm(t.exp, 1)).mul(t.coef));
      return { kind: "num", mag: sum };
    }
    const top = terms[0];
    if (top.coef.gt(1)) top.coef = top.coef.sub(1);
    else terms.shift();
    const nextN = n - drain + (pulse ? 1 : 0);
    if (nextN <= 0) return { kind: "num", mag: blows };
    n = nextN;
    if (pulse) blows = blows.add(1);
    if (isSucc(top.exp)) {
      addTerm(pred(top.exp), new Decimal(r));
      w = w.add(r - 1);
    } else {
      addTerm(fund(top.exp, r), new Decimal(1));
    }
  }
  return { kind: "num", mag: blows.add(bare) };
}
