import Decimal from "break_eternity.js";
import { PORTAL_ACHIEVEMENTS, VERSE } from "../../config";
import { canEnterVerse } from "../../game/verse";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { h, put, setHtmlOf, setTextOf } from "../dom";
import { fmt } from "../format";
import { type View, line } from "../kit";

const ENTRY = new Decimal(VERSE.entryIncrementy);
const ENTRY_HTML = fmt(ENTRY);

const met = (ok: boolean): string => (ok ? " ✓" : "");
const bestHtml = (best: Decimal): string => `<b>${fmt(best)}</b> / ${ENTRY_HTML}${met(best.gte(ENTRY))}`;
const achievementsText = (n: number): string => `${n} / ${PORTAL_ACHIEVEMENTS}${met(n >= PORTAL_ACHIEVEMENTS)}`;

/** Creates the Portal view: both entry requirements and a two-press entry. */
export function portalView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const best = line(root, "Best Incrementy");
  const achievements = line(root, "Achievements");
  const enter = confirm.button("Enter the Incrementyverse", "gold", "Incrementyverse", () => game.enterVerse(), canEnterVerse);
  const control = h("div", "row control");
  put(control, enter.el);
  root.append(control);

  return {
    root,
    update: (s) => {
      setHtmlOf(best.value, s.bestIncrementy, bestHtml);
      setTextOf(achievements.value, s.records.achievements.length, achievementsText);
    },
  };
}
