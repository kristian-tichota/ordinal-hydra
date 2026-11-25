import Decimal from "break_eternity.js";
import * as Bu from "./buchholz";
import { bigText, powBig } from "./magnitude";
import { ONE, type Ord, type Term, ZERO, add, cmp, finiteValue, fund, isSucc, isZero, mulNat, nat, natSum, omegaPow, pred, toHtml, toText } from "./ordinal";

export type Regrowth = { kind: "const"; c: number } | { kind: "lin" } | { kind: "chorus" };
export type AspectId = "none" | "hydria" | "spire" | "aegis" | "moly";
export type GiftMode = "rage" | "brood";

/** A count: a number, or H or G at an index, ranked by key. */
export type Strength =
  | { kind: "num"; mag: Decimal }
  | { kind: "fgh"; index: Ord; arg: Decimal; approx: boolean }
  | { kind: "term"; term: Bu.B; key: Bu.B; label: string; arg: Decimal; slow: boolean; approx: boolean; add: number };

/** Rules an opponent fights by. */
export interface Rules {
  lull?: boolean;
  torch?: boolean;
  blood?: boolean;
  volley?: boolean;
  hubris?: boolean;
}

/** A hydra copy and its active duel modifiers. */
export interface Fighter {
  ord: Ord;
  term: Bu.B | null;
  label: string;
  n0: number;
  rawN0: number;
  regrowth: Regrowth;
  aspect: AspectId;
  brood: number;
  divisor: number;
  canopy: boolean;
  pulse: boolean;
}

const OVERFLOW = Symbol("overflow");
const BUDGET = 6000;
const MAX_DEPTH = 300;
const EXACT_LIMIT = 1e300;
const TOWER_LIMIT = Decimal.fromComponents(1, 3, 300);

interface HardyCtx {
  left: number;
  depth: number;
}

function hStep(gamma: Ord, n: Decimal, ctx: HardyCtx): Decimal {
  if (--ctx.left < 0 || ctx.depth > MAX_DEPTH) throw OVERFLOW;
  const g = finiteValue(gamma);
  if (g === 0) return n.add(1);
  if (g === 1) return n.mul(2);
  if (g === 2) return n.mul(powBig(2, n));
  const x = n.toNumber();
  if (!(x < EXACT_LIMIT)) throw OVERFLOW;
  ctx.depth++;
  const out = isSucc(gamma) ? hIterate(pred(gamma), x, n, ctx) : hStep(fund(gamma, x), n, ctx);
  ctx.depth--;
  return out;
}

function hIterate(delta: Ord, count: number, n: Decimal, ctx: HardyCtx): Decimal {
  const d = finiteValue(delta);
  if (d === 0) return n.add(count);
  if (d === 1) return n.mul(powBig(2, count));
  if (d === 2) {
    let done = 0;
    while (done < count && n.lt(TOWER_LIMIT)) {
      n = hStep(delta, n, ctx);
      done++;
    }
    return done < count ? n.layeradd10(count - done) : n;
  }
  if (count > ctx.left) throw OVERFLOW;
  for (let i = 0; i < count; i++) n = hStep(delta, n, ctx);
  return n;
}

/** Evaluates the Hardy function H_alpha(n) for an ordinal below epsilon_0. */
export function hardy(alpha: Ord, n: Decimal): Strength {
  const ctx: HardyCtx = { left: BUDGET, depth: 0 };
  let cur = n;
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    let done = 0;
    try {
      if (t.coef <= 64) {
        for (; done < t.coef; done++) cur = hStep(t.exp, cur, ctx);
      } else {
        cur = hIterate(t.exp, t.coef, cur, ctx);
      }
    } catch (e) {
      if (e !== OVERFLOW) throw e;
      ctx.depth = 0;
      const rest: Term[] = alpha.slice(0, i);
      rest.push({ exp: t.exp, coef: t.coef - done });
      return { kind: "fgh", index: rest, arg: cur, approx: false };
    }
  }
  return { kind: "num", mag: cur };
}

/** Evaluates the slow-growing hierarchy value G_alpha(c). */
export function slow(alpha: Ord, c: number): Decimal {
  if (c <= 0) {
    const last = alpha[alpha.length - 1];
    return new Decimal(last && isZero(last.exp) ? last.coef : 0);
  }
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add(powBig(c, slow(t.exp, c)).mul(t.coef));
  return sum;
}

/** Returns the total count of root necks in a CNF ordinal. */
export function rootNecksOrd(alpha: Ord): number {
  let w = 0;
  for (const t of alpha) w += t.coef;
  return w;
}

function ordDepth(alpha: Ord): number {
  let d = 0;
  for (const t of alpha) d = Math.max(d, 1 + ordDepth(t.exp));
  return d;
}

/** Expands the largest non-bare root neck by one fundamental-sequence step at n. */
export function unfurlOrd(alpha: Ord, n: number): Ord {
  if (alpha.length === 0 || isZero(alpha[0].exp)) return alpha;
  const t = alpha[0];
  const rest = t.coef > 1 ? [{ exp: t.exp, coef: t.coef - 1 }, ...alpha.slice(1)] : alpha.slice(1);
  return natSum(rest, fund([{ exp: t.exp, coef: 1 }], Math.max(1, n)));
}

/** Applies Hubris division and Hydria halving to a raw regrowth count. */
export function effRegrowth(raw: number, divisor: number, pulse: boolean): number {
  let r = Math.floor(raw / Math.max(1, divisor));
  if (pulse) r = Math.floor(r / 2);
  return r;
}

/** Returns the counter drain imposed by Blood-Price for r regrown copies. */
export function bloodDrain(r: number): number {
  return r > 0 ? Math.ceil(r / 3) : 0;
}

/** Prepares a fighter by applying Brood, Aspect transforms, Hubris, and Lull. */
export function prepare(rules: Rules, f: Fighter): Fighter {
  let ord = f.ord;
  let term = f.term;
  let label = f.label;
  let n0 = f.n0;
  if (f.brood > 0) {
    if (term) term = Bu.natAdd(term, Bu.nat(f.brood));
    else ord = natSum(ord, nat(f.brood));
  }
  if (f.aspect === "moly" && !term) ord = unfurlOrd(ord, n0);
  if (f.aspect === "spire") {
    if (term) {
      term = [{ v: 0, a: term, n: 1 }];
      label = Bu.termHtml(term);
    } else {
      ord = ord.length > 0 ? omegaPow(ord) : [];
    }
    n0 = 1;
  }
  const rawN0 = n0;
  const divisor = rules.hubris ? Math.max(1, rawN0) : 1;
  const canopy = Boolean(rules.volley || f.aspect === "aegis");
  const pulse = f.aspect === "hydria";
  const startN = rules.lull ? 1 : n0;
  return { ...f, ord, term, label, n0: startN, rawN0, divisor, canopy, pulse };
}

function nonRootTerm(exp: Ord, r: number): Decimal {
  if (isZero(exp)) return new Decimal(0);
  if (r === 0) return new Decimal(1);
  const k = finiteValue(exp);
  if (k !== null) return r === 1 ? new Decimal(k) : powBig(r, k).sub(1).div(r - 1);
  if (r === 1) {
    let cur = exp;
    let steps = 0;
    while (!isZero(cur) && steps < 400) {
      steps++;
      cur = isSucc(cur) ? pred(cur) : fund(cur, 1);
    }
    return new Decimal(steps);
  }
  return slow([{ exp, coef: 1 }], r).div(r - 1);
}

