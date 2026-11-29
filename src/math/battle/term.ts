import * as Bu from "../buchholz";
import { type Fighter, REGROW_CAP, type Rules, type TermBattle, bloodDrain, effRegrowth, rootNecksTerm } from "./core";

const GRAFT_CAP = 16;
export const GRAFT_DEPTH = 20;

export interface Step {
  sum: Bu.B;
  i: number;
}

/** Returns the path from the root to the head the next blow cuts, leftmost first under canopy. */
export function blowPath(term: Bu.B, canopy: boolean): Step[] {
  const path: Step[] = [];
  for (let sum = term, first = canopy; ; first = false) {
    const i = first ? 0 : sum.length - 1;
    path.push({ sum, i });
    if (sum[i].a.length === 0) break;
    sum = sum[i].a;
  }
  return path;
}

export function replaceOne(sum: Bu.B, i: number, rep: Bu.B): Bu.B {
  const rest = sum.slice();
  const t = sum[i];
  if (t.n > 1) rest[i] = { v: t.v, a: t.a, n: t.n - 1 };
  else rest.splice(i, 1);
  return Bu.natAdd(rest, rep);
}

export function rebuild(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = replaceOne(path[d].sum, path[d].i, rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

export function settleTerm(b: TermBattle, n0: number): TermBattle {
  if (!b.mark || Bu.cmp(b.term, b.mark) !== 0) return b;
  return { term: b.term, n: n0, regrew: b.regrew, gain: b.gain + b.n - n0, mark: null };
}

export function regrownTerm(f: Fighter, term: Bu.B, n: number): number {
  const raw = f.regrowth.kind === "const" ? f.regrowth.c : f.regrowth.kind === "chorus" ? rootNecksTerm(term) : Math.min(n, REGROW_CAP);
  return effRegrowth(raw, f.divisor, f.pulse);
}

/** Applies blows to a Buchholz hydra under rules and fighter f. */
export function strikeTerm(b: TermBattle, rules: Rules, f: Fighter, many: number): TermBattle {
  const path = blowPath(b.term, f.canopy);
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

export function dropAll(sum: Bu.B, i: number): Bu.B {
  const rest = sum.slice();
  rest.splice(i, 1);
  return rest;
}

export function rebuildAll(path: readonly Step[], d: number, rep: Bu.B, stop: number): Bu.B {
  let sum = Bu.natAdd(dropAll(path[d].sum, path[d].i), rep);
  for (let e = d - 1; e >= stop; e--) {
    const p = path[e].sum[path[e].i];
    sum = replaceOne(path[e].sum, path[e].i, [{ v: p.v, a: sum, n: 1 }]);
  }
  return sum;
}

export function shownTerm(b: TermBattle, rules: Rules, n0: number): number {
  return rules.lull ? n0 + b.gain + (b.mark ? b.n - n0 : 0) : b.n + b.gain;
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
