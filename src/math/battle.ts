import Decimal from "break_eternity.js";
import * as Bu from "./buchholz";
import { bigText, powBig } from "./magnitude";
import { OMEGA, ONE, type Ord, type Term, ZERO, add, cmp, finiteValue, fund, isSucc, isZero, mulNat, nat, natSum, omegaPow, pred, toHtml, toText } from "./ordinal";

export type Regrowth = { kind: "const"; c: number } | { kind: "lin" } | { kind: "chorus" };
export type AspectId = "hydria" | "spire" | "aegis";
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
  aspects: readonly AspectId[];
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
  const g = finiteValue(gamma);
  if (n.lte(1)) return n.eq(1) ? new Decimal(2) : g === 0 ? new Decimal(1) : n;
  if (--ctx.left < 0 || ctx.depth > MAX_DEPTH) throw OVERFLOW;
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

/** Prepares a fighter by applying Brood, the Spire, Hubris, and Lull. */
export function prepare(rules: Rules, f: Fighter): Fighter {
  let ord = f.ord;
  let term = f.term;
  let label = f.label;
  const rawN0 = f.n0;
  let n0 = f.n0;
  if (f.brood > 0) {
    if (term) term = Bu.natAdd(term, Bu.nat(f.brood));
    else ord = natSum(ord, nat(f.brood));
  }
  const spire = f.aspects.includes("spire");
  if (spire) {
    if (term) {
      term = [{ v: 0, a: term, n: 1 }];
      label = Bu.termHtml(term);
    } else {
      ord = ord.length > 0 ? omegaPow(ord) : [];
    }
    n0 = 1;
  }
  const divisor = rules.hubris ? Math.max(1, rawN0) : 1;
  const canopy = Boolean(rules.volley || f.aspects.includes("aegis"));
  const pulse = f.aspects.includes("hydria");
  const startN = rules.lull ? 1 : n0;
  return { ...f, ord, term, label, n0: startN, rawN0, divisor, canopy, pulse };
}

const CUT_WALK = 4096;

/** Returns the non-bare cuts that clear one neck ω^exp under constant regrowth r. */
function nonRootTerm(exp: Ord, r: number): Decimal {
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
  seared?: boolean;
  vanished?: boolean;
}

function genRegrow(n: Decimal, ctx: GenCtx): Decimal {
  let r = n.div(ctx.divisor).floor();
  if (ctx.pulse) r = r.div(2).floor();
  return r;
}

const HALF_SAFE = 2 ** 52;

/** Cuts count root necks ω from counter n, with drain and heal per cut. */
function omegaRun(count: Decimal, n: Decimal, ctx: GenCtx): Decimal {
  if (count.lte(0) || ctx.collapsed) return n;
  const heal = ctx.pulse ? 1 : 0;
  const half = ctx.pulse ? 2 : 1;
  let x = n.toNumber();
  let done = 0;
  let drained = 0;
  const total = count.toNumber();
  while (done < total && x <= HALF_SAFE) {
    const r = Math.floor(Math.floor(x / ctx.divisor) / half);
    if (r === 0 && ctx.seared) {
      ctx.vanished = true;
      ctx.drained = ctx.drained.add(drained);
      return new Decimal(x + heal);
    }
    const drain = ctx.blood && r > 0 ? Math.ceil(r / 3) : 0;
    const next = x - drain + heal;
    if (ctx.blood && next <= 0) {
      ctx.collapsed = true;
      ctx.drained = ctx.drained.add(drained);
      return new Decimal(x);
    }
    if (next + r === x) {
      ctx.drained = ctx.drained.add(drained).add(count.sub(done).mul(drain));
      return new Decimal(x);
    }
    drained += drain;
    x = next + r;
    done++;
  }
  ctx.drained = ctx.drained.add(drained);
  if (done >= total) return new Decimal(x);
  const d = ctx.divisor * half;
  const q = 1 + (ctx.blood ? 2 / 3 : 1) / d;
  const c = count.sub(done);
  const from = done === 0 ? n : new Decimal(x);
  const lift = heal / (q - 1);
  const out = powBig(q, c).mul(from.add(lift)).sub(lift);
  if (ctx.blood) ctx.drained = ctx.drained.add(out.sub(from).sub(c.mul(heal)).div((q - 1) * 3 * d));
  return out;
}

function dropTail(e: Ord, m: number): Ord {
  const out = e.slice();
  const last = out[out.length - 1];
  if (last.coef > m) out[out.length - 1] = { exp: last.exp, coef: last.coef - m };
  else out.pop();
  return out;
}

function genStep(gamma: Ord, n: Decimal, ctx: GenCtx): Decimal {
  if (ctx.collapsed) return n;
  if (--ctx.left < 0 || ctx.depth > MAX_DEPTH) throw OVERFLOW;
  for (;;) {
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
    if (rDec.lte(0)) {
      if (ctx.seared) ctx.vanished = true;
      return nextN;
    }
    if (g === 1) return nextN.add(rDec);
    if (g === 2) return omegaRun(rDec, nextN, ctx);
    if (rDec.eq(1)) {
      if (--ctx.left < 0) throw OVERFLOW;
      if (isSucc(gamma) && nextN.eq(n)) {
        const tail = gamma[gamma.length - 1].coef;
        if (drain.gt(0)) ctx.drained = ctx.drained.add(tail - 1);
        gamma = dropTail(gamma, tail);
      } else gamma = isSucc(gamma) ? pred(gamma) : fund(gamma, 1);
      n = nextN;
      continue;
    }
    if (ctx.blood && !ctx.pulse && ctx.divisor === 1 && g === null && rDec.gte(3)) {
      ctx.collapsed = true;
      return nextN;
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
}

function genIterate(delta: Ord, count: number, n: Decimal, ctx: GenCtx): Decimal {
  if (count <= 0 || ctx.collapsed) return n;
  if (ctx.blood && n.lte(0)) {
    ctx.collapsed = true;
    return new Decimal(0);
  }
  const d = finiteValue(delta);
  if (d === 0) return n.add(count);
  if (d === 1) return omegaRun(new Decimal(count), n, ctx);
  if (d === 2) {
    const div = ctx.divisor * (ctx.pulse ? 2 : 1);
    const minSafe = ctx.blood ? Math.max(6 * div, 32) : Math.max(2 * div, 16);
    if (n.gte(minSafe)) {
      let done = 0;
      let cur = n;
      while (done < count && cur.lt(TOWER_LIMIT)) {
        cur = genStep(delta, cur, ctx);
        if (ctx.collapsed || ctx.vanished) return cur;
        done++;
      }
      return done < count ? cur.layeradd10(count - done) : cur;
    }
  }
  if (count > ctx.left) throw OVERFLOW;
  let cur = n;
  for (let i = 0; i < count; i++) {
    cur = genStep(delta, cur, ctx);
    if (ctx.collapsed || ctx.vanished) return cur;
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
          if (ctx.collapsed || ctx.vanished) return { kind: "num", mag: cur };
        }
      } else {
        cur = genIterate(t.exp, t.coef, cur, ctx);
        if (ctx.collapsed || ctx.vanished) return { kind: "num", mag: cur };
      }
    } catch (e) {
      if (e !== OVERFLOW) throw e;
      ctx.depth = 0;
      const rest: Term[] = alpha.slice(0, i);
      const r = genRegrow(cur, ctx).toNumber();
      if (!isSucc(t.exp) && r >= 1 && r < EXACT_LIMIT) {
        if (t.coef - done > 1) rest.push({ exp: t.exp, coef: t.coef - done - 1 });
        rest.push({ exp: fund(t.exp, r), coef: 1 });
      } else rest.push({ exp: t.exp, coef: t.coef - done });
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

function genCtx(f: Fighter, blood: boolean, seared: boolean): GenCtx {
  return { divisor: f.divisor, pulse: f.pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false, seared };
}

function evalGenHardy(alpha: Ord, n0: Decimal, divisor: number, pulse: boolean, blood: boolean): Strength {
  const ctx: GenCtx = { divisor, pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false };
  const res = evalGenHardyCtx(alpha, n0, ctx);
  if (res.kind === "num" && ctx.drained.gt(0)) return { kind: "num", mag: res.mag.add(ctx.drained) };
  return res;
}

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
        addTerm(prev, spawned);
        if (pulse) pulseBonus = pulseBonus.add(k);
      }
    } else {
      const r = w.div(div).floor();
      if (r.lte(0)) {
        terms.shift();
        w = w.sub(k);
        if (pulse) pulseBonus = pulseBonus.add(k);
        continue;
      }
      const rNum = r.toNumber();
      if (rNum > CHORUS_FUND) return finish();
      terms.shift();
      addTerm(fund(exp, rNum), k);
      if (pulse) pulseBonus = pulseBonus.add(k);
    }
  }
  return { kind: "num", mag: w.add(nStart).add(pulseBonus) };
}

/** Returns the sum of floor((a + j) / d) over j below m. */
function floorSum(a: Decimal, m: Decimal, d: number): Decimal {
  const prefix = (x: Decimal): Decimal => {
    const q = x.div(d).floor();
    return q.mul(q.sub(1)).mul(d).div(2).add(q.mul(x.sub(q.mul(d))));
  };
  return prefix(a.add(m)).sub(prefix(a));
}