function nonRootCuts(alpha: Ord, r: number): Decimal {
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

interface GenCtx {
  divisor: number;
  pulse: boolean;
  blood: boolean;
  left: number;
  depth: number;
  drained: Decimal;
  collapsed: boolean;
}

function genRegrow(n: Decimal, ctx: GenCtx): Decimal {
  let r = n.div(ctx.divisor).floor();
  if (ctx.pulse) r = r.div(2).floor();
  return r;
}

function genStep(gamma: Ord, n: Decimal, ctx: GenCtx): Decimal {
  if (ctx.collapsed) return n;
  if (--ctx.left < 0 || ctx.depth > MAX_DEPTH) throw OVERFLOW;
  if (ctx.blood && n.lte(0)) {
    ctx.collapsed = true;
    return new Decimal(0);
  }
  const g = finiteValue(gamma);
  if (g === 0) return n.add(1);
  const rDec = genRegrow(n, ctx);
  const drain = ctx.blood && rDec.gt(0) ? rDec.div(3).ceil() : new Decimal(0);
  const nextN = n.sub(drain).add(ctx.pulse ? 1 : 0);
  if (ctx.blood && nextN.lte(0)) {
    ctx.collapsed = true;
    return n;
  }
  if (drain.gt(0)) ctx.drained = ctx.drained.add(drain);
  if (rDec.lte(0)) return nextN;
  if (g === 1) return nextN.add(rDec);
  if (ctx.blood && !ctx.pulse && g === null && rDec.gte(3)) {
    ctx.collapsed = true;
    return nextN;
  }
  const d = ctx.divisor * (ctx.pulse ? 2 : 1);
  if (g === 2) {
    const minSafe = ctx.blood ? Math.max(6 * d, 32) : Math.max(2 * d, 16);
    if (rDec.gt(64) && nextN.gte(minSafe)) return nextN.mul(powBig(ctx.blood ? 1 + 2 / (3 * d) : 1 + 1 / d, rDec));
  }
  const rNum = rDec.toNumber();
  if (!(rNum < EXACT_LIMIT)) throw OVERFLOW;
  ctx.depth++;
  let out: Decimal;
  if (isSucc(gamma)) out = genIterate(pred(gamma), rNum, nextN, ctx);
  else {
    if (rNum > 1000 && !ctx.blood) throw OVERFLOW;
    if (rNum > 1000 && ctx.blood && !ctx.pulse) {
      ctx.collapsed = true;
      return nextN;
    }
    if (rNum > 1000 && ctx.blood && ctx.pulse) throw OVERFLOW;
    out = genStep(fund(gamma, rNum), nextN, ctx);
  }
  ctx.depth--;
  return out;
}

function genIterate(delta: Ord, count: number, n: Decimal, ctx: GenCtx): Decimal {
  if (count <= 0 || ctx.collapsed) return n;
  if (ctx.blood && n.lte(0)) {
    ctx.collapsed = true;
    return new Decimal(0);
  }
  const d = finiteValue(delta);
  if (d === 0) return n.add(count);
  const div = ctx.divisor * (ctx.pulse ? 2 : 1);
  if (d === 1) {
    const minSafe = ctx.blood ? Math.max(6 * div, 32) : Math.max(2 * div, 16);
    if (count > 64 && n.gte(minSafe)) return n.mul(powBig(ctx.blood ? 1 + 2 / (3 * div) : 1 + 1 / div, count));
    if (count > 200 && genRegrow(n, ctx).lte(0)) {
      if (!ctx.pulse) return n;
      const climb = Math.min(count, Math.max(0, 2 * ctx.divisor - n.toNumber()));
      return genIterate(delta, count - climb, n.add(climb), ctx);
    }
  }
  if (d === 2) {
    const minSafe = ctx.blood ? Math.max(6 * div, 32) : Math.max(2 * div, 16);
    if (n.gte(minSafe)) {
      let done = 0;
      let cur = n;
      while (done < count && cur.lt(TOWER_LIMIT)) {
        cur = genStep(delta, cur, ctx);
        if (ctx.collapsed) return cur;
        done++;
      }
      return done < count ? cur.layeradd10(count - done) : cur;
    }
  }
  if (count > ctx.left) throw OVERFLOW;
  let cur = n;
  for (let i = 0; i < count; i++) {
    cur = genStep(delta, cur, ctx);
    if (ctx.collapsed) return cur;
  }
  return cur;
}

function evalGenHardyCtx(alpha: Ord, n0: Decimal, ctx: GenCtx): Strength {
  if (ctx.divisor === 1 && !ctx.pulse && !ctx.blood) return hardy(alpha, n0);
  let cur = n0;
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    let done = 0;
    try {
      if (t.coef <= 64) {
        for (; done < t.coef; done++) {
          cur = genStep(t.exp, cur, ctx);
          if (ctx.collapsed) return { kind: "num", mag: cur };
        }
      } else {
        cur = genIterate(t.exp, t.coef, cur, ctx);
        if (ctx.collapsed) return { kind: "num", mag: cur };
      }
    } catch (e) {
      if (e !== OVERFLOW) throw e;
      ctx.depth = 0;
      const rest: Term[] = alpha.slice(0, i);
      rest.push({ exp: t.exp, coef: t.coef - done });
      if (ctx.blood && !ctx.pulse) {
        const finite = rest.filter((x) => finiteValue(x.exp) !== null);
        if (finite.length === 0) return { kind: "num", mag: cur };
        return { kind: "fgh", index: finite, arg: cur, approx: true };
      }
      return { kind: "fgh", index: rest, arg: cur, approx: true };
    }
  }
  return { kind: "num", mag: cur };
}

const GEN_BUDGET = 1500;

function evalGenHardy(alpha: Ord, n0: Decimal, divisor: number, pulse: boolean, blood: boolean): Strength {
  const ctx: GenCtx = { divisor, pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false };
  const res = evalGenHardyCtx(alpha, n0, ctx);
  if (res.kind === "num" && ctx.drained.gt(0)) return { kind: "num", mag: res.mag.add(ctx.drained) };
  return res;
}

function evalChorusCanopy(alpha: Ord, divisor: number, pulse: boolean, nStart: number): Strength {
  const div = divisor * (pulse ? 2 : 1);
  const terms: { exp: Ord; coef: Decimal }[] = alpha.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
  let w = new Decimal(rootNecksOrd(alpha));
  let pulseBonus = new Decimal(0);
  const addTerm = (exp: Ord, count: Decimal): void => {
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
  };
  let steps = 0;
  while (terms.length > 0 && !isZero(terms[0].exp)) {
    if (++steps > 600) {
      const top = terms[0].exp;
      return { kind: "fgh", index: isSucc(top) ? omegaPow(pred(top)) : omegaPow(top), arg: w, approx: true };
    }
    const top = terms.shift()!;
    const exp = top.exp;
    const k = top.coef;
    if (isSucc(exp)) {
      const prev = pred(exp);
      if (w.lt(div)) {
        w = w.sub(k);
        if (pulse) pulseBonus = pulseBonus.add(k);
        continue;
      }
      if (w.lt(2 * div)) {
        addTerm(prev, k);
        if (pulse) pulseBonus = pulseBonus.add(k);
        continue;
      }
      const kNum = k.toNumber();
      if (kNum <= 64 && w.lt(1e12)) {
        let spawned = new Decimal(0);
        for (let i = 0; i < kNum; i++) {
          const r = w.div(div).floor();
          spawned = spawned.add(r);
          w = w.add(r).sub(1);
        }
        addTerm(prev, spawned);
        if (pulse) pulseBonus = pulseBonus.add(k);
      } else {
        let rem = k;
        let spawned = new Decimal(0);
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
        if (!w.isFinite()) return { kind: "fgh", index: isSucc(prev) ? omegaPow(prev) : omegaPow(exp), arg: new Decimal(10), approx: true };
        addTerm(prev, spawned);
        if (pulse) pulseBonus = pulseBonus.add(k);
      }
    } else {
      const r = w.div(div).floor();
      if (r.lte(0)) {
        w = w.sub(k);
        if (pulse) pulseBonus = pulseBonus.add(k);
        continue;
      }
      const rNum = r.toNumber();
      if (rNum > 500) return { kind: "fgh", index: omegaPow(exp), arg: w, approx: true };
      addTerm(fund(exp, rNum), k);
      if (pulse) pulseBonus = pulseBonus.add(k);
    }
  }
  return { kind: "num", mag: w.add(nStart).add(pulseBonus) };
}

function evalCanopyPulseHardy(alpha: Ord, n0: number, divisor: number): Strength {
  const div = 2 * divisor;
  const terms: { exp: Ord; coef: Decimal }[] = alpha.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
  let n = new Decimal(n0);
  let bare = new Decimal(0);
  const addTerm = (exp: Ord, count: Decimal): void => {
    if (count.lte(0)) return;
    if (isZero(exp)) {
      bare = bare.add(count);
      return;
    }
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
  };
  while (terms.length > 0 && isZero(terms[terms.length - 1].exp)) bare = bare.add(terms.pop()!.coef);
  let steps = 0;
  while (terms.length > 0) {
    if (++steps > 600) return { kind: "fgh", index: omegaPow(terms[0].exp), arg: n, approx: true };
    const top = terms.shift()!;
    const exp = top.exp;
    const k = top.coef;
    if (isSucc(exp)) {
      const prev = pred(exp);
      let spawned: Decimal;
      if (k.lte(64) && n.lt(1e12)) {
        spawned = new Decimal(0);
        for (let i = 0; i < k.toNumber(); i++) {
          spawned = spawned.add(n.div(div).floor());
          n = n.add(1);
        }
      } else {
        spawned = k.mul(n.add(k.sub(1).div(2))).div(div).floor();
        n = n.add(k);
      }
      addTerm(prev, spawned);
    } else {
      const r = n.div(div).floor();
      if (r.lte(0)) {
        const skip = Decimal.min(k, Math.max(1, div - n.toNumber()));
        n = n.add(skip);
        if (k.gt(skip)) addTerm(exp, k.sub(skip));
        continue;
      }
      const rNum = r.toNumber();
      if (rNum > 500) return { kind: "num", mag: n.pow(powBig(2, r)) };
      const take = k.gt(16) ? k : new Decimal(1);
      addTerm(fund(exp, rNum), take);
      n = n.add(take);
      if (k.gt(take)) addTerm(exp, k.sub(take));
    }
  }
  return { kind: "num", mag: n.add(bare) };
}

