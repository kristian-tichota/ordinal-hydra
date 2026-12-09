import { describe, expect, it } from "vitest";
import { CORE, LEAVES, OPPONENTS, PUZZLES, ROOT, ROUTE, ROUTES, TOP, TREE } from "../../src/config";
import { applesEarned } from "../../src/game/arena";
import { lemmasEarned } from "../../src/game/lemmas";
import { boostCost, boosters, cardinalGain, challengeGoal, clockSpeed, shiftCost, tier1Mult, treeIncrementyLog } from "../../src/game/rules";
import { OmegaNum } from "../../src/math/hyper";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { tick } from "../../src/game/tick";
import { RESET, apples, heldCost, leafPrice, lemmas, pickLeaf, pickPreview, pickReset, placeLeaf, raiseRoot, stepTree } from "../../src/game/tree";

const D = ROUTE.dilation;
const R = ROUTE.recurrence;
const F = ROUTE.fixed;
const I = ROUTE.induction;
const MIN = 60000;

/** A state that has won every Arena tier and solved every puzzle. */
function rich(): State {
  const s = fresh();
  for (const o of OPPONENTS) s.arena.tiers[o.id] = o.tiers.length;
  s.puzzles = PUZZLES.map((p) => p.id);
  return s;
}

const routeCost = (purse: "apples" | "lemmas"): number => ROUTES[0].leaves.reduce((sum, l) => sum + l[purse], 0);

