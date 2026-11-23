import { describe, expect, it } from "vitest";
import { PUZZLES, type PuzzleSpec } from "../../src/config";
import { type Goal, type Move, type Pos, type Run, begin, chance, enter, forced, met, moves, nextPuzzle, play, puzzleOpen, puzzleShown, reply, sing, sit, slain, solvable, strike, total, undo } from "../../src/game/puzzles";
import { fresh } from "../../src/game/state";
import { type TermBattle, strikeTerm } from "../../src/math/battle";
import * as Bu from "../../src/math/buchholz";
import { type Hy, parse } from "../../src/math/cut";

const term = (h: Hy): Bu.B => h.kids.reduce<Bu.B>((sum, k) => Bu.natAdd(sum, [{ v: k.label, a: term(k), n: 1 }]), Bu.ZERO);
const token = (m: Move): string => (!m.chain ? "N" : m.chain.length === 0 ? "R" : `${m.weapon === "brand" ? "B:" : ""}${m.chain.slice(1).map((k) => k.key).join(">")}`);
const goalOf = (spec: PuzzleSpec): Goal => ({ kind: spec.goal, count: spec.count });
const start = (spec: PuzzleSpec, armed = true): Pos => begin(parse(spec.hydra), spec.n0, armed ? (spec.brand ?? 0) : 0, armed ? (spec.note ?? 0) : 0);

/** Opening moves of each solo puzzle; the last MUST be the only winning move. */
const KEYS: Record<string, string> = {
  "least-1": "0(0)>0",
  "least-b": "0(000)>0",
  "least-3": "0(0(0))>0(0)>0",
  "least-z": "0(1(1))>1(1)>1 0(1(0))>1(0)>0 R",
  "most-1": "0(10(1))>0(1)>1",
  "exact-1": "0(0)>0 R",
  "exact-b": "0(0)>0",
  "arms-d": "0(0)>0 B:0(00)>0",
  "arms-e": "0(00)>0 0(0)>0 0(0)>0 0(0)>0 N",
  "arms-f": "N 0(10(0))>0(0)>0 0(10)>1",
};

type Class = "R" | "P" | "C" | "B" | "N";
type Rank = (m: Move) => number;
const classOf = (m: Move): Class => (!m.chain ? "N" : m.chain.length === 0 ? "R" : m.weapon === "brand" ? "B" : m.chain[m.chain.length - 1]!.label === 0 ? "P" : "C");
const depth = (m: Move): number => (m.chain ? m.chain.length - 1 : 0);
const neck = (m: Move): number => (m.chain && m.chain.length > 1 ? m.chain[1]!.size : 0);
const label = (m: Move): number => (m.chain && m.chain.length > 0 ? m.chain[m.chain.length - 1]!.label : 0);
const PLAIN_TIES: Rank[] = [(m) => -depth(m) * 1000 - neck(m), (m) => depth(m) * 1000 - neck(m), (m) => -neck(m) * 1000 - depth(m), (m) => neck(m) * 1000 - depth(m)];
const MARK_TIES: Rank[] = [(m) => -depth(m) * 10 + label(m), (m) => -depth(m) * 10 - label(m), (m) => depth(m) * 10 + label(m), (m) => depth(m) * 10 - label(m)];
const orders = <T>(x: T[]): T[][] => (x.length <= 1 ? [x] : x.flatMap((v, i) => orders([...x.slice(0, i), ...x.slice(i + 1)]).map((r) => [v, ...r])));

/** Scripted players: a fixed priority over move classes with one tie-break for plain heads and one for marks. */
function players(classes: Class[]): ((list: Move[]) => Move)[] {
  const out: ((list: Move[]) => Move)[] = [];
  for (const order of orders(classes)) {
    for (const plain of PLAIN_TIES) {
      for (const mark of MARK_TIES) {
        out.push((list) => {
          for (const c of order) {
            const of = list.filter((m) => classOf(m) === c);
            if (of.length > 0) return of.sort((a, b) => (c === "C" ? mark(a) - mark(b) : plain(a) - plain(b)))[0]!;
          }
          return list[0]!;
        });
      }
    }
  }
  return out;
}

const SOLO = players(["R", "P", "C", "B", "N"]);
const DUEL = players(["R", "P", "C"]);
const ANY: Goal = { kind: "least", count: 0 };
const GENTLE = new Set(["least-1", "most-1", "contest-1", "arms-d"]);

/** Counts scripted players that solve a solo puzzle, plainly and keeping the hydra slayable. */
function battery(spec: PuzzleSpec): number {
  const memo = new Map<string, boolean>();
  let wins = 0;
  for (const pick of SOLO) {
    for (const careful of [false, true]) {
      let p = start(spec);
      for (let k = spec.cuts; k > 0 && !slain(p) && p.hydra.size < 130; k--) {
        const list = moves(p);
        const safe = careful ? list.filter((m) => solvable(play(p, m), k - 1, ANY, memo)) : list;
        p = play(p, pick(safe.length > 0 ? safe : list));
      }
      if (slain(p) && met(goalOf(spec), total(p))) wins++;
    }
  }
  return wins;
}

