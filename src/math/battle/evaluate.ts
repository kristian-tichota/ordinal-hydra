import Decimal from "break_eternity.js";
import * as Bu from "../buchholz";
import { type Ord, isZero } from "../ordinal";
import { BLOOD_CAP, type Battle, type Fighter, type Rules, type Strength, TORCH_COPIES, type TermBattle, bloodDrain, effRegrowth, prepare, rootNecksOrd, rootNecksTerm } from "./core";
import { evalCanopyBloodHardy, evalCanopyPulseHardy, evalChorusCanopy, evalChorusCanopyBlood } from "./canopy";
import { evalChorusDepthFirst } from "./chorus";
import { type BloodRun, bloodTerm, bloodTorch, nonRootCuts, torchLimitCuts, torchSum } from "./cuts";
import { evalGenHardy, evalGenHardyCtx, evalHardySegment, genCtx, slow } from "./hardy";
import { slowKey } from "./strength";
import { shown } from "./blow";
import { strike } from "./strike";
import { shownTerm, strikeTerm, termDepth } from "./term";

const EXACT_BLOWS = 4096;

const num = (x: number): Strength => ({ kind: "num", mag: new Decimal(x) });

function ordDepth(alpha: Ord): number {
  let d = 0;
  for (const t of alpha) d = Math.max(d, 1 + ordDepth(t.exp));
  return d;
}

/** Plays a duel blow by blow; returns its count, or null when it outlasts the budget. */
function simulateExact(rules: Rules, f: Fighter, stepBudget = 800): Strength | null {
  let b: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
  for (let i = 0; i < stepBudget && b.ord.length > 0 && !b.collapsed; i++) b = strike(b, rules, f, 1);
  return b.ord.length === 0 || b.collapsed ? num(shown(b, rules, f.n0).toNumber()) : null;
}

const PSI_EXACT_BLOWS = 64;
const PSI_EXACT_DEPTH = 4;

/** Plays a short Buchholz duel blow by blow, or returns null when it runs long. */
function psiExact(rules: Rules, f: Fighter): Strength | null {
  let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
  for (let i = 0; i < PSI_EXACT_BLOWS; i++) {
    if (b.term.length === 0 || b.collapsed) return num(shownTerm(b, rules, f.n0));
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
    if (r <= 1) return num(startN + f.brood + 1);
    if (blood) {
      const net = bloodDrain(r) - (f.pulse ? 1 : 0);
      if (net > 0) return num(startN + Math.floor((startN - 1) / net));
    }
    return makeG(r);
  }

  if (f.regrowth.kind === "chorus") {
    if (!f.canopy || blood || torchDown || spire) return num(startN + w0);
    const r0 = Math.floor(w0 / (f.divisor * (f.pulse ? 2 : 1)));
    if (r0 <= 1) return num(startN + w0);
    if (r0 === 2) return num(1000);
    return makeH(r0, true);
  }

  if (f.canopy) {
    if (blood) {
      if (f.pulse) {
        if (startN >= 6 * f.divisor) return makeG(3, startN);
        if (startN >= 4 * f.divisor) return makeG(2, startN);
        return num(startN + f.brood);
      }
      return num(startN);
    }
    if (f.pulse && !torchDown && !spire) {
      const r = Math.max(2, Math.floor(startN / (2 * f.divisor)));
      return startN >= 2 * f.divisor ? makeG(r * r, startN) : num(startN);
    }
    const r = effRegrowth(startN, f.divisor, f.pulse);
    if (r <= 1) return num(startN + f.brood);
    return makeG(r);
  }

  if (spire) {
    if (!torch) return num(2);
    const wokeN = 1 + f.brood;
    if (blood || wokeN < 3) return num(wokeN + 1);
    return makeH(wokeN, false);
  }

  if (lull) return num(2 + f.brood);

  const effectiveN = startN + f.brood;
  if (blood) {
    if (!f.pulse) return num(effectiveN);
    const fixed = Math.min(3, Math.floor(effectiveN / (2 * f.divisor)));
    return fixed >= 2 ? makeG(fixed, effectiveN) : num(effectiveN);
  }

  const r = effRegrowth(effectiveN, f.divisor, f.pulse);
  if (r <= 1) return num(effectiveN + 1);
  if (r === 2) return num(effectiveN + 10);
  return makeH(r, f.divisor > 1 || f.pulse);
}