function evalCanopyBloodHardy(alpha: Ord, startN: number, divisor: number, pulse: boolean): Strength {
  const terms: { exp: Ord; coef: Decimal }[] = [];
  let bare = new Decimal(0);
  for (const t of alpha) {
    if (isZero(t.exp)) bare = bare.add(t.coef);
    else terms.push({ exp: t.exp, coef: new Decimal(t.coef) });
  }
  const addTerm = (exp: Ord, count: Decimal): void => {
    if (count.lte(0)) return;
    if (isZero(exp)) {
      bare = bare.add(count);
      return;
    }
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

function evalChorusCanopyBlood(alpha: Ord, startN: number, divisor: number, pulse: boolean): Strength {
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
    if (isZero(exp)) {
      bare = bare.add(count);
      return;
    }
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

function sumFloorDiv(start: number, count: number, div: number): Decimal {
  if (count <= 0) return new Decimal(0);
  if (div <= 1) return new Decimal(count).mul(2 * start + count - 1).div(2);
  const full = Math.floor(count / div);
  const rem = count - full * div;
  const q0 = Math.floor(start / div);
  const r0 = start - q0 * div;
  let total = new Decimal(0);
  if (full > 0) {
    const firstBlock = q0 * div + r0;
    total = total.add(new Decimal(full).mul(2 * firstBlock + (full - 1) * div).div(2));
  }
  const tailStart = start + full * div;
  for (let j = 0; j < rem; j++) total = total.add(Math.floor((tailStart + j) / div));
  return total;
}

function evalChorusDepthFirst(alpha: Ord, divisor: number, pulse: boolean, torch: boolean, startN: number): Strength {
  const div = divisor * (pulse ? 2 : 1);
  const memo = new Map<string, Decimal>();
  let budget = 128;
  const neckBlows = (exp: Ord, bg: number): Decimal => {
    if (isZero(exp)) return new Decimal(1);
    const k = finiteValue(exp);
    if (torch && k !== null) return new Decimal(k + 1);
    const r = Math.floor((bg + 1) / div);
    if (r <= 0) return new Decimal(pulse ? 1 : 0);
    if (k === 1) return new Decimal(r + (pulse ? 1 : 0));
    if (k === 2) {
      const inner = sumFloorDiv(bg + 1, r, div);
      return inner.add(pulse ? r + 1 : 0);
    }
    if (k === null) return slow([{ exp, coef: 1 }], Math.max(2, r)).add(pulse ? 1 : 0);
    const key = `${k}:${bg}`;
    const hit = memo.get(key);
    if (hit) return hit;
    let out: Decimal;
    const prev = pred(exp);
    if (k <= 4 && r <= 16 && budget > 0) {
      budget--;
      out = new Decimal(pulse ? 1 : 0);
      for (let j = 0; j < r; j++) out = out.add(neckBlows(prev, bg + j));
    } else {
      const mid = Math.min(1e9, bg + Math.floor(r / 2));
      out = neckBlows(prev, mid).mul(r).add(pulse ? 1 : 0);
    }
    if (memo.size < 256) memo.set(key, out);
    return out;
  };
  let sum = new Decimal(startN);
  let bg = rootNecksOrd(alpha);
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    if (isZero(t.exp)) {
      sum = sum.add(t.coef);
      bg -= t.coef;
      continue;
    }
    const reps = Math.min(t.coef, 64);
    if (t.coef <= 64) {
      for (let j = 0; j < reps; j++) {
        bg--;
        sum = sum.add(neckBlows(t.exp, bg));
      }
    } else {
      const midBg = bg - Math.ceil(t.coef / 2);
      bg -= t.coef;
      sum = sum.add(neckBlows(t.exp, Math.max(0, midBg)).mul(t.coef));
    }
  }
  return { kind: "num", mag: sum };
}

function simulateExact(rules: Rules, f: Fighter, stepBudget = 800): { blows: number; finished: boolean } {
  let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
  for (let i = 0; i < stepBudget && b.ord.length > 0 && !b.collapsed; i++) b = strike(b, rules, f, 1);
  return { blows: shown(b, rules, f.n0).toNumber(), finished: b.ord.length === 0 || Boolean(b.collapsed) };
}

function flat(b: Bu.B): Ord {
  let out: Ord = ZERO;
  for (const t of b) out = add(out, omegaPow(flat(t.a), t.n));
  return out;
}

function slowLevel(t: Bu.B): Ord {
  const top = t[0]?.a[0];
  if (!top || top.v === 0) return nat(2);
  let e: Ord = ONE;
  for (const s of top.a) if (s.v === 1) e = add(e, omegaPow(flat(s.a), s.n));
  const k = finiteValue(e);
  return k === null ? e : nat(k + 2);
}

function ordTerm(o: Ord): Bu.B {
  return o.map((t) => ({ v: 0, a: ordTerm(t.exp), n: t.coef }));
}

function shift(b: Bu.B): Bu.B {
  let out: Bu.B = Bu.ZERO;
  for (const t of b) {
    const s = t.v > 0 ? [{ v: t.v - 1, a: shift(t.a), n: t.n }] : ordTerm(omegaPow(Bu.topLabel(t.a) > 0 ? slowLevel([t]) : flat(t.a), t.n));
    out = Bu.natAdd(out, s);
  }
  return out;
}

const slowKeys = new WeakMap<Bu.B, Bu.B>();

/** Returns the Hardy index ranking G_t by the Girard–Wainer level shift. */
export function slowKey(t: Bu.B): Bu.B {
  let key = slowKeys.get(t);
  if (!key) slowKeys.set(t, (key = Bu.topLabel(t) > 1 ? Bu.psi(0, shift(t[0].a)) : Bu.psi(0, ordTerm(slowLevel(t)))));
  return key;
}

function rootNecksTerm(t: Bu.B): number {
  let n = 0;
  for (const s of t) n += s.n;
  return n;
}

function psiBattle(rules: Rules, f: Fighter): Strength {
  const spire = f.aspect === "spire";
  const baseTerm = spire ? f.term![0].a.filter((s) => s.a.length > 0 || s.v > 0) : f.term!.filter((s) => s.a.length > 0 || s.v > 0);
  const core = baseTerm.length > 0 ? baseTerm : f.term!;
  const coreLabel = Bu.termHtml(core);
  const lull = Boolean(rules.lull);
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;
  const w0 = rootNecksTerm(f.term!);
  const moly = f.aspect === "moly";
  const torchDown = torch && !spire;

  const makeH = (arg: number, approx = false): Strength => ({
    kind: "term",
    term: core,
    key: torchDown ? slowKey(core) : core,
    label: coreLabel,
    arg: new Decimal(arg),
    slow: torchDown,
    approx,
    add: 0,
  });
  const makeG = (arg: number, addN = startN): Strength => ({
    kind: "term",
    term: core,
    key: slowKey(core),
    label: coreLabel,
    arg: new Decimal(moly && arg >= 2 ? Math.max(arg, f.rawN0) : arg),
    slow: true,
    approx: false,
    add: addN,
  });

  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
    if (r <= 1) return { kind: "num", mag: new Decimal(startN + f.brood + 1) };
    if (blood) {
      const net = bloodDrain(r) - (f.pulse ? 1 : 0);
      if (net > 0) return { kind: "num", mag: new Decimal(startN + Math.floor((startN - 1) / net)) };
    }
    return makeG(r);
  }

  if (f.regrowth.kind === "chorus") {
    if (!f.canopy || blood || torchDown || spire) return { kind: "num", mag: new Decimal(startN + w0) };
    const r0 = Math.floor(w0 / (f.divisor * (f.pulse ? 2 : 1)));
    if (r0 <= 1) return { kind: "num", mag: new Decimal(startN + w0) };
    if (r0 === 2) return { kind: "num", mag: new Decimal(1000) };
    return makeH(r0, true);
  }

  if (f.canopy) {
    if (blood) {
      if (f.pulse) {
        if (startN >= 6 * f.divisor) return makeG(3, startN);
        if (startN >= 4 * f.divisor) return makeG(2, startN);
        return { kind: "num", mag: new Decimal(startN + f.brood) };
      }
      return { kind: "num", mag: new Decimal(startN) };
    }
    if (f.pulse && !torchDown && !spire) {
      const r = Math.max(2, Math.floor(startN / (2 * f.divisor)));
      return startN >= 2 * f.divisor ? makeG(r * r, startN) : { kind: "num", mag: new Decimal(startN) };
    }
    const r = effRegrowth(startN, f.divisor, f.pulse);
    if (r <= 1) return { kind: "num", mag: new Decimal(startN + f.brood) };
    return makeG(r);
  }

  if (spire) {
    if (!torch) return { kind: "num", mag: new Decimal(2) };
    const wokeN = 1 + f.brood;
    if (blood || wokeN < 3) return { kind: "num", mag: new Decimal(wokeN + 1) };
    return makeH(wokeN, false);
  }

  if (lull) return { kind: "num", mag: new Decimal(2 + f.brood) };

  const effectiveN = startN + f.brood;
  if (blood) {
    if (!f.pulse) return { kind: "num", mag: new Decimal(effectiveN) };
    if (effectiveN >= 6 * f.divisor) return makeH(Math.max(3, Math.floor(effectiveN / (2 * f.divisor))), true);
    if (effectiveN >= 4 * f.divisor) return { kind: "num", mag: new Decimal(effectiveN + 100) };
    return { kind: "num", mag: new Decimal(effectiveN) };
  }

  const r = effRegrowth(effectiveN, f.divisor, f.pulse);
  if (r <= 1) return { kind: "num", mag: new Decimal(effectiveN + 1) };
  if (r === 2) return { kind: "num", mag: new Decimal(effectiveN + 10) };
  return makeH(r, f.divisor > 1 || f.pulse);
}

/** Evaluates a prepared fighter under the opponent's cutting rules. */
export function evaluate(rules: Rules, f: Fighter): Strength {
  if (f.term) return psiBattle(rules, f);
  const ord = f.ord;
  const lull = Boolean(rules.lull);
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;

  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
    if (blood) {
      const net = bloodDrain(r) - (f.pulse ? 1 : 0);
      if (net > 0) {
        if (f.canopy) {
          const cuts = nonRootCuts(ord, r);
          if (cuts.mul(net).gte(startN)) return { kind: "num", mag: new Decimal(startN + (f.pulse ? Math.floor((startN - 1) / net) : 0)) };
          return { kind: "num", mag: slow(ord, r).add(startN).add(f.pulse ? cuts : 0) };
        }
        let curN = startN;
        let sum = new Decimal(startN);
        for (let i = ord.length - 1; i >= 0; i--) {
          const t = ord[i];
          if (isZero(t.exp)) {
            if (!lull) curN += t.coef;
            sum = sum.add(t.coef);
            continue;
          }
          const entryN = lull ? 1 : curN;
          if (firstDiveCuts(t.exp, r, Math.min(256, Math.ceil(entryN / net))) * net >= entryN) return { kind: "num", mag: sum.add(f.pulse ? Math.floor((entryN - 1) / net) : 0) };
          const gain = torch ? slow(t.exp, r).add(1) : slow([{ exp: t.exp, coef: 1 }], r);
          const cuts = torch ? nonRootCuts(t.exp, r) : nonRootTerm(t.exp, r);
          sum = sum.add(gain.add(f.pulse ? cuts : 0).mul(t.coef));
          if (!lull) curN = Math.min(1e15, curN + gain.toNumber());
        }
        return { kind: "num", mag: sum };
      }
    }
    if (torch) {
      let sum = new Decimal(startN);
      for (const t of ord) sum = sum.add((isZero(t.exp) ? new Decimal(1) : slow(t.exp, r).add(1).add(f.pulse ? nonRootCuts(t.exp, r) : 0)).mul(t.coef));
      return { kind: "num", mag: sum };
    }
    return { kind: "num", mag: slow(ord, r).add(startN).add(f.pulse ? nonRootCuts(ord, r) : 0) };
  }

  if (f.regrowth.kind === "chorus") {
    if (f.canopy && !torch) {
      if (blood) return evalChorusCanopyBlood(ord, startN, f.divisor, f.pulse);
      return evalChorusCanopy(ord, f.divisor, f.pulse, startN);
    }
    const w0 = rootNecksOrd(ord);
    const r0 = effRegrowth(w0, f.divisor, f.pulse);
    if (ordDepth(ord) <= 3 && w0 <= 24) {
      const sim = simulateExact(rules, f, 800);
      if (sim.finished) return { kind: "num", mag: new Decimal(sim.blows) };
    }
    if (blood && bloodDrain(r0) > (f.pulse ? 1 : 0)) {
      const net = bloodDrain(r0) - (f.pulse ? 1 : 0);
      return { kind: "num", mag: new Decimal(startN + (f.pulse ? Math.floor((startN - 1) / net) : 0)) };
    }
    return evalChorusDepthFirst(ord, f.divisor, f.pulse, torch, startN);
  }

  if (f.canopy) {
    if (blood) return evalCanopyBloodHardy(ord, startN, f.divisor, f.pulse);
    if (f.pulse && !torch) return evalCanopyPulseHardy(ord, startN, f.divisor);
    const r = effRegrowth(startN, f.divisor, f.pulse);
    if (torch) {
      let sum = new Decimal(startN);
      for (const t of ord) sum = sum.add((isZero(t.exp) ? new Decimal(1) : slow(t.exp, r).add(1)).mul(t.coef));
      return { kind: "num", mag: sum };
    }
    return { kind: "num", mag: slow(ord, r).add(startN) };
  }

  if (torch) {
    if (lull) {
      let sum = new Decimal(1);
      for (const t of ord) {
        if (isZero(t.exp)) {
          sum = sum.add(t.coef);
          continue;
        }
        const ctx: GenCtx = { divisor: f.divisor, pulse: f.pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false };
        const r = evalGenHardyCtx(t.exp, new Decimal(1), ctx);
        if (ctx.collapsed) return { kind: "num", mag: sum.add(r.kind === "num" ? r.mag.add(ctx.drained).sub(1) : 0) };
        if (r.kind !== "num") return r;
        sum = sum.add(r.mag.add(ctx.drained).mul(t.coef));
      }
      return { kind: "num", mag: sum };
    }
    const ctx: GenCtx = { divisor: f.divisor, pulse: f.pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false };
    let cur = new Decimal(startN);
    for (let i = ord.length - 1; i >= 0; i--) {
      const t = ord[i];
      if (isZero(t.exp)) {
        cur = cur.add(t.coef);
        continue;
      }
      const reps = Math.min(t.coef, 256);
      for (let j = 0; j < reps; j++) {
        const r = evalGenHardyCtx(t.exp, cur, ctx);
        if (ctx.collapsed) return { kind: "num", mag: (r.kind === "num" ? r.mag : cur).add(ctx.drained) };
        if (r.kind === "num") {
          cur = r.mag.add(1);
          continue;
        }
        if (r.kind !== "fgh") return r;
        let index: Ord = ZERO;
        for (let m = 0; m < i; m++) index = add(index, mulNat(add(ord[m].exp, nat(1)), ord[m].coef));
        index = add(index, mulNat(add(t.exp, nat(1)), t.coef - j - 1));
        return { kind: "fgh", index: add(index, r.index), arg: r.arg, approx: true };
      }
    }
    return { kind: "num", mag: cur.add(ctx.drained) };
  }

  if (lull) {
    let sum = new Decimal(1);
    for (const t of ord) {
      if (isZero(t.exp)) {
        sum = sum.add(t.coef);
        continue;
      }
      const ctx: GenCtx = { divisor: f.divisor, pulse: f.pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false };
      const one = evalGenHardyCtx([{ exp: t.exp, coef: 1 }], new Decimal(1), ctx);
      if (ctx.collapsed) return { kind: "num", mag: sum.add(one.kind === "num" ? one.mag.add(ctx.drained).sub(1) : 0) };
      if (one.kind !== "num") return one;
      sum = sum.add(one.mag.add(ctx.drained).sub(1).mul(t.coef));
    }
    return { kind: "num", mag: sum };
  }

  return evalGenHardy(ord, new Decimal(startN), f.divisor, f.pulse, blood);
}

