import * as Bu from "../buchholz";
import { FINAL_BLOWS, type Fighter, type Rules, type TermBattle, bloodDrain } from "./core";
import { GRAFT_DEPTH, type Step, blowPath, dropAll, rebuild, rebuildAll, regrownTerm, replaceOne, settleTerm, shaveTerm, strikeTerm, termDepth } from "./term";

const LITERAL_HEADS = 4;
const GRAFT_STEP = 4;
const TERM_OPEN_CAP = 6;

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
    this.uncleave();
    this.prunes = 0;
  }

  private uncleave(): void {
    this.cleaveDepth = -1;
    this.cleaves = 0;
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
    const path = blowPath(b.term, f.canopy);
    const last = path.length - 1;
    const head = path[last].sum[path[last].i];
    if (last === 0) {
      this.uncleave();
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
      this.uncleave();
      const next: TermBattle = { term: top.mark, n: f.canopy ? n : n + 1, regrew: 0, gain: f.canopy ? b.gain + 1 : b.gain, mark };
      return orpheus ? settleTerm(next, f.n0) : next;
    }
    if (!literal && this.done) {
      for (let e = last; e >= 0; e--) {
        const t = path[e].sum[path[e].i];
        if (t.n > 1 && t.v === this.done.v && Bu.cmp(t.a, this.done.a) === 0) {
          this.done = null;
          this.uncleave();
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
      this.uncleave();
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
      this.uncleave();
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
