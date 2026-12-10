import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { SAVE_KEY } from "../../src/config";
import { deserialize, exportSave, fresh, importSave, load, serialize } from "../../src/game/state";
import { OmegaNum } from "../../src/math/hyper";

describe("saves", () => {
  it("round-trips Decimal and OmegaNum fields, infinities included", () => {
    const s = fresh();
    s.collapse.cardinals = new Decimal(Infinity);
    s.omega.best[2] = new Decimal("1e400");
    s.verse.ord = new OmegaNum(Infinity);
    s.verse.incrementy = new OmegaNum("10^^^5");
    s.verse.engine.push({ level: 2, own: new OmegaNum(1e20), charge: new OmegaNum(3) });
    const t = importSave(exportSave(s));
    expect([t.collapse.cardinals.toString(), t.omega.best[2].toString(), t.collapse.least]).toEqual(["Infinity", "1e400", Infinity]);
    expect([t.verse.ord.isFinite(), t.verse.incrementy.eq(s.verse.incrementy), t.verse.engine[1].own.eq(1e20), t.verse.engine[1].level]).toEqual([false, true, true, 2]);
    expect(serialize(t)).toBe(serialize(s));
  });

  it("fills layers an old save lacks and drops unknown fields", () => {
    const t = deserialize(JSON.stringify({ ord: 12, op: 5, boosts: 3, gone: 1, collapse: { unlocked: true, retired: 2 } }));
    expect([t.ord, t.op, t.boosts, t.collapse.unlocked, t.sing.dm, t.verse.active]).toEqual([12, 5, 3, true, 0, false]);
    expect([t.omega.best.length, t.verse.engine.length, "gone" in t, "retired" in t.collapse]).toEqual([6, 1, false, false]);
  });

  it("keeps the perk switches and solved puzzles of an older save", () => {
    const t = deserialize(JSON.stringify({ settings: { perkAutoMarkup: false, perkSmartMax: true }, labours: ["exact-1", "least-1"] }));
    expect([t.settings.perks.autoMarkup, t.settings.perks.smartMax, t.settings.perks.autoShift, "perkAutoMarkup" in t.settings]).toEqual([false, true, true, false]);
    expect([t.puzzles, "labours" in t]).toEqual([["exact-1", "least-1"], false]);
  });

  it("turns the tree Collapse warning on for an older save and keeps its other switches", () => {
    const t = deserialize(JSON.stringify({ boosts: 9, settings: { confirmResets: false, offline: false } }));
    expect([t.settings.warnTree, t.settings.confirmResets, t.settings.offline, t.boosts]).toEqual([true, false, false, 9]);
  });

  it("keeps upgrade presets and drops malformed ones", () => {
    const t = deserialize(JSON.stringify({ presets: [{ name: "Early", ups: [2, 4, 6, 99, "1"] }, { name: 3, ups: [] }, null] }));
    expect(t.presets).toEqual([{ name: "Early", ups: [2, 6] }]);
    expect(deserialize(JSON.stringify({ boosts: 2 })).presets).toEqual([]);
  });

  it("pads short tuples and replaces entries of the wrong type", () => {
    const t = deserialize(JSON.stringify({ completions: [3, 3, 3, 3, 3, 3, 3], dark: { ups: [1, "x"] }, verse: { orbs: [true, 1] }, records: { rows: [1, 3, 5] } }));
    expect([t.completions, t.dark.ups, t.verse.orbs, t.records.rows]).toEqual([[3, 3, 3, 3, 3, 3, 3, 0], [1, 0, 0], [true, false, false], [1, 3, 5]]);
  });

  it("rejects NaN and accepts plain numbers for huge values", () => {
    const t = deserialize(JSON.stringify({ incrementy: "NaN", collapse: { omega: "1e30" }, verse: { ord: 7, incrementy: "NaN" } }));
    expect([t.incrementy.eq(0), t.collapse.omega.eq(1e30), t.verse.ord.eq(7), t.verse.incrementy.eq(0)]).toEqual([true, true, true, true]);
  });

  it("keeps an unreadable save aside instead of losing it", () => {
    const store = new Map<string, string>([[SAVE_KEY, "{broken"]]);
    const local = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    Object.assign(globalThis, { localStorage: local });
    try {
      expect(load().ord).toBe(0);
      expect(store.get(`${SAVE_KEY}-unreadable`)).toBe("{broken");
    } finally {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("keeps fresh Decimals independent between fields", () => {
    const t = deserialize("{}");
    t.omega.best[0].fromNumber(5);
    expect([t.omega.best[1].eq(0), fresh().omega.best[0].eq(0)]).toEqual([true, true]);
  });
});