/** Prepares and evaluates a fighter against opponent rules. */
export function battle(rules: Rules, f: Fighter): Strength {
  return evaluate(rules, prepare(rules, f));
}

/** Orders counts: numbers below symbols, symbols by Hardy index, then argument. */
export function cmpStrength(a: Strength, b: Strength): number {
  if (a.kind === "num" || b.kind === "num") return a.kind !== b.kind ? (a.kind === "num" ? -1 : 1) : (a as { mag: Decimal }).mag.cmp((b as { mag: Decimal }).mag);
  if (a.kind === "fgh" && b.kind === "fgh") return cmp(a.index, b.index) || a.arg.cmp(b.arg);
  const ka = a.kind === "term" ? a.key : ordTerm(a.index);
  const kb = b.kind === "term" ? b.key : ordTerm(b.index);
  return Math.sign(Bu.cmp(ka, kb)) || a.arg.cmp(b.arg) || (a.kind === "term" ? a.add : 0) - (b.kind === "term" ? b.add : 0);
}

function single(index: Ord): Ord | null {
  return index.length === 1 && index[0].coef === 1 && !isZero(index[0].exp) ? index[0].exp : null;
}

function termCount(s: Extract<Strength, { kind: "term" }>, arg: string, label: string): string {
  return `${s.approx ? "≈" : ""}${s.slow ? "G" : "H"}<sub>${label}</sub>(${arg})${s.add ? `+${s.add}` : ""}`;
}

/** Turns sub- and superscripts into plain text. */
export function plainText(html: string): string {
  return html.replace(/<sub>(.*?)<\/sub>/g, "_$1").replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")");
}

export function strengthHtml(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag, true);
  if (s.kind === "term") return termCount(s, bigText(s.arg, true), s.label || Bu.termHtml(s.term));
  const delta = single(s.index);
  const head = delta ? `f<sub>${toHtml(delta, 2)}</sub>` : `H<sub>${toHtml(s.index, 2)}</sub>`;
  return `${s.approx ? "≈" : ""}${head}(${bigText(s.arg, true)})`;
}

export function strengthText(s: Strength): string {
  if (s.kind === "num") return bigText(s.mag);
  if (s.kind === "term") return plainText(termCount(s, bigText(s.arg), s.label || Bu.termHtml(s.term)));
  const delta = single(s.index);
  return `${delta ? `f_${toText(delta)}` : `H_${toText(s.index)}`}(${bigText(s.arg)})`;
}

interface Frame {
  ord: Ord;
  n: Decimal;
  regrew: number;
}

export interface Battle extends Frame {
  gain: Decimal;
  mark: Ord | null;
  base?: Ord;
  collapsed?: boolean;
  floor?: Decimal | undefined;
}

const REGROW_CAP = 2 ** 53;
const TORCH_COPIES = 4096;
const UNKNOWN = new Decimal(Infinity);

function rawCopiesOrd(f: Fighter, ord: Ord, n: Decimal): number {
  if (f.regrowth.kind === "const") return f.regrowth.c;
  if (f.regrowth.kind === "chorus") return rootNecksOrd(ord);
  const x = n.toNumber();
  return x <= REGROW_CAP ? x : Infinity;
}

function copiesAt(f: Fighter, ord: Ord, n: Decimal): number {
  const raw = rawCopiesOrd(f, ord, n);
  if (!Number.isFinite(raw)) return Infinity;
  return effRegrowth(raw, f.divisor, f.pulse);
}

function dropOne(ord: Ord, i: number): Ord {
  const rest = ord.slice();
  if (rest[i].coef > 1) rest[i] = { exp: rest[i].exp, coef: rest[i].coef - 1 };
  else rest.splice(i, 1);
  return rest;
}

function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: new Decimal(n0), regrew: b.regrew, gain: b.gain.add(b.n).sub(n0), mark: null, floor: b.floor };
}

/** Applies up to many blows under rules and prepared fighter f. */
export function strike(b: Battle, rules: Rules, f: Fighter, many: number): Battle {
  const i = f.canopy ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const orpheus = Boolean(rules.lull);
  if (isZero(t.exp)) {
    const k = Math.min(many, t.coef);
    const rest = b.ord.slice();
    if (t.coef > k) rest[i] = { exp: t.exp, coef: t.coef - k };
    else rest.splice(i, 1);
    if (orpheus && !b.mark) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(k), mark: null, floor: b.floor };
    const next: Battle = { ord: rest, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark, floor: b.floor };
    return orpheus ? settle(next, f.n0) : next;
  }
  const at = orpheus && !b.mark ? new Decimal(f.n0) : b.n;
  const torchSucc = Boolean(rules.torch && isSucc(t.exp));
  if (!torchSucc && !Number.isFinite(copiesAt(f, b.ord, at))) return consume(b, rules, f, 1);
  const mark = orpheus && !b.mark ? dropOne(b.ord, i) : b.mark;
  const rest = dropOne(b.ord, i);
  if (torchSucc) {
    const next: Battle = { ord: natSum(rest, [{ exp: pred(t.exp), coef: 1 }]), n: at.add(1), regrew: 0, gain: b.gain, mark, floor: b.floor };
    return orpheus ? settle(next, f.n0) : next;
  }
  const r = copiesAt(f, b.ord, at);
  const drain = rules.blood ? bloodDrain(r) : 0;
  const heal = f.pulse ? 1 : 0;
  const nextN = at.sub(drain).add(heal);
  if (rules.blood && nextN.lte(0)) {
    return { ord: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(at), mark: null, collapsed: true, floor: b.floor };
  }
  const nextOrd = r === 0 ? rest : natSum(rest, fund([{ exp: t.exp, coef: 1 }], r));
  const next: Battle = { ord: nextOrd, n: nextN, regrew: r, gain: b.gain.add(drain), mark, floor: b.floor };
  return orpheus ? settle(next, f.n0) : next;
}