/** Counts scripted players that win a contest from its seat against the Crab. */
function duelBattery(spec: PuzzleSpec): number {
  let wins = 0;
  for (const pick of DUEL) {
    const run = enter(spec);
    sit(run, spec.seat!);
    while (run.phase === "play") {
      if (run.crab) reply(run);
      else click(run, pick(moves(run.pos)));
    }
    if (run.phase === "won") wins++;
  }
  return wins;
}

function lines(p: Pos, clicks: number, goal: Goal, memo: Map<string, boolean>, cap: number): number {
  if (slain(p)) return 1;
  let sum = 0;
  for (const m of moves(p)) {
    const next = play(p, m);
    if (solvable(next, clicks - 1, goal, memo)) sum += lines(next, clicks - 1, goal, memo, cap - sum);
    if (sum >= cap) break;
  }
  return sum;
}

/** Clicks the head of a move in a run. */
function click(run: Run, m: Move): void {
  if (!m.chain) return void sing(run);
  if (m.weapon === "brand") run.weapon = "brand";
  strike(run, m.chain.length === 0 ? -1 : m.chain[m.chain.length - 1]!.id);
}

/** Plays a contest out; the solver takes a forcing move, else its first move. */
function contest(spec: PuzzleSpec, seat: "first" | "second"): Run {
  const run = enter(spec);
  const memo = new Map<string, boolean>();
  sit(run, seat);
  while (run.phase === "play") {
    if (run.crab) {
      reply(run);
      continue;
    }
    const list = moves(run.pos);
    click(run, list.find((m) => forced(play(run.pos, m), run.left - 1, run.goal, false, memo)) ?? list[0]!);
  }
  return run;
}

describe("cut", () => {
  it("matches the duel's strike in the duel's order", () => {
    for (const hydra of ["0(00)0(0)0", "0(0(0))0", "0(1)", "0(10)", "0(1(1))", "0(0(1)0)", "0(1(0)0)0", "0(0(00)1)", "0(2)"]) {
      for (const n0 of [1, 2]) {
        let p = begin(parse(hydra), n0);
        let b: TermBattle = { term: term(parse(hydra)), n: n0, regrew: 0, gain: 0, mark: null };
        for (let i = 0; i < 10 && !slain(p) && p.hydra.size < 300; i++) {
          let chain: Hy[] = [];
          if (p.loose === 0) for (let at = p.hydra; ; at = at.kids[at.kids.length - 1]!) if (chain.push(at) && at.kids.length === 0) break;
          p = play(p, { weapon: "club", chain });
          b = strikeTerm(b, {}, { kind: "lin" }, n0, 1);
          expect(Bu.cmp(Bu.natAdd(term(p.hydra), Bu.nat(p.loose)), b.term)).toBe(0);
          expect(p.n).toBe(b.n);
        }
      }
    }
  });
});

