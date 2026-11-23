import { describe, expect, it } from "vitest";
import { LABOURS, type LabourSpec } from "../../src/config";
import { type Goal, type Move, type Pos, type Run, begin, enter, forced, moves, play, reply, sing, sit, slain, solvable, strike, total, undo } from "../../src/game/labours";
import { type TermBattle, strikeTerm } from "../../src/math/battle";
import * as Bu from "../../src/math/buchholz";
import { type Hy, parse } from "../../src/math/cut";

const term = (h: Hy): Bu.B => h.kids.reduce<Bu.B>((sum, k) => Bu.natAdd(sum, [{ v: k.label, a: term(k), n: 1 }]), Bu.ZERO);
const token = (m: Move): string => (!m.chain ? "N" : m.chain.length === 0 ? "R" : `${m.weapon === "brand" ? "B:" : ""}${m.chain.slice(1).map((k) => k.key).join(">")}`);
const goalOf = (spec: LabourSpec): Goal => ({ kind: spec.goal, count: spec.count });
const start = (spec: LabourSpec, armed = true): Pos => begin(parse(spec.hydra), spec.n0, armed ? (spec.brand ?? 0) : 0, armed ? (spec.note ?? 0) : 0);

/** Opening moves of each solo Labour; the last MUST be the only winning move. */
const KEYS: Record<string, string> = {
  "least-1": "0(0)>0",
  "least-2": "R R R 0(00)>0",
  "least-3": "0(0(0))>0(0)>0",
  "least-4": "0(1)>1 R 0(0(0))>0(0)>0",
  "least-5": "0(1)>1 0(1)>1 0(0(0))>0(0)>0",
  "most-1": "0(10(1))>0(1)>1",
  "most-2": "0(11)>1 0(10(10))>0(10)>0",
  "most-3": "0(10(11))>0(11)>1",
  "most-4": "0(10(2))>0(2)>2",
  "most-5": "0(21)>1",
  "exact-1": "0(0)>0 R",
  "exact-2": "0(00)>0",
  "exact-3": "R 0(0)>0 R 0(00)>0 0(0)>0",
  "exact-4": "0(1)>1 0(0(0))>0(0)>0",
  "exact-5": "0(11)>1 0(10(10))>0(10)>0 0(10(1))>0(1)>1 0(10(0(0)))>0(0(0))>0(0)>0 0(10(0))>0(0)>0 0(10)>0 0(1)>1 0(0(0))>0(0)>0",
  "arms-1": "0(0)>0 B:0(00)>0",
  "arms-2": "0(0(0))>0(0)>0 0(00)>0 0(0)>0 0(0)>0 N",
  "arms-3": "B:0(000)>0",
};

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
function contest(spec: LabourSpec, seat: "first" | "second"): Run {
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

describe("Labours", () => {
  const solo = LABOURS.filter((l) => l.kind !== "contest");
  const contests = LABOURS.filter((l) => l.kind === "contest");

  it("holds five of each kind and three armed ones, within 32 cuts", () => {
    for (const kind of ["least", "most", "exact", "contest"]) expect(LABOURS.filter((l) => l.kind === kind)).toHaveLength(5);
    expect(LABOURS.filter((l) => l.kind === "arms")).toHaveLength(3);
    expect(Math.max(...LABOURS.map((l) => l.cuts))).toBeLessThanOrEqual(32);
    expect(new Set(LABOURS.map((l) => l.id)).size).toBe(LABOURS.length);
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

  it("judges a run only when slain or out of cuts, and takes clicks back", () => {
    const run = enter(LABOURS.find((l) => l.id === "exact-2")!);
    click(run, moves(run.pos)[0]!);
    expect([run.left, run.pos.loose, run.loose.length, run.pos.hydra.key]).toEqual([3, 1, 1, "0(0(0)0(0))"]);
    strike(run, run.loose[0]!);
    expect([run.pos.n, run.loose.length]).toEqual([2, 0]);
    click(run, moves(run.pos)[0]!);
    click(run, moves(run.pos)[0]!);
    expect([run.phase, total(run.pos)]).toEqual(["won", 6]);
    expect(undo(run) && undo(run) && undo(run) && undo(run) && !undo(run)).toBe(true);
    strike(run, run.loose[0]!);
    click(run, moves(run.pos)[0]!);
    expect([run.phase, run.left, run.pos.hydra.kids.length]).toEqual(["play", 2, 3]);
    while (run.phase === "play") click(run, moves(run.pos)[0]!);
    expect([run.phase, run.left, slain(run.pos)]).toEqual(["lost", 0, false]);
  });
});
