import { h, setHtmlOf, setShown, setTextOf } from "../dom";
import { duration, fmt } from "../format";
import { type View, line } from "../kit";
import { achievementCountText } from "./achievements";

const SECOND_MS = 1000;

/** Creates the quiet Statistics view: totals and records read from the state. */
export function statisticsView(): View {
  const root = h("div", "stats");
  const played = line(root, "Time played");
  const markups = line(root, "Markups");
  const boosts = line(root, "Factor Boosts");
  const level = line(root, "Best Ordinal Level");
  const achievements = line(root, "Achievements");
  const cardinals = line(root, "Most Cardinals");

  return {
    root,
    update: (s) => {
      setHtmlOf(played.value, Math.floor(s.playedMs / SECOND_MS), duration);
      setHtmlOf(markups.value, s.best.markups, fmt);
      setShown(boosts.el, s.boostUnlocked);
      setHtmlOf(boosts.value, s.boosts, fmt);
      setHtmlOf(level.value, s.records.bestLevel, fmt);
      setTextOf(achievements.value, s.records.achievements.length, achievementCountText);
      setShown(cardinals.el, s.collapse.unlocked);
      setHtmlOf(cardinals.value, s.collapse.mostOnce, fmt);
    },
  };
}