describe("Puzzles", () => {
  const solo = PUZZLES.filter((p) => p.kind !== "contest");
  const contests = PUZZLES.filter((p) => p.kind === "contest");

  it("holds 14 puzzles within 32 cuts on a map that opens from one root, left to right", () => {
    expect(PUZZLES).toHaveLength(14);
    expect(Math.max(...PUZZLES.map((p) => p.cuts))).toBeLessThanOrEqual(32);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
    expect(new Set(PUZZLES.map((p) => p.at.join())).size).toBe(PUZZLES.length);
    expect(PUZZLES.filter((p) => p.after.length === 0).map((p) => p.id)).toEqual(["exact-1"]);
    for (const p of PUZZLES) {
      expect(parse(p.hydra).kids.every((k) => k.label === 0)).toBe(true);
      for (const id of p.after) expect(PUZZLES.find((x) => x.id === id)!.at[0]).toBeLessThan(p.at[0]);
    }
    expect(new Set(contests.map((p) => p.seat)).size).toBe(2);
    expect(new Set(contests.map((p) => p.goal)).size).toBe(3);
  });

  it("opens a puzzle once its gate and prerequisites are shown and solved, hiding orphans", () => {
    const s = fresh();
    const open = (): string[] => PUZZLES.filter((p) => puzzleOpen(s, p)).map((p) => p.id);
    const shown = (): string[] => PUZZLES.filter((p) => puzzleShown(s, p)).map((p) => p.id);
    expect(open()).toEqual(["exact-1"]);
    expect(shown()).not.toContain("contest-e");
    expect(nextPuzzle(s)?.id).toBe("exact-1");
    s.puzzles.push("exact-1");
    expect(open()).toEqual(["exact-1", "least-1", "exact-b"]);
    expect(nextPuzzle(s, "exact-1")?.id).toBe("least-1");
    s.best.shifts = 1;
    expect(open()).toContain("arms-d");
    s.puzzles.push("exact-b");
    expect(puzzleOpen(s, PUZZLES.find((p) => p.id === "most-1")!)).toBe(false);
    s.collapse.unlocked = true;
    expect(puzzleOpen(s, PUZZLES.find((p) => p.id === "most-1")!)).toBe(true);
    expect(shown()).toContain("contest-e");
    expect(puzzleOpen(s, PUZZLES.find((p) => p.id === "least-z")!)).toBe(false);
  });

  it.each(solo)("$id is solvable, tight, nearly unique, and needs its key move", (spec) => {
    const goal = goalOf(spec);
    const memo = new Map<string, boolean>();
    expect(solvable(start(spec), spec.cuts, goal, memo)).toBe(true);
    expect(solvable(start(spec), spec.cuts - 1, goal, memo)).toBe(false);
    expect(lines(start(spec), spec.cuts, goal, memo, 9)).toBeLessThanOrEqual(2);
    if (spec.brand || spec.note) expect(solvable(start(spec, false), spec.cuts + 8, goal)).toBe(false);
    let p = start(spec);
    let left = spec.cuts;
    const key = KEYS[spec.id]!.split(" ");
    key.forEach((want, i) => {
      const list = moves(p);
      const winning = list.filter((m) => solvable(play(p, m), left - 1, goal, memo));
      if (i === key.length - 1) {
        expect(list.length).toBeGreaterThan(1);
        expect(winning.map(token)).toEqual([want]);
      }
      p = play(p, winning.find((m) => token(m) === want)!);
      left--;
    });
  });

  it.each(contests)("$id is won from one seat only", (spec) => {
    const goal = goalOf(spec);
    const right = spec.seat === "first";
    expect(forced(start(spec), spec.cuts, goal, right)).toBe(true);
    expect(forced(start(spec), spec.cuts - 1, goal, right)).toBe(false);
    expect(forced(start(spec), spec.cuts + 6, goal, !right)).toBe(false);
    expect(contest(spec, spec.seat!).phase).toBe("won");
    expect(contest(spec, right ? "second" : "first").phase).toBe("lost");
  });

  it("defeats every scripted player outside the gentle puzzles", () => {
    for (const spec of PUZZLES) {
      if (GENTLE.has(spec.id)) continue;
      const wins = spec.kind === "contest" ? duelBattery(spec) : battery(spec);
      expect([spec.id, wins]).toEqual([spec.id, 0]);
    }
  });

  it("never passes through the start of another puzzle on a winning line", () => {
    const place = (p: Pos): string => `${p.hydra.key}|${p.n}|${p.loose}`;
    const starts = new Map(PUZZLES.map((p) => [place(start(p)), p.id]));
    const clash = (id: string, p: Pos): void => {
      const other = starts.get(place(p));
      expect([id, other === undefined || other === id]).toEqual([id, true]);
    };
    for (const spec of PUZZLES) {
      const goal = goalOf(spec);
      const won = new Map<string, boolean>();
      const odds = new Map<string, number>();
      const walk = (p: Pos, left: number, mine: boolean): void => {
        if (slain(p)) return;
        if (!mine) {
          let best = moves(p)[0]!;
          let low = Infinity;
          for (const m of moves(p)) {
            const v = chance(play(p, m), left, goal, true, odds);
            if (v < low) [low, best] = [v, m];
          }
          const next = play(p, best);
          clash(spec.id, next);
          return walk(next, left, true);
        }
        for (const m of moves(p)) {
          const next = play(p, m);
          const wins = spec.kind === "contest" ? forced(next, left - 1, goal, false, won) : solvable(next, left - 1, goal, won);
          if (!wins) continue;
          clash(spec.id, next);
          walk(next, left - 1, spec.kind !== "contest");
        }
      };
      walk(start(spec), spec.cuts, spec.kind !== "contest" || spec.seat === "first");
    }
  });

  it("sets every exact target below the best count of its budget, and fixes the count of every cut-limit puzzle", () => {
    for (const spec of solo) {
      if (spec.goal === "exact") expect(solvable(start(spec), spec.cuts, { kind: "least", count: spec.count + 1 })).toBe(true);
      if (spec.byCuts) expect(solvable(start(spec), spec.cuts + 6, { kind: "most", count: spec.count - 1 })).toBe(false);
    }
  });

  it("judges a run only when slain or out of cuts, and takes clicks back", () => {
    const run = enter(PUZZLES.find((p) => p.id === "exact-1")!);
    click(run, moves(run.pos)[0]!);
    expect([run.left, run.pos.loose, run.loose.length, run.pos.hydra.key]).toEqual([4, 2, 2, "0(0(0)0(0))"]);
    strike(run, run.loose[0]!);
    expect([run.pos.n, run.loose.length]).toEqual([3, 1]);
    while (run.phase === "play") click(run, moves(run.pos)[0]!);
    expect([run.phase, slain(run.pos), total(run.pos)]).toEqual(["lost", true, 10]);
    while (undo(run));
    expect([run.phase, run.left, run.pos.hydra.key, run.loose.length]).toEqual(["play", 5, "0(0(0)0(0)0(0))", 0]);
    const doomed = enter(PUZZLES.find((p) => p.id === "least-3")!);
    strike(doomed, doomed.loose[0]!);
    while (doomed.phase === "play") click(doomed, moves(doomed.pos)[0]!);
    expect([doomed.phase, slain(doomed.pos), doomed.left]).toEqual(["lost", false, 0]);
  });
});
