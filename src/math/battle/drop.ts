import Decimal from "break_eternity.js";
import { type Ord, cmp, finiteValue, fund, isSucc, isZero, pred } from "../ordinal";
import { BLOOD_CAP, COPIES_CAP, type Battle, type CanopyTerm, type DuelLevel, EXACT_LIMIT, type Fighter, GROUPED_CUTS, type Rules, type Strength, TORCH_COPIES, UNKNOWN, bloodDrain, dropCopies, effRegrowth, rootNecksOrd } from "./core";
import { addCanopyTerm, chorusLevel, chorusSpawn } from "./canopy";
import { chorusDepthRange } from "./chorus";
import { type BloodRun, bloodTerm, bloodTorch, nonRootCuts, torchLimitCuts, torchSum } from "./cuts";
import { evalHardySegment, floorSum, slow, slowAt } from "./hardy";
import { advanceStrength, capStrength, maxStrength } from "./strength";
import { counter, floorOf, settle } from "./blow";
import { strike, tally } from "./strike";

/** Returns rest after a fresh Lull neck: the counter rests at n₀ and the gain banks. */
function freshDrop(b: Battle, f: Fighter, rest: Ord, floor: Decimal | undefined, gain: Decimal): Battle {
  return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain, mark: null, floor, exactCount: b.exactCount };
}

/** Returns rest at counter n, settled once a Lull neck is gone. */
function keptDrop(b: Battle, rules: Rules, f: Fighter, rest: Ord, floor: Decimal | undefined, n: Decimal, gain: Decimal): Battle {
  const next: Battle = { ord: rest, n, regrew: 0, gain, mark: b.mark, floor, exactCount: b.exactCount };
  return rules.lull ? settle(next, f.n0) : next;
}

/** Cuts k copies of the rightmost term; returns null on Blood-Price collapse. */
export function evalDrop(b: Battle, rules: Rules, f: Fighter, k: number, cap?: Strength): Battle | null {
  const i = b.ord.length - 1;
  const t = b.ord[i];
  const take = Math.min(k, t.coef);
  if (take <= 0) return b;
  if (isZero(t.exp)) return strike(b, rules, f, take);
  const rest = dropCopies(b.ord, i, take);
  const gone: Ord = [{ exp: t.exp, coef: take }];
  const floor = floorOf(b, rules, f);
  const lullFresh = Boolean(rules.lull && !b.mark);
  const at = counter(b, rules, f);

  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
    const heal = f.pulse ? 1 : 0;
    const drain = rules.blood ? bloodDrain(r) : 0;
    const net = drain - heal;
    if (rules.blood && net > 0) {
      if (!at.isFinite() || at.gt(BLOOD_CAP)) return null;
      const run: BloodRun = { n: at.toNumber(), count: at, collapsed: false };
      if (!rules.torch) {
        if (lullFresh) {
          const one: BloodRun = { n: f.n0, count: new Decimal(0), collapsed: false };
          bloodTerm(one, t.exp, 1, r, drain, heal);
          if (one.collapsed) return null;
          return freshDrop(b, f, rest, floor, b.gain.add(one.count.mul(take)));
        }
        bloodTerm(run, t.exp, take, r, drain, heal);
        if (run.collapsed) return null;
      } else {
        for (let j = 0; j < Math.min(take, TORCH_COPIES); j++) {
          const sub = bloodTorch(t.exp, lullFresh ? f.n0 : run.n, r, drain, heal);
          if (sub.collapsed) return null;
          run.count = run.count.add(sub.count).add(1);
          if (!lullFresh) run.n = Math.min(BLOOD_CAP, sub.n + 1);
        }
        if (take > TORCH_COPIES) return null;
      }
      if (lullFresh) return freshDrop(b, f, rest, floor, b.gain.add(run.count.sub(f.n0)));
      return keptDrop(b, rules, f, rest, floor, new Decimal(run.n), b.gain.add(run.count.sub(run.n)));
    }
    const cuts = rules.torch ? torchLimitCuts(gone, r) : nonRootCuts(gone, r);
    const delta = rules.torch ? torchSum(gone, r, heal) : slow(gone, r).add(f.pulse ? cuts : 0);
    if (lullFresh) return freshDrop(b, f, rest, floor, b.gain.add(delta));
    const drained = drain > 0 ? cuts.mul(drain) : new Decimal(0);
    return keptDrop(b, rules, f, rest, floor, b.n.add(delta).sub(drained), b.gain.add(drained));
  }

  if (f.regrowth.kind === "chorus") {
    const bg = rootNecksOrd(rest);
    if (rules.blood) {
      const rMax = effRegrowth(bg + take, f.divisor, f.pulse);
      if (bloodDrain(rMax) > (f.pulse ? 1 : 0)) {
        let cur = b;
        for (let step = 0; step < 512 && cur.ord.length > 0 && !cur.collapsed; step++) {
          cur = strike(cur, rules, f, 1);
          if (cmp(cur.ord, rest) === 0) return { ...cur, regrew: 0, floor };
        }
        return null;
      }
    }
    const delta = chorusDepthRange(t.exp, bg, take, f.divisor, f.pulse, Boolean(rules.torch));
    if (lullFresh) return freshDrop(b, f, rest, floor, b.gain.add(delta));
    return keptDrop(b, rules, f, rest, floor, b.n.add(delta), b.gain);
  }

  if (lullFresh) {
    const one = evalHardySegment([{ exp: t.exp, coef: 1 }], new Decimal(f.n0), rules, f);
    if (one.collapsed) return null;
    if (one.res.kind === "num") {
      const per = one.res.mag.add(one.drained).sub(f.n0);
      return freshDrop(b, f, rest, floor, b.gain.add(per.mul(take)));
    }
    return { ord: rest, n: UNKNOWN, regrew: 0, gain: UNKNOWN, mark: null, floor, exactCount: capStrength(maxStrength(b.exactCount, one.res), cap) };
  }

  if (at.isFinite()) {
    const ev = evalHardySegment(gone, at, rules, f);
    if (ev.collapsed) return null;
    if (ev.res.kind === "num") return keptDrop(b, rules, f, rest, floor, ev.res.mag, b.gain.add(ev.drained));
    return { ord: rest, n: UNKNOWN, regrew: 0, gain: b.gain.add(ev.drained), mark: b.mark, floor, exactCount: capStrength(maxStrength(b.exactCount, ev.res), cap) };
  }

  if (rules.blood && !f.pulse && finiteValue(t.exp) === null) return null;
  const prevS = tally(rules, f, b) ?? undefined;
  const exactCount = advanceStrength(prevS, gone, cap, new Decimal(f.n0));
  return { ord: rest, n: UNKNOWN, regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount };
}

