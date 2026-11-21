import { describe, expect, it } from "vitest";
import { fresh } from "../../src/game/state";
import { SUPER_TOAST, achievementName, recordAnnouncer } from "../../src/ui/announcer";

describe("record announcer", () => {
  it("stays quiet on the first update and after the state is replaced", () => {
    const toasts: string[] = [];
    const announce = recordAnnouncer((t) => toasts.push(t));
    const s = fresh();
    s.records.achievements.push(1);
    announce.update(s);
    const imported = fresh();
    imported.records.achievements.push(1, 2, 3);
    announce.update(imported);
    expect(toasts).toEqual([]);
  });

  it("toasts new rows, then new achievements, then a new best Ordinal Level", () => {
    const toasts: string[] = [];
    const announce = recordAnnouncer((t) => toasts.push(t));
    const s = fresh();
    announce.update(s);
    s.records.rows.push(2);
    s.records.achievements.push(1, 11);
    s.records.bestLevel = 3;
    announce.update(s);
    announce.update(s);
    expect(toasts).toEqual(["Achievement row · Factors", `Achievement · ${achievementName(1)}`, `Achievement · ${achievementName(11)}`, "Ordinal Level 3"]);
  });

  it("toasts the super-opponents once when the hydra first reaches the ψ scale", () => {
    const toasts: string[] = [];
    const announce = recordAnnouncer((t) => toasts.push(t));
    const s = fresh();
    announce.update(s);
    s.collapse.unlocked = true;
    announce.update(s);
    announce.update(s);
    expect(toasts).toEqual([SUPER_TOAST]);
  });

  it("names achievements by row and column", () => {
    expect(achievementName(1)).toBe("You gotta start somewhere");
    expect(achievementName(21)).toBe("Boost!");
    expect(achievementName(999)).toBe("");
  });
});