/** Returns the running total of a battle, monotonic even under Lull or Blood-Price. */
export function shown(b: Battle, rules: Rules, n0: number): Decimal {
  return rules.lull ? b.gain.add(n0).add(b.mark ? b.n.sub(n0) : 0) : b.n.add(b.gain);
}

export function shownTerm(b: TermBattle, rules: Rules, n0: number): number {
  return rules.lull ? n0 + b.gain + (b.mark ? b.n - n0 : 0) : b.n + b.gain;
}

function cutCopies(e: Ord, j: number, n: Decimal, rules: Rules, f: Fighter): Decimal {
  if (!n.isFinite() || !Number.isFinite(j)) return UNKNOWN;
  if (rules.blood || f.regrowth.kind === "chorus" || f.pulse) return UNKNOWN;
  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, false);
    if (r === 0) return n;
    return (rules.torch ? slow(e, r).add(1) : slow([{ exp: e, coef: 1 }], r)).mul(j).add(n);
  }
  if (!rules.torch) {
    const s = evalGenHardy([{ exp: e, coef: j }], n, f.divisor, false, false);
    return s.kind === "num" ? s.mag : UNKNOWN;
  }
  const k = finiteValue(e);
  if (k !== null) return n.add(j * (k + 1));
  if (j > TORCH_COPIES) return UNKNOWN;
  let cur = n;
  for (let m = 0; m < j; m++) {
    const s = evalGenHardy(e, cur, f.divisor, false, false);
    if (s.kind !== "num") return UNKNOWN;
    cur = s.mag.add(1);
  }
  return cur;
}

/** Cuts j whole copies of the active term; complex rules try exact short sim before deferring to tally. */
export function consume(b: Battle, rules: Rules, f: Fighter, j: number): Battle {
  const i = f.canopy ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const k = Math.min(j, t.coef);
  const rest = b.ord.slice();
  if (t.coef > k) rest[i] = { exp: t.exp, coef: t.coef - k };
  else rest.splice(i, 1);
  const curShown = shown(b, rules, f.n0);
  const floor = curShown.isFinite() ? curShown : b.floor;
  if (rules.blood || f.regrowth.kind === "chorus" || f.pulse) {
    if (curShown.isFinite()) {
      let cur = b;
      for (let step = 0; step < 256 && cur.ord.length > 0 && !cur.collapsed; step++) {
        cur = strike(cur, rules, f, 1);
        if (cmp(cur.ord, rest) === 0 || cur.ord.length === 0) return { ...cur, regrew: 0, floor };
      }
      if (cur.collapsed) return { ...cur, floor };
    }
    return { ord: rest, n: UNKNOWN, regrew: 0, gain: UNKNOWN, mark: b.mark, floor };
  }
  if (f.canopy) {
    const r = copiesAt(f, b.ord, b.n);
    if (!Number.isFinite(r)) return { ord: rest, n: UNKNOWN, regrew: 0, gain: UNKNOWN, mark: b.mark, floor };
    const per = rules.torch ? slow(t.exp, r).add(1) : slow([{ exp: t.exp, coef: 1 }], r);
    return { ord: rest, n: b.n, regrew: 0, gain: b.gain.add(per.mul(k)), mark: b.mark, floor };
  }
  if (rules.lull && !b.mark) {
    const one = cutCopies(t.exp, 1, new Decimal(f.n0), rules, f);
    const gain = one.isFinite() ? b.gain.add(one.sub(f.n0).mul(k)) : UNKNOWN;
    return { ord: rest, n: one.isFinite() ? new Decimal(f.n0) : UNKNOWN, regrew: 0, gain, mark: null, floor };
  }
  const n = cutCopies(t.exp, k, b.n, rules, f);
  const next: Battle = { ord: rest, n, regrew: 0, gain: n.isFinite() ? b.gain : UNKNOWN, mark: b.mark, floor };
  return rules.lull ? settle(next, f.n0) : next;
}

/** Copies of a run that a duel draws one by one. */
export const VISIBLE = 12;
const DETAIL = 6;
const MAX_BURSTS = 5;
const VOLLEY_BURSTS = 5;
const ASTRO_DETAIL = 5;
const ASTRO_SUCC_BURST = 8;
const ASTRO_LIM_BURST = 4;
const CALM_SUCC_BURST = 4;
const LITERAL_HEADS = 4;
const FINAL_BLOWS = 5;
const SWEEP = 3;

function calmLower(exp: Ord): Ord {
  const k = finiteValue(exp);
  if (k !== null) return nat(k > 4 ? 4 : Math.max(0, k - 1));
  if (exp.length > 1) return [{ exp: exp[0].exp, coef: 1 }];
  const top = exp[0];
  if (top.coef > 1) return [{ exp: top.exp, coef: 1 }];
  if (finiteValue(top.exp) === 1) return nat(3);
  return [{ exp: calmLower(top.exp), coef: 1 }];
}

export const BLOW = 0;
export const HEADS = 1;
export const COPIES = 2;
export const NECKS = 3;

export const LITERAL = 0;
export const PACED = 1;
export const BRISK = 2;
export type Tempo = typeof LITERAL | typeof PACED | typeof BRISK;

function settleAt(b: Battle, mark: Ord, rules: Rules, f: Fighter): Battle {
  for (let guard = 0; guard < 64 && b.ord.length > 0 && cmp(b.ord, mark) > 0; guard++) {
    const i = f.canopy ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    const kept = mark.find((m) => cmp(m.exp, t.exp) === 0)?.coef ?? 0;
    b = consume(b, rules, f, t.coef > kept ? t.coef - kept : t.coef);
  }
  return b;
}

/** Steps a battle one snapshot, each a visible grow burst or degrow sweep. */
export class Unfold {
  kind: typeof BLOW | typeof HEADS | typeof COPIES | typeof NECKS = BLOW;
  private readonly open: { mark: Ord; exp: Ord; astro?: boolean }[] = [];
  private done: Ord | null = null;
  private lastExp: Ord | null = null;
  private unwinding = false;
  private bursts = 0;
  private bulkStride = 0;

  reset(): void {
    this.open.length = 0;
    this.done = null;
    this.lastExp = null;
    this.unwinding = false;
    this.bursts = 0;
    this.bulkStride = 0;
  }

  drawn(_b: Battle, _rules: Rules): number {
    return -1;
  }

  get clean(): boolean {
    return this.open.length === 0;
  }

  step(b: Battle, rules: Rules, f: Fighter, tempo: Tempo = PACED, calm = false): Battle {
    const open = this.open;
    while (open.length > 0 && cmp(b.ord, open[open.length - 1].mark) <= 0) this.done = open.pop()!.exp;
    if (open.length === 0) {
      this.unwinding = false;
      this.bursts = 0;
    }
    const i = f.canopy ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    const brisk = tempo === BRISK;
    this.kind = HEADS;
    if (brisk) return this.sweep(b, rules, f, true);
    const inAstro = b.base !== undefined;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = inAstro ? Infinity : copiesAt(f, b.ord, rules.lull && !b.mark ? new Decimal(f.n0) : b.n);
    const finite = !inAstro && shown(b, rules, f.n0).isFinite() && (torchSucc || Number.isFinite(r));
    if (tempo === LITERAL) {
      if (isZero(t.exp)) {
        if (inAstro) return this.calmAstro(b, rules, f);
        if (b.ord.length === 1 && t.coef <= FINAL_BLOWS) return strike(b, rules, f, 1);
        return strike(b, rules, f, t.coef <= LITERAL_HEADS ? 1 : t.coef);
      }
      if (!finite) {
        if (!f.canopy && (inAstro || open.length === 0) && open.length < ASTRO_DETAIL) return this.burstAstro(b, i, t, rules);
        return inAstro ? this.unwindAstro(b, rules, f) : this.sweep(b, rules, f, false);
      }
      this.kind = BLOW;
      this.lastExp = t.exp;
      open.push({ mark: dropOne(b.ord, i), exp: t.exp });
      return strike(b, rules, f, 1);
    }
    const topFinite = finiteValue(b.ord[0].exp);
    const volleyCalm = Boolean(f.canopy && topFinite !== null && (b.ord.length === 1 ? topFinite <= 3 : topFinite <= 2));
    const lastRoot = !f.canopy && (inAstro ? b.base!.length === 1 && b.base![0].coef === 1 : open.length === 0 ? b.ord.length === 1 && b.ord[0].coef === 1 : open[0].mark.length === 0);
    if (calm || volleyCalm || (lastRoot && (inAstro || !finite || r <= 1 || (b.ord.length === 1 && (isZero(t.exp) || finiteValue(t.exp) === 1))))) {
      return this.calmStep(b, rules, f);
    }
    if (isZero(t.exp)) {
      if (inAstro) return this.unwindAstro(b, rules, f);
      return strike(b, rules, f, t.coef);
    }
    if (!finite) {
      if (inAstro && this.unwinding) return this.unwindAstro(b, rules, f);
      const repeated = (this.done !== null && cmp(this.done, t.exp) === 0) || open.some((o) => cmp(o.exp, t.exp) === 0);
      if (!f.canopy && !repeated && (inAstro || open.length === 0) && open.length < ASTRO_DETAIL) return this.burstAstro(b, i, t, rules);
      if (inAstro) {
        this.unwinding = true;
        return this.unwindAstro(b, rules, f);
      }
      return this.sweep(b, rules, f, false);
    }
    if (this.unwinding && open.length > 0) {
      this.kind = COPIES;
      const next = settleAt(b, open[open.length - 1].mark, rules, f);
      return !f.canopy && !shown(next, rules, f.n0).isFinite() ? this.sweep(next, rules, f, false) : next;
    }
    const bigSucc = isSucc(t.exp) && t.exp[t.exp.length - 1].coef > LITERAL_HEADS;
    const steppingTail = bigSucc && this.lastExp !== null && isSucc(this.lastExp) && cmp(pred(this.lastExp), t.exp) === 0;
    const tailStop = steppingTail && Boolean(f.canopy || torchSucc);
    const thinning = (this.done !== null && cmp(this.done, t.exp) === 0) || tailStop;
    const repeated = f.canopy && open.some((o) => cmp(o.exp, t.exp) === 0);
    const maxBursts = f.canopy ? VOLLEY_BURSTS : MAX_BURSTS;
    const literalRun = (r <= 1 || (torchSucc && !bigSucc)) && open.length < 16;
    let next: Battle;
    if (!thinning && !repeated && (literalRun || (open.length < DETAIL && this.bursts < maxBursts))) {
      this.kind = BLOW;
      if (!literalRun) this.bursts++;
      this.lastExp = t.exp;
      open.push({ mark: dropOne(b.ord, i), exp: t.exp });
      next = strike(b, rules, f, 1);
    } else if (!f.canopy && b.ord.length === 1 && finiteValue(t.exp) === 1 && t.coef > 1 && (open.length === 0 || (open.length === 1 && open[0].mark.length === 0))) {
      this.kind = COPIES;
      this.done = null;
      next = consume(b, rules, f, t.coef - 1);
    } else {
      const cap = open.length >= DETAIL || this.bursts >= maxBursts || tailStop;
      if (cap) this.unwinding = true;
      if (tailStop) this.lastExp = null;
      this.kind = COPIES;
      next = cap && open.length > 0 ? settleAt(b, open[open.length - 1].mark, rules, f) : consume(b, rules, f, t.coef);
    }
    return open.length > 0 && !f.canopy && !shown(next, rules, f.n0).isFinite() ? this.sweep(next, rules, f, false) : next;
  }

