import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "../../src/config";
import { setCompletions, setOmegaCompletions } from "../../src/game/debug";
import { omegaComp } from "../../src/game/rules";
import { deserialize, fresh } from "../../src/game/state";

describe("debug tools", () => {
  it("loads every bot checkpoint up to the Incrementyverse", () => {
    const list = JSON.parse(readFileSync("src/config/checkpoints.json", "utf8")) as { group: string; ms: number; save: unknown }[];
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) expect(deserialize(JSON.stringify(c.save)).version).toBe(SAVE_VERSION);
    expect(list.at(-1)?.group).toBe("Incrementyverse");
  });

  it("sets Challenge and Omega Challenge completions", () => {
    const s = fresh();
    setCompletions(s, 2, 9);
    setCompletions(s, 8, 40);
    expect([s.completions[1], s.completions[7]]).toEqual([3, 40]);
    for (const k of [1, 2, 3, Math.PI]) {
      setOmegaCompletions(s, 4, k);
      expect(omegaComp(s, 4)).toBeGreaterThanOrEqual(k);
      expect(omegaComp(s, 4)).toBeLessThan(k + 1e-6);
    }
    setOmegaCompletions(s, 4, 0);
    expect(omegaComp(s, 4)).toBe(0);
  });
});