/** Evaluates the slow-growing value G_alpha(c) for a counter of any size. */
function slowAt(alpha: Ord, c: Decimal): Decimal {
  if (c.lt(EXACT_INT)) return slow(alpha, c.toNumber());
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add(c.pow(slowAt(t.exp, c)).mul(t.coef));
  return sum;
}

const EXACT_INT = 2 ** 53;
const GROUPED_CUTS = 4096;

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

function ordKey(a: Ord): string {
  let out = "";
  for (const t of a) out += `${t.coef}(${ordKey(t.exp)})`;
  return out;
}

const DEPTH_TOP = 8;
const DEPTH_EXACT = 64;
const DEPTH_PANELS = 4;
const DEPTH_LOOP = 2048;
const DEPTH_SMALL = 1e6;
const DEPTH_BUDGET = 400;

function chorusDepthRange(exp: Ord, lo: number, count: number, divisor: number, pulse: boolean, torch: boolean): Decimal {
  if (count <= 0) return new Decimal(0);
  if (isZero(exp)) return new Decimal(count);
  const div = divisor * (pulse ? 2 : 1);
  const heal = pulse ? 1 : 0;
  const memo = new Map<string, Decimal>();
  let budget = DEPTH_BUDGET;
  const seared = (e: Ord, r: number): Decimal => {
    let total = new Decimal(1);
    let cur = e;
    for (let steps = 0; !isZero(cur); steps++) {
      if (isSucc(cur)) {
        const k = cur[cur.length - 1].coef;
        total = total.add(k);
        cur = dropTail(cur, k);
      } else if (r <= 0) return total.sub(1).add(heal);
      else if (steps > CUT_WALK) return total.add(slow(cur, r));
      else {
        total = total.add(heal);
        cur = fund(cur, r);
      }
    }
    return total;
  };
  const prefix = (y: number): number => {
    const q = Math.floor(y / div);
    return (q * (q - 1) * div) / 2 + q * (y - q * div);
  };
  const square = (x: number): number => {
    const r = Math.floor((x + 1) / div);
    return r <= 0 ? heal : heal * (1 + r) + prefix(x + 1 + r) - prefix(x + 1);
  };
  const blows = (e: Ord, x: number): Decimal => {
    if (isZero(e)) return new Decimal(1);
    const r = Math.floor((x + 1) / div);
    if (torch) return seared(e, r);
    if (r <= 0) return new Decimal(heal);
    const k = finiteValue(e);
    if (k === 1) return new Decimal(heal + r);
    if (k === 2) return x < DEPTH_SMALL ? new Decimal(square(x)) : floorSum(new Decimal(x + 1), new Decimal(r), div).add(heal * (1 + r));
    const key = `${ordKey(e)}:${x}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const floor = slow([{ exp: e, coef: 1 }], r);
    let out: Decimal;
    if (--budget < 0 || floor.gt(EXACT_INT)) out = floor;
    else if (isSucc(e)) out = range(pred(e), x, r).add(heal);
    else out = blows(fund(e, r), x).add(heal);
    memo.set(key, out);
    return out;
  };
  const range = (e: Ord, start: number, cnt: number): Decimal => {
    if (cnt <= 0) return new Decimal(0);
    const k = finiteValue(e);
    if (k !== null && (torch || k === 0)) return new Decimal(cnt * (k + 1));
    if (k === 1) return floorSum(new Decimal(start + 1), new Decimal(cnt), div).add(heal * cnt);
    if (k === 2 && cnt <= DEPTH_LOOP && start + cnt < DEPTH_SMALL) {
      let sum = 0;
      for (let j = 0; j < cnt; j++) sum += square(start + j);
      return new Decimal(sum);
    }
    if (cnt <= DEPTH_EXACT) {
      let sum = new Decimal(0);
      for (let j = 0; j < cnt; j++) sum = sum.add(blows(e, start + j));
      return sum;
    }
    let sum = new Decimal(0);
    const top = cnt - DEPTH_TOP;
    for (let d = DEPTH_TOP; d > 0; d--) sum = sum.add(blows(e, start + cnt - d));
    const h = (top - 1) / DEPTH_PANELS;
    let area = new Decimal(0);
    for (let i = 0; i <= DEPTH_PANELS; i++) area = area.add(blows(e, start + Math.round(i * h)).mul(i === 0 || i === DEPTH_PANELS ? 1 : i % 2 === 1 ? 4 : 2));
    return sum.add(area.mul(h / 3)).add(blows(e, start).add(blows(e, start + top - 1)).div(2)).floor();
  };
  return range(exp, lo, count);
}

function evalChorusDepthFirst(alpha: Ord, divisor: number, pulse: boolean, torch: boolean, startN: number): Strength {
  let sum = new Decimal(startN);
  let bg = rootNecksOrd(alpha);
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    bg -= t.coef;
    sum = sum.add(chorusDepthRange(t.exp, bg, t.coef, divisor, pulse, torch));
  }
  return { kind: "num", mag: sum };
}

interface BloodRun {
  n: number;
  count: Decimal;
  collapsed: boolean;
}

/** Cuts k copies of ω^exp under constant regrowth and Blood-Price until a fatal dive. */
function bloodTerm(run: BloodRun, exp: Ord, k: number, r: number, drain: number, heal: number): void {
  if (isZero(exp)) {
    run.n = Math.min(1e15, run.n + k);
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
    run.n = Math.min(1e15, run.n + step);
    if (j >= 64 && step >= 0) {
      run.count = run.count.add(gain.add(cuts.mul(heal)).mul(k - j - 1));
      run.n = Math.min(1e15, run.n + step * (k - j - 1));
      return;
    }
  }
}

const EXACT_BLOWS = 4096;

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
function torchLimitCuts(alpha: Ord, r: number): Decimal {
  let total = new Decimal(0);
  for (const t of alpha) {
    if (isZero(t.exp)) continue;
    const one = r === 0 ? new Decimal(dropTail(t.exp, torchLead(t.exp)).length > 0 ? 1 : 0) : nonRootCuts(t.exp, r);
    total = total.add(one.mul(t.coef));
  }
  return total;
}

/** Returns the +1 steps and heals of the Torch necks of alpha. */
function torchSum(alpha: Ord, r: number, heal: number): Decimal {
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add((isZero(t.exp) ? new Decimal(1) : torchGain(t.exp, r)).mul(t.coef));
  return heal > 0 ? sum.add(torchLimitCuts(alpha, r).mul(heal)) : sum;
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

const PSI_EXACT_BLOWS = 64;
const PSI_EXACT_DEPTH = 4;

/** Plays a short Buchholz duel blow by blow, or returns null when it runs long. */
function psiExact(rules: Rules, f: Fighter): Strength | null {
  let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
  for (let i = 0; i < PSI_EXACT_BLOWS; i++) {
    if (b.term.length === 0 || b.collapsed) return { kind: "num", mag: new Decimal(shownTerm(b, rules, f.n0)) };
    if (termDepth(b.term) > PSI_EXACT_DEPTH) return null;
    b = strikeTerm(b, rules, f, PSI_EXACT_BLOWS);
  }
  return null;
}

function psiBattle(rules: Rules, f: Fighter): Strength {
  const exact = psiExact(rules, f);
  if (exact) return exact;
  const spire = f.aspects.includes("spire");
  const baseTerm = spire ? f.term![0].a.filter((s) => s.a.length > 0 || s.v > 0) : f.term!.filter((s) => s.a.length > 0 || s.v > 0);
  const core = baseTerm.length > 0 ? baseTerm : f.term!;
  const coreLabel = Bu.termHtml(core);
  const lull = Boolean(rules.lull);
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;
  const w0 = rootNecksTerm(f.term!);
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
    arg: new Decimal(arg),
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
    const fixed = Math.min(3, Math.floor(effectiveN / (2 * f.divisor)));
    return fixed >= 2 ? makeG(fixed, effectiveN) : { kind: "num", mag: new Decimal(effectiveN) };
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
    const heal = f.pulse ? 1 : 0;
    const drain = blood ? bloodDrain(r) : 0;
    const net = drain - heal;
    if (net > 0 && (r <= 2 || (f.canopy && torch))) {
      const sim = simulateExact(rules, f, EXACT_BLOWS);
      if (sim.finished) return { kind: "num", mag: new Decimal(sim.blows) };
    }
    if (net > 0) {
      if (f.canopy) {
        const cuts = torch ? torchLimitCuts(ord, r) : nonRootCuts(ord, r);
        if (cuts.mul(net).gte(startN)) return { kind: "num", mag: new Decimal(startN + heal * Math.floor((startN - 1) / net)) };
        return { kind: "num", mag: (torch ? torchSum(ord, r, heal) : slow(ord, r).add(f.pulse ? cuts : 0)).add(startN) };
      }
      const run: BloodRun = { n: startN, count: new Decimal(startN), collapsed: false };
      for (let i = ord.length - 1; i >= 0 && !run.collapsed; i--) {
        const t = ord[i];
        if (!torch || isZero(t.exp)) {
          if (lull && !isZero(t.exp)) {
            const one: BloodRun = { n: startN, count: new Decimal(0), collapsed: false };
            bloodTerm(one, t.exp, 1, r, drain, heal);
            run.count = run.count.add(one.collapsed ? one.count : one.count.mul(t.coef));
            run.collapsed = one.collapsed;
          } else bloodTerm(run, t.exp, t.coef, r, drain, heal);
          continue;
        }
        for (let j = 0; j < Math.min(t.coef, TORCH_COPIES) && !run.collapsed; j++) {
          const sub: BloodRun = { n: lull ? startN : run.n, count: new Decimal(0), collapsed: false };
          for (let m = t.exp.length - 1; m >= 0 && !sub.collapsed; m--) bloodTerm(sub, t.exp[m].exp, t.exp[m].coef, r, drain, heal);
          run.count = run.count.add(sub.count).add(sub.collapsed ? 0 : 1);
          run.collapsed = sub.collapsed;
          if (!lull) run.n = Math.min(1e15, sub.n + 1);
        }
      }
      return { kind: "num", mag: run.count };
    }
    if (torch) return { kind: "num", mag: torchSum(ord, r, heal).add(startN) };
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
      const sim = simulateExact(rules, f, EXACT_BLOWS);
      if (sim.finished) return { kind: "num", mag: new Decimal(sim.blows) };
      const net = bloodDrain(r0) - (f.pulse ? 1 : 0);
      return { kind: "num", mag: new Decimal(startN + (f.pulse ? Math.floor((startN - 1) / net) : 0)) };
    }
    return evalChorusDepthFirst(ord, f.divisor, f.pulse, torch, startN);
  }

  if (lull && f.canopy && effRegrowth(startN, f.divisor, f.pulse) === 0) {
    const sim = simulateExact(rules, f, EXACT_BLOWS);
    if (sim.finished) return { kind: "num", mag: new Decimal(sim.blows) };
  }

  if (f.canopy) {
    if (torch) {
      const sim = simulateExact(rules, f, EXACT_BLOWS);
      if (sim.finished) return { kind: "num", mag: new Decimal(sim.blows) };
      const ctx = genCtx(f, blood, true);
      let cur = new Decimal(startN);
      let tail = new Decimal(0);
      for (const t of ord) {
        if (isZero(t.exp)) {
          tail = tail.add(t.coef);
          continue;
        }
        for (let j = 0; j < Math.min(t.coef, TORCH_COPIES); j++) {
          const r = evalGenHardyCtx(t.exp, cur, ctx);
          if (ctx.collapsed) return { kind: "num", mag: (r.kind === "num" ? r.mag : cur).add(tail).add(ctx.drained) };
          if (r.kind !== "num") return { kind: "fgh", index: r.kind === "fgh" ? r.index : t.exp, arg: r.kind === "fgh" ? r.arg : cur, approx: true };
          cur = r.mag;
          if (!ctx.vanished) tail = tail.add(1);
          ctx.vanished = false;
        }
      }
      return { kind: "num", mag: cur.add(tail).add(ctx.drained) };
    }
    if (blood) return evalCanopyBloodHardy(ord, startN, f.divisor, f.pulse);
    if (f.pulse) return evalCanopyPulseHardy(ord, startN, f.divisor);
    const r = effRegrowth(startN, f.divisor, f.pulse);
    return { kind: "num", mag: slow(ord, r).add(startN) };
  }

  if (torch) {
    if (lull) {
      let sum = new Decimal(startN);
      for (let i = ord.length - 1; i >= 0; i--) {
        const t = ord[i];
        if (isZero(t.exp)) {
          sum = sum.add(t.coef);
          continue;
        }
        const ctx = genCtx(f, blood, true);
        const r = evalGenHardyCtx(t.exp, new Decimal(startN), ctx);
        if (ctx.collapsed) return { kind: "num", mag: sum.add(r.kind === "num" ? r.mag.add(ctx.drained).sub(startN) : 0) };
        if (r.kind !== "num") return r;
        sum = sum.add(r.mag.add(ctx.drained).sub(startN).add(ctx.vanished ? 0 : 1).mul(t.coef));
      }
      return { kind: "num", mag: sum };
    }
    const ctx = genCtx(f, blood, true);
    let cur = new Decimal(startN);
    for (let i = ord.length - 1; i >= 0; i--) {
      const t = ord[i];
      if (isZero(t.exp)) {
        cur = cur.add(t.coef);
        continue;
      }
      const k = finiteValue(t.exp);
      if (k !== null) {
        cur = cur.add(t.coef * (k + 1));
        continue;
      }
      for (let j = 0; j < t.coef; j++) {
        const r = j < TORCH_COPIES ? evalGenHardyCtx(t.exp, cur, ctx) : ({ kind: "fgh", index: add(t.exp, nat(1)), arg: cur, approx: true } as const);
        if (ctx.collapsed) return { kind: "num", mag: (r.kind === "num" ? r.mag : cur).add(ctx.drained) };
        if (r.kind === "num") {
          cur = ctx.vanished ? r.mag : r.mag.add(1);
          ctx.vanished = false;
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
    let sum = new Decimal(startN);
    for (let i = ord.length - 1; i >= 0; i--) {
      const t = ord[i];
      if (isZero(t.exp)) {
        sum = sum.add(t.coef);
        continue;
      }
      const ctx = genCtx(f, blood, false);
      const one = evalGenHardyCtx([{ exp: t.exp, coef: 1 }], new Decimal(startN), ctx);
      if (ctx.collapsed) return { kind: "num", mag: sum.add(one.kind === "num" ? one.mag.add(ctx.drained).sub(startN) : 0) };
      if (one.kind !== "num") return one;
      sum = sum.add(one.mag.add(ctx.drained).sub(startN).mul(t.coef));
    }
    return { kind: "num", mag: sum };
  }

  return evalGenHardy(ord, new Decimal(startN), f.divisor, f.pulse, blood);
}

/** Prepares and evaluates a fighter against opponent rules. */
export function battle(rules: Rules, f: Fighter): Strength {
  return evaluate(rules, prepare(rules, f));
}

const settledFgh = new WeakMap<object, Strength>();

/** Applies the lowest terms of an H symbol while the result fits a Decimal. */
function settled(s: Strength): Strength {
  if (s.kind !== "fgh") return s;
  let out = settledFgh.get(s);
  if (!out) {
    const h = hardy(s.index, s.arg);
    settledFgh.set(s, (out = h.kind === "num" ? h : { ...h, approx: s.approx }));
  }
  return out;
}

/** Orders counts: numbers below symbols past Decimal range, symbols by Hardy index, then argument. */
export function cmpStrength(x: Strength, y: Strength): number {
  const a = settled(x);
  const b = settled(y);
  if (a.kind === "num" && b.kind === "num") return a.mag.cmp(b.mag);
  if (a.kind === "num" || b.kind === "num") return a.kind === "num" ? -1 : 1;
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

export type DuelLevel = 1 | 2 | 3 | 4 | 5;

export interface CanopyTerm {
  readonly exp: Ord;
  readonly coef: Decimal;
}

interface Frame {
  ord: Ord;
  n: Decimal;
  regrew: number;
}

export interface Battle extends Frame {
  gain: Decimal;
  mark: Ord | null;
  collapsed?: boolean;
  floor?: Decimal | undefined;
  exactCount?: Strength | undefined;
  canopy?: readonly CanopyTerm[] | undefined;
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

function dropMany(ord: Ord, i: number, k: number): Ord {
  const rest = ord.slice();
  if (rest[i].coef > k) rest[i] = { exp: rest[i].exp, coef: rest[i].coef - k };
  else rest.splice(i, 1);
  return rest;
}

function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: new Decimal(n0), regrew: b.regrew, gain: b.gain.add(b.n).sub(n0), mark: null, floor: b.floor, exactCount: b.exactCount };
}

/** Applies up to many blows under rules and prepared fighter f. */
export function strike(b: Battle, rules: Rules, f: Fighter, many: number): Battle {
  const i = f.canopy ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const orpheus = Boolean(rules.lull);
  if (isZero(t.exp)) {
    const k = Math.min(many, t.coef);
    const rest = dropMany(b.ord, i, k);
    if (orpheus && !b.mark) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(k), mark: null, floor: b.floor, exactCount: b.exactCount };
    const next: Battle = { ord: rest, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark, floor: b.floor, exactCount: b.exactCount };
    return orpheus ? settle(next, f.n0) : next;
  }
  const at = orpheus && !b.mark ? new Decimal(f.n0) : b.n;
  const torchSucc = Boolean(rules.torch && isSucc(t.exp));
  if (!torchSucc && !Number.isFinite(copiesAt(f, b.ord, at))) return consume(b, rules, f, 1);
  const mark = orpheus && !b.mark ? dropOne(b.ord, i) : b.mark;
  const rest = dropOne(b.ord, i);
  if (torchSucc) {
    const next: Battle = { ord: natSum(rest, [{ exp: pred(t.exp), coef: 1 }]), n: at.add(1), regrew: 0, gain: b.gain, mark, floor: b.floor, exactCount: b.exactCount };
    return orpheus ? settle(next, f.n0) : next;
  }
  const r = copiesAt(f, b.ord, at);
  const drain = rules.blood ? bloodDrain(r) : 0;
  const heal = f.pulse ? 1 : 0;
  const nextN = at.sub(drain).add(heal);
  if (rules.blood && nextN.lte(0)) {
    return { ord: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(orpheus ? at.sub(f.n0) : at), mark: null, collapsed: true, floor: b.floor, exactCount: b.exactCount };
  }
  const nextOrd = r === 0 ? rest : natSum(rest, fund([{ exp: t.exp, coef: 1 }], r));
  const next: Battle = { ord: nextOrd, n: nextN, regrew: r, gain: b.gain.add(drain), mark, floor: b.floor, exactCount: b.exactCount };
  return orpheus ? settle(next, f.n0) : next;
}

/** Returns the running total of a battle, monotonic even under Lull or Blood-Price. */
export function shown(b: Battle, rules: Rules, n0: number): Decimal {
  return rules.lull ? b.gain.add(n0).add(b.mark ? b.n.sub(n0) : 0) : b.n.add(b.gain);
}

export function shownTerm(b: TermBattle, rules: Rules, n0: number): number {
  return rules.lull ? n0 + b.gain + (b.mark ? b.n - n0 : 0) : b.n + b.gain;
}

/** Classifies a CNF exponent into one of the five discrete Arena blow levels. */
export function expScale(exp: Ord): DuelLevel {
  if (exp.length === 0) return 1;
  const top = exp[0];
  if (exp.length === 1 && isZero(top.exp)) return top.coef === 1 ? 2 : 3;
  if (top.exp.length === 1 && isZero(top.exp[0].exp) && top.exp[0].coef === 1) return 4;
  return 5;
}

function stripExp(exp: Ord): Ord | null {
  if (exp.length > 1) {
    const drop = exp.length > 10 ? 3 : exp.length > 4 ? 2 : 1;
    return exp.slice(0, exp.length - drop);
  }
  const top = exp[0];
  if (!top || isZero(top.exp)) return null;
  if (top.coef > 1) return [{ exp: top.exp, coef: 1 }];
  const inner = stripExp(top.exp);
  return inner ? [{ exp: inner, coef: 1 }] : null;
}

function maxStrength(a: Strength | undefined, b: Strength | undefined): Strength | undefined {
  if (!a) return b;
  if (!b) return a;
  return cmpStrength(a, b) >= 0 ? a : b;
}

function capStrength(val: Strength | undefined, cap: Strength | undefined): Strength | undefined {
  if (!val || !cap) return val;
  return cmpStrength(val, cap) <= 0 ? val : cap;
}

function advanceStrength(prev: Strength | undefined, added: Ord, cap: Strength | undefined, fallbackArg: Decimal): Strength | undefined {
  const baseIdx = prev && prev.kind === "fgh" ? prev.index : ZERO;
  const baseArg = prev && prev.kind === "fgh" ? prev.arg : prev && prev.kind === "num" && prev.mag.isFinite() ? Decimal.max(2, prev.mag) : Decimal.max(2, fallbackArg);
  const next: Strength = { kind: "fgh", index: natSum(baseIdx, added), arg: baseArg, approx: true };
  return capStrength(maxStrength(prev, next), cap);
}

function evalHardySegment(gone: Ord, startN: Decimal, rules: Rules, f: Fighter): { res: Strength; drained: Decimal; collapsed: boolean } {
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const ctx = genCtx(f, blood, torch);
  if (!torch) {
    const res = evalGenHardyCtx(gone, startN, ctx);
    return { res, drained: ctx.drained, collapsed: ctx.collapsed };
  }
  let cur = startN;
  for (let i = gone.length - 1; i >= 0; i--) {
    const t = gone[i];
    if (isZero(t.exp)) {
      cur = cur.add(t.coef);
      continue;
    }
    const k = finiteValue(t.exp);
    if (k !== null) {
      cur = cur.add(t.coef * (k + 1));
      continue;
    }
    for (let j = 0; j < t.coef; j++) {
      const r = j < TORCH_COPIES ? evalGenHardyCtx(t.exp, cur, ctx) : ({ kind: "fgh", index: add(t.exp, ONE), arg: cur, approx: true } as const);
      if (ctx.collapsed) return { res: r, drained: ctx.drained, collapsed: true };
      if (r.kind === "num") {
        cur = ctx.vanished ? r.mag : r.mag.add(1);
        ctx.vanished = false;
        continue;
      }
      if (r.kind !== "fgh") return { res: r, drained: ctx.drained, collapsed: false };
      let index: Ord = ZERO;
      for (let m = 0; m < i; m++) index = add(index, mulNat(add(gone[m].exp, ONE), gone[m].coef));
      index = add(index, mulNat(add(t.exp, ONE), t.coef - j - 1));
      return { res: { kind: "fgh", index: add(index, r.index), arg: r.arg, approx: true }, drained: ctx.drained, collapsed: false };
    }
  }
  return { res: { kind: "num", mag: cur }, drained: ctx.drained, collapsed: false };
}

/** Cuts k copies of the rightmost term; returns null on Blood-Price collapse. */
function evalDrop(b: Battle, rules: Rules, f: Fighter, k: number, cap?: Strength): Battle | null {
  const i = b.ord.length - 1;
  const t = b.ord[i];
  const take = Math.min(k, t.coef);
  if (take <= 0) return b;
  if (isZero(t.exp)) return strike(b, rules, f, take);
  const rest = dropMany(b.ord, i, take);
  const gone: Ord = [{ exp: t.exp, coef: take }];
  const curShown = shown(b, rules, f.n0);
  const floor = curShown.isFinite() ? curShown : b.floor;
  const lullFresh = Boolean(rules.lull && !b.mark);
  const at = lullFresh ? new Decimal(f.n0) : b.n;

  if (f.regrowth.kind === "const") {
    const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
    const heal = f.pulse ? 1 : 0;
    const drain = rules.blood ? bloodDrain(r) : 0;
    const net = drain - heal;
    if (rules.blood && net > 0) {
      if (!at.isFinite() || at.gt(1e15)) return null;
      const run: BloodRun = { n: at.toNumber(), count: at, collapsed: false };
      if (!rules.torch) {
        if (lullFresh) {
          const one: BloodRun = { n: f.n0, count: new Decimal(0), collapsed: false };
          bloodTerm(one, t.exp, 1, r, drain, heal);
          if (one.collapsed) return null;
          return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(one.count.mul(take)), mark: null, floor, exactCount: b.exactCount };
        }
        bloodTerm(run, t.exp, take, r, drain, heal);
        if (run.collapsed) return null;
      } else {
        for (let j = 0; j < Math.min(take, TORCH_COPIES); j++) {
          const sub: BloodRun = { n: lullFresh ? f.n0 : run.n, count: new Decimal(0), collapsed: false };
          for (let m = t.exp.length - 1; m >= 0 && !sub.collapsed; m--) bloodTerm(sub, t.exp[m].exp, t.exp[m].coef, r, drain, heal);
          if (sub.collapsed) return null;
          run.count = run.count.add(sub.count).add(1);
          if (!lullFresh) run.n = Math.min(1e15, sub.n + 1);
        }
        if (take > TORCH_COPIES) return null;
      }
      if (lullFresh) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(run.count.sub(f.n0)), mark: null, floor, exactCount: b.exactCount };
      const drained = run.count.sub(run.n);
      const next: Battle = { ord: rest, n: new Decimal(run.n), regrew: 0, gain: b.gain.add(drained), mark: b.mark, floor, exactCount: b.exactCount };
      return rules.lull ? settle(next, f.n0) : next;
    }
    const cuts = rules.torch ? torchLimitCuts(gone, r) : nonRootCuts(gone, r);
    const delta = rules.torch ? torchSum(gone, r, heal) : slow(gone, r).add(f.pulse ? cuts : 0);
    if (lullFresh) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(delta), mark: null, floor, exactCount: b.exactCount };
    const drained = drain > 0 ? cuts.mul(drain) : new Decimal(0);
    const next: Battle = { ord: rest, n: b.n.add(delta).sub(drained), regrew: 0, gain: b.gain.add(drained), mark: b.mark, floor, exactCount: b.exactCount };
    return rules.lull ? settle(next, f.n0) : next;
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
    if (lullFresh) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(delta), mark: null, floor, exactCount: b.exactCount };
    const next: Battle = { ord: rest, n: b.n.add(delta), regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
    return rules.lull ? settle(next, f.n0) : next;
  }

  if (lullFresh) {
    const one = evalHardySegment([{ exp: t.exp, coef: 1 }], new Decimal(f.n0), rules, f);
    if (one.collapsed) return null;
    if (one.res.kind === "num") {
      const per = one.res.mag.add(one.drained).sub(f.n0);
      return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(per.mul(take)), mark: null, floor, exactCount: b.exactCount };
    }
    return { ord: rest, n: UNKNOWN, regrew: 0, gain: UNKNOWN, mark: null, floor, exactCount: capStrength(maxStrength(b.exactCount, one.res), cap) };
  }

  if (at.isFinite()) {
    const ev = evalHardySegment(gone, at, rules, f);
    if (ev.collapsed) return null;
    if (ev.res.kind === "num") {
      const next: Battle = { ord: rest, n: ev.res.mag, regrew: 0, gain: b.gain.add(ev.drained), mark: b.mark, floor, exactCount: b.exactCount };
      return rules.lull ? settle(next, f.n0) : next;
    }
    return { ord: rest, n: UNKNOWN, regrew: 0, gain: b.gain.add(ev.drained), mark: b.mark, floor, exactCount: capStrength(maxStrength(b.exactCount, ev.res), cap) };
  }

  if (rules.blood && !f.pulse && finiteValue(t.exp) === null) return null;
  const prevS = tally(rules, f, b) ?? undefined;
  const exactCount = advanceStrength(prevS, gone, cap, new Decimal(f.n0));
  return { ord: rest, n: UNKNOWN, regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount };
}

function syncCanopyOrd(terms: readonly CanopyTerm[]): Ord {
  return terms.map((t) => ({ exp: t.exp, coef: Math.max(1, Math.min(1e300, t.coef.toNumber())) }));
}

function initCanopyTerms(b: Battle): CanopyTerm[] {
  return b.canopy ? b.canopy.map((t) => ({ exp: t.exp, coef: t.coef })) : b.ord.map((t) => ({ exp: t.exp, coef: new Decimal(t.coef) }));
}

function addCanopyTerm(terms: { exp: Ord; coef: Decimal }[], exp: Ord, count: Decimal): void {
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

function canopyTotalW(terms: readonly CanopyTerm[]): Decimal {
  let w = new Decimal(0);
  for (const t of terms) w = w.add(t.coef);
  return w;
}

/** Cuts take copies of the tallest canopy term; returns null if finer cuts apply. */
function canopyCutBatch(b: Battle, rules: Rules, f: Fighter, take: Decimal, level: DuelLevel, cap?: Strength): Battle | null {
  const terms = initCanopyTerms(b);
  if (terms.length === 0) return b;
  const top = terms[0];
  const k = Decimal.min(take, top.coef);
  if (k.lte(0)) return b;
  const curShown = shown(b, rules, f.n0);
  const floor = curShown.isFinite() ? curShown : b.floor;
  const orpheus = Boolean(rules.lull);

  if (isZero(top.exp)) {
    if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
    else terms.shift();
    const ord = syncCanopyOrd(terms);
    if (orpheus && !b.mark) return { ord, canopy: terms, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(k), mark: null, floor, exactCount: b.exactCount };
    const next: Battle = { ord, canopy: terms, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
    return orpheus ? settle(next, f.n0) : next;
  }

  const torchSucc = Boolean(rules.torch && isSucc(top.exp));
  if (torchSucc) {
    if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
    else terms.shift();
    addCanopyTerm(terms, pred(top.exp), k);
    const ord = syncCanopyOrd(terms);
    const next: Battle = { ord, canopy: terms, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
    return orpheus ? settle(next, f.n0) : next;
  }

  const heal = f.pulse ? 1 : 0;
  const div = f.divisor * (f.pulse ? 2 : 1);

  if (isSucc(top.exp)) {
    const prevExp = pred(top.exp);
    if (f.regrowth.kind === "const") {
      const r = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
      const drain = rules.blood ? bloodDrain(r) : 0;
      const net = drain - heal;
      if (rules.blood && net > 0) {
        if (k.gt(1) && k.mul(net).gte(b.n)) return null;
        if (k.eq(1) && b.n.sub(net).lte(0)) {
          return { ord: [], canopy: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(b.n), mark: null, collapsed: true, floor, exactCount: b.exactCount };
        }
      }
      if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
      else terms.shift();
      addCanopyTerm(terms, prevExp, k.mul(r));
      const ord = syncCanopyOrd(terms);
      const nextN = rules.blood ? b.n.sub(k.mul(net)) : f.pulse ? b.n.add(k) : b.n;
      const nextGain = rules.blood ? b.gain.add(k.mul(drain)) : b.gain;
      return { ord, canopy: terms, n: nextN, regrew: k.eq(1) ? r : 0, gain: nextGain, mark: b.mark, floor, exactCount: b.exactCount };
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
          if (nextN.lte(0)) return { ord: [], canopy: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(b.n), mark: null, collapsed: true, floor, exactCount: b.exactCount };
          if (top.coef.gt(1)) terms[0] = { exp: top.exp, coef: top.coef.sub(1) };
          else terms.shift();
          addCanopyTerm(terms, prevExp, new Decimal(r));
          return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew: r, gain: b.gain.add(drain), mark: b.mark, floor, exactCount: b.exactCount };
        }
      }
      let w = w0;
      let spawned = new Decimal(0);
      if (w.lt(div)) {
        spawned = new Decimal(0);
      } else if (w.lt(2 * div)) {
        spawned = k;
      } else if (k.lte(64) && w.lt(1e12)) {
        const kNum = k.toNumber();
        for (let j = 0; j < kNum; j++) {
          const r = w.div(div).floor();
          spawned = spawned.add(r);
          w = w.add(r).sub(1);
        }
      } else {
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
      }
      if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
      else terms.shift();
      let exactCount = b.exactCount;
      if (!spawned.isFinite() || !w.isFinite()) {
        addCanopyTerm(terms, prevExp, Decimal.fromComponents(1, 2, 100));
        exactCount = advanceStrength(tally(rules, f, b) ?? exactCount, chorusLevel(top.exp), cap, w0.isFinite() ? w0 : new Decimal(f.n0));
      } else {
        addCanopyTerm(terms, prevExp, spawned);
      }
      const nextN = f.pulse && b.n.isFinite() ? b.n.add(k) : b.n;
      const regrew = k.eq(1) ? Math.min(1e15, spawned.toNumber()) : 0;
      return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew, gain: b.gain, mark: b.mark, floor, exactCount };
    }

    if (rules.blood) {
      const r = b.n.gt(1e15) ? 1e15 : effRegrowth(b.n.toNumber(), f.divisor, f.pulse);
      const drain = bloodDrain(r);
      const net = drain - heal;
      if (k.gt(1) && net !== 0) return null;
      if (k.eq(1)) {
        const nextN = b.n.sub(drain).add(heal);
        if (nextN.lte(0)) return { ord: [], canopy: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(b.n), mark: null, collapsed: true, floor, exactCount: b.exactCount };
        if (top.coef.gt(1)) terms[0] = { exp: top.exp, coef: top.coef.sub(1) };
        else terms.shift();
        addCanopyTerm(terms, prevExp, new Decimal(r));
        return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew: r, gain: b.gain.add(drain), mark: b.mark, floor, exactCount: b.exactCount };
      }
      if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
      else terms.shift();
      addCanopyTerm(terms, prevExp, k.mul(r));
      return { ord: syncCanopyOrd(terms), canopy: terms, n: b.n, regrew: 0, gain: b.gain.add(k.mul(drain)), mark: b.mark, floor, exactCount: b.exactCount };
    }

    if (f.pulse) {
      if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
      else terms.shift();
      const spawned = floorSum(b.n, k, div);
      addCanopyTerm(terms, prevExp, spawned);
      const regrew = k.eq(1) ? Math.min(1e15, spawned.toNumber()) : 0;
      return { ord: syncCanopyOrd(terms), canopy: terms, n: b.n.add(k), regrew, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
    }

    const r = effRegrowth(b.n.toNumber(), f.divisor, false);
    if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
    else terms.shift();
    addCanopyTerm(terms, prevExp, k.mul(r));
    return { ord: syncCanopyOrd(terms), canopy: terms, n: b.n, regrew: k.eq(1) ? r : 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
  }

  const w0 = canopyTotalW(terms);
  const rawR = f.regrowth.kind === "const" ? new Decimal(f.regrowth.c) : f.regrowth.kind === "chorus" ? w0 : b.n;
  const effR = rawR.div(div).floor();
  const rNum = effR.isFinite() && effR.lt(1e15) ? effR.toNumber() : Infinity;

  if (rules.blood) {
    const drain = Number.isFinite(rNum) ? bloodDrain(rNum) : Infinity;
    const net = drain - heal;
    if (k.gt(1) && net !== 0) return null;
    if (k.eq(1)) {
      const nextN = b.n.sub(drain).add(heal);
      if (nextN.lte(0)) return { ord: [], canopy: [], n: new Decimal(0), regrew: 0, gain: b.gain.add(b.n), mark: null, collapsed: true, floor, exactCount: b.exactCount };
    }
  }

  if (rNum === 0) {
    if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
    else terms.shift();
    const nextN = f.pulse ? b.n.add(k) : b.n;
    return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
  }

  if (rNum <= (level === 1 ? 64 : 12)) {
    if (top.coef.gt(k)) terms[0] = { exp: top.exp, coef: top.coef.sub(k) };
    else terms.shift();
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
      return { ord: syncCanopyOrd(terms), canopy: terms, n: nCur, regrew: k.eq(1) ? rNum : 0, gain: b.gain, mark: b.mark, floor, exactCount: b.exactCount };
    }
    addCanopyTerm(terms, fund(top.exp, rNum), k);
    const drain = rules.blood ? bloodDrain(rNum) : 0;
    const nextN = rules.blood ? b.n.sub(k.mul(drain - heal)) : f.pulse ? b.n.add(k) : b.n;
    const nextGain = rules.blood ? b.gain.add(k.mul(drain)) : b.gain;
    return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew: k.eq(1) ? rNum : 0, gain: nextGain, mark: b.mark, floor, exactCount: b.exactCount };
  }

  const cleanK = level >= 4 ? 3 : 4;
  terms.shift();
  const nextExp = fund(top.exp, cleanK);
  let nextCoef = k;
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
  return { ord: syncCanopyOrd(terms), canopy: terms, n: nextN, regrew: 0, gain: b.gain, mark: b.mark, floor, exactCount };
}

/** Cuts j copies of the active term across all rule sets. */
export function consume(b: Battle, rules: Rules, f: Fighter, j: number): Battle {
  if (f.canopy) {
    const out = canopyCutBatch(b, rules, f, new Decimal(j), 3);
    if (out) return out;
    let cur = b;
    for (let s = 0; s < 512 && cur.ord.length > 0 && !cur.collapsed; s++) {
      const step = canopyCutBatch(cur, rules, f, new Decimal(1), 1);
      if (!step) break;
      cur = step;
    }
    return cur;
  }
  const out = evalDrop(b, rules, f, j);
  if (out) return out;
  let cur = b;
  for (let s = 0; s < 512 && cur.ord.length > 0 && !cur.collapsed; s++) cur = strike(cur, rules, f, 1);
  return cur;
}

const FINAL_BLOWS = 5;
const LITERAL_HEADS = 4;
const DIRECT_R_MAX = 10;

export const BLOW = 0;
export const HEADS = 1;
export const COPIES = 2;
export const NECKS = 3;
export const STRATUM = 4;

/** Steps a battle across five discrete opponent escalation levels using only true visited ordinals. */
export class Unfold {
  kind: typeof BLOW | typeof HEADS | typeof COPIES | typeof NECKS | typeof STRATUM = BLOW;
  private expanded: Ord | null = null;
  private burstBudget = 0;
  private approachBudget = 0;
  private finalCache: { key: Fighter; val: Strength } | null = null;

  reset(): void {
    this.expanded = null;
    this.burstBudget = 0;
    this.approachBudget = 0;
    this.finalCache = null;
  }

  /** Takes over the state of another stepper. */
  copy(from: Unfold): void {
    this.kind = from.kind;
    this.expanded = from.expanded;
    this.burstBudget = from.burstBudget;
    this.approachBudget = from.approachBudget;
    this.finalCache = from.finalCache;
  }

  drawn(_b: Battle, _rules: Rules): number {
    return -1;
  }

  get clean(): boolean {
    return this.burstBudget === 0;
  }

  private finalOf(rules: Rules, f: Fighter): Strength {
    if (this.finalCache && this.finalCache.key === f) return this.finalCache.val;
    const val = evaluate(rules, f);
    this.finalCache = { key: f, val };
    return val;
  }

  step(b: Battle, rules: Rules, f: Fighter, level: DuelLevel = 1, target: Strength | null = null): Battle {
    if (b.ord.length === 0 || b.collapsed) return b;
    const cap = this.finalOf(rules, f);
    const next = f.canopy ? this.stepCanopy(b, rules, f, level, target, cap) : level === 1 ? this.stepLiteral(b, rules, f, cap) : this.stepDepthFirst(b, rules, f, level, target, cap);
    return this.held(b, next, rules, f, cap);
  }

  /** Drops the run under the blade in one exact step, short of collapse and no further than the target. */
  sweep(b: Battle, rules: Rules, f: Fighter, target: Strength | null = null): Battle {
    if (b.ord.length === 0 || b.collapsed) return b;
    const cap = this.finalOf(rules, f);
    const short = (x: Battle | null): boolean => {
      if (!x) return false;
      const s = target ? tally(rules, f, x) : null;
      return !s || cmpStrength(s, target!) < 0;
    };
    const cur = shown(b, rules, f.n0);
    const gap = target?.kind === "num" && cur.isFinite() ? target.mag.sub(cur).sub(1).floor() : new Decimal(0);
    return this.held(b, f.canopy ? this.sweepTop(b, rules, f, short, cap, gap) : this.sweepLast(b, rules, f, short, cap, gap), rules, f, cap);
  }

  private held(b: Battle, next: Battle, rules: Rules, f: Fighter, cap: Strength): Battle {
    const prevS = tally(rules, f, b);
    if (prevS && !next.collapsed) {
      const nextS = tally(rules, f, next);
      if (!nextS || cmpStrength(nextS, prevS) < 0) {
        return { ...next, exactCount: capStrength(prevS, cap) };
      }
    }
    return next;
  }

  private sweepLast(b: Battle, rules: Rules, f: Fighter, short: (x: Battle | null) => boolean, cap: Strength, gap: Decimal): Battle {
    const t = b.ord[b.ord.length - 1];
    this.kind = isZero(t.exp) ? HEADS : COPIES;
    const whole = evalDrop(b, rules, f, t.coef, cap);
    if (short(whole)) return whole!;
    if (isZero(t.exp) && gap.gte(1) && gap.lt(t.coef)) {
      const near = evalDrop(b, rules, f, gap.toNumber(), cap);
      const hit = near && short(near) ? evalDrop(b, rules, f, gap.toNumber() + 1, cap) : null;
      if (hit && !short(hit)) return hit;
      if (near && (short(near) || gap.gt(EXACT_INT))) return near;
    }
    let lo = 0;
    let hi = t.coef;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (mid <= lo || mid >= hi) break;
      if (short(evalDrop(b, rules, f, mid, cap))) lo = mid;
      else hi = mid;
    }
    return lo > 0 ? evalDrop(b, rules, f, lo, cap)! : this.stepLiteral(b, rules, f, cap);
  }

  private sweepTop(b: Battle, rules: Rules, f: Fighter, short: (x: Battle | null) => boolean, cap: Strength, gap: Decimal): Battle {
    const top = initCanopyTerms(b)[0];
    this.kind = isZero(top.exp) ? HEADS : COPIES;
    const whole = canopyCutBatch(b, rules, f, top.coef, 2, cap);
    if (short(whole)) return whole!;
    if (isZero(top.exp) && gap.gte(1) && top.coef.gt(gap)) {
      const near = canopyCutBatch(b, rules, f, gap, 2, cap);
      const hit = near && short(near) ? canopyCutBatch(b, rules, f, gap.add(1), 2, cap) : null;
      if (hit && !short(hit)) return hit;
      if (near && (short(near) || gap.gt(EXACT_INT))) return near;
    }
    let lo = new Decimal(0);
    let hi = top.coef;
    for (let i = 0; i < 80 && hi.sub(lo).gt(1); i++) {
      const from = Decimal.max(lo, 1);
      const mid = hi.gt(from.mul(4)) ? from.mul(hi).sqrt().floor() : lo.add(hi).div(2).floor();
      if (short(canopyCutBatch(b, rules, f, mid, 2, cap))) lo = mid;
      else hi = mid;
    }
    if (lo.gt(0)) return canopyCutBatch(b, rules, f, lo, 2, cap)!;
    this.kind = isZero(top.exp) ? HEADS : BLOW;
    return canopyCutBatch(b, rules, f, new Decimal(1), 1, cap) ?? strike(b, rules, f, 1);
  }

  private stepLiteral(b: Battle, rules: Rules, f: Fighter, cap: Strength): Battle {
    const t = b.ord[b.ord.length - 1];
    this.kind = isZero(t.exp) ? HEADS : BLOW;
    const at = rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    if (isZero(t.exp) || torchSucc || (at.isFinite() && Number.isFinite(copiesAt(f, b.ord, at)))) {
      return strike(b, rules, f, 1);
    }
    return this.exactExpandOne(b, rules, f, 1, cap);
  }

  private stepDepthFirst(b: Battle, rules: Rules, f: Fighter, level: DuelLevel, target: Strength | null, cap: Strength): Battle {
    const i = b.ord.length - 1;
    const t = b.ord[i];
    const scale = expScale(t.exp);

    if (scale === 1) {
      this.kind = HEADS;
      const cur = shown(b, rules, f.n0);
      if (target?.kind === "num" && cur.isFinite() && cur.lt(target.mag) && cur.add(t.coef).gte(target.mag)) {
        const need = Math.max(1, Math.min(t.coef, Math.ceil(target.mag.sub(cur).toNumber())));
        if (b.ord.length === 1 && need <= FINAL_BLOWS) return strike(b, rules, f, 1);
        return strike(b, rules, f, need);
      }
      if (b.ord.length === 1) {
        if (t.coef <= FINAL_BLOWS) return strike(b, rules, f, 1);
        return strike(b, rules, f, t.coef - FINAL_BLOWS);
      }
      return strike(b, rules, f, t.coef);
    }

    if (scale > level) {
      this.kind = BLOW;
      return this.exactExpandOne(b, rules, f, level, cap);
    }

    const at = rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const r = at.isFinite() ? copiesAt(f, b.ord, at) : Infinity;
    const trivial = r <= 1 || Boolean(rules.torch && isSucc(t.exp));
    const fresh = this.expanded === null || cmp(this.expanded, t.exp) !== 0;

    if (level === 5 && scale === 5) {
      if (b.ord.length === 1 && t.coef === 1) {
        const nextExp = stripExp(t.exp);
        if (nextExp) {
          this.kind = STRATUM;
          return this.exactStripExp(b, nextExp, rules, f, cap);
        }
        this.kind = STRATUM;
        return this.exactExpandOne(b, rules, f, 5, cap);
      }
      if (b.ord.length > 6 && !rules.blood) {
        const swept = this.sweepTerms(b, rules, f, 5, 3, target, cap);
        if (swept) {
          this.kind = STRATUM;
          return swept;
        }
      }
    }

    const allowBurst = level < 5 ? scale === level || (scale === 2 && level === 2 && t.coef === 1 && b.ord.length === 1) : b.ord.length <= 2 && t.coef === 1;
    if (!trivial && fresh && this.burstBudget < 2 && allowBurst) {
      this.expanded = t.exp;
      this.burstBudget++;
      this.kind = BLOW;
      return this.exactExpandOne(b, rules, f, level, cap);
    }

    this.burstBudget = 0;
    this.expanded = null;

    if (level === 5 && scale < 5 && b.ord.length > 2) {
      const swept = this.sweepTerms(b, rules, f, 4, 4, target, cap);
      if (swept) {
        this.kind = STRATUM;
        return swept;
      }
    }

    let k = t.coef;
    if (level === 2) k = t.coef > 6 ? t.coef - 5 : t.coef > 3 ? 2 : 1;
    else if (level === 3 && scale === 3) k = t.coef > 6 ? t.coef - 4 : t.coef > 2 ? Math.ceil(t.coef / 2) : t.coef;
    else if (level === 4 && scale === 4) k = t.coef > 5 ? t.coef - 3 : t.coef;
    else if (level === 5 && scale === 5 && t.coef > 1 && b.ord.length === 1) k = t.coef - 1;

    const next = evalDrop(b, rules, f, k, cap);
    if (next === null) return this.approachCollapse(b, rules, f, k, level, cap);

    if (target !== null) {
      const sNext = tally(rules, f, next);
      if (sNext && cmpStrength(sNext, target) >= 0) {
        if (k > 1) {
          const one = evalDrop(b, rules, f, 1, cap);
          const sOne = one ? tally(rules, f, one) : null;
          if (one && sOne && cmpStrength(sOne, target) < 0) {
            let lo = 1;
            let hi = k;
            while (hi - lo > 1) {
              const mid = Math.floor((lo + hi) / 2);
              const m = evalDrop(b, rules, f, mid, cap);
              const sm = m ? tally(rules, f, m) : null;
              if (m && sm && cmpStrength(sm, target) < 0) lo = mid;
              else hi = mid;
            }
            this.kind = scale <= 2 ? COPIES : scale === 3 ? NECKS : STRATUM;
            return evalDrop(b, rules, f, lo, cap) ?? one;
          }
        }
        const sCur = tally(rules, f, b);
        if (k === 1 && !trivial && level < 5 && this.approachBudget < 4 && sCur && cmpStrength(sCur, target) < 0) {
          this.approachBudget++;
          this.kind = BLOW;
          return this.exactExpandOne(b, rules, f, level, cap);
        }
      }
    }

    this.kind = scale <= 2 ? COPIES : scale === 3 ? NECKS : STRATUM;
    return next;
  }

  private sweepTerms(b: Battle, rules: Rules, f: Fighter, maxScale: DuelLevel, maxCount: number, target: Strength | null, cap: Strength): Battle | null {
    let cur = b;
    let took = 0;
    while (took < maxCount && cur.ord.length > 1 && expScale(cur.ord[cur.ord.length - 1].exp) <= maxScale) {
      const next = evalDrop(cur, rules, f, cur.ord[cur.ord.length - 1].coef, cap);
      if (!next) break;
      if (target) {
        const s = tally(rules, f, next);
        if (s && cmpStrength(s, target) >= 0) return took > 0 ? cur : null;
      }
      cur = next;
      took++;
    }
    return took >= 2 ? cur : null;
  }

  private approachCollapse(b: Battle, rules: Rules, f: Fighter, k: number, level: DuelLevel, cap: Strength): Battle {
    if (k > 1) {
      let lo = 0;
      let hi = k;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (evalDrop(b, rules, f, mid, cap) !== null) lo = mid;
        else hi = mid;
      }
      if (lo > 0) {
        this.kind = COPIES;
        return evalDrop(b, rules, f, lo, cap)!;
      }
    }
    this.kind = BLOW;
    return this.exactExpandOne(b, rules, f, Math.min(level, 2) as DuelLevel, cap);
  }

  private exactStripExp(b: Battle, newExp: Ord, rules: Rules, f: Fighter, cap: Strength): Battle {
    const i = b.ord.length - 1;
    const t = b.ord[i];
    const at = rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const r = copiesAt(f, b.ord, at);
    if (r <= 1) return strike(b, rules, f, 1);
    if (rules.blood && at.isFinite()) {
      const test = evalDrop(b, rules, f, 1, cap);
      if (test === null) return this.exactExpandOne(b, rules, f, 2, cap);
    }
    const rest = dropOne(b.ord, i);
    const nextOrd = natSum(rest, [{ exp: newExp, coef: 1 }]);
    const mark = rules.lull && !b.mark ? rest : b.mark;
    const curShown = shown(b, rules, f.n0);
    const floor = curShown.isFinite() ? curShown : b.floor;
    if (at.isFinite() && !rules.blood && f.regrowth.kind === "const") {
      const rc = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
      const heal = f.pulse ? 1 : 0;
      const fullD = rules.torch ? torchSum([{ exp: t.exp, coef: 1 }], rc, heal) : slow([{ exp: t.exp, coef: 1 }], rc).add(f.pulse ? nonRootTerm(t.exp, rc) : 0);
      const remD = rules.torch ? torchSum([{ exp: newExp, coef: 1 }], rc, heal) : slow([{ exp: newExp, coef: 1 }], rc).add(f.pulse ? nonRootTerm(newExp, rc) : 0);
      const delta = Decimal.max(0, fullD.sub(remD));
      return { ord: nextOrd, n: at.add(delta), regrew: 0, gain: b.gain, mark, floor, exactCount: b.exactCount };
    }
    if (at.isFinite() && !rules.blood && f.regrowth.kind === "chorus") {
      const bg = rootNecksOrd(rest);
      const fullD = chorusDepthRange(t.exp, bg, 1, f.divisor, f.pulse, Boolean(rules.torch));
      const remD = chorusDepthRange(newExp, bg, 1, f.divisor, f.pulse, Boolean(rules.torch));
      const delta = Decimal.max(0, fullD.sub(remD));
      return { ord: nextOrd, n: at.add(delta), regrew: 0, gain: b.gain, mark, floor, exactCount: b.exactCount };
    }
    const prevS = tally(rules, f, b) ?? undefined;
    const exactCount = advanceStrength(prevS, omegaPow(newExp), cap, curShown.isFinite() ? curShown : new Decimal(f.n0));
    return { ord: nextOrd, n: UNKNOWN, regrew: 0, gain: b.gain, mark, floor, exactCount };
  }

  private exactExpandOne(b: Battle, rules: Rules, f: Fighter, level: DuelLevel, cap: Strength): Battle {
    const i = b.ord.length - 1;
    const t = b.ord[i];
    if (isZero(t.exp)) return strike(b, rules, f, 1);
    const at = rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = copiesAt(f, b.ord, at);

    const crowded = level >= 4 && b.ord.length >= 8 && expScale(t.exp) > level;
    if (!crowded && (torchSucc || (Number.isFinite(r) && r <= DIRECT_R_MAX))) return strike(b, rules, f, 1);
    if (crowded && (torchSucc || r <= 1)) return strike(b, rules, f, 1);

    const cleanK = crowded ? 1 : level >= 4 ? 3 : 4;
    const rest = dropOne(b.ord, i);
    const mark = rules.lull && !b.mark ? rest : b.mark;
    const floor = shown(b, rules, f.n0).isFinite() ? shown(b, rules, f.n0) : b.floor;

    if (Number.isFinite(r)) {
      const cut = strike(b, rules, f, 1);
      if (cut.collapsed) return cut;
      if (isSucc(t.exp)) {
        const drop = r - cleanK;
        if (drop <= 0) return cut;
        const trimmed = evalDrop(cut, rules, f, drop, cap);
        if (trimmed) return { ...trimmed, regrew: r };
        let lo = 0;
        let hi = drop;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (evalDrop(cut, rules, f, mid, cap) !== null) lo = mid;
          else hi = mid;
        }
        return lo > 0 ? { ...evalDrop(cut, rules, f, lo, cap)!, regrew: r } : cut;
      }
      if (r <= 12) return cut;
      if (rules.blood) {
        const test = evalDrop(b, rules, f, 1, cap);
        if (test === null) return cut;
      }
      const nextExp = fund(t.exp, cleanK);
      const nextOrd = natSum(rest, [{ exp: nextExp, coef: 1 }]);
      const fullExp = fund(t.exp, r);
      if (f.regrowth.kind === "chorus") {
        const bg = rootNecksOrd(rest);
        const fullDelta = chorusDepthRange(fullExp, bg, 1, f.divisor, f.pulse, Boolean(rules.torch));
        const remDelta = chorusDepthRange(nextExp, bg, 1, f.divisor, f.pulse, Boolean(rules.torch));
        const delta = Decimal.max(0, fullDelta.sub(remDelta));
        return { ord: nextOrd, n: cut.n.add(delta), regrew: r, gain: cut.gain, mark: cut.mark, floor, exactCount: cut.exactCount };
      }
      if (f.regrowth.kind === "const") {
        const rc = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
        const heal = f.pulse ? 1 : 0;
        const fullDelta = rules.torch ? torchSum([{ exp: fullExp, coef: 1 }], rc, heal) : slow([{ exp: fullExp, coef: 1 }], rc);
        const remDelta = rules.torch ? torchSum([{ exp: nextExp, coef: 1 }], rc, heal) : slow([{ exp: nextExp, coef: 1 }], rc);
        const delta = Decimal.max(0, fullDelta.sub(remDelta));
        return { ord: nextOrd, n: cut.n.add(delta), regrew: r, gain: cut.gain, mark: cut.mark, floor, exactCount: cut.exactCount };
      }
      if (rules.torch) {
        const fullK = finiteValue(fullExp);
        const nextK = finiteValue(nextExp);
        if (fullK !== null && nextK !== null) {
          return { ord: nextOrd, n: cut.n.add(fullK - nextK), regrew: r, gain: cut.gain, mark: cut.mark, floor, exactCount: cut.exactCount };
        }
        const fullEv = evalHardySegment([{ exp: fullExp, coef: 1 }], cut.n, rules, f);
        const remEv = evalHardySegment([{ exp: nextExp, coef: 1 }], cut.n, rules, f);
        if (!fullEv.collapsed && fullEv.res.kind === "num" && remEv.res.kind === "num") {
          const delta = Decimal.max(0, fullEv.res.mag.sub(remEv.res.mag));
          return { ord: nextOrd, n: cut.n.add(delta), regrew: r, gain: cut.gain.add(fullEv.drained), mark: cut.mark, floor, exactCount: cut.exactCount };
        }
      }
      const ev = evalHardySegment([{ exp: add(nextExp, ONE), coef: 1 }], cut.n, rules, f);
      if (ev.collapsed) return cut;
      if (ev.res.kind === "num") {
        return { ord: nextOrd, n: ev.res.mag, regrew: r, gain: cut.gain.add(ev.drained), mark: cut.mark, floor, exactCount: cut.exactCount };
      }
      return { ord: nextOrd, n: UNKNOWN, regrew: r, gain: cut.gain.add(ev.drained), mark: cut.mark, floor, exactCount: capStrength(maxStrength(cut.exactCount, ev.res), cap) };
    }

    if (rules.blood && !f.pulse && finiteValue(t.exp) === null) {
      return { ord: [], n: new Decimal(0), regrew: 0, gain: b.gain, mark: null, collapsed: true, floor, exactCount: b.exactCount };
    }
    const prevS = tally(rules, f, b) ?? undefined;
    if (isSucc(t.exp)) {
      const p = pred(t.exp);
      const nextOrd = natSum(rest, [{ exp: p, coef: cleanK }]);
      const exactCount = advanceStrength(prevS, omegaPow(p), cap, new Decimal(f.n0));
      return { ord: nextOrd, n: UNKNOWN, regrew: 0, gain: b.gain, mark, floor, exactCount };
    }
    const nextExp = fund(t.exp, cleanK);
    const nextOrd = natSum(rest, [{ exp: nextExp, coef: 1 }]);
    const exactCount = advanceStrength(prevS, omegaPow(nextExp), cap, new Decimal(f.n0));
    return { ord: nextOrd, n: UNKNOWN, regrew: 0, gain: b.gain, mark, floor, exactCount };
  }

  private stepCanopy(b: Battle, rules: Rules, f: Fighter, level: DuelLevel, target: Strength | null, cap: Strength): Battle {
    const terms = initCanopyTerms(b);
    const top = terms[0];
    const scale = expScale(top.exp);

    if (level === 1) {
      this.kind = scale === 1 ? HEADS : BLOW;
      return canopyCutBatch(b, rules, f, new Decimal(1), 1, cap) ?? strike(b, rules, f, 1);
    }

    if (scale === 1) {
      this.kind = HEADS;
      const cur = shown(b, rules, f.n0);
      if (target?.kind === "num" && cur.isFinite() && cur.lt(target.mag) && cur.add(top.coef).gte(target.mag)) {
        const need = Decimal.max(1, target.mag.sub(cur).ceil());
        if (need.lte(FINAL_BLOWS)) return canopyCutBatch(b, rules, f, new Decimal(1), level, cap)!;
        return canopyCutBatch(b, rules, f, need, level, cap)!;
      }
      if (top.coef.lte(FINAL_BLOWS)) return canopyCutBatch(b, rules, f, new Decimal(1), level, cap)!;
      return canopyCutBatch(b, rules, f, top.coef.sub(FINAL_BLOWS), level, cap)!;
    }

    if (scale > level) {
      this.kind = BLOW;
      const take = !rules.blood && top.coef.gt(2) && level >= 2 ? new Decimal(2) : new Decimal(1);
      return canopyCutBatch(b, rules, f, take, level, cap) ?? canopyCutBatch(b, rules, f, new Decimal(1), 1, cap)!;
    }

    const fresh = this.expanded === null || cmp(this.expanded, top.exp) !== 0;
    if (top.coef.gt(1) && top.coef.lt(1e12) && fresh && this.burstBudget < 1 && !rules.blood) {
      this.expanded = top.exp;
      this.burstBudget++;
      this.kind = BLOW;
      const probe = Decimal.min(top.coef.sub(1), level === 2 ? 2 : 1);
      const out = canopyCutBatch(b, rules, f, probe, level, cap);
      if (out) return out;
    }

    this.burstBudget = 0;
    this.expanded = null;
    let take = top.coef;
    if (level === 2 && top.coef.gt(8) && top.coef.lt(1e12)) take = top.coef.sub(4);

    const next = canopyCutBatch(b, rules, f, take, level, cap);
    if (!next) {
      this.kind = BLOW;
      return canopyCutBatch(b, rules, f, new Decimal(1), 1, cap)!;
    }

    if (target !== null && take.gt(1) && this.approachBudget < 3) {
      const sNext = tally(rules, f, next);
      if (sNext && cmpStrength(sNext, target) >= 0) {
        const sCur = tally(rules, f, b);
        if (sCur && cmpStrength(sCur, target) < 0) {
          let lo = new Decimal(1);
          let hi = take;
          for (let step = 0; step < 24 && hi.sub(lo).gt(1); step++) {
            const mid = hi.gt(lo.mul(4)) ? lo.mul(hi).sqrt().floor() : lo.add(hi).div(2).floor();
            const m = canopyCutBatch(b, rules, f, mid, level, cap);
            const sm = m ? tally(rules, f, m) : null;
            if (m && sm && cmpStrength(sm, target) < 0) lo = mid;
            else hi = mid;
          }
          const near = canopyCutBatch(b, rules, f, lo, level, cap);
          const sNear = near ? tally(rules, f, near) : null;
          if (near && sNear && cmpStrength(sNear, target) < 0 && lo.lt(take)) {
            this.approachBudget++;
            this.kind = scale <= 2 ? COPIES : NECKS;
            return near;
          }
        }
      }
    }

    this.kind = scale <= 2 ? COPIES : scale === 3 ? NECKS : STRATUM;
    return next;
  }
}

const SEEK_STEPS = 256;
const SEEK_EVALS = 400;

function totalAfter(b: Battle, rules: Rules, f: Fighter, j: number, goal: Decimal): Decimal | null {
  const next = evalDrop(b, rules, f, j);
  if (!next) return null;
  const total = shown(next, rules, f.n0);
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

/** Returns the exact count of a battle at state b. */
export function tally(rules: Rules, f: Fighter, b: Battle): Strength | null {
  if (b.ord.length === 0 || b.collapsed) {
    const c = shown(b, rules, f.n0);
    if (c.isFinite() && !b.exactCount) return { kind: "num", mag: c };
    return evaluate(rules, f);
  }
  const c = shown(b, rules, f.n0);
  if (c.isFinite()) return b.exactCount ? maxStrength({ kind: "num", mag: c }, b.exactCount)! : { kind: "num", mag: c };
  if (b.exactCount) return b.exactCount;
  const gone = minus(f.ord, b.ord);
  if (gone) return evaluate(rules, { ...f, ord: gone });
  return { kind: "num", mag: b.floor ?? new Decimal(f.n0) };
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
  if (rules.blood && n <= 0) return { term: [], n: 0, regrew: 0, gain: b.gain + (orpheus ? at - f.n0 : at), mark: null, collapsed: true };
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
        return { term: [], n: 0, regrew: 0, gain: b.gain + (orpheus ? n - f.n0 : n), mark: null, collapsed: true };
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
      return { term: [], n: 0, regrew: 0, gain: b.gain + (orpheus ? n - f.n0 : n), mark: null, collapsed: true };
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

/** Returns true when a battle is down to its final few bare heads. */
export function windingDown(b: Battle, _rules: Rules, _f: Fighter): boolean {
  return b.ord.length === 1 && isZero(b.ord[0].exp) && b.ord[0].coef <= FINAL_BLOWS;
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