  private calmStep(b: Battle, rules: Rules, f: Fighter): Battle {
    const i = f.canopy ? 0 : b.ord.length - 1;
    const t = b.ord[i];
    if (b.base) return b.base.length > 1 || b.base[0].coef > 1 ? this.finishAstro(b, rules, f, true) : this.calmAstro(b, rules, f);
    if (this.open.length > 0 && this.open[0].mark.length > 0 && !f.canopy) return this.sweep(b, rules, f, false);
    const topFinite = finiteValue(b.ord[0].exp);
    const keepVolleyTail = Boolean(f.canopy && topFinite !== null && topFinite <= 3);
    if (b.ord.length > 1 && !keepVolleyTail) {
      if (this.bulkStride === 0) this.bulkStride = Math.max(1, Math.ceil((b.ord.length - 1) / 3));
      this.open.length = 0;
      this.done = null;
      this.unwinding = false;
      this.bursts = 0;
      this.kind = NECKS;
      const take = Math.min(this.bulkStride, b.ord.length - 1);
      for (let k = 0; k < take && b.ord.length > 1; k++) {
        const idx = f.canopy ? 0 : b.ord.length - 1;
        b = consume(b, rules, f, b.ord[idx].coef);
      }
      return b;
    }
    if (isZero(t.exp)) {
      this.kind = HEADS;
      if (t.coef <= FINAL_BLOWS) return strike(b, rules, f, 1);
      return strike(b, rules, f, t.coef - FINAL_BLOWS);
    }
    const k = finiteValue(t.exp);
    const deep = k === null || k > 3;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = copiesAt(f, b.ord, rules.lull && !b.mark ? new Decimal(f.n0) : b.n);
    const finite = shown(b, rules, f.n0).isFinite() && (torchSucc || Number.isFinite(r));
    if (!finite || (b.ord.length === 1 && deep)) {
      if (t.coef > 1) {
        this.reset();
        this.kind = COPIES;
        return consume(b, rules, f, t.coef - 1);
      }
      if (!finite && f.canopy && b.ord.length > 1) return consume(b, rules, f, t.coef);
      return this.calmAstro({ ...b, base: b.ord }, rules, f);
    }
    if (t.coef > CALM_SUCC_BURST) {
      this.kind = COPIES;
      return consume(b, rules, f, t.coef - CALM_SUCC_BURST);
    }
    if (t.coef > 2) {
      this.kind = COPIES;
      return consume(b, rules, f, t.coef - 2);
    }
    if (t.coef === 2) {
      this.kind = COPIES;
      return consume(b, rules, f, 1);
    }
    this.kind = BLOW;
    if (!f.canopy) {
      this.open.length = 0;
      this.open.push({ mark: [], exp: t.exp });
    }
    return strike(b, rules, f, 1);
  }

  private calmAstro(b: Battle, rules: Rules, f: Fighter): Battle {
    const cleanOrd = b.base!;
    const i = b.ord.length - 1;
    const t = b.ord[i];
    if (b.ord.length > 1) {
      this.kind = COPIES;
      return { ...b, ord: b.ord.slice(0, i), regrew: 0 };
    }
    if (isZero(t.exp)) {
      this.kind = HEADS;
      if (t.coef > FINAL_BLOWS) return { ...b, ord: [{ exp: ZERO, coef: FINAL_BLOWS }], regrew: 0 };
      if (t.coef > 1) return { ...b, ord: [{ exp: ZERO, coef: t.coef - 1 }], regrew: 0 };
      return this.finishAstro(b, rules, f, true);
    }
    const k = finiteValue(t.exp);
    if (k !== null && k <= 3) {
      if (t.coef > CALM_SUCC_BURST) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: CALM_SUCC_BURST }], regrew: 0 };
      }
      if (t.coef > 2) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: 2 }], regrew: 0 };
      }
      if (t.coef === 2) {
        this.kind = COPIES;
        return { ...b, ord: [{ exp: t.exp, coef: 1 }], regrew: 0 };
      }
      this.kind = BLOW;
      const burst = rules.torch ? 1 : k === 1 ? FINAL_BLOWS : CALM_SUCC_BURST;
      return { ...b, ord: [{ exp: nat(k - 1), coef: burst }], regrew: 0, base: cleanOrd };
    }
    if (t.coef > 1) {
      this.kind = COPIES;
      return { ...b, ord: [{ exp: t.exp, coef: 1 }], regrew: 0 };
    }
    this.kind = BLOW;
    const nextExp = calmLower(t.exp);
    const burst = rules.torch ? 1 : finiteValue(nextExp) === 3 ? 2 : 1;
    return { ...b, ord: [{ exp: nextExp, coef: burst }], regrew: 0, base: cleanOrd };
  }

  private burstAstro(b: Battle, i: number, t: Term, rules: Rules): Battle {
    const rest = dropOne(b.ord, i);
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const rep: Ord = torchSucc ? [{ exp: pred(t.exp), coef: 1 }] : fund([{ exp: t.exp, coef: 1 }], isSucc(t.exp) ? ASTRO_SUCC_BURST : ASTRO_LIM_BURST);
    this.kind = BLOW;
    this.open.push({ mark: rest, exp: t.exp, astro: true });
    return { ord: natSum(rest, rep), n: b.n, regrew: torchSucc ? 0 : Infinity, gain: b.gain, mark: b.mark, base: b.base ?? b.ord, floor: b.floor };
  }

  private unwindAstro(b: Battle, rules: Rules, f: Fighter): Battle {
    if (this.open.length > 1) {
      const top = this.open.pop()!;
      this.done = top.exp;
      if (cmp(top.mark, this.open[0].mark) <= 0) return this.finishAstro(b, rules, f, false);
      this.kind = COPIES;
      return { ...b, ord: top.mark, regrew: 0 };
    }
    return this.finishAstro(b, rules, f, false);
  }

  private finishAstro(b: Battle, rules: Rules, f: Fighter, all: boolean): Battle {
    const cleanOrd = b.base!;
    const clean: Battle = { ord: cleanOrd, n: b.n, regrew: 0, gain: b.gain, mark: b.mark, floor: b.floor };
    this.reset();
    this.kind = NECKS;
    const t = cleanOrd[f.canopy ? 0 : cleanOrd.length - 1];
    const take = all || t.coef <= 1 ? t.coef : t.coef > 4 ? t.coef - 2 : 1;
    return consume(clean, rules, f, take);
  }

  private sweep(b: Battle, rules: Rules, f: Fighter, brisk: boolean): Battle {
    if (b.base) return this.finishAstro(b, rules, f, brisk);
    const mark = this.open.length > 0 && !f.canopy ? this.open[0].mark : null;
    this.reset();
    this.kind = NECKS;
    if (mark) return settleAt(b, mark, rules, f);
    for (let runs = brisk ? Math.ceil(b.ord.length / SWEEP) : 1; runs > 0 && b.ord.length > 0; runs--) b = consume(b, rules, f, b.ord[f.canopy ? 0 : b.ord.length - 1].coef);
    return b;
  }
}

const SEEK_STEPS = 256;
const SEEK_EVALS = 400;

function dropTail(e: Ord, m: number): Ord {
  const out = e.slice();
  const last = out[out.length - 1];
  if (last.coef > m) out[out.length - 1] = { exp: last.exp, coef: last.coef - m };
  else out.pop();
  return out;
}

function totalAfter(b: Battle, rules: Rules, f: Fighter, j: number, goal: Decimal): Decimal | null {
  const total = shown(j > 0 ? consume(b, rules, f, j) : b, rules, f.n0);
  return total.isFinite() || goal.lte(EXACT_LIMIT) ? total : null;
}

