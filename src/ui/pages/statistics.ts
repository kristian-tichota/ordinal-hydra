import { h, setHtml, setHtmlOf, setShown, setTextOf } from "../dom";
import { duration, fmt } from "../format";
import { type View, line, section } from "../kit";
import { achievementCountText } from "./achievements";

const SECOND_MS = 1000;

const MINUTE_MS = 60 * SECOND_MS;

/** Returns how long ago a time was, in whole minutes or hours. */
function ago(ms: number): string {
  const m = Math.floor(ms / MINUTE_MS);
  return m < 1 ? "now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`;
}

const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Creates the quiet Statistics view: totals and records read from the state, and the latest messages. */
export function statisticsView(recent: () => readonly { at: number; text: string }[]): View {
  const root = h("div", "stats");
  const played = line(root, "Time played");
  const markups = line(root, "Markups");
  const boosts = line(root, "Factor Boosts");
  const level = line(root, "Best Ordinal Level");
  const achievements = line(root, "Achievements");
  const cardinals = line(root, "Most Cardinals");
  const messages = section(root, "Recent");
  const list = messages.box.appendChild(h("div", "recent"));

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
      const log = recent();
      const now = Date.now();
      setShown(messages.box, log.length > 0);
      setHtml(list, log.map((m) => `<div class="row"><span class="name faint">${ago(now - m.at)}</span><span class="grow">${escapeHtml(m.text)}</span></div>`).join(""));
    },
  };
}