function syncCanopyOrd(terms: readonly CanopyTerm[]): Ord {
  return terms.map((t) => ({ exp: t.exp, coef: Math.max(1, Math.min(EXACT_LIMIT, t.coef.toNumber())) }));
}

export function initCanopyTerms(b: Battle): CanopyTerm[] {
  return b.canopy ? b.canopy.map((t) => ({ exp: t.exp, coef: t.coef })) : b.ord.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
}

function canopyTotalW(terms: readonly CanopyTerm[]): Decimal {
  let w = new Decimal(0);
  for (const t of terms) w = w.add(t.coef);
  return w;
}

/** Cuts take copies of the tallest canopy term; returns null if finer cuts apply. */
/** Removes count copies of the top canopy term. */
function cutTop(terms: CanopyTerm[], count: Decimal | number): void {
  const top = terms[0];
  if (top.coef.gt(count)) terms[0] = { exp: top.exp, coef: top.coef.sub(count) };
  else terms.shift();
}

/** Returns the canopy battle on terms at counter n. */
function canopyAt(b: Battle, terms: CanopyTerm[], floor: Decimal | undefined, n: Decimal, regrew: number, gain: Decimal, exactCount = b.exactCount): Battle {
  return { ord: syncCanopyOrd(terms), canopy: terms, n, regrew, gain, mark: b.mark, floor, exactCount };
}

/** Returns the battle collapsed by Blood-Price. */
function collapsedAt(b: Battle, floor: Decimal | undefined): Battle {
  return { ord: [], canopy: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(b.n), mark: null, collapsed: true, floor, exactCount: b.exactCount };
}