/** Returns the battle state at which the running total first reaches goal, or null if non-exact. */
export function seek(b: Battle, rules: Rules, f: Fighter, goal: Decimal): Battle | null {
  if (rules.blood || f.regrowth.kind === "chorus" || f.pulse) return null;
  if (f.canopy) {
    let end = b;
    while (end.ord.length > 0) end = consume(end, rules, f, end.ord[0].coef);
    const left = shown(end, rules, f.n0).sub(goal);
    if (!Number.isFinite(left.toNumber()) || left.lt(0) || goal.lt(shown(b, rules, f.n0))) return null;
    return { ord: left.gt(0) ? [{ exp: ZERO, coef: left.toNumber() }] : [], n: goal, regrew: 0, gain: new Decimal(0), mark: null };
  }
  let evals = 0;
  for (let steps = 0; steps < SEEK_STEPS && b.ord.length > 0; steps++) {
    const total = shown(b, rules, f.n0);
    if (!total.isFinite()) return null;
    if (total.gte(goal)) return b;
    const i = b.ord.length - 1;
    const t = b.ord[i];
    if (isZero(t.exp)) {
      b = strike(b, rules, f, Math.min(t.coef, Math.ceil(goal.sub(total).toNumber())));
      continue;
    }
    let lo = 0;
    let hi = t.coef;
    const all = totalAfter(b, rules, f, hi, goal);
    if (all === null) return null;
    if (all.lte(goal)) {
      b = consume(b, rules, f, hi);
      continue;
    }
    while (hi - lo > 1) {
      if (++evals > SEEK_EVALS) return null;
      const mid = Math.floor((lo + hi) / 2);
      const at = totalAfter(b, rules, f, mid, goal);
      if (at === null) return null;
      if (at.lte(goal)) lo = mid;
      else hi = mid;
    }
    if (lo > 0) b = consume(b, rules, f, lo);
    const now = shown(b, rules, f.n0);
    if (now.gte(goal)) return b;
    if (rules.torch && isSucc(t.exp) && (!rules.lull || b.mark)) {
      const tail = t.exp[t.exp.length - 1].coef;
      const m = Math.min(tail, Math.ceil(goal.sub(now).toNumber()));
      const exp = dropTail(t.exp, m);
      b = settle({ ord: natSum(dropOne(b.ord, i), [{ exp, coef: 1 }]), n: b.n.add(m), regrew: 0, gain: b.gain, mark: b.mark }, f.n0);
      continue;
    }
    if (!(rules.torch && isSucc(t.exp)) && !Number.isFinite(copiesAt(f, b.ord, rules.lull && !b.mark ? new Decimal(f.n0) : b.n))) return null;
    b = strike(b, rules, f, 1);
  }
  return b.ord.length === 0 && shown(b, rules, f.n0).gte(goal) ? b : null;
}

function minus(a: Ord, b: Ord): Ord | null {
  const out: Term[] = [];
  let j = 0;
  for (const t of a) {
    const same = j < b.length && cmp(b[j].exp, t.exp) === 0;
    const left = t.coef - (same ? b[j].coef : 0);
    if (left < 0) return null;
    if (same) j++;
    if (left > 0) out.push({ exp: t.exp, coef: left });
  }
  return j === b.length ? out : null;
}

/** Returns the count of a battle at state b, or null where inside an astronomical shortcut. */
export function tally(rules: Rules, f: Fighter, b: Battle): Strength | null {
  const c = shown(b, rules, f.n0);
  if (c.isFinite()) return { kind: "num", mag: c };
  const rem = b.base ?? b.ord;
  if (rem.length === 0 || b.collapsed) return evaluate(rules, f);
  if (rules.blood || f.regrowth.kind === "chorus" || f.pulse) return { kind: "num", mag: b.floor ?? new Decimal(f.n0) };
  if (f.canopy || f.regrowth.kind === "const") {
    const total = evaluate(rules, f);
    const rest = evaluate(rules, { ...f, ord: rem });
    return total.kind === "num" && rest.kind === "num" ? { kind: "num", mag: Decimal.max(f.n0, total.mag.sub(rest.mag).add(f.n0)) } : null;
  }
  const gone = minus(f.ord, rem);
  return gone && evaluate(rules, { ...f, ord: gone });
}

export interface TermBattle {
  term: Bu.B;
  n: number;
  regrew: number;
  gain: number;
  mark: Bu.B | null;
  collapsed?: boolean;
}

const GRAFT_CAP = 16;
const GRAFT_STEP = 4;
const GRAFT_DEPTH = 20;
const TERM_OPEN_CAP = 6;

/** Returns the depth of the head that the next blow cuts. */
export function cutDepth(term: Bu.B, largestFirst: boolean): number {
  let d = 0;
  for (let sum = term; sum.length > 0; d++) sum = sum[largestFirst && d === 0 ? 0 : sum.length - 1].a;
  return d;
}

interface Step {
  sum: Bu.B;
  i: number;
}

function replaceOne(sum: Bu.B, i: number, rep: Bu.B): Bu.B {
  const rest = sum.slice();
  const t = sum[i];
  if (t.n > 1) rest[i] = { v: t.v, a: t.a, n: t.n - 1 };
  else rest.splice(i, 1);
  return Bu.natAdd(rest, rep);
}

