import Decimal from "break_eternity.js";
import { powBig } from "../magnitude";
import { ONE, type Ord, type Term, ZERO, add, finiteValue, fund, isSucc, isZero, mulNat, pred } from "../ordinal";
import { EXACT_INT, EXACT_LIMIT, type Fighter, type Rules, type Strength, TORCH_COPIES, TOWER_LIMIT, dropTail } from "./core";

const OVERFLOW = Symbol("overflow");
const BUDGET = 6000;
const MAX_DEPTH = 300;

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

/** Returns the sum of floor((a + j) / d) over j below m. */
export function floorSum(a: Decimal, m: Decimal, d: number): Decimal {
  const prefix = (x: Decimal): Decimal => {
    const q = x.div(d).floor();
    return q.mul(q.sub(1)).mul(d).div(2).add(q.mul(x.sub(q.mul(d))));
  };
  return prefix(a.add(m)).sub(prefix(a));
}

/** Evaluates the slow-growing value G_alpha(c) for a counter of any size. */
export function slowAt(alpha: Ord, c: Decimal): Decimal {
  if (c.lt(EXACT_INT)) return slow(alpha, c.toNumber());
  let sum = new Decimal(0);
  for (const t of alpha) sum = sum.add(c.pow(slowAt(t.exp, c)).mul(t.coef));
  return sum;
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

export function evalGenHardyCtx(alpha: Ord, n0: Decimal, ctx: GenCtx): Strength {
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

export function genCtx(f: Fighter, blood: boolean, seared: boolean): GenCtx {
  return { divisor: f.divisor, pulse: f.pulse, blood, left: GEN_BUDGET, depth: 0, drained: new Decimal(0), collapsed: false, seared };
}

export function evalGenHardy(alpha: Ord, n0: Decimal, f: Fighter, blood: boolean): Strength {
  const ctx = genCtx(f, blood, false);
  const res = evalGenHardyCtx(alpha, n0, ctx);
  if (res.kind === "num" && ctx.drained.gt(0)) return { kind: "num", mag: res.mag.add(ctx.drained) };
  return res;
}

export function evalHardySegment(gone: Ord, startN: Decimal, rules: Rules, f: Fighter): { res: Strength; drained: Decimal; collapsed: boolean } {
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
