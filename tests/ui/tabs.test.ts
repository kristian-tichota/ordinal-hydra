import { describe, expect, it } from "vitest";
import { TAB, type TabState, tabClick, tabPin } from "../../src/ui/tabs";

describe("two-tab pin transitions", () => {
  it("opens, switches, and folds on short clicks when unpinned", () => {
    const start: TabState = { current: TAB.options, pinned: -1, folded: true };
    const opened = tabClick(start, TAB.boosters);
    expect(opened).toEqual({ current: TAB.boosters, pinned: -1, folded: false });
    const switched = tabClick(opened, TAB.challenges);
    expect(switched).toEqual({ current: TAB.challenges, pinned: -1, folded: false });
    expect(tabClick(switched, TAB.challenges)).toEqual({ current: TAB.challenges, pinned: -1, folded: true });
  });

  it("pins the open tab, splits on clicking a second tab, and unpins on hold", () => {
    const boostersOpen: TabState = { current: TAB.boosters, pinned: -1, folded: false };
    const pinned = tabPin(boostersOpen, TAB.boosters);
    expect(pinned).toEqual({ current: TAB.boosters, pinned: TAB.boosters, folded: false });
    const split = tabClick(pinned, TAB.challenges);
    expect(split).toEqual({ current: TAB.challenges, pinned: TAB.boosters, folded: false });
    const switched = tabClick(split, TAB.markup);
    expect(switched).toEqual({ current: TAB.markup, pinned: TAB.boosters, folded: false });
    expect(tabPin(switched, TAB.boosters)).toEqual({ current: TAB.markup, pinned: -1, folded: false });
  });

  it("splits immediately when holding a second tab and transfers pin when holding the active tab", () => {
    const boostersOpen: TabState = { current: TAB.boosters, pinned: -1, folded: false };
    const split = tabPin(boostersOpen, TAB.challenges);
    expect(split).toEqual({ current: TAB.boosters, pinned: TAB.challenges, folded: false });
    const swapped = tabPin(split, TAB.boosters);
    expect(swapped).toEqual({ current: TAB.challenges, pinned: TAB.boosters, folded: false });
  });

  it("collapses to the pinned tab on clicking it, then folds on a second click", () => {
    const split: TabState = { current: TAB.challenges, pinned: TAB.boosters, folded: false };
    const focused = tabClick(split, TAB.boosters);
    expect(focused).toEqual({ current: TAB.boosters, pinned: TAB.boosters, folded: false });
    expect(tabClick(focused, TAB.boosters)).toEqual({ current: TAB.boosters, pinned: TAB.boosters, folded: true });
  });

  it("closes the tab beside an open pin and keeps the pinned tab open", () => {
    const split: TabState = { current: TAB.challenges, pinned: TAB.boosters, folded: false };
    expect(tabClick(split, TAB.challenges)).toEqual({ current: TAB.boosters, pinned: TAB.boosters, folded: false });
    expect(tabClick(split, TAB.challenges, false)).toEqual({ current: TAB.challenges, pinned: TAB.boosters, folded: true });
  });

  it("opens and pins a tab held while folded", () => {
    const folded: TabState = { current: TAB.options, pinned: -1, folded: true };
    expect(tabPin(folded, TAB.arena)).toEqual({ current: TAB.arena, pinned: TAB.arena, folded: false });
  });
});