/** Cuts k copies of the successor neck on top of the canopy; returns null if finer cuts apply. */
function cutCanopySucc(b: Battle, rules: Rules, f: Fighter, terms: CanopyTerm[], k: Decimal, floor: Decimal | undefined, cap?: Strength): Battle | null {
  const top = terms[0];
  const heal = f.pulse ? 1 : 0;
  const div = f.divisor * (f.pulse ? 2 : 1);
  const prevExp = pred(top.exp);
  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
    const drain = rules.blood ? bloodDrain(r) : 0;
    const net = drain - heal;
    if (rules.blood && net > 0) {
      if (k.gt(1) && k.mul(net).gte(b.n)) return null;
      if (k.eq(1) && b.n.sub(net).lte(0)) return collapsedAt(b, floor);
    }
    cutTop(terms, k);
    addCanopyTerm(terms, prevExp, k.mul(r));
    const nextN = rules.blood ? b.n.sub(k.mul(net)) : f.pulse ? b.n.add(k) : b.n;
    const nextGain = rules.blood ? b.gain.add(k.mul(drain)) : b.gain;
    return canopyAt(b, terms, floor, nextN, k.eq(1) ? r : 0, nextGain);
  }

  if (f.regrowth.kind === "chorus") {
    const w0 = canopyTotalW(terms);
    if (rules.blood) {
      const r = w0.gt(1e9) ? 1e9 : effRegrowth(w0.toNumber(), f.divisor, f.pulse);
      const drain = bloodDrain(r);
      const net = drain - heal;
      if (k.gt(1) && !(net === 0 && r <= 1)) return null;
      if (k.eq(1)) {
        const nextN = b.n.sub(drain).add(heal);
        if (nextN.lte(0)) return collapsedAt(b, floor);
        cutTop(terms, 1);
        addCanopyTerm(terms, prevExp, new Decimal(r));
        return canopyAt(b, terms, floor, nextN, r, b.gain.add(drain));
      }
    }
    const { w, spawned } = w0.lt(div) ? { w: w0, spawned: new Decimal(0) } : w0.lt(2 * div) ? { w: w0, spawned: k } : chorusSpawn(w0, k, div);
    cutTop(terms, k);
    let exactCount = b.exactCount;
    if (!spawned.isFinite() || !w.isFinite()) {
      addCanopyTerm(terms, prevExp, Decimal.fromComponents(1, 2, 100));
      exactCount = advanceStrength(tally(rules, f, b) ?? exactCount, chorusLevel(top.exp), cap, w0.isFinite() ? w0 : new Decimal(f.n0));
    } else addCanopyTerm(terms, prevExp, spawned);
    const nextN = f.pulse && b.n.isFinite() ? b.n.add(k) : b.n;
    return canopyAt(b, terms, floor, nextN, k.eq(1) ? Math.min(COPIES_CAP, spawned.toNumber()) : 0, b.gain, exactCount);
  }

  if (rules.blood) {
    const r = b.n.gt(BLOOD_CAP) ? BLOOD_CAP : effRegrowth(b.n.toNumber(), f.divisor, f.pulse);
    const drain = bloodDrain(r);
    const net = drain - heal;
    if (k.gt(1) && net !== 0) return null;
    if (k.eq(1)) {
      const nextN = b.n.sub(drain).add(heal);
      if (nextN.lte(0)) return collapsedAt(b, floor);
      cutTop(terms, 1);
      addCanopyTerm(terms, prevExp, new Decimal(r));
      return canopyAt(b, terms, floor, nextN, r, b.gain.add(drain));
    }
    cutTop(terms, k);
    addCanopyTerm(terms, prevExp, k.mul(r));
    return canopyAt(b, terms, floor, b.n, 0, b.gain.add(k.mul(drain)));
  }

  if (f.pulse) {
    cutTop(terms, k);
    const spawned = floorSum(b.n, k, div);
    addCanopyTerm(terms, prevExp, spawned);
    return canopyAt(b, terms, floor, b.n.add(k), k.eq(1) ? Math.min(COPIES_CAP, spawned.toNumber()) : 0, b.gain);
  }

  const r = effRegrowth(b.n.toNumber(), f.divisor, false);
  cutTop(terms, k);
  addCanopyTerm(terms, prevExp, k.mul(r));
  return canopyAt(b, terms, floor, b.n, k.eq(1) ? r : 0, b.gain);
}