/** Evaluates a CNF fighter whose regrowth is the constant c. */
function evalConst(rules: Rules, f: Fighter, c: number): Strength {
  const ord = f.ord;
  const lull = Boolean(rules.lull);
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;
  const r = effRegrowth(c, f.divisor, f.pulse);
  const heal = f.pulse ? 1 : 0;
  const drain = blood ? bloodDrain(r) : 0;
  const net = drain - heal;
  if (net > 0 && (r <= 2 || (f.canopy && torch))) {
    const sim = simulateExact(rules, f, EXACT_BLOWS);
    if (sim) return sim;
  }
  if (net > 0) {
    if (f.canopy) {
      const cuts = torch ? torchLimitCuts(ord, r) : nonRootCuts(ord, r);
      if (cuts.mul(net).gte(startN)) return num(startN + heal * Math.floor((startN - 1) / net));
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
        const sub = bloodTorch(t.exp, lull ? startN : run.n, r, drain, heal);
        run.count = run.count.add(sub.count).add(sub.collapsed ? 0 : 1);
        run.collapsed = sub.collapsed;
        if (!lull) run.n = Math.min(BLOOD_CAP, sub.n + 1);
      }
    }
    return { kind: "num", mag: run.count };
  }
  if (torch) return { kind: "num", mag: torchSum(ord, r, heal).add(startN) };
  return { kind: "num", mag: slow(ord, r).add(startN).add(f.pulse ? nonRootCuts(ord, r) : 0) };
}

/** Evaluates a CNF fighter under Chorus regrowth. */
function evalChorus(rules: Rules, f: Fighter): Strength {
  const ord = f.ord;
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;
  if (f.canopy && !torch) {
    if (blood) return evalChorusCanopyBlood(ord, startN, f.divisor, f.pulse);
    return evalChorusCanopy(ord, f.divisor, f.pulse, startN);
  }
  const w0 = rootNecksOrd(ord);
  const r0 = effRegrowth(w0, f.divisor, f.pulse);
  if (ordDepth(ord) <= 3 && w0 <= 24) {
    const sim = simulateExact(rules, f, 800);
    if (sim) return sim;
  }
  if (blood && bloodDrain(r0) > (f.pulse ? 1 : 0)) {
    const sim = simulateExact(rules, f, EXACT_BLOWS);
    if (sim) return sim;
    const net = bloodDrain(r0) - (f.pulse ? 1 : 0);
    return num(startN + (f.pulse ? Math.floor((startN - 1) / net) : 0));
  }
  return evalChorusDepthFirst(ord, f.divisor, f.pulse, torch, startN);
}

/** Evaluates a prepared fighter under the opponent's cutting rules. */
export function evaluate(rules: Rules, f: Fighter): Strength {
  if (f.term) return psiBattle(rules, f);
  const ord = f.ord;
  const lull = Boolean(rules.lull);
  const torch = Boolean(rules.torch);
  const blood = Boolean(rules.blood);
  const startN = f.n0;

  if (f.regrowth.kind === "const") return evalConst(rules, f, f.regrowth.c);
  if (f.regrowth.kind === "chorus") return evalChorus(rules, f);

  if (lull && f.canopy && effRegrowth(startN, f.divisor, f.pulse) === 0) {
    const sim = simulateExact(rules, f, EXACT_BLOWS);
    if (sim) return sim;
  }

  if (f.canopy) {
    if (torch) {
      const sim = simulateExact(rules, f, EXACT_BLOWS);
      if (sim) return sim;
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
    const ev = evalHardySegment(ord, new Decimal(startN), rules, f);
    return ev.res.kind === "num" ? { kind: "num", mag: ev.res.mag.add(ev.drained) } : ev.res;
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

  return evalGenHardy(ord, new Decimal(startN), f, blood);
}

/** Prepares and evaluates a fighter against opponent rules. */
export function battle(rules: Rules, f: Fighter): Strength {
  return evaluate(rules, prepare(rules, f));
}