function rebuild(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = replaceOne(path[d].sum, path[d].i, rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

function settleTerm(b: TermBattle, n0: number): TermBattle {
  if (!b.mark || Bu.cmp(b.term, b.mark) !== 0) return b;
  return { term: b.term, n: n0, regrew: b.regrew, gain: b.gain + b.n - n0, mark: null };
}

function regrownTerm(f: Fighter, term: Bu.B, n: number): number {
  const raw = f.regrowth.kind === "const" ? f.regrowth.c : f.regrowth.kind === "chorus" ? rootNecksTerm(term) : Math.min(n, REGROW_CAP);
  return effRegrowth(raw, f.divisor, f.pulse);
}

/** Applies blows to a Buchholz hydra under rules and fighter f. */
export function strikeTerm(b: TermBattle, rules: Rules, f: Fighter, many: number): TermBattle {
  const path: Step[] = [];
  for (let sum = b.term, first = f.canopy; ; first = false) {
    const i = first ? 0 : sum.length - 1;
    path.push({ sum, i });
    if (sum[i].a.length === 0) break;
    sum = sum[i].a;
  }
  const last = path.length - 1;
  const head = path[last].sum[path[last].i];
  const orpheus = Boolean(rules.lull);
  if (last === 0) {
    const k = Math.min(many, head.n);
    const rest = b.term.slice();
    if (head.n > k) rest[path[0].i] = { v: head.v, a: head.a, n: head.n - k };
    else rest.splice(path[0].i, 1);
    if (orpheus && !b.mark) return { term: rest, n: f.n0, regrew: 0, gain: b.gain + k, mark: null };
    const next: TermBattle = { term: rest, n: b.n + k, regrew: 0, gain: b.gain, mark: b.mark };
    return orpheus ? settleTerm(next, f.n0) : next;
  }
  const fresh = orpheus && !b.mark;
  const mark = fresh ? replaceOne(b.term, path[0].i, Bu.ZERO) : b.mark;
  const at = fresh ? f.n0 : b.n;
  const torch = Boolean(rules.torch && last === 1);
  if (torch && head.v === 0) {
    const p = path[0].sum[path[0].i];
    const trimmed = replaceOne(p.a, path[1].i, Bu.ZERO);
    const term = rebuild(path, 0, [{ v: p.v, a: trimmed, n: 1 }], 0);
    const next: TermBattle = { term, n: at + 1, regrew: 0, gain: b.gain, mark };
    return orpheus ? settleTerm(next, f.n0) : next;
  }
  const r = regrownTerm(f, b.term, at);
  const drain = rules.blood ? bloodDrain(r) : 0;
  const heal = f.pulse ? 1 : 0;
  const n = at - drain + heal;
  if (rules.blood && n <= 0) return { term: [], n: 0, regrew: 0, gain: b.gain + at, mark: null, collapsed: true };
  let term: Bu.B;
  if (head.v === 0) {
    const p = path[last - 1].sum[path[last - 1].i];
    const trimmed = replaceOne(p.a, path[last].i, Bu.ZERO);
    term = r === 0 ? rebuild(path, last - 1, Bu.ZERO, 0) : rebuild(path, last - 1, [{ v: p.v, a: trimmed, n: r }], 0);
  } else {
    const u = head.v - 1;
    let j = last - 1;
    while (j > 0 && path[j].sum[path[j].i].v > u) j--;
    const y = path[j].sum[path[j].i];
    let graft: Bu.B = [{ v: u, a: Bu.ZERO, n: 1 }];
    const fit = Math.floor((GRAFT_DEPTH - last) / (last - j));
    const nest = torch ? 1 : Math.min(r, GRAFT_CAP, fit);
    for (let k = Math.max(0, nest); k > 0; k--) graft = [{ v: u, a: rebuild(path, last, graft, j + 1), n: 1 }];
    term = rebuild(path, j, [{ v: y.v, a: rebuild(path, last, graft, j + 1), n: 1 }], 0);
  }
  const next: TermBattle = { term, n, regrew: r, gain: b.gain + drain, mark };
  return orpheus ? settleTerm(next, f.n0) : next;
}

function dropAll(sum: Bu.B, i: number): Bu.B {
  const rest = sum.slice();
  rest.splice(i, 1);
  return rest;
}

function rebuildAll(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = Bu.natAdd(dropAll(path[d].sum, path[d].i), rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

/** Steps a Buchholz duel visually through graft bursts and calm unwinding. */
export class TermUnfold {
  private readonly open: { mark: Bu.B; v: number; a: Bu.B }[] = [];
  private done: { v: number; a: Bu.B } | null = null;
  private unwinding = false;
  private cleaveDepth = -1;
  private cleaves = 0;
  private prunes = 0;
  private exact = true;
  private struck = false;

  reset(): void {
    this.exact = true;
    this.open.length = 0;
    this.done = null;
    this.unwinding = false;
    this.cleaveDepth = -1;
    this.cleaves = 0;
    this.prunes = 0;
  }

  private pushOpen(path: readonly Step[], limit: number): void {
    for (let e = 0; e < limit; e++) {
      const t = path[e].sum[path[e].i];
      if (t.n <= 1) continue;
      const mark = rebuild(path, e, Bu.ZERO, 0);
      const top = this.open[this.open.length - 1];
      if (!top || Bu.cmp(top.mark, mark) !== 0) this.open.push({ mark, v: t.v, a: t.a });
    }
    if (this.open.length >= TERM_OPEN_CAP) this.unwinding = true;
  }

  step(b: TermBattle, rules: Rules, f: Fighter, literal: boolean, calm = false): TermBattle {
    this.struck = false;
    const next = calm ? this.calmStep(b, rules, f) : this.unfold(b, rules, f, literal);
    this.exact &&= this.struck;
    return this.exact || next.collapsed ? next : { term: next.term, n: b.n, regrew: next.regrew, gain: b.gain, mark: b.mark };
  }

  private strike(b: TermBattle, rules: Rules, f: Fighter, many: number): TermBattle {
    this.struck = true;
    return strikeTerm(b, rules, f, many);
  }

  private unfold(b: TermBattle, rules: Rules, f: Fighter, literal: boolean): TermBattle {
    while (this.open.length > 0 && Bu.cmp(b.term, this.open[this.open.length - 1].mark) <= 0) {
      const top = this.open.pop()!;
      this.done = { v: top.v, a: top.a };
    }
    if (this.open.length === 0) this.unwinding = false;
    const path: Step[] = [];
    for (let sum = b.term, first = f.canopy; ; first = false) {
      const i = first ? 0 : sum.length - 1;
      path.push({ sum, i });
      if (sum[i].a.length === 0) break;
      sum = sum[i].a;
    }
    const last = path.length - 1;
    const head = path[last].sum[path[last].i];
    if (last === 0) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      if (literal && head.n <= LITERAL_HEADS) return this.strike(b, rules, f, 1);
      if (b.term.length === 1) {
        if (head.n <= FINAL_BLOWS) return this.strike(b, rules, f, 1);
        return this.strike(b, rules, f, head.n - FINAL_BLOWS);
      }
      return this.strike(b, rules, f, head.n);
    }
    const orpheus = Boolean(rules.lull);
    const fresh = orpheus && !b.mark;
    const mark = fresh ? replaceOne(b.term, path[0].i, Bu.ZERO) : b.mark;
    const n = fresh ? f.n0 : b.n;
    if (!literal && this.unwinding && this.open.length > 0) {
      const top = this.open.pop()!;
      this.done = { v: top.v, a: top.a };
      this.cleaveDepth = -1;
      this.cleaves = 0;
      const next: TermBattle = { term: top.mark, n: f.canopy ? n : n + 1, regrew: 0, gain: f.canopy ? b.gain + 1 : b.gain, mark };
      return orpheus ? settleTerm(next, f.n0) : next;
    }
    if (!literal && this.done) {
      for (let e = last; e >= 0; e--) {
        const t = path[e].sum[path[e].i];
        if (t.n > 1 && t.v === this.done.v && Bu.cmp(t.a, this.done.a) === 0) {
          this.done = null;
          this.cleaveDepth = -1;
          this.cleaves = 0;
          const keepOne = e === 0 && b.term.length === 1;
          const take = keepOne ? t.n - 1 : t.n;
          const rep: Bu.B = keepOne ? [{ v: t.v, a: t.a, n: 1 }] : Bu.ZERO;
          this.pushOpen(path, e);
          const term = rebuildAll(path, e, rep, 0);
          if (orpheus && !b.mark && e === 0) return { term, n: f.n0, regrew: 0, gain: b.gain + take, mark: null };
          const next: TermBattle = { term, n: f.canopy ? n : n + take, regrew: 0, gain: f.canopy ? b.gain + take : b.gain, mark };
          return orpheus ? settleTerm(next, f.n0) : next;
        }
      }
    }
    if (head.v > 0) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      const r = regrownTerm(f, b.term, n);
      if (rules.blood && n - bloodDrain(r) + (f.pulse ? 1 : 0) <= 0) {
        return { term: [], n: 0, regrew: 0, gain: b.gain + n, mark: null, collapsed: true };
      }
      if (last >= GRAFT_DEPTH - 4) {
        const drop = 4 + (this.prunes++ % 4) * 2;
        const cutAt = Math.max(2, last - drop);
        const burst = Math.max(2, Math.min(r, 8));
        const rep: Bu.B = this.prunes % 3 === 0 ? Bu.ZERO : [{ v: 0, a: Bu.ZERO, n: burst }];
        this.pushOpen(path, cutAt);
        const term = rebuildAll(path, cutAt, rep, 0);
        return { term, n: n + 1, regrew: 0, gain: b.gain, mark };
      }
      const u = head.v - 1;
      let j = last - 1;
      while (j > 0 && path[j].sum[path[j].i].v > u) j--;
      const y = path[j].sum[path[j].i];
      let graft: Bu.B = [{ v: u, a: Bu.ZERO, n: 1 }];
      const fit = Math.floor((GRAFT_DEPTH - last) / (last - j));
      const nest = rules.torch && last === 1 ? 1 : Math.min(r, GRAFT_STEP, fit);
      for (let k = Math.max(0, nest); k > 0; k--) graft = [{ v: u, a: rebuild(path, last, graft, j + 1), n: 1 }];
      this.pushOpen(path, j + 1);
      const term = rebuild(path, j, [{ v: y.v, a: rebuild(path, last, graft, j + 1), n: 1 }], 0);
      const next: TermBattle = { term, n, regrew: r, gain: b.gain, mark };
      return orpheus ? settleTerm(next, f.n0) : next;
    }
    if (literal) {
      this.cleaveDepth = -1;
      this.cleaves = 0;
      return this.strike(b, rules, f, 1);
    }
    const p = path[last - 1].sum[path[last - 1].i];
    const r = regrownTerm(f, b.term, n);
    const torch = Boolean(rules.torch && last === 1);
    if (!torch && rules.blood && n - bloodDrain(r) + (f.pulse ? 1 : 0) <= 0) {
      return { term: [], n: 0, regrew: 0, gain: b.gain + n, mark: null, collapsed: true };
    }
    if (this.cleaveDepth !== last) {
      this.cleaveDepth = last;
      this.cleaves = 0;
    }
    const cleave = !literal && !torch && head.n > 1 && last > 1 && this.cleaves < 1;
    const trimmed = cleave ? replaceOne(p.a, path[last].i, Bu.ZERO) : dropAll(p.a, path[last].i);
    const count = torch ? 1 : r;
    if (cleave) {
      this.cleaves++;
      this.pushOpen(path, last);
    } else {
      this.cleaves = 0;
      this.pushOpen(path, last - 1);
    }
    const rep: Bu.B = count === 0 ? Bu.ZERO : [{ v: p.v, a: trimmed, n: count }];
    const term = cleave ? rebuild(path, last - 1, rep, 0) : rebuildAll(path, last - 1, rep, 0);
    const next: TermBattle = { term, n: torch ? n + head.n : n, regrew: torch ? 0 : count, gain: b.gain, mark };
    return orpheus ? settleTerm(next, f.n0) : next;
  }

  private calmStep(b: TermBattle, rules: Rules, f: Fighter): TermBattle {
    const d = termDepth(b.term);
    const len = b.term.length;
    if (d > 1 && (len > 1 || b.term[0].n > 1)) {
      const keep = Math.ceil(len / 3);
      const term = len > 1 ? (f.canopy ? b.term.slice(len - keep) : b.term.slice(0, keep)) : [{ ...b.term[0], n: 1 }];
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    if (d > 2) {
      let term = shaveTerm(b.term, d);
      if (d > 14) term = shaveTerm(term, termDepth(term));
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    if (d === 2) {
      let term = shaveTerm(b.term, 2);
      const r = regrownTerm(f, b.term, b.n);
      if (term.length === 1 && term[0].n === 1 && r > 1) term = [{ v: 0, a: Bu.ZERO, n: Math.min(r, FINAL_BLOWS) }];
      return { term, n: b.n + 1, regrew: 0, gain: b.gain, mark: b.mark };
    }
    const i = f.canopy ? 0 : b.term.length - 1;
    const head = b.term[i];
    if (b.term.length > 1) return this.strike(b, rules, f, head.n);
    if (head.n > FINAL_BLOWS) return this.strike(b, rules, f, head.n - FINAL_BLOWS);
    return this.strike(b, rules, f, 1);
  }
}

/** Returns true when a battle is down to its final neck or bare heads. */
export function windingDown(b: Battle, rules: Rules, f: Fighter): boolean {
  if (b.ord.length === 0) return false;
  if (b.base && b.base.length === 1 && b.base[0].coef === 1) return true;
  if (b.base) return false;
  if (b.ord.length === 1 && isZero(b.ord[0].exp)) return true;
  const topFinite = finiteValue(b.ord[0].exp);
  if (f.canopy) return topFinite !== null && (b.ord.length === 1 ? topFinite <= 3 : topFinite <= 2);
  if (b.ord.length > 2) return false;
  const top = b.ord[0];
  if (top.coef > 1) return false;
  const at = rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
  const r = copiesAt(f, b.ord, at);
  if (b.ord.length === 1 && (!shown(b, rules, f.n0).isFinite() || !Number.isFinite(r) || r <= 1)) return true;
  if (topFinite !== 1) return false;
  if (b.ord.length === 2 && !isZero(b.ord[1].exp)) return false;
  return Number.isFinite(r);
}

/** Returns true when a Buchholz battle is down to shallow bare root heads. */
export function windingDownTerm(b: TermBattle): boolean {
  return b.term.length > 0 && termDepth(b.term) <= 1;
}

/** Returns the depth of a Buchholz hydra's deepest head, or 0 if empty. */
export function termDepth(b: Bu.B): number {
  let d = 0;
  for (const t of b) d = Math.max(d, 1 + termDepth(t.a));
  return d;
}

/** Cuts every head at depth d and merges neighbouring bare heads. */
export function shaveTerm(b: Bu.B, d: number): Bu.B {
  const out: Bu.BTerm[] = [];
  for (const t of b) {
    const next: Bu.BTerm = t.a.length === 0 ? t : { v: t.v, a: d > 2 ? shaveTerm(t.a, d - 1) : Bu.ZERO, n: t.n };
    const last = out[out.length - 1];
    if (last && last.v === next.v && last.a.length === 0 && next.a.length === 0) out[out.length - 1] = { v: last.v, a: Bu.ZERO, n: last.n + next.n };
    else out.push(next);
  }
  return out;
}