describe("tree", () => {
  it("lets one route reach its top but never two, and the root take exactly the rest", () => {
    const s = rich();
    const root = ROOT.apples.reduce((a: number, b) => a + b, 0);
    expect(applesEarned(s) - routeCost("apples") - root).toBe(0);
    expect(lemmasEarned(s) - routeCost("lemmas") - ROOT.lemmas.reduce((a: number, b) => a + b, 0)).toBe(0);
    for (const purse of ["apples", "lemmas"] as const) for (const r of ROUTES) expect(r.leaves.reduce((sum, l) => sum + l[purse], 0)).toBe(routeCost(purse));
    expect(applesEarned(s)).toBeGreaterThanOrEqual(routeCost("apples") + root);
    expect(lemmasEarned(s)).toBeGreaterThanOrEqual(routeCost("lemmas"));
    expect(2 * (routeCost("apples") + ROUTES[0].leaves[0].apples)).toBeGreaterThan(applesEarned(s) - root);
    expect(2 * (routeCost("lemmas") + ROUTES[0].leaves[1].lemmas)).toBeGreaterThan(lemmasEarned(s));
  });

  it("taxes each currency by the routes that hold it", () => {
    const s = rich();
    expect(placeLeaf(s, D, 0)).toBe(true);
    expect(leafPrice(s, F, 0)).toEqual({ apples: 3 * ROUTES[D].leaves[0].apples, lemmas: 0 });
    expect(placeLeaf(s, F, 1)).toBe(false);
    expect([placeLeaf(s, F, 0), placeLeaf(s, F, 1), placeLeaf(s, D, 1)]).toEqual([true, true, true]);
    expect([heldCost(s.tree.held, "apples"), heldCost(s.tree.held, "lemmas")]).toEqual([16, 4]);
    expect(apples(s)).toBe(applesEarned(s) - 16);
    expect(lemmas(s)).toBe(lemmasEarned(s) - 4);
  });

  it("opens a layer once the layer below holds a leaf and the top once both leaves below are held", () => {
    const s = rich();
    expect([placeLeaf(s, D, 2), placeLeaf(s, D, 1), placeLeaf(s, D, 2), placeLeaf(s, D, 4), placeLeaf(s, D, TOP)]).toEqual([false, true, true, true, false]);
    expect([placeLeaf(s, D, 5), placeLeaf(s, D, TOP)]).toEqual([true, true]);
    expect([pickLeaf(s, D, 0), s.tree.held[D]]).toEqual([false, 0b1110110]);
    pickLeaf(s, D, 1);
    expect(s.tree.held[D]).toBe(0);
  });

  it("resets the run by the depth of a removed leaf, up to the largest reset reached", () => {
    const s = rich();
    placeLeaf(s, D, 0);
    placeLeaf(s, D, 2);
    placeLeaf(s, D, 3);
    placeLeaf(s, D, 4);
    placeLeaf(s, D, 5);
    placeLeaf(s, D, TOP);
    expect([pickReset(s, D, 0), pickReset(s, D, 4), pickReset(s, D, TOP)]).toEqual([RESET.shift, RESET.shift, RESET.shift]);
    s.boostUnlocked = true;
    expect([pickReset(s, D, 0), pickReset(s, D, 4), pickReset(s, D, TOP)]).toEqual([RESET.boost, RESET.boost, RESET.boost]);
    s.collapse.unlocked = true;
    expect([pickReset(s, D, 2), pickReset(s, D, 4), pickReset(s, D, TOP)]).toEqual([RESET.boost, RESET.collapse, RESET.collapse]);
    s.shifts = 7;
    s.op = 1e6;
    s.playedMs = 5000;
    expect([pickLeaf(s, D, 2), s.shifts, s.op, s.tree.held[D], s.tree.resets[RESET.boost - 1]]).toEqual([true, 0, 0, 0b1111001, 5000]);
  });

  it("previews a Collapse-depth removal on a copy and leaves the state untouched", () => {
    const built = rich();
    for (const k of [0, 2, 3, 4, 5, TOP]) placeLeaf(built, D, k);
    built.boostUnlocked = true;
    built.collapse.unlocked = true;
    built.boosts = 1240;
    built.completions = [3, 3, 3, 3, 0, 0, 0, 0];
    const s = deserialize(serialize(built));
    const before = serialize(s);
    const after = pickPreview(s, D, TOP);
    expect(serialize(s)).toBe(before);
    pickLeaf(s, D, TOP);
    expect(serialize(after)).toBe(serialize(s));
    expect([after.boosts, after.completions[0], after.tree.held[D]]).toEqual([0, 0, 0b0111101]);
  });

  it("resets only the Incrementyverse ordinal for a removal inside", () => {
    const s = rich();
    placeLeaf(s, D, 0);
    s.collapse.unlocked = true;
    s.shifts = 7;
    s.verse.active = true;
    s.verse.ord = new OmegaNum(1e20);
    expect(pickReset(s, D, 0)).toBe(RESET.verse);
    expect([pickLeaf(s, D, 0), s.shifts, s.verse.ord.toNumber(), s.tree.held[D]]).toEqual([true, 7, 0, 0]);
  });

  it("raises the clock by the root and Dilation", () => {
    const s = rich();
    while (ROOT.lemmas[s.tree.root] === 0) raiseRoot(s);
    expect(clockSpeed(s)).toBeCloseTo(0.2 * 5, 9);
    placeLeaf(s, D, 0);
    placeLeaf(s, D, 1);
    expect(clockSpeed(s)).toBeCloseTo(TREE.dilation.clock, 9);
    s.challenge = 1;
    expect(clockSpeed(s)).toBeCloseTo(TREE.dilation.clock * TREE.dilation.challenge, 9);
    s.challenge = 0;
    for (const k of [2, 3, 4, 5, TOP]) placeLeaf(s, D, k);
    const d = TREE.dilation;
    expect(clockSpeed(s)).toBeCloseTo(d.clock ** 2 * d.flat * d.outside * d.perLeaf ** LEAVES, 9);
    expect([raiseRoot(s), raiseRoot(s), raiseRoot(s), apples(s), lemmas(s)]).toEqual([true, true, false, 0, 0]);
    expect(clockSpeed(s)).toBeCloseTo((7 / 5) * d.clock ** 2 * d.flat * d.outside * d.perLeaf ** LEAVES, 9);
  });

  it("speeds Recurrence while a run is below the last run's peak", () => {
    const s = rich();
    placeLeaf(s, R, 0);
    const base = clockSpeed(s);
    s.boosts = 30;
    stepTree(s, 1000);
    s.boosts = 4;
    stepTree(s, 1000);
    expect(s.tree.peaks[3]).toBe(30);
    expect(clockSpeed(s) / base).toBeCloseTo(TREE.recurrence.below, 9);
    placeLeaf(s, R, 3);
    expect(clockSpeed(s) / base).toBeCloseTo(TREE.recurrence.amplitude, 9);
    s.boosts = 30;
    expect(clockSpeed(s)).toBeCloseTo(base, 9);
    s.boosts = 4;
    s.verse.active = true;
    expect(clockSpeed(s)).toBeCloseTo(base, 9);
  });

  it("raises Fixed Point until a milestone, which its Lemma leaves can exempt", () => {
    const s = rich();
    placeLeaf(s, F, 0);
    const base = clockSpeed(s);
    stepTree(s, TREE.fixed.rampMin * MIN);
    expect(clockSpeed(s) / base).toBeCloseTo(TREE.fixed.low, 9);
    s.shifts = 1;
    stepTree(s, 0);
    expect(clockSpeed(s)).toBeCloseTo(base, 9);
    placeLeaf(s, F, 1);
    placeLeaf(s, F, 3);
    placeLeaf(s, F, 5);
    stepTree(s, (TREE.fixed.rampMin / 2) * MIN);
    s.shifts = 2;
    s.completions[0] = 1;
    stepTree(s, 0);
    expect(clockSpeed(s) / base).toBeCloseTo(TREE.fixed.low, 9);
    s.boosts = 1;
    stepTree(s, 0);
    expect(clockSpeed(s)).toBeCloseTo(base, 9);
    stepTree(s, TREE.fixed.rampMin * MIN);
    s.verse.shifts = 1;
    stepTree(s, 0);
    expect(clockSpeed(s)).toBeCloseTo(base, 9);
  });

  it("counts achievements for Induction, and compounds them with its Lemma leaf", () => {
    const s = fresh();
    s.arena.tiers.heracles = 9;
    placeLeaf(s, I, 0);
    const base = clockSpeed(s) / TREE.induction.base;
    s.records.achievements = Array.from({ length: 40 }, (_, i) => i + 1);
    expect(clockSpeed(s) / base).toBeCloseTo(TREE.induction.base * (1 + (40 * TREE.induction.rate) / 100), 9);
    const t = rich();
    t.records.achievements = s.records.achievements;
    placeLeaf(t, I, 0);
    placeLeaf(t, I, 1);
    placeLeaf(t, I, 3);
    const n = 40 + PUZZLES.length + OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
    expect(clockSpeed(t) / base).toBeCloseTo(TREE.induction.base * Math.pow(1 + TREE.induction.rate / 100, n), 6);
  });

  it("feeds subsystem leaves without moving a threshold", () => {
    const s = rich();
    s.boosts = 125;
    s.boostUnlocked = s.dynamicUnlocked = true;
    s.upgrades = [4];
    s.collapse.seconds = 1e5;
    const before = [shiftCost(s), boostCost(s), challengeGoal(s, 1), boosters(s), tier1Mult(s), cardinalGain(s)];
    for (let r = 0; r < ROUTES.length; r++) for (let k = 0; k < LEAVES; k++) s.tree.held[r] |= 1 << k;
    const after = [shiftCost(s), boostCost(s), challengeGoal(s, 1), boosters(s), tier1Mult(s), cardinalGain(s)];
    expect(after.slice(0, 4)).toEqual(before.slice(0, 4));
    expect(after[4] / before[4]).toBeCloseTo(TREE.dilation.tiers, 9);
    expect(after[5]).toBe(Math.floor(before[5] * TREE.recurrence.cardinals));
    expect(treeIncrementyLog(s)).toBeCloseTo(Math.log10(TREE.induction.incrementy), 9);
    s.dynamic = 1;
    tick(s, 1000);
    expect(s.dynamic).toBeCloseTo(1 + TREE.fixed.dynamic * CORE.dynamicPerMs * 1000, 9);
  });

  it("moves the Sandals level of an older save into the root", () => {
    const old = JSON.parse(serialize(fresh()));
    delete old.tree;
    old.arena.boons = [3, 0, 0, 0, 0, 2, 4];
    old.theorems = [2, 1];
    const s = deserialize(JSON.stringify(old));
    expect([s.tree.root, s.tree.held]).toEqual([2, [0, 0, 0, 0]]);
  });
});