export function canopyCutBatch(b: Battle, rules: Rules, f: Fighter, take: Decimal, level: DuelLevel, cap?: Strength): Battle | null {
  const terms = initCanopyTerms(b);
  if (terms.length === 0) return b;
  const top = terms[0];
  const k = Decimal.min(take, top.coef);
  if (k.lte(0)) return b;
  const floor = floorOf(b, rules, f);
  const orpheus = Boolean(rules.lull);

  if (isZero(top.exp)) {
    cutTop(terms, k);
    if (orpheus && !b.mark) return { ord: syncCanopyOrd(terms), canopy: terms, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(k), mark: null, floor, exactCount: b.exactCount };
    const next = canopyAt(b, terms, floor, b.n.add(k), 0, b.gain);
    return orpheus ? settle(next, f.n0) : next;
  }

  if (rules.torch && isSucc(top.exp)) {
    cutTop(terms, k);
    addCanopyTerm(terms, pred(top.exp), k);
    const next = canopyAt(b, terms, floor, b.n.add(k), 0, b.gain);
    return orpheus ? settle(next, f.n0) : next;
  }

  if (isSucc(top.exp)) return cutCanopySucc(b, rules, f, terms, k, floor, cap);

  const heal = f.pulse ? 1 : 0;
  const div = f.divisor * (f.pulse ? 2 : 1);
  const w0 = canopyTotalW(terms);
  const rawR = f.regrowth.kind === "const" ? new Decimal(f.regrowth.c) : f.regrowth.kind === "chorus" ? w0 : b.n;
  const effR = rawR.div(div).floor();
  const rNum = effR.isFinite() && effR.lt(COPIES_CAP) ? effR.toNumber() : Infinity;

  if (rules.blood) {
    const drain = Number.isFinite(rNum) ? bloodDrain(rNum) : Infinity;
    const net = drain - heal;
    if (k.gt(1) && net !== 0) return null;
    if (k.eq(1) && b.n.sub(drain).add(heal).lte(0)) return collapsedAt(b, floor);
  }

  if (rNum === 0) {
    cutTop(terms, k);
    return canopyAt(b, terms, floor, f.pulse ? b.n.add(k) : b.n, 0, b.gain);
  }

  if (rNum <= (level === 1 ? 64 : 12)) {
    cutTop(terms, k);
    if (f.regrowth.kind === "lin" && f.pulse && !rules.blood && k.lte(GROUPED_CUTS)) {
      let nCur = b.n;
      let left = k.toNumber();
      while (left > 0) {
        const x = nCur.toNumber();
        const g = Math.min(left, div - (x % div));
        addCanopyTerm(terms, fund(top.exp, Math.floor(x / div)), new Decimal(g));
        nCur = nCur.add(g);
        left -= g;
      }
      return canopyAt(b, terms, floor, nCur, k.eq(1) ? rNum : 0, b.gain);
    }
    addCanopyTerm(terms, fund(top.exp, rNum), k);
    const drain = rules.blood ? bloodDrain(rNum) : 0;
    const nextN = rules.blood ? b.n.sub(k.mul(drain - heal)) : f.pulse ? b.n.add(k) : b.n;
    const nextGain = rules.blood ? b.gain.add(k.mul(drain)) : b.gain;
    return canopyAt(b, terms, floor, nextN, k.eq(1) ? rNum : 0, nextGain);
  }

  const cleanK = level >= 4 ? 3 : 4;
  terms.shift();
  const nextExp = fund(top.exp, cleanK);
  let nextCoef: Decimal;
  let exactCount = b.exactCount;
  if (f.regrowth.kind === "chorus") {
    const approxW = w0.isFinite() ? w0 : Decimal.fromComponents(1, 2, 100);
    nextCoef = approxW;
    exactCount = advanceStrength(tally(rules, f, b) ?? exactCount, chorusLevel(top.exp), cap, approxW);
  } else {
    const est = slowAt([{ exp: top.exp, coef: 1 }], effR.isFinite() ? effR : Decimal.fromComponents(1, 2, 10));
    nextCoef = est.isFinite() ? est.mul(k) : Decimal.fromComponents(1, 2, 100);
  }
  addCanopyTerm(terms, nextExp, nextCoef);
  const nextN = f.pulse && b.n.isFinite() ? b.n.add(k) : b.n;
  return canopyAt(b, terms, floor, nextN, 0, b.gain, exactCount);
}
