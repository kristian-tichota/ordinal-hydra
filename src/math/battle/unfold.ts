import Decimal from "break_eternity.js";
import { ONE, type Ord, add, cmp, finiteValue, fund, isSucc, isZero, natSum, omegaPow, pred } from "../ordinal";
import { type Battle, type DuelLevel, EXACT_INT, FINAL_BLOWS, type Fighter, type Rules, type Strength, UNKNOWN, dropCopies, effRegrowth, rootNecksOrd } from "./core";
import { chorusDepthRange } from "./chorus";
import { nonRootTerm, torchSum } from "./cuts";
import { canopyCutBatch, evalDrop, initCanopyTerms } from "./drop";
import { evaluate } from "./evaluate";
import { evalHardySegment, slow } from "./hardy";
import { advanceStrength, capStrength, cmpStrength, maxStrength } from "./strength";
import { copiesAt, counter, expScale, floorOf, shown } from "./blow";
import { strike, tally } from "./strike";

const DIRECT_R_MAX = 10;

export const BLOW = 0;
export const HEADS = 1;
const COPIES = 2;
const NECKS = 3;
const STRATUM = 4;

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

/** Returns the beat kind of a cut of whole runs at blow level scale. */
function runKind(scale: DuelLevel): typeof COPIES | typeof NECKS | typeof STRATUM {
  return scale <= 2 ? COPIES : scale === 3 ? NECKS : STRATUM;
}

