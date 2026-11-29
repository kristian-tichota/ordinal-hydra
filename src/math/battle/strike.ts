import Decimal from "break_eternity.js";
import { type Ord, type Term, ZERO, cmp, fund, isSucc, isZero, natSum, pred } from "../ordinal";
import { type Battle, type DuelLevel, EXACT_LIMIT, FINAL_BLOWS, type Fighter, REGROW_CAP, type Rules, type Strength, bloodDrain, dropCopies, dropTail, effRegrowth, rootNecksOrd } from "./core";
import { canopyCutBatch, evalDrop } from "./drop";
import { evaluate } from "./evaluate";
import { maxStrength } from "./strength";

function rawCopiesOrd(f: Fighter, ord: Ord, n: Decimal): number {
  if (f.regrowth.kind === "const") return f.regrowth.c;
  if (f.regrowth.kind === "chorus") return rootNecksOrd(ord);
  const x = n.toNumber();
  return x <= REGROW_CAP ? x : Infinity;
}

export function copiesAt(f: Fighter, ord: Ord, n: Decimal): number {
  const raw = rawCopiesOrd(f, ord, n);
  if (!Number.isFinite(raw)) return Infinity;
  return effRegrowth(raw, f.divisor, f.pulse);
}

export function settle(b: Battle, n0: number): Battle {
  if (!b.mark || cmp(b.ord, b.mark) !== 0) return b;
  return { ord: b.ord, n: new Decimal(n0), regrew: b.regrew, gain: b.gain.add(b.n).sub(n0), mark: null, floor: b.floor, exactCount: b.exactCount };
}

/** Returns the counter the next blow sees: n₀ on a fresh Lull root neck, else n. */
export function counter(b: Battle, rules: Rules, f: Fighter): Decimal {
  return rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
}

/** Returns the running total when finite, else the last finite one. */
export function floorOf(b: Battle, rules: Rules, f: Fighter): Decimal | undefined {
  const cur = shown(b, rules, f.n0);
  return cur.isFinite() ? cur : b.floor;
}

/** Applies up to many blows under rules and prepared fighter f. */
export function strike(b: Battle, rules: Rules, f: Fighter, many: number): Battle {
  const i = f.canopy ? 0 : b.ord.length - 1;
  const t = b.ord[i];
  const orpheus = Boolean(rules.lull);
  if (isZero(t.exp)) {
    const k = Math.min(many, t.coef);
    const rest = dropCopies(b.ord, i, k);
    if (orpheus && !b.mark) return { ord: rest, n: new Decimal(f.n0), regrew: 0, gain: b.gain.add(k), mark: null, floor: b.floor, exactCount: b.exactCount };
    const next: Battle = { ord: rest, n: b.n.add(k), regrew: 0, gain: b.gain, mark: b.mark, floor: b.floor, exactCount: b.exactCount };
    return orpheus ? settle(next, f.n0) : next;
  }
  const at = orpheus && !b.mark ? new Decimal(f.n0) : b.n;
  const torchSucc = Boolean(rules.torch && isSucc(t.exp));
  if (!torchSucc && !Number.isFinite(copiesAt(f, b.ord, at))) return consume(b, rules, f, 1);
  const mark = orpheus && !b.mark ? dropCopies(b.ord, i) : b.mark;
  const rest = dropCopies(b.ord, i);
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

/** Classifies a CNF exponent into one of the five discrete Arena blow levels. */
export function expScale(exp: Ord): DuelLevel {
  if (exp.length === 0) return 1;
  const top = exp[0];
  if (exp.length === 1 && isZero(top.exp)) return top.coef === 1 ? 2 : 3;
  if (top.exp.length === 1 && isZero(top.exp[0].exp) && top.exp[0].coef === 1) return 4;
  return 5;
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
      b = settle({ ord: natSum(dropCopies(b.ord, i), [{ exp, coef: 1 }]), n: b.n.add(m), regrew: 0, gain: b.gain, mark: b.mark }, f.n0);
      continue;
    }
    if (!(rules.torch && isSucc(t.exp)) && !Number.isFinite(copiesAt(f, b.ord, counter(b, rules, f)))) return null;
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

/** Returns true when a battle is down to its final few bare heads. */
export function windingDown(b: Battle): boolean {
  return b.ord.length === 1 && isZero(b.ord[0].exp) && b.ord[0].coef <= FINAL_BLOWS;
}
