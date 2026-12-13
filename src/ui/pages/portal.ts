import Decimal from "break_eternity.js";
import { PORTAL_ACHIEVEMENTS, VERSE } from "../../config";
import { canEnterVerse } from "../../game/verse";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { h, put, setHtmlOf } from "../dom";
import { fmt, shortHtml, shortText } from "../format";
import { type View, line, liveTip } from "../kit";

const ENTRY = new Decimal(VERSE.entryIncrementy);

const met = (ok: boolean): string => (ok ? " ✓" : "");
const goalHtml = (now: string, goal: string, ok: boolean): string => `<b>${now}</b> <span class="faint">/ ${goal}</span>${met(ok)}`;
const bestHtml = (best: Decimal): string => goalHtml(fmt(best), shortHtml(ENTRY), best.gte(ENTRY));
const achievementsHtml = (n: number): string => goalHtml(String(n), String(PORTAL_ACHIEVEMENTS), n >= PORTAL_ACHIEVEMENTS);
const levelsHtml = (n: number): string => goalHtml(String(n), String(VERSE.entryLevels), n >= VERSE.entryLevels);

export function portalView(game: Game, confirm: Confirm): View {
  const root = h("div", "stats");
  const best = line(root, "Best Incrementy");
  const achievements = line(root, "Achievements");
  const levels = line(root, "Dark Manifold and ℵω levels");
  liveTip(levels.el, (s) => `Dark Manifolds give ${s.sing.dm} levels and ℵω gives ${s.sing.nw}. Ordinary Manifolds do not count toward entry.`);
  const enter = confirm.button("Enter the Incrementyverse", { name: "Incrementyverse", act: () => game.enterVerse(), enabled: canEnterVerse, cls: "gold" });
  liveTip(enter.el, () => `Entry permanently freezes the main game, exits all Challenges and clears purchased Functions.\nThe Incrementyverse starts with ${shortText(ENTRY)} Incrementy, an uncapped multiplier and ${VERSE.startLevels + 1} Singularity levels.`, canEnterVerse);
  root.append(h("p", "note", "Entry permanently freezes the main game and clears all purchased Functions."), put(h("div", "row"), enter.el));

  return {
    root,
    update: (s) => {
      setHtmlOf(best.value, s.bestIncrementy, bestHtml);
      setHtmlOf(achievements.value, s.records.achievements.length, achievementsHtml);
      setHtmlOf(levels.value, s.sing.dm + s.sing.nw, levelsHtml);
      enter.update(s);
    },
  };
}