/** Returns the largest count in (lo, hi) passing a monotone ok, or lo. */
function bisect(lo: number, hi: number, ok: (mid: number) => boolean): number {
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (mid <= lo || mid >= hi) break;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Returns the cut battle with nextOrd in place of the expanded neck. */
function expanded(cut: Battle, nextOrd: Ord, r: number, floor: Decimal | undefined, n: Decimal, gain: Decimal, exactCount = cut.exactCount): Battle {
  return { ord: nextOrd, n, regrew: r, gain, mark: cut.mark, floor, exactCount };
}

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

  /** Drops up to `most` copies of the run under the blade, short of collapse and target. */
  sweep(b: Battle, rules: Rules, f: Fighter, target: Strength | null = null, most = Infinity): Battle {
    if (b.ord.length === 0 || b.collapsed) return b;
    const cap = this.finalOf(rules, f);
    const short = (x: Battle | null): boolean => {
      if (!x) return false;
      const s = target ? tally(rules, f, x) : null;
      return !s || cmpStrength(s, target!) < 0;
    };
    const cur = shown(b, rules, f.n0);
    const gap = target?.kind === "num" && cur.isFinite() ? target.mag.sub(cur).sub(1).floor() : new Decimal(0);
    return this.held(b, f.canopy ? this.sweepTop(b, rules, f, short, cap, gap) : this.sweepLast(b, rules, f, short, cap, gap, most), rules, f, cap);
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

  private sweepLast(b: Battle, rules: Rules, f: Fighter, short: (x: Battle | null) => boolean, cap: Strength, gap: Decimal, most: number): Battle {
    const t = b.ord[b.ord.length - 1];
    this.kind = isZero(t.exp) ? HEADS : COPIES;
    const whole = evalDrop(b, rules, f, Math.min(t.coef, most), cap);
    if (short(whole)) return whole!;
    if (isZero(t.exp) && gap.gte(1) && gap.lt(t.coef)) {
      const near = evalDrop(b, rules, f, gap.toNumber(), cap);
      const hit = near && short(near) ? evalDrop(b, rules, f, gap.toNumber() + 1, cap) : null;
      if (hit && !short(hit)) return hit;
      if (near && (short(near) || gap.gt(EXACT_INT))) return near;
    }
    const lo = bisect(0, t.coef, (mid) => short(evalDrop(b, rules, f, mid, cap)));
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
    const at = counter(b, rules, f);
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

    const at = counter(b, rules, f);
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
            const lo = bisect(1, k, (mid) => {
              const m = evalDrop(b, rules, f, mid, cap);
              const sm = m ? tally(rules, f, m) : null;
              return Boolean(m && sm && cmpStrength(sm, target) < 0);
            });
            this.kind = runKind(scale);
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

    this.kind = runKind(scale);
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
      const lo = bisect(0, k, (mid) => evalDrop(b, rules, f, mid, cap) !== null);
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
    const at = counter(b, rules, f);
    const r = copiesAt(f, b.ord, at);
    if (r <= 1) return strike(b, rules, f, 1);
    if (rules.blood && at.isFinite()) {
      const test = evalDrop(b, rules, f, 1, cap);
      if (test === null) return this.exactExpandOne(b, rules, f, 2, cap);
    }
    const rest = dropCopies(b.ord, i);
    const nextOrd = natSum(rest, [{ exp: newExp, coef: 1 }]);
    const mark = rules.lull && !b.mark ? rest : b.mark;
    const curShown = shown(b, rules, f.n0);
    const floor = floorOf(b, rules, f);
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
    const at = counter(b, rules, f);
    const torchSucc = Boolean(rules.torch && isSucc(t.exp));
    const r = copiesAt(f, b.ord, at);

    const crowded = level >= 4 && b.ord.length >= 8 && expScale(t.exp) > level;
    if (!crowded && (torchSucc || (Number.isFinite(r) && r <= DIRECT_R_MAX))) return strike(b, rules, f, 1);
    if (crowded && (torchSucc || r <= 1)) return strike(b, rules, f, 1);

    const cleanK = crowded ? 1 : level >= 4 ? 3 : 4;
    const rest = dropCopies(b.ord, i);
    const mark = rules.lull && !b.mark ? rest : b.mark;
    const floor = floorOf(b, rules, f);

    if (Number.isFinite(r)) {
      const cut = strike(b, rules, f, 1);
      if (cut.collapsed) return cut;
      if (isSucc(t.exp)) {
        const drop = r - cleanK;
        if (drop <= 0) return cut;
        const trimmed = evalDrop(cut, rules, f, drop, cap);
        if (trimmed) return { ...trimmed, regrew: r };
        const lo = bisect(0, drop, (mid) => evalDrop(cut, rules, f, mid, cap) !== null);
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
        return expanded(cut, nextOrd, r, floor, cut.n.add(Decimal.max(0, fullDelta.sub(remDelta))), cut.gain);
      }
      if (f.regrowth.kind === "const") {
        const rc = effRegrowth(f.regrowth.c, f.divisor, f.pulse);
        const heal = f.pulse ? 1 : 0;
        const fullDelta = rules.torch ? torchSum([{ exp: fullExp, coef: 1 }], rc, heal) : slow([{ exp: fullExp, coef: 1 }], rc);
        const remDelta = rules.torch ? torchSum([{ exp: nextExp, coef: 1 }], rc, heal) : slow([{ exp: nextExp, coef: 1 }], rc);
        return expanded(cut, nextOrd, r, floor, cut.n.add(Decimal.max(0, fullDelta.sub(remDelta))), cut.gain);
      }
      if (rules.torch) {
        const fullK = finiteValue(fullExp);
        const nextK = finiteValue(nextExp);
        if (fullK !== null && nextK !== null) return expanded(cut, nextOrd, r, floor, cut.n.add(fullK - nextK), cut.gain);
        const fullEv = evalHardySegment([{ exp: fullExp, coef: 1 }], cut.n, rules, f);
        const remEv = evalHardySegment([{ exp: nextExp, coef: 1 }], cut.n, rules, f);
        if (!fullEv.collapsed && fullEv.res.kind === "num" && remEv.res.kind === "num") return expanded(cut, nextOrd, r, floor, cut.n.add(Decimal.max(0, fullEv.res.mag.sub(remEv.res.mag))), cut.gain.add(fullEv.drained));
      }
      const ev = evalHardySegment([{ exp: add(nextExp, ONE), coef: 1 }], cut.n, rules, f);
      if (ev.collapsed) return cut;
      if (ev.res.kind === "num") return expanded(cut, nextOrd, r, floor, ev.res.mag, cut.gain.add(ev.drained));
      return expanded(cut, nextOrd, r, floor, UNKNOWN, cut.gain.add(ev.drained), capStrength(maxStrength(cut.exactCount, ev.res), cap));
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

    this.kind = runKind(scale);
    return next;
  }
}
