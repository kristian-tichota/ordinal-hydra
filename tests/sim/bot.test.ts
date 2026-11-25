import { describe, expect, it } from "vitest";
import { ACTIVE } from "../../sim/bot/habits";
import { Player } from "../../sim/bot/player";
import { stage } from "../../sim/bot/stages";

const minutes = (ms: number | undefined) => (ms ?? Infinity) / 60_000;

describe("pacing bot", () => {
  it("plays the opening near Ordinal Markup speed with the Arena", () => {
    const p = new Player().run(1);
    expect(minutes(p.journal.at("markup"))).toBeLessThan(0.5);
    expect(minutes(p.journal.at("shift 1"))).toBeLessThan(3);
    expect(minutes(p.journal.at("shift 4"))).toBeLessThan(45);
  });

  it("is deterministic", () => {
    const a = new Player().run(0.3).journal.entries;
    const b = new Player().run(0.3).journal.entries;
    expect(b).toEqual(a);
  });

  it("applies offline time while asleep", () => {
    const awake = new Player({ ...ACTIVE, awakeMs: 600_000, sleepMs: 600_000 }).run(0.5);
    const always = new Player().run(0.5);
    expect(awake.journal.count("sleep")).toBeGreaterThan(0);
    expect(awake.s.best.shifts).toBeGreaterThanOrEqual(1);
    expect(always.journal.count("sleep")).toBe(0);
  });

  it("collapses for the first time from a ready save", () => {
    const p = new Player(ACTIVE, false, stage("collapse")).run(0.05);
    expect(p.journal.at("collapse 1")).toBeDefined();
    expect(p.s.collapse.unlocked).toBe(true);
  });

  it("reaches level 20 for Functions and farms decrementy", () => {
    const p = new Player(ACTIVE, false, stage("singularity")).run(2);
    expect(p.journal.at("singularity 20")).toBeDefined();
    expect(p.journal.at("function 42")).toBeDefined();
    expect(p.s.dark.manifolds).toBeGreaterThan(1e7);
  });

  it("runs Omega Challenges once they open", () => {
    const p = new Player(ACTIVE, false, stage("omega"));
    expect(p.until((s) => s.omega.active > 0, 2 * 3600e3)).toBeLessThan(Infinity);
  });

  it("enters the Incrementyverse and spends there", () => {
    const p = new Player(ACTIVE, false, stage("verse")).run(0.05);
    expect(p.s.verse.active).toBe(true);
    expect(p.s.sing.bought).toContain(81);
  });
});
